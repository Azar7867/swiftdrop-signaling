export const DEFAULT_CHUNK_SIZE_BYTES = 64 * 1024; // 64 KB
export const MIN_CHUNK_SIZE_BYTES = 16 * 1024; // 16 KB
export const MAX_CHUNK_SIZE_BYTES = 256 * 1024; // 256 KB
export const CHUNK_SIZE_OPTIONS = [
  { label: "64 KB (Balanced / Mobile safe)", value: 64 * 1024 },
  { label: "128 KB (High-speed LAN)", value: 128 * 1024 },
  { label: "256 KB (Desktop throughput)", value: 256 * 1024 },
] as const;

export const MAX_BUFFERED_AMOUNT_BYTES = 8 * 1024 * 1024; // 8 MB backpressure ceiling
export const BUFFERED_AMOUNT_LOW_THRESHOLD_BYTES = 1 * 1024 * 1024; // 1 MB resume threshold

export const ROOM_CODE_LENGTH = 8;
export const ROOM_DEFAULT_TTL_MS = 30 * 60 * 1000; // 30 minutes
export const MAX_ROOM_PARTICIPANTS = 2;

export const SHARE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const APP_NAME = "SwiftDrop";
export const APP_TAGLINE = "Transfer anything. Anywhere. Instantly.";
