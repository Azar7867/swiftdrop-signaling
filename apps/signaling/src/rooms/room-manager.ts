import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import {
  MAX_ROOM_PARTICIPANTS,
  ROOM_CODE_LENGTH,
  SHARE_CODE_ALPHABET,
  formatShareCode,
  isValidRoomId,
  isValidShareCode,
  normalizeShareCode,
  type DeviceInfo,
  type PeerRole,
  type RoomSessionInfo,
  type SelectedFileDescriptor,
  type SignalingErrorCode,
} from "@swiftdrop/shared";

interface PasswordHash {
  saltHex: string;
  hashHex: string;
}

export interface RoomRecord {
  session: RoomSessionInfo;
  passwordHash: PasswordHash | null;
  senderSocketId: string;
  senderDevice: DeviceInfo;
  receiverSocketId: string | null;
  receiverDevice: DeviceInfo | null;
  files: SelectedFileDescriptor[];
}

export interface RoomErrorResult {
  ok: false;
  code: SignalingErrorCode;
  message: string;
}

export type JoinRoomManagerResult =
  | {
      ok: true;
      room: RoomRecord;
    }
  | RoomErrorResult;

export interface ExpiredRoomNotice {
  roomId: string;
  socketIds: string[];
}

const ROOM_ID_ALPHABET =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

function secureRandomString(length: number, alphabet: string): string {
  const maxValid = Math.floor(256 / alphabet.length) * alphabet.length;
  let result = "";

  while (result.length < length) {
    const bytes = randomBytes(length * 2);
    for (const b of bytes) {
      if (b < maxValid) {
        result += alphabet[b % alphabet.length];
        if (result.length === length) break;
      }
    }
  }
  return result;
}

function hashPassword(password: string): PasswordHash {
  const saltHex = randomBytes(16).toString("hex");
  const hashHex = scryptSync(password, saltHex, 32).toString("hex");
  return { saltHex, hashHex };
}

function verifyPassword(password: string, stored: PasswordHash): boolean {
  const derived = scryptSync(password, stored.saltHex, 32);
  const expected = Buffer.from(stored.hashHex, "hex");
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

/**
 * Coordinates short-lived WebRTC signaling rooms in memory.
 * Stores metadata only — never file contents or binary chunks.
 */
export class RoomManager {
  private readonly rooms = new Map<string, RoomRecord>();
  private readonly codeIndex = new Map<string, string>();
  private readonly socketRooms = new Map<string, Set<string>>();

  constructor(
    private readonly publicAppUrl: string,
    private readonly roomTtlMs: number
  ) {}

  createRoom(params: {
    senderSocketId: string;
    senderDevice: DeviceInfo;
    files: SelectedFileDescriptor[];
    password?: string;
    now?: number;
  }): RoomRecord {
    const now = params.now ?? Date.now();
    const roomId = `sd_${secureRandomString(16, ROOM_ID_ALPHABET)}`;

    let shareCode = secureRandomString(ROOM_CODE_LENGTH, SHARE_CODE_ALPHABET);
    while (this.codeIndex.has(shareCode)) {
      shareCode = secureRandomString(ROOM_CODE_LENGTH, SHARE_CODE_ALPHABET);
    }

    const shareUrl = this.buildShareUrl(roomId, shareCode);
    const session: RoomSessionInfo = {
      roomId,
      shareCode,
      shareUrl,
      createdAt: now,
      expiresAt: now + this.roomTtlMs,
      hasPassword: Boolean(params.password),
      maxParticipants: MAX_ROOM_PARTICIPANTS,
    };

    const record: RoomRecord = {
      session,
      passwordHash: params.password ? hashPassword(params.password) : null,
      senderSocketId: params.senderSocketId,
      senderDevice: params.senderDevice,
      receiverSocketId: null,
      receiverDevice: null,
      files: params.files,
    };

    this.rooms.set(roomId, record);
    this.codeIndex.set(shareCode, roomId);
    this.trackSocketRoom(params.senderSocketId, roomId);
    return record;
  }

  joinRoom(params: {
    receiverSocketId: string;
    receiverDevice: DeviceInfo;
    shareCode: string;
    roomId?: string;
    password?: string;
    now?: number;
  }): JoinRoomManagerResult {
    const now = params.now ?? Date.now();
    const normalizedCode = normalizeShareCode(params.shareCode);

    if (!isValidShareCode(normalizedCode)) {
      return {
        ok: false,
        code: "ROOM_NOT_FOUND",
        message: "Invalid sharing code format.",
      };
    }

    const indexedRoomId = this.codeIndex.get(normalizedCode);
    if (!indexedRoomId) {
      return {
        ok: false,
        code: "ROOM_NOT_FOUND",
        message: "Transfer room was not found or has closed.",
      };
    }

    if (params.roomId) {
      if (!isValidRoomId(params.roomId) || params.roomId !== indexedRoomId) {
        return {
          ok: false,
          code: "ROOM_NOT_FOUND",
          message: "Room identifier does not match this sharing code.",
        };
      }
    }

    const room = this.rooms.get(indexedRoomId);
    if (!room) {
      this.codeIndex.delete(normalizedCode);
      return {
        ok: false,
        code: "ROOM_NOT_FOUND",
        message: "Transfer room no longer exists.",
      };
    }

    if (now >= room.session.expiresAt) {
      this.deleteRoom(room.session.roomId);
      return {
        ok: false,
        code: "ROOM_EXPIRED",
        message: "This transfer room has expired.",
      };
    }

    if (room.senderSocketId === params.receiverSocketId) {
      return {
        ok: false,
        code: "UNAUTHORIZED_PEER",
        message: "Sender cannot join their own room as a receiver.",
      };
    }

    if (
      room.receiverSocketId !== null &&
      room.receiverSocketId !== params.receiverSocketId
    ) {
      return {
        ok: false,
        code: "ROOM_FULL",
        message: "This transfer room already has 2 participants.",
      };
    }

    if (room.passwordHash) {
      if (!params.password || !verifyPassword(params.password, room.passwordHash)) {
        return {
          ok: false,
          code: "INVALID_PASSWORD",
          message: "Incorrect room password.",
        };
      }
    }

    room.receiverSocketId = params.receiverSocketId;
    room.receiverDevice = params.receiverDevice;
    this.trackSocketRoom(params.receiverSocketId, room.session.roomId);

    return { ok: true, room };
  }

  getPeerTarget(
    roomId: string,
    fromSocketId: string,
    now = Date.now()
  ): { ok: true; targetSocketId: string; role: PeerRole } | RoomErrorResult {
    const room = this.rooms.get(roomId);
    if (!room) {
      return {
        ok: false,
        code: "ROOM_NOT_FOUND",
        message: "Room not found.",
      };
    }

    if (now >= room.session.expiresAt) {
      this.deleteRoom(roomId);
      return {
        ok: false,
        code: "ROOM_EXPIRED",
        message: "Room has expired.",
      };
    }

    if (room.senderSocketId === fromSocketId) {
      if (!room.receiverSocketId) {
        return {
          ok: false,
          code: "ROOM_NOT_FOUND",
          message: "Receiver is not connected yet.",
        };
      }
      return { ok: true, targetSocketId: room.receiverSocketId, role: "sender" };
    }

    if (room.receiverSocketId === fromSocketId) {
      return { ok: true, targetSocketId: room.senderSocketId, role: "receiver" };
    }

    return {
      ok: false,
      code: "UNAUTHORIZED_PEER",
      message: "Socket is not a participant in this room.",
    };
  }

  leaveRoom(
    roomId: string,
    socketId: string
  ): { peerSocketId: string | null; role: PeerRole } | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;

    this.untrackSocketRoom(socketId, roomId);

    if (room.senderSocketId === socketId) {
      const receiverId = room.receiverSocketId;
      this.deleteRoom(roomId);
      return { peerSocketId: receiverId, role: "sender" };
    }

    if (room.receiverSocketId === socketId) {
      room.receiverSocketId = null;
      room.receiverDevice = null;
      return { peerSocketId: room.senderSocketId, role: "receiver" };
    }

    return null;
  }

  handleDisconnect(
    socketId: string
  ): Array<{ roomId: string; peerSocketId: string | null; role: PeerRole }> {
    const roomIds = Array.from(this.socketRooms.get(socketId) ?? []);
    const notifications: Array<{
      roomId: string;
      peerSocketId: string | null;
      role: PeerRole;
    }> = [];

    for (const roomId of roomIds) {
      const res = this.leaveRoom(roomId, socketId);
      if (res) {
        notifications.push({ roomId, ...res });
      }
    }

    this.socketRooms.delete(socketId);
    return notifications;
  }

  purgeExpired(now = Date.now()): ExpiredRoomNotice[] {
    const expired: ExpiredRoomNotice[] = [];
    for (const [roomId, room] of this.rooms.entries()) {
      if (now >= room.session.expiresAt) {
        const socketIds = [room.senderSocketId];
        if (room.receiverSocketId) socketIds.push(room.receiverSocketId);
        this.deleteRoom(roomId);
        expired.push({ roomId, socketIds });
      }
    }
    return expired;
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  private deleteRoom(roomId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    this.rooms.delete(roomId);
    this.codeIndex.delete(room.session.shareCode);
    this.untrackSocketRoom(room.senderSocketId, roomId);
    if (room.receiverSocketId) {
      this.untrackSocketRoom(room.receiverSocketId, roomId);
    }
  }

  private trackSocketRoom(socketId: string, roomId: string): void {
    let set = this.socketRooms.get(socketId);
    if (!set) {
      set = new Set();
      this.socketRooms.set(socketId, set);
    }
    set.add(roomId);
  }

  private untrackSocketRoom(socketId: string, roomId: string): void {
    const set = this.socketRooms.get(socketId);
    if (!set) return;
    set.delete(roomId);
    if (set.size === 0) {
      this.socketRooms.delete(socketId);
    }
  }

  private buildShareUrl(roomId: string, shareCode: string): string {
    const url = new URL("/receive", this.publicAppUrl);
    url.searchParams.set("room", roomId);
    url.searchParams.set("code", formatShareCode(shareCode));
    return url.toString();
  }
}
