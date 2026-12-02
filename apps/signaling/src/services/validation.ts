import {
  sanitizeRelativePath,
  type CreateRoomPayload,
  type DeviceInfo,
  type IceCandidateSignalPayload,
  type JoinRoomPayload,
  type SdpSignalPayload,
  type SelectedFileDescriptor,
} from "@swiftdrop/shared";

const MAX_FILES_PER_ROOM = 10_000;
const MAX_SDP_LENGTH = 32 * 1024;
const MAX_CANDIDATE_LENGTH = 4 * 1024;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateDeviceInfo(raw: unknown): DeviceInfo | null {
  if (!isRecord(raw)) return null;
  const label = typeof raw.label === "string" ? raw.label.trim().slice(0, 80) : "";
  const platform =
    typeof raw.platform === "string" ? raw.platform.trim().slice(0, 40) : "";
  const browser =
    typeof raw.browser === "string" ? raw.browser.trim().slice(0, 40) : "";
  const isMobile = typeof raw.isMobile === "boolean" ? raw.isMobile : false;

  if (!label || !platform || !browser) return null;
  return { label, platform, browser, isMobile };
}

export function validateFileDescriptors(
  raw: unknown
): SelectedFileDescriptor[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_FILES_PER_ROOM) {
    return null;
  }

  const out: SelectedFileDescriptor[] = [];
  for (const item of raw) {
    if (!isRecord(item)) return null;
    const id = typeof item.id === "string" ? item.id.trim().slice(0, 300) : "";
    const name = typeof item.name === "string" ? item.name.trim().slice(0, 255) : "";
    const rawRelPath =
      typeof item.relativePath === "string" ? item.relativePath.slice(0, 512) : name;
    const size = typeof item.size === "number" ? item.size : -1;
    const type =
      typeof item.type === "string"
        ? item.type.trim().slice(0, 128)
        : "application/octet-stream";
    const lastModified =
      typeof item.lastModified === "number" && Number.isFinite(item.lastModified)
        ? item.lastModified
        : 0;

    if (!id || !name || !Number.isFinite(size) || size < 0) {
      return null;
    }

    out.push({
      id,
      name,
      relativePath: sanitizeRelativePath(rawRelPath, name),
      size,
      type: type || "application/octet-stream",
      lastModified,
    });
  }
  return out;
}

export function validateCreateRoomPayload(raw: unknown): CreateRoomPayload | null {
  if (!isRecord(raw)) return null;
  const device = validateDeviceInfo(raw.device);
  const files = validateFileDescriptors(raw.files);
  if (!device || !files) return null;

  let password: string | undefined;
  if (raw.password !== undefined) {
    if (typeof raw.password !== "string") return null;
    const trimmed = raw.password.trim();
    if (trimmed.length > 0) {
      if (trimmed.length < 4 || trimmed.length > 128) return null;
      password = trimmed;
    }
  }

  return { device, files, password };
}

export function validateJoinRoomPayload(raw: unknown): JoinRoomPayload | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.shareCode !== "string") return null;
  const device = validateDeviceInfo(raw.device);
  if (!device) return null;

  const roomId =
    typeof raw.roomId === "string" && raw.roomId.trim().length > 0
      ? raw.roomId.trim()
      : undefined;
  const password =
    typeof raw.password === "string" && raw.password.length > 0
      ? raw.password.slice(0, 128)
      : undefined;

  return {
    shareCode: raw.shareCode,
    roomId,
    password,
    device,
  };
}

export function validateSdpPayload(
  raw: unknown,
  expectedType: "offer" | "answer"
): SdpSignalPayload | null {
  if (!isRecord(raw) || typeof raw.roomId !== "string" || !isRecord(raw.sdp)) {
    return null;
  }
  if (raw.sdp.type !== expectedType || typeof raw.sdp.sdp !== "string") {
    return null;
  }
  if (raw.sdp.sdp.length === 0 || raw.sdp.sdp.length > MAX_SDP_LENGTH) {
    return null;
  }
  return {
    roomId: raw.roomId,
    sdp: {
      type: expectedType,
      sdp: raw.sdp.sdp,
    },
  };
}

export function validateIceCandidatePayload(
  raw: unknown
): IceCandidateSignalPayload | null {
  if (!isRecord(raw) || typeof raw.roomId !== "string" || !isRecord(raw.candidate)) {
    return null;
  }
  if (
    typeof raw.candidate.candidate !== "string" ||
    raw.candidate.candidate.length > MAX_CANDIDATE_LENGTH
  ) {
    return null;
  }
  return {
    roomId: raw.roomId,
    candidate: {
      candidate: raw.candidate.candidate,
      sdpMid:
        typeof raw.candidate.sdpMid === "string" || raw.candidate.sdpMid === null
          ? raw.candidate.sdpMid
          : undefined,
      sdpMLineIndex:
        typeof raw.candidate.sdpMLineIndex === "number" ||
        raw.candidate.sdpMLineIndex === null
          ? raw.candidate.sdpMLineIndex
          : undefined,
      usernameFragment:
        typeof raw.candidate.usernameFragment === "string" ||
        raw.candidate.usernameFragment === null
          ? raw.candidate.usernameFragment
          : undefined,
    },
  };
}
