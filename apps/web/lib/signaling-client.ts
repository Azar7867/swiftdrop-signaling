"use client";

import { io, type Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  CreateRoomAck,
  CreateRoomPayload,
  IceConfigAck,
  JoinRoomAck,
  JoinRoomPayload,
  ServerToClientEvents,
} from "@swiftdrop/shared";

export type TypedSignalingSocket = Socket<
  ServerToClientEvents,
  ClientToServerEvents
>;

export function getSignalingUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SIGNALING_URL?.trim() || "http://localhost:4000"
  );
}

let sharedSocket: TypedSignalingSocket | null = null;

export function getOrCreateSignalingSocket(): TypedSignalingSocket {
  if (sharedSocket) return sharedSocket;

  sharedSocket = io(getSignalingUrl(), {
    autoConnect: false,
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: 5,
    timeout: 8000,
  });

  return sharedSocket;
}

export function ensureSignalingConnected(
  socket: TypedSignalingSocket,
  timeoutMs = 6000
): Promise<void> {
  if (socket.connected) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(
        new Error(
          `Timed out connecting to signaling server at ${getSignalingUrl()}`
        )
      );
    }, timeoutMs);

    const onConnect = () => {
      cleanup();
      resolve();
    };

    const onError = (err: Error) => {
      cleanup();
      reject(
        new Error(
          err.message ||
            `Unable to reach signaling server at ${getSignalingUrl()}`
        )
      );
    };

    const cleanup = () => {
      clearTimeout(timer);
      socket.off("connect", onConnect);
      socket.off("connect_error", onError);
    };

    socket.once("connect", onConnect);
    socket.once("connect_error", onError);
    socket.connect();
  });
}

export function emitCreateRoom(
  socket: TypedSignalingSocket,
  payload: CreateRoomPayload,
  timeoutMs = 6000
): Promise<CreateRoomAck> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("Signaling server did not respond to room creation."));
    }, timeoutMs);

    socket.emit("room:create", payload, (ack) => {
      clearTimeout(timer);
      resolve(ack);
    });
  });
}

export function emitJoinRoom(
  socket: TypedSignalingSocket,
  payload: JoinRoomPayload,
  timeoutMs = 6000
): Promise<JoinRoomAck> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("Signaling server did not respond to join request."));
    }, timeoutMs);

    socket.emit("room:join", payload, (ack) => {
      clearTimeout(timer);
      resolve(ack);
    });
  });
}

export function emitGetIceConfig(
  socket: TypedSignalingSocket,
  timeoutMs = 4000
): Promise<IceConfigAck> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("Timed out fetching ICE server configuration."));
    }, timeoutMs);

    socket.emit("ice:get-config", (ack) => {
      clearTimeout(timer);
      resolve(ack);
    });
  });
}
