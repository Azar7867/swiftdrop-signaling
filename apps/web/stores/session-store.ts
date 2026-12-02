"use client";

import { create } from "zustand";
import type {
  ConnectionPath,
  ConnectionStatus,
  DeviceInfo,
  PeerRole,
  RoomSessionInfo,
  SelectedFileDescriptor,
  TransferProgressSnapshot,
} from "@swiftdrop/shared";
import type { PeerStatsSummary } from "@swiftdrop/transfer-engine";
import type { PickedFileItem } from "@/lib/file-picker";

export interface QueuedFileEntry {
  descriptor: SelectedFileDescriptor;
  /** Live Browser File reference; never serialized or uploaded to a storage server. */
  file: File;
}

export type TransferDecisionState = "pending" | "accepted" | "rejected";

interface SessionState {
  role: PeerRole | null;
  files: QueuedFileEntry[];
  offeredFiles: SelectedFileDescriptor[];
  session: RoomSessionInfo | null;
  roomPassword: string;
  signalingConnected: boolean;
  signalingError: string | null;
  connectionStatus: ConnectionStatus;
  connectionPath: ConnectionPath;
  dataChannelOpen: boolean;
  peerHandshakeConfirmed: boolean;
  iceStats: PeerStatsSummary | null;
  hasTurnConfigured: boolean;
  peerDevice: DeviceInfo | null;
  transferDecision: TransferDecisionState;
  transfers: TransferProgressSnapshot[];

  addFiles: (picked: PickedFileItem[]) => number;
  removeFile: (id: string) => void;
  clearFiles: () => void;
  setRoomPassword: (password: string) => void;
  setSignalingStatus: (connected: boolean, error?: string | null) => void;
  setSenderSession: (session: RoomSessionInfo) => void;
  setIncomingOffer: (params: {
    session: RoomSessionInfo;
    senderDevice: DeviceInfo;
    files: SelectedFileDescriptor[];
  }) => void;
  setTransferDecision: (decision: TransferDecisionState) => void;
  setConnectionState: (status: ConnectionStatus, path?: ConnectionPath) => void;
  setDataChannelState: (open: boolean, handshakeConfirmed?: boolean) => void;
  setIceStats: (stats: PeerStatsSummary | null) => void;
  setHasTurnConfigured: (hasTurn: boolean) => void;
  setPeerDevice: (device: DeviceInfo | null) => void;
  upsertTransferProgress: (snapshot: TransferProgressSnapshot) => void;
  resetSession: () => void;
}

function buildFileId(file: File, relativePath: string): string {
  return `${relativePath}::${file.size}::${file.lastModified}`;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  role: null,
  files: [],
  offeredFiles: [],
  session: null,
  roomPassword: "",
  signalingConnected: false,
  signalingError: null,
  connectionStatus: "idle",
  connectionPath: "unknown",
  dataChannelOpen: false,
  peerHandshakeConfirmed: false,
  iceStats: null,
  hasTurnConfigured: false,
  peerDevice: null,
  transferDecision: "pending",
  transfers: [],

  addFiles: (picked) => {
    const existingIds = new Set(get().files.map((item) => item.descriptor.id));
    const additions: QueuedFileEntry[] = [];

    for (const { file, relativePath } of picked) {
      const id = buildFileId(file, relativePath);
      if (existingIds.has(id)) continue;
      existingIds.add(id);
      additions.push({
        file,
        descriptor: {
          id,
          name: file.name,
          relativePath,
          size: file.size,
          type: file.type || "application/octet-stream",
          lastModified: file.lastModified,
        },
      });
    }

    if (additions.length > 0) {
      set((state) => ({
        files: [...state.files, ...additions],
      }));
    }
    return additions.length;
  },

  removeFile: (id) =>
    set((state) => ({
      files: state.files.filter((item) => item.descriptor.id !== id),
    })),

  clearFiles: () =>
    set({
      role: null,
      files: [],
      offeredFiles: [],
      session: null,
      connectionStatus: "idle",
      connectionPath: "unknown",
      dataChannelOpen: false,
      peerHandshakeConfirmed: false,
      iceStats: null,
      peerDevice: null,
      transferDecision: "pending",
      signalingError: null,
      transfers: [],
    }),

  setRoomPassword: (roomPassword) => set({ roomPassword }),

  setSignalingStatus: (signalingConnected, signalingError = null) =>
    set({ signalingConnected, signalingError }),

  setSenderSession: (session) =>
    set({
      role: "sender",
      session,
      peerDevice: null,
      transferDecision: "pending",
      signalingError: null,
      dataChannelOpen: false,
      peerHandshakeConfirmed: false,
      iceStats: null,
      connectionStatus: "waiting-for-peer",
      connectionPath: "unknown",
    }),

  setIncomingOffer: ({ session, senderDevice, files }) =>
    set({
      role: "receiver",
      session,
      peerDevice: senderDevice,
      offeredFiles: files,
      transferDecision: "pending",
      signalingError: null,
      dataChannelOpen: false,
      peerHandshakeConfirmed: false,
      iceStats: null,
      connectionStatus: "waiting-for-peer",
      connectionPath: "unknown",
    }),

  setTransferDecision: (transferDecision) => set({ transferDecision }),

  setConnectionState: (connectionStatus, path) =>
    set((state) => ({
      connectionStatus,
      connectionPath: path ?? state.connectionPath,
    })),

  setDataChannelState: (dataChannelOpen, handshakeConfirmed) =>
    set((state) => ({
      dataChannelOpen,
      peerHandshakeConfirmed:
        handshakeConfirmed !== undefined
          ? handshakeConfirmed
          : state.peerHandshakeConfirmed,
    })),

  setIceStats: (iceStats) =>
    set((state) => ({
      iceStats,
      connectionPath: iceStats ? iceStats.path : state.connectionPath,
    })),

  setHasTurnConfigured: (hasTurnConfigured) => set({ hasTurnConfigured }),

  setPeerDevice: (peerDevice) => set({ peerDevice }),

  upsertTransferProgress: (snapshot) =>
    set((state) => {
      const idx = state.transfers.findIndex((t) => t.fileId === snapshot.fileId);
      if (idx === -1) {
        return { transfers: [snapshot, ...state.transfers] };
      }
      const next = [...state.transfers];
      next[idx] = snapshot;
      return { transfers: next };
    }),

  resetSession: () =>
    set({
      role: null,
      offeredFiles: [],
      session: null,
      roomPassword: "",
      signalingError: null,
      connectionStatus: "idle",
      connectionPath: "unknown",
      dataChannelOpen: false,
      peerHandshakeConfirmed: false,
      iceStats: null,
      peerDevice: null,
      transferDecision: "pending",
      transfers: [],
    }),
}));
