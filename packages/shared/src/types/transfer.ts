export type PeerRole = "sender" | "receiver";

export type ConnectionPath = "direct" | "relay" | "unknown";

export type IceTransportPolicyMode = "all" | "relay";

export type ConnectionStatus =
  | "idle"
  | "awaiting-signaling"
  | "waiting-for-peer"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "failed";

export type TransferStatus =
  | "queued"
  | "awaiting-acceptance"
  | "transferring"
  | "paused"
  | "verifying"
  | "completed"
  | "cancelled"
  | "failed";

export interface SelectedFileDescriptor {
  id: string;
  name: string;
  relativePath: string;
  size: number;
  type: string;
  lastModified: number;
  /** Optional SHA-256 hex digest computed on demand */
  sha256?: string;
}

export interface DeviceInfo {
  label: string;
  platform: string;
  browser: string;
  isMobile: boolean;
}

export interface RoomSessionInfo {
  roomId: string;
  shareCode: string;
  shareUrl: string;
  createdAt: number;
  expiresAt: number;
  hasPassword: boolean;
  maxParticipants: number;
}

export interface TransferProgressSnapshot {
  fileId: string;
  fileName: string;
  totalBytes: number;
  transferredBytes: number;
  remainingBytes: number;
  percentage: number;
  speedBytesPerSec: number;
  etaSeconds: number | null;
  status: TransferStatus;
  connectionPath: ConnectionPath;
  integrityVerified?: boolean;
}

export interface TransferHistoryEntry {
  id: string;
  roomId: string;
  direction: PeerRole;
  fileName: string;
  fileSize: number;
  mimeType: string;
  durationMs: number;
  status: Extract<TransferStatus, "completed" | "cancelled" | "failed">;
  connectionPath: ConnectionPath;
  timestamp: number;
}

export interface BrowserCapabilities {
  webRTC: boolean;
  dataChannel: boolean;
  fileSystemAccess: boolean;
  directoryUpload: boolean;
  webCryptoSha256: boolean;
  cameraQrScan: boolean;
}

export interface UserSettings {
  deviceName: string;
  chunkSizeBytes: number;
  iceTransportPolicy: IceTransportPolicyMode;
  preferFileSystemAccess: boolean;
}
