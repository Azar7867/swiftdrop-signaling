import { ROOM_CODE_LENGTH, SHARE_CODE_ALPHABET } from "../constants/transfer";

const SHARE_CODE_SET = new Set(SHARE_CODE_ALPHABET.split(""));

/**
 * Normalizes user-entered sharing codes (strips dashes/spaces, uppercases).
 */
export function normalizeShareCode(raw: string): string {
  return raw.replace(/[\s-]+/g, "").toUpperCase();
}

/**
 * Formats an 8-character share code as XXXX-XXXX for readability.
 */
export function formatShareCode(code: string): string {
  const clean = normalizeShareCode(code);
  if (clean.length <= 4) return clean;
  return `${clean.slice(0, 4)}-${clean.slice(4, ROOM_CODE_LENGTH)}`;
}

/**
 * Validates whether a share code matches SwiftDrop's unambiguous alphabet and length.
 */
export function isValidShareCode(raw: string): boolean {
  const clean = normalizeShareCode(raw);
  if (clean.length !== ROOM_CODE_LENGTH) return false;
  for (const ch of clean) {
    if (!SHARE_CODE_SET.has(ch)) return false;
  }
  return true;
}

/**
 * Validates a room ID (alphanumeric/UUID-safe URL slug).
 */
export function isValidRoomId(roomId: string): boolean {
  return /^[a-zA-Z0-9_-]{8,64}$/.test(roomId);
}

/**
 * Sanitizes a relative file path to guard against directory traversal.
 */
export function sanitizeRelativePath(relativePath: string, fallbackName: string): string {
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  const segments = normalized
    .split("/")
    .filter((seg) => seg.length > 0 && seg !== "." && seg !== "..");
  if (segments.length === 0) {
    return fallbackName.replace(/[/\\]/g, "_") || "untitled";
  }
  return segments.join("/");
}
