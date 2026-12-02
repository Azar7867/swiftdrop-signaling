import QRCode from "qrcode";
import {
  ROOM_CODE_LENGTH,
  ROOM_DEFAULT_TTL_MS,
  SHARE_CODE_ALPHABET,
  formatShareCode,
} from "@swiftdrop/shared";

/**
 * Generates a cryptographically random string from the given alphabet using rejection sampling.
 */
function secureRandomString(length: number, alphabet: string): string {
  const bytes = new Uint8Array(length * 2);
  const maxValid = Math.floor(256 / alphabet.length) * alphabet.length;
  let result = "";

  while (result.length < length) {
    crypto.getRandomValues(bytes);
    for (const b of bytes) {
      if (b < maxValid) {
        result += alphabet[b % alphabet.length];
        if (result.length === length) break;
      }
    }
  }
  return result;
}

export function generateSecureShareCode(): string {
  return secureRandomString(ROOM_CODE_LENGTH, SHARE_CODE_ALPHABET);
}

export function generateSecureRoomId(): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  return `sd_${secureRandomString(16, alphabet)}`;
}

export function buildShareUrl(origin: string, roomId: string, shareCode: string): string {
  const url = new URL("/receive", origin);
  url.searchParams.set("room", roomId);
  url.searchParams.set("code", formatShareCode(shareCode));
  return url.toString();
}

export function createDraftRoomMetadata(origin: string, hasPassword: boolean) {
  const roomId = generateSecureRoomId();
  const shareCode = generateSecureShareCode();
  const now = Date.now();
  return {
    roomId,
    shareCode,
    shareUrl: buildShareUrl(origin, roomId, shareCode),
    createdAt: now,
    expiresAt: now + ROOM_DEFAULT_TTL_MS,
    hasPassword,
    maxParticipants: 2,
  };
}

export async function renderQrCodeDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    width: 240,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#0f172a",
      light: "#f8fafc",
    },
  });
}
