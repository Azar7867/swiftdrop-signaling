import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildIceServers } from "./ice-servers";

describe("buildIceServers", () => {
  it("returns STUN servers only when TURN is unconfigured", () => {
    const res = buildIceServers({
      stunUrls: ["stun:stun.l.google.com:19302"],
      turnUrls: [],
      turnAuthSecret: "",
      turnCredentialTtlSeconds: 3600,
    });

    expect(res.hasTurn).toBe(false);
    expect(res.iceServers).toEqual([{ urls: ["stun:stun.l.google.com:19302"] }]);
  });

  it("generates time-limited Coturn HMAC-SHA1 credentials when TURN is configured", () => {
    const res = buildIceServers({
      stunUrls: ["stun:stun.l.google.com:19302"],
      turnUrls: ["turn:turn.example.com:3478?transport=udp"],
      turnAuthSecret: "super-secret-turn-key",
      turnCredentialTtlSeconds: 1800,
      nowSeconds: 1_700_000_000,
    });

    expect(res.hasTurn).toBe(true);
    expect(res.iceServers).toHaveLength(2);
    const turnEntry = res.iceServers[1];
    expect(turnEntry?.username).toBe("1700001800:swiftdrop");
    const expectedCred = createHmac("sha1", "super-secret-turn-key")
      .update("1700001800:swiftdrop")
      .digest("base64");
    expect(turnEntry?.credential).toBe(expectedCred);
  });
});
