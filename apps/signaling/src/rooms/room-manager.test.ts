import { describe, expect, it } from "vitest";
import type { DeviceInfo, SelectedFileDescriptor } from "@swiftdrop/shared";
import { RoomManager } from "./room-manager";

const SENDER_DEVICE: DeviceInfo = {
  label: "Windows · Chrome",
  platform: "Windows",
  browser: "Chrome",
  isMobile: false,
};

const RECEIVER_DEVICE: DeviceInfo = {
  label: "Android · Chrome",
  platform: "Android",
  browser: "Chrome",
  isMobile: true,
};

const SAMPLE_FILES: SelectedFileDescriptor[] = [
  {
    id: "f1",
    name: "archive.tar.gz",
    relativePath: "archive.tar.gz",
    size: 1024 * 1024 * 500,
    type: "application/gzip",
    lastModified: 1700000000000,
  },
];

describe("RoomManager", () => {
  it("creates a room and lets one receiver join with valid share code", () => {
    const manager = new RoomManager("http://localhost:3000", 60_000);
    const room = manager.createRoom({
      senderSocketId: "sock-sender",
      senderDevice: SENDER_DEVICE,
      files: SAMPLE_FILES,
      now: 1000,
    });

    expect(room.session.roomId).toMatch(/^sd_/);
    expect(room.session.shareCode).toHaveLength(8);
    expect(manager.getRoomCount()).toBe(1);

    const joinRes = manager.joinRoom({
      receiverSocketId: "sock-receiver",
      receiverDevice: RECEIVER_DEVICE,
      shareCode: room.session.shareCode,
      now: 2000,
    });

    expect(joinRes.ok).toBe(true);
    if (joinRes.ok) {
      expect(joinRes.room.senderDevice.label).toBe("Windows · Chrome");
      expect(joinRes.room.files).toHaveLength(1);
    }
  });

  it("enforces password protection and rejects wrong passwords", () => {
    const manager = new RoomManager("http://localhost:3000", 60_000);
    const room = manager.createRoom({
      senderSocketId: "sock-sender",
      senderDevice: SENDER_DEVICE,
      files: SAMPLE_FILES,
      password: "secret-pass",
      now: 1000,
    });

    const wrong = manager.joinRoom({
      receiverSocketId: "sock-r1",
      receiverDevice: RECEIVER_DEVICE,
      shareCode: room.session.shareCode,
      password: "wrong",
      now: 2000,
    });
    expect(wrong).toEqual({
      ok: false,
      code: "INVALID_PASSWORD",
      message: "Incorrect room password.",
    });

    const valid = manager.joinRoom({
      receiverSocketId: "sock-r1",
      receiverDevice: RECEIVER_DEVICE,
      shareCode: room.session.shareCode,
      password: "secret-pass",
      now: 2000,
    });
    expect(valid.ok).toBe(true);
  });

  it("enforces max 2 participants per room", () => {
    const manager = new RoomManager("http://localhost:3000", 60_000);
    const room = manager.createRoom({
      senderSocketId: "sock-sender",
      senderDevice: SENDER_DEVICE,
      files: SAMPLE_FILES,
      now: 1000,
    });

    const first = manager.joinRoom({
      receiverSocketId: "sock-r1",
      receiverDevice: RECEIVER_DEVICE,
      shareCode: room.session.shareCode,
      now: 1500,
    });
    expect(first.ok).toBe(true);

    const second = manager.joinRoom({
      receiverSocketId: "sock-r2",
      receiverDevice: RECEIVER_DEVICE,
      shareCode: room.session.shareCode,
      now: 2000,
    });
    expect(second).toEqual({
      ok: false,
      code: "ROOM_FULL",
      message: "This transfer room already has 2 participants.",
    });
  });

  it("expires rooms after TTL", () => {
    const manager = new RoomManager("http://localhost:3000", 5_000);
    const room = manager.createRoom({
      senderSocketId: "sock-sender",
      senderDevice: SENDER_DEVICE,
      files: SAMPLE_FILES,
      now: 1000,
    });

    const expiredJoin = manager.joinRoom({
      receiverSocketId: "sock-r1",
      receiverDevice: RECEIVER_DEVICE,
      shareCode: room.session.shareCode,
      now: 7000,
    });
    expect(expiredJoin).toEqual({
      ok: false,
      code: "ROOM_EXPIRED",
      message: "This transfer room has expired.",
    });
    expect(manager.getRoomCount()).toBe(0);
  });
});
