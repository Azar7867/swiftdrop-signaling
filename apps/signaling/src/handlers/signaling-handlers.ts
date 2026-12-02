import type { Server, Socket } from "socket.io";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@swiftdrop/shared";
import type { RoomManager } from "../rooms/room-manager.js";
import type { RateLimiter } from "../middleware/rate-limiter.js";
import type { SignalingConfig } from "../config/env.js";
import { buildIceServers } from "../services/ice-servers.js";
import {
  validateCreateRoomPayload,
  validateIceCandidatePayload,
  validateJoinRoomPayload,
  validateSdpPayload,
} from "../services/validation.js";

export type SignalingServer = Server<ClientToServerEvents, ServerToClientEvents>;
export type SignalingSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

export interface SignalingLimiters {
  createRoom: RateLimiter;
  joinRoom: RateLimiter;
  signalRelay: RateLimiter;
}

function getClientKey(socket: SignalingSocket): string {
  const forwarded = socket.handshake.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim().length > 0) {
    return forwarded.split(",")[0]?.trim() || socket.id;
  }
  return socket.handshake.address || socket.id;
}

export function registerSignalingHandlers(
  io: SignalingServer,
  socket: SignalingSocket,
  roomManager: RoomManager,
  limiters: SignalingLimiters,
  config: SignalingConfig
): void {
  const clientKey = getClientKey(socket);

  socket.on("ice:get-config", (callback) => {
    if (typeof callback !== "function") return;
    const { iceServers, hasTurn } = buildIceServers({
      stunUrls: config.stunUrls,
      turnUrls: config.turnUrls,
      turnAuthSecret: config.turnAuthSecret,
      turnCredentialTtlSeconds: config.turnCredentialTtlSeconds,
    });
    callback({ ok: true, iceServers, hasTurn });
  });

  socket.on("room:create", (rawPayload, callback) => {
    if (typeof callback !== "function") return;

    if (!limiters.createRoom.consume(clientKey)) {
      callback({
        ok: false,
        code: "RATE_LIMITED",
        message: "Too many rooms created recently. Please wait and try again.",
      });
      return;
    }

    const payload = validateCreateRoomPayload(rawPayload);
    if (!payload) {
      callback({
        ok: false,
        code: "INVALID_PAYLOAD",
        message: "Invalid room creation metadata.",
      });
      return;
    }

    const room = roomManager.createRoom({
      senderSocketId: socket.id,
      senderDevice: payload.device,
      files: payload.files,
      password: payload.password,
    });

    void socket.join(room.session.roomId);
    callback({
      ok: true,
      session: room.session,
    });
  });

  socket.on("room:join", (rawPayload, callback) => {
    if (typeof callback !== "function") return;

    if (!limiters.joinRoom.consume(clientKey)) {
      callback({
        ok: false,
        code: "RATE_LIMITED",
        message: "Too many join attempts. Please wait before trying again.",
      });
      return;
    }

    const payload = validateJoinRoomPayload(rawPayload);
    if (!payload) {
      callback({
        ok: false,
        code: "INVALID_PAYLOAD",
        message: "Invalid join request payload.",
      });
      return;
    }

    const result = roomManager.joinRoom({
      receiverSocketId: socket.id,
      receiverDevice: payload.device,
      shareCode: payload.shareCode,
      roomId: payload.roomId,
      password: payload.password,
    });

    if (!result.ok) {
      callback(result);
      return;
    }

    const { room } = result;
    void socket.join(room.session.roomId);

    io.to(room.senderSocketId).emit("peer:joined", {
      roomId: room.session.roomId,
      peerDevice: payload.device,
    });

    callback({
      ok: true,
      session: room.session,
      senderDevice: room.senderDevice,
      files: room.files,
    });
  });

  socket.on("room:leave", (payload) => {
    if (!payload || typeof payload.roomId !== "string") return;
    const left = roomManager.leaveRoom(payload.roomId, socket.id);
    void socket.leave(payload.roomId);
    if (left?.peerSocketId) {
      io.to(left.peerSocketId).emit("peer:left", {
        roomId: payload.roomId,
        role: left.role,
        reason: "left",
      });
    }
  });

  socket.on("transfer:accept", (payload) => {
    if (!payload || typeof payload.roomId !== "string") return;
    const target = roomManager.getPeerTarget(payload.roomId, socket.id);
    if (!target.ok || target.role !== "receiver") return;
    io.to(target.targetSocketId).emit("transfer:decision", {
      roomId: payload.roomId,
      accepted: true,
    });
  });

  socket.on("transfer:reject", (payload) => {
    if (!payload || typeof payload.roomId !== "string") return;
    const target = roomManager.getPeerTarget(payload.roomId, socket.id);
    if (!target.ok || target.role !== "receiver") return;
    io.to(target.targetSocketId).emit("transfer:decision", {
      roomId: payload.roomId,
      accepted: false,
    });
  });

  socket.on("webrtc:offer", (rawPayload) => {
    if (!limiters.signalRelay.consume(socket.id)) return;
    const payload = validateSdpPayload(rawPayload, "offer");
    if (!payload) return;
    const target = roomManager.getPeerTarget(payload.roomId, socket.id);
    if (!target.ok) return;
    io.to(target.targetSocketId).emit("webrtc:offer", payload);
  });

  socket.on("webrtc:answer", (rawPayload) => {
    if (!limiters.signalRelay.consume(socket.id)) return;
    const payload = validateSdpPayload(rawPayload, "answer");
    if (!payload) return;
    const target = roomManager.getPeerTarget(payload.roomId, socket.id);
    if (!target.ok) return;
    io.to(target.targetSocketId).emit("webrtc:answer", payload);
  });

  socket.on("webrtc:ice-candidate", (rawPayload) => {
    if (!limiters.signalRelay.consume(socket.id)) return;
    const payload = validateIceCandidatePayload(rawPayload);
    if (!payload) return;
    const target = roomManager.getPeerTarget(payload.roomId, socket.id);
    if (!target.ok) return;
    io.to(target.targetSocketId).emit("webrtc:ice-candidate", payload);
  });

  socket.on("disconnect", () => {
    const notifications = roomManager.handleDisconnect(socket.id);
    for (const item of notifications) {
      if (item.peerSocketId) {
        io.to(item.peerSocketId).emit("peer:left", {
          roomId: item.roomId,
          role: item.role,
          reason: "disconnected",
        });
      }
    }
  });
}
