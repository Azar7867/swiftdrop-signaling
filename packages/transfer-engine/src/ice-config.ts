export const DEFAULT_STUN_URLS = [
  "stun:stun.l.google.com:19302",
  "stun:stun1.l.google.com:19302",
];

export function parseFallbackStunServers(rawEnv?: string): RTCIceServer[] {
  const urls = (rawEnv ?? "")
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);

  return [{ urls: urls.length > 0 ? urls : DEFAULT_STUN_URLS }];
}

export function resolveIceServers(
  signalingServers: RTCIceServer[] | null | undefined,
  fallbackStunEnv?: string
): RTCIceServer[] {
  if (signalingServers && signalingServers.length > 0) {
    return signalingServers;
  }
  return parseFallbackStunServers(fallbackStunEnv);
}
