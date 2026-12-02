"use client";

import * as React from "react";
import { toast } from "sonner";
import type { DeviceInfo, SelectedFileDescriptor } from "@swiftdrop/shared";
import {
  emitCreateRoom,
  emitJoinRoom,
  ensureSignalingConnected,
  getOrCreateSignalingSocket,
} from "@/lib/signaling-client";
import {
  closeWebRTCConnection,
  handleIncomingAnswer,
  handleIncomingIceCandidate,
  handleIncomingOffer,
  retryWebRTCConnection,
  setPreparedReceiverStorage,
  startSenderWebRTC,
} from "@/lib/webrtc-manager";
import { prepareReceiverStorage } from "@/lib/browser-storage";
import { usePreferencesStore } from "@/stores/preferences-store";
import { useSessionStore } from "@/stores/session-store";

let listenersBound = false;

function bindGlobalSignalingListeners() {
  if (listenersBound) return;
  const socket = getOrCreateSignalingSocket();
  listenersBound = true;

  socket.on("connect", () => {
    useSessionStore.getState().setSignalingStatus(true, null);
  });

  socket.on("disconnect", (reason) => {
    const store = useSessionStore.getState();
    store.setSignalingStatus(false, null);
    if (store.session && reason !== "io client disconnect") {
      store.setConnectionState("disconnected");
      toast.warning("Disconnected from signaling server");
    }
  });

  socket.on("connect_error", (err) => {
    useSessionStore
      .getState()
      .setSignalingStatus(false, err.message || "Signaling connection error");
  });

  socket.on("peer:joined", ({ roomId, peerDevice }) => {
    const store = useSessionStore.getState();
    if (store.session?.roomId !== roomId) return;
    store.setPeerDevice(peerDevice);
    store.setConnectionState("connecting");
    toast.success(`Device connected: ${peerDevice.label}`);
  });

  socket.on("transfer:decision", ({ roomId, accepted }) => {
    const store = useSessionStore.getState();
    if (store.session?.roomId !== roomId) return;
    store.setTransferDecision(accepted ? "accepted" : "rejected");
    if (accepted) {
      toast.success("Receiver accepted — establishing WebRTC DataChannel...");
      void startSenderWebRTC(roomId).catch((err) => {
        store.setConnectionState("failed");
        toast.error(
          err instanceof Error
            ? err.message
            : "Failed to start WebRTC connection"
        );
      });
    } else {
      closeWebRTCConnection();
      toast.warning("Receiver declined the transfer");
    }
  });

  socket.on("webrtc:offer", (payload) => {
    void handleIncomingOffer(payload).catch((err) => {
      useSessionStore.getState().setConnectionState("failed");
      toast.error(
        err instanceof Error ? err.message : "Failed to handle WebRTC offer"
      );
    });
  });

  socket.on("webrtc:answer", (payload) => {
    void handleIncomingAnswer(payload).catch((err) => {
      useSessionStore.getState().setConnectionState("failed");
      toast.error(
        err instanceof Error ? err.message : "Failed to handle WebRTC answer"
      );
    });
  });

  socket.on("webrtc:ice-candidate", (payload) => {
    void handleIncomingIceCandidate(payload).catch(() => {
      // Ignore stale ICE candidates from closed sessions
    });
  });

  socket.on("peer:left", ({ roomId, reason }) => {
    const store = useSessionStore.getState();
    if (store.session?.roomId !== roomId) return;
    closeWebRTCConnection();
    store.setPeerDevice(null);
    store.setDataChannelState(false, false);
    store.setIceStats(null);
    store.setTransferDecision("pending");
    if (reason === "expired") {
      store.resetSession();
      toast.error("Transfer room expired");
    } else {
      store.setConnectionState(
        store.role === "sender" ? "waiting-for-peer" : "disconnected"
      );
      toast.warning("Peer disconnected from the session");
    }
  });
}

export function useSignalingSession() {
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    bindGlobalSignalingListeners();
  }, []);

  const createRoomSession = React.useCallback(
    async (params: {
      files: SelectedFileDescriptor[];
      device: DeviceInfo;
      password?: string;
    }) => {
      bindGlobalSignalingListeners();
      const socket = getOrCreateSignalingSocket();
      const store = useSessionStore.getState();

      setBusy(true);
      store.setSignalingStatus(socket.connected, null);
      store.setConnectionState("awaiting-signaling");

      try {
        await ensureSignalingConnected(socket);
        store.setSignalingStatus(true, null);

        const ack = await emitCreateRoom(socket, {
          files: params.files,
          device: params.device,
          password: params.password?.trim() || undefined,
        });

        if (!ack.ok) {
          store.setSignalingStatus(true, ack.message);
          store.setConnectionState("failed");
          toast.error(ack.message);
          return false;
        }

        store.setSenderSession(ack.session);
        toast.success("Sharing session live — waiting for receiver");
        return true;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Could not reach signaling server";
        store.setSignalingStatus(false, message);
        store.setConnectionState("failed");
        toast.error(message);
        return false;
      } finally {
        setBusy(false);
      }
    },
    []
  );

  const joinRoomSession = React.useCallback(
    async (params: {
      shareCode: string;
      roomId?: string;
      password?: string;
      device: DeviceInfo;
    }) => {
      bindGlobalSignalingListeners();
      const socket = getOrCreateSignalingSocket();
      const store = useSessionStore.getState();

      setBusy(true);
      store.setSignalingStatus(socket.connected, null);
      store.setConnectionState("awaiting-signaling");

      try {
        await ensureSignalingConnected(socket);
        store.setSignalingStatus(true, null);

        const ack = await emitJoinRoom(socket, {
          shareCode: params.shareCode,
          roomId: params.roomId?.trim() || undefined,
          password: params.password || undefined,
          device: params.device,
        });

        if (!ack.ok) {
          store.setSignalingStatus(true, ack.message);
          store.setConnectionState("failed");
          toast.error(ack.message);
          return false;
        }

        store.setIncomingOffer({
          session: ack.session,
          senderDevice: ack.senderDevice,
          files: ack.files,
        });
        toast.success(`Connected to ${ack.senderDevice.label}`);
        return true;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Could not reach signaling server";
        store.setSignalingStatus(false, message);
        store.setConnectionState("failed");
        toast.error(message);
        return false;
      } finally {
        setBusy(false);
      }
    },
    []
  );

  const acceptIncomingTransfer = React.useCallback(async () => {
    const store = useSessionStore.getState();
    if (!store.session) return;

    const preferFs =
      usePreferencesStore.getState().settings.preferFileSystemAccess;
    const { adapter, mode } = await prepareReceiverStorage(
      store.offeredFiles,
      preferFs
    );
    setPreparedReceiverStorage(adapter);

    const socket = getOrCreateSignalingSocket();
    socket.emit("transfer:accept", { roomId: store.session.roomId });
    store.setTransferDecision("accepted");
    store.setConnectionState("connecting");
    toast.info(
      mode === "file-system-access"
        ? "Destination selected — streaming directly to disk via WebRTC..."
        : "Transfer accepted — receiving via browser download fallback..."
    );
  }, []);

  const rejectIncomingTransfer = React.useCallback(() => {
    const store = useSessionStore.getState();
    if (!store.session) return;
    const socket = getOrCreateSignalingSocket();
    socket.emit("transfer:reject", { roomId: store.session.roomId });
    socket.emit("room:leave", { roomId: store.session.roomId });
    closeWebRTCConnection();
    store.setTransferDecision("rejected");
    store.resetSession();
    toast.info("Transfer declined and room left");
  }, []);

  const leaveCurrentRoom = React.useCallback(() => {
    const store = useSessionStore.getState();
    const socket = getOrCreateSignalingSocket();
    if (store.session && socket.connected) {
      socket.emit("room:leave", { roomId: store.session.roomId });
    }
    closeWebRTCConnection();
    store.resetSession();
  }, []);

  const retryConnection = React.useCallback(() => {
    void retryWebRTCConnection().catch((err) => {
      toast.error(
        err instanceof Error ? err.message : "Failed to restart connection"
      );
    });
  }, []);

  return {
    busy,
    createRoomSession,
    joinRoomSession,
    acceptIncomingTransfer,
    rejectIncomingTransfer,
    leaveCurrentRoom,
    retryConnection,
  };
}
