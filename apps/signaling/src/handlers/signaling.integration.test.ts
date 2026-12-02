import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { io as ioClient, type Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  CreateRoomAck,
  DeviceInfo,
  IceConfigAck,
  JoinRoomAck,
  SelectedFileDescriptor,
  ServerToClientEvents,
} from "@swiftdrop/shared";
import { createSignalingApp, type SignalingAppInstance } from "../server";

type TestClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const SENDER_DEVICE: DeviceInfo = {
  label: "macOS · Safari",
  platform: "macOS",
  browser: "Safari",
  isMobile: false,
};

const RECEIVER_DEVICE: DeviceInfo = {
  label: "Windows · Edge",
  platform: "Windows",
  browser: "Edge",
  isMobile: false,
};

const FILES: SelectedFileDescriptor[] = [
  {
    id: "video-1",
    name: "demo.mp4",
    relativePath: "project/demo.mp4",
    size: 250_000_000,
    type: "video/mp4",
    lastModified: 1700000000000,
  },
];

describe("Socket.IO Signaling Integration", () => {
  let instance: SignalingAppInstance;
  let baseUrl: string;

  beforeAll(async () => {
    const app = createSignalingApp({
      port: 0,
      corsOrigins: ["*"],
      publicAppUrl: "http://localhost:3000",
    });
    instance = await app.start();
    baseUrl = `http://127.0.0.1:${instance.port}`;
  });

  afterAll(async () => {
    await instance.close();
  });

  function connectClient(): Promise<TestClientSocket> {
    return new Promise((resolve, reject) => {
      const socket: TestClientSocket = ioClient(baseUrl, {
        transports: ["websocket"],
        forceNew: true,
      });
      socket.once("connect", () => resolve(socket));
      socket.once("connect_error", reject);
    });
  }

  it("relays room creation, join, transfer decision, SDP, ICE, and disconnect", async () => {
    const sender = await connectClient();
    const receiver = await connectClient();

    try {
      const iceConfig = await new Promise<IceConfigAck>((resolve) => {
        sender.emit("ice:get-config", (ack) => resolve(ack));
      });
      expect(iceConfig.ok).toBe(true);
      expect(iceConfig.iceServers.length).toBeGreaterThan(0);

      const createAck = await new Promise<CreateRoomAck>((resolve) => {
        sender.emit(
          "room:create",
          { files: FILES, device: SENDER_DEVICE },
          (ack) => resolve(ack)
        );
      });

      expect(createAck.ok).toBe(true);
      if (!createAck.ok) return;

      const peerJoinedPromise = new Promise<{ roomId: string; peerDevice: DeviceInfo }>(
        (resolve) => {
          sender.once("peer:joined", resolve);
        }
      );

      const joinAck = await new Promise<JoinRoomAck>((resolve) => {
        receiver.emit(
          "room:join",
          {
            shareCode: createAck.session.shareCode,
            roomId: createAck.session.roomId,
            device: RECEIVER_DEVICE,
          },
          (ack) => resolve(ack)
        );
      });

      expect(joinAck.ok).toBe(true);
      if (joinAck.ok) {
        expect(joinAck.senderDevice.label).toBe("macOS · Safari");
        expect(joinAck.files[0]?.relativePath).toBe("project/demo.mp4");
      }

      const joinedEvent = await peerJoinedPromise;
      expect(joinedEvent.peerDevice.label).toBe("Windows · Edge");

      // Receiver accepts transfer
      const decisionPromise = new Promise<{ roomId: string; accepted: boolean }>(
        (resolve) => {
          sender.once("transfer:decision", resolve);
        }
      );
      receiver.emit("transfer:accept", { roomId: createAck.session.roomId });
      const decision = await decisionPromise;
      expect(decision).toEqual({
        roomId: createAck.session.roomId,
        accepted: true,
      });

      // SDP Offer -> Answer -> ICE relay
      const offerPromise = new Promise<{ roomId: string; sdp: { type: string; sdp: string } }>(
        (resolve) => {
          receiver.once("webrtc:offer", resolve);
        }
      );
      sender.emit("webrtc:offer", {
        roomId: createAck.session.roomId,
        sdp: { type: "offer", sdp: "v=0\r\no=- 123 2 IN IP4 127.0.0.1\r\n" },
      });
      const relayedOffer = await offerPromise;
      expect(relayedOffer.sdp.type).toBe("offer");

      const answerPromise = new Promise<{ roomId: string; sdp: { type: string; sdp: string } }>(
        (resolve) => {
          sender.once("webrtc:answer", resolve);
        }
      );
      receiver.emit("webrtc:answer", {
        roomId: createAck.session.roomId,
        sdp: { type: "answer", sdp: "v=0\r\no=- 456 2 IN IP4 127.0.0.1\r\n" },
      });
      const relayedAnswer = await answerPromise;
      expect(relayedAnswer.sdp.type).toBe("answer");

      const icePromise = new Promise<{ roomId: string; candidate: { candidate: string } }>(
        (resolve) => {
          receiver.once("webrtc:ice-candidate", resolve);
        }
      );
      sender.emit("webrtc:ice-candidate", {
        roomId: createAck.session.roomId,
        candidate: { candidate: "candidate:1 1 udp 2122260223 192.168.1.5 50000 typ host" },
      });
      const relayedIce = await icePromise;
      expect(relayedIce.candidate.candidate).toContain("typ host");

      // Disconnect triggers peer:left
      const leftPromise = new Promise<{ roomId: string; role: string; reason: string }>(
        (resolve) => {
          sender.once("peer:left", resolve);
        }
      );
      receiver.disconnect();
      const leftEvent = await leftPromise;
      expect(leftEvent).toEqual({
        roomId: createAck.session.roomId,
        role: "receiver",
        reason: "disconnected",
      });
    } finally {
      sender.disconnect();
      receiver.disconnect();
    }
  });
});
