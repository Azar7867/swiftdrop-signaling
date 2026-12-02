export interface SignalingConfig {
  port: number;
  corsOrigins: string[];
  publicAppUrl: string;
  roomTtlMs: number;
  maxHttpBufferSize: number;
  cleanupIntervalMs: number;
  stunUrls: string[];
  turnUrls: string[];
  turnAuthSecret: string;
  turnCredentialTtlSeconds: number;
}

function parseCsvList(raw: string | undefined, fallback: string[]): string[] {
  if (!raw) return fallback;
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function loadSignalingConfig(
  overrides: Partial<SignalingConfig> = {}
): SignalingConfig {
  const port = Number(process.env.PORT ?? process.env.SIGNALING_PORT ?? 4000);
  const corsOrigins = parseCsvList(process.env.CORS_ORIGIN, [
    "http://localhost:3000",
  ]);
  const stunUrls = parseCsvList(process.env.STUN_URLS, [
    "stun:stun.l.google.com:19302",
    "stun:stun1.l.google.com:19302",
  ]);
  const turnUrls = parseCsvList(process.env.TURN_URLS, []);
  const turnTtl = Number(process.env.TURN_CREDENTIAL_TTL_SECONDS ?? 3600);

  return {
    port: overrides.port ?? (Number.isFinite(port) && port >= 0 ? port : 4000),
    corsOrigins: overrides.corsOrigins ?? corsOrigins,
    publicAppUrl:
      overrides.publicAppUrl ??
      process.env.PUBLIC_APP_URL ??
      corsOrigins[0] ??
      "http://localhost:3000",
    roomTtlMs:
      overrides.roomTtlMs ??
      Number(process.env.ROOM_TTL_MS ?? 30 * 60 * 1000),
    maxHttpBufferSize: overrides.maxHttpBufferSize ?? 64 * 1024,
    cleanupIntervalMs: overrides.cleanupIntervalMs ?? 30 * 1000,
    stunUrls: overrides.stunUrls ?? stunUrls,
    turnUrls: overrides.turnUrls ?? turnUrls,
    turnAuthSecret:
      overrides.turnAuthSecret ?? process.env.TURN_AUTH_SECRET ?? "",
    turnCredentialTtlSeconds:
      overrides.turnCredentialTtlSeconds ??
      (Number.isFinite(turnTtl) && turnTtl > 0 ? turnTtl : 3600),
  };
}
