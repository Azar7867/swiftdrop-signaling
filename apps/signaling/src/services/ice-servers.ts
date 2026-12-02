import { createHmac } from "node:crypto";

export interface IceServerGeneratorOptions {
  stunUrls: string[];
  turnUrls: string[];
  turnAuthSecret: string;
  turnCredentialTtlSeconds: number;
  nowSeconds?: number;
}

/**
 * Generates short-lived Coturn REST API TURN credentials using HMAC-SHA1
 * alongside configured STUN servers.
 */
export function buildIceServers(options: IceServerGeneratorOptions): {
  iceServers: RTCIceServer[];
  hasTurn: boolean;
} {
  const iceServers: RTCIceServer[] = [];

  if (options.stunUrls.length > 0) {
    iceServers.push({ urls: options.stunUrls });
  }

  let hasTurn = false;
  if (options.turnUrls.length > 0 && options.turnAuthSecret.trim().length > 0) {
    const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
    const expiry = now + options.turnCredentialTtlSeconds;
    const username = `${expiry}:swiftdrop`;
    const credential = createHmac("sha1", options.turnAuthSecret)
      .update(username)
      .digest("base64");

    iceServers.push({
      urls: options.turnUrls,
      username,
      credential,
    });
    hasTurn = true;
  }

  return { iceServers, hasTurn };
}
