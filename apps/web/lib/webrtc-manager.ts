"use client";

import { toast } from "sonner";
import type { IceCandidateSignalPayload, PeerRole, SdpSignalPayload } from "@swiftdrop/shared";
import {
  BlobDownloadStorageAdapter,
  DataChannelController,
  PeerConnectionManager,
  TransferSessionController,
  resolveIceServers,
  type ReceiverStorageAdapter,
} from "@swiftdrop/transfer-engine";
import {
  emitGetIceConfig,
  getOrCreateSignalingSocket,
} from "@/lib/signaling-client";
import { triggerBrowserDownload } from "@/lib/browser-storage";
import { usePreferencesStore } from "@/stores/preferences-store";
import { useSessionStore } from "@/stores/session-store";

let activePc: PeerConnectionManager | null = null;
let activeDc: DataChannelController | null = null;
let activeTransfer: TransferSessionController | null = null;
let preparedReceiverStorage: ReceiverStorageAdapter | null = null;
let activeRoomId: string | null = null;
let activeRole: PeerRole | null = null;
let transferStartedForChannel = false;

export function setPreparedReceiverStorage(
  adapter: ReceiverStorageAdapter | null
): void {
  preparedReceiverStorage = adapter;
}

async function fetchIceServers(): Promise<RTCIceServer[]> {
  const socket = getOrCreateSignalingSocket();
  if (socket.connected) {
    try {
      const ack = await emitGetIceConfig(socket);
      useSessionStore.getState().setHasTurnConfigured(ack.hasTurn);
      return resolveIceServers(
        ack.iceServers,
        process.env.NEXT_PUBLIC_STUN_URLS
      );
    } catch {
      // Fallback to STUN environment config if signaling query times out
    }
  }
  useSessionStore.getState().setHasTurnConfigured(false);
  return resolveIceServers(null, process.env.NEXT_PUBLIC_STUN_URLS);
}

function createTransferController(roomId: string): TransferSessionController {
  const store = useSessionStore.getState();
  return new TransferSessionController(roomId, store.connectionPath, {
    onSnapshot: (snapshot) => {
      useSessionStore.getState().upsertTransferProgress(snapshot);
    },
    onHistoryEntry: (entry) => {
      usePreferencesStore.getState().addHistoryEntry(entry);
    },
    onBatchComplete: () => {
      toast.success("All files transferred & SHA-256 verified!");
    },
    onError: (err) => {
      toast.error(err.message);
    },
  });
}

function attachDataChannel(
  channel: RTCDataChannel,
  role: PeerRole,
  roomId: string
): void {
  activeDc?.close();
  transferStartedForChannel = false;

  const dc = new DataChannelController(channel, role, {
    onOpen: () => {
      const store = useSessionStore.getState();
      store.setDataChannelState(true);
      store.setConnectionState("connected");

      void activePc?.refreshStats().then((stats) => {
        const label =
          stats.path === "relay"
            ? "TURN Relay"
            : stats.path === "direct"
            ? "Direct P2P"
            : "WebRTC";
        toast.success(`WebRTC DataChannel open (${label}) — starting transfer`);

        if (role === "sender" && !transferStartedForChannel) {
          transferStartedForChannel = true;
          const items = useSessionStore.getState().files;
          const chunkSize =
            usePreferencesStore.getState().settings.chunkSizeBytes;
          if (items.length > 0 && activeDc) {
            const controller = createTransferController(roomId);
            activeTransfer = controller;
            void controller.startSending(activeDc, items, chunkSize);
          }
        }
      });
    },
    onClose: () => {
      const store = useSessionStore.getState();
      store.setDataChannelState(false, false);
      if (store.session) {
        store.setConnectionState("disconnected");
      }
    },
    onError: (err) => {
      toast.error(err.message);
    },
    onControlMessage: (msg) => {
      if (msg.type === "dc:hello" || msg.type === "dc:hello-ack") {
        useSessionStore.getState().setDataChannelState(true, true);
        void activePc?.refreshStats();
      }
    },
  });

  activeDc = dc;

  // Attach receiver immediately so early file:start / binary frames are never missed
  if (role === "receiver") {
    const offered = useSessionStore.getState().offeredFiles;
    const storage =
      preparedReceiverStorage ??
      new BlobDownloadStorageAdapter((blob, fileName) => {
        triggerBrowserDownload(blob, fileName);
      });
    const controller = createTransferController(roomId);
    activeTransfer = controller;
    controller.startReceiving(dc, offered, storage);
  }
}

async function createPeerConnection(
  roomId: string,
  role: PeerRole
): Promise<PeerConnectionManager> {
  closeWebRTCConnection(false);
  activeRoomId = roomId;
  activeRole = role;

  const iceServers = await fetchIceServers();
  const iceTransportPolicy =
    usePreferencesStore.getState().settings.iceTransportPolicy;
  const socket = getOrCreateSignalingSocket();

  const pcManager = new PeerConnectionManager(
    {
      iceServers,
      iceTransportPolicy,
    },
    {
      onIceCandidate: (candidate) => {
        if (!candidate.candidate) return;
        socket.emit("webrtc:ice-candidate", {
          roomId,
          candidate: {
            candidate: candidate.candidate,
            sdpMid: candidate.sdpMid,
            sdpMLineIndex: candidate.sdpMLineIndex,
            usernameFragment: candidate.usernameFragment,
          },
        });
      },
      onConnectionStateChange: (state) => {
        const store = useSessionStore.getState();
        if (state === "connecting") {
          store.setConnectionState("connecting");
        } else if (state === "connected") {
          store.setConnectionState("connected");
        } else if (state === "disconnected") {
          store.setConnectionState("reconnecting");
        } else if (state === "failed") {
          store.setConnectionState("failed");
          toast.error("WebRTC peer connection failed. Try Retry Connection.");
        } else if (state === "closed") {
          store.setConnectionState("disconnected");
        }
      },
      onStatsUpdated: (stats) => {
        useSessionStore.getState().setIceStats(stats);
      },
      onDataChannel: (channel) => {
        attachDataChannel(channel, role, roomId);
      },
    }
  );

  activePc = pcManager;
  return pcManager;
}

export async function startSenderWebRTC(roomId: string): Promise<void> {
  const socket = getOrCreateSignalingSocket();
  const store = useSessionStore.getState();
  store.setConnectionState("connecting");

  const pcManager = await createPeerConnection(roomId, "sender");
  const channel = pcManager.createDataChannel("swiftdrop-data");
  attachDataChannel(channel, "sender", roomId);

  const offer = await pcManager.createOffer();
  socket.emit("webrtc:offer", {
    roomId,
    sdp: offer,
  });
}

export async function handleIncomingOffer(
  payload: SdpSignalPayload
): Promise<void> {
  const store = useSessionStore.getState();
  if (store.session?.roomId !== payload.roomId) return;
  if (payload.sdp.type !== "offer") return;

  store.setConnectionState("connecting");
  const pcManager = await createPeerConnection(payload.roomId, "receiver");
  const answer = await pcManager.acceptOfferAndCreateAnswer({
    type: "offer",
    sdp: payload.sdp.sdp,
  });

  const socket = getOrCreateSignalingSocket();
  socket.emit("webrtc:answer", {
    roomId: payload.roomId,
    sdp: answer,
  });
}

export async function handleIncomingAnswer(
  payload: SdpSignalPayload
): Promise<void> {
  if (!activePc || activeRoomId !== payload.roomId) return;
  if (payload.sdp.type !== "answer") return;

  await activePc.acceptAnswer({
    type: "answer",
    sdp: payload.sdp.sdp,
  });
}

export async function handleIncomingIceCandidate(
  payload: IceCandidateSignalPayload
): Promise<void> {
  if (!activePc || activeRoomId !== payload.roomId) return;
  await activePc.addRemoteIceCandidate(payload.candidate);
}

export function pauseActiveTransfer(): void {
  activeTransfer?.pause();
  toast.info("Transfer paused");
}

export function resumeActiveTransfer(): void {
  activeTransfer?.resume();
  toast.info("Transfer resumed");
}

export function cancelActiveTransfer(): void {
  activeTransfer?.cancel("Cancelled by user");
  toast.warning("Transfer cancelled");
}

export async function retryWebRTCConnection(): Promise<void> {
  const store = useSessionStore.getState();
  const roomId = store.session?.roomId;
  if (!roomId) return;

  if (activeRole === "sender" || store.role === "sender") {
    store.setConnectionState("reconnecting");
    if (activePc && activePc.pc.signalingState !== "closed") {
      activePc.restartIce();
      const offer = await activePc.createOffer({ iceRestart: true });
      getOrCreateSignalingSocket().emit("webrtc:offer", {
        roomId,
        sdp: offer,
      });
      toast.info("Restarting WebRTC ICE negotiation...");
    } else {
      await startSenderWebRTC(roomId);
    }
  } else {
    toast.info("Waiting for sender to initiate ICE restart...");
  }
}

export function getActiveDataChannel(): DataChannelController | null {
  return activeDc;
}

export function closeWebRTCConnection(clearStorage = true): void {
  activeTransfer = null;
  activeDc?.close();
  activeDc = null;
  activePc?.close();
  activePc = null;
  activeRoomId = null;
  activeRole = null;
  transferStartedForChannel = false;
  if (clearStorage) {
    preparedReceiverStorage = null;
  }
}
