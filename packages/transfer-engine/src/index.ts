import type {
  ConnectionPath,
  ConnectionStatus,
  SelectedFileDescriptor,
  TransferProgressSnapshot,
} from "@swiftdrop/shared";

export interface TransferEngineConfig {
  chunkSizeBytes: number;
  maxBufferedAmountBytes: number;
  bufferedAmountLowThresholdBytes: number;
  iceServers: RTCIceServer[];
  iceTransportPolicy: RTCIceTransportPolicy;
}

export interface TransferEngineEvents {
  onConnectionStateChange?: (status: ConnectionStatus, path: ConnectionPath) => void;
  onProgress?: (snapshot: TransferProgressSnapshot) => void;
  onFileComplete?: (file: SelectedFileDescriptor, sha256: string) => void;
  onError?: (error: Error) => void;
}

export {
  DEFAULT_STUN_URLS,
  parseFallbackStunServers,
  resolveIceServers,
} from "./ice-config";

export {
  PeerConnectionManager,
  inspectConnectionStats,
  type PeerConnectionCallbacks,
  type PeerStatsSummary,
} from "./peer-connection";

export {
  DataChannelController,
  type DataChannelControlMessage,
  type DataChannelControllerCallbacks,
} from "./data-channel";

export { IncrementalSha256, computeSha256Hex } from "./integrity";

export {
  CHUNK_FRAME_MAGIC,
  CHUNK_HEADER_BYTES,
  encodeChunkFrame,
  decodeChunkFrame,
  type DecodedChunkFrame,
  type TransferControlMessage,
} from "./chunk-manager";

export {
  FileSender,
  type SendableFileItem,
  type FileSenderEvents,
} from "./file-sender";

export {
  FileReceiver,
  BlobDownloadStorageAdapter,
  type ReceiverFileWriter,
  type ReceiverStorageAdapter,
  type FileReceiverEvents,
} from "./file-receiver";

export {
  TransferSessionController,
  type TransferManagerCallbacks,
} from "./transfer-manager";

export const TRANSFER_ENGINE_VERSION = "0.4.0-phase4";
