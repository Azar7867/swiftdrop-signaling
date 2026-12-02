import { createHash, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { IncrementalSha256, computeSha256Hex } from "./integrity";

describe("IncrementalSha256", () => {
  it("matches Node crypto SHA-256 for empty, exact-block, and unaligned inputs", () => {
    const samples = [
      new Uint8Array(0),
      new TextEncoder().encode("abc"),
      new Uint8Array(64).fill(0x41),
      randomBytes(128 * 1024 + 37),
    ];

    for (const sample of samples) {
      const expected = createHash("sha256").update(sample).digest("hex");
      expect(computeSha256Hex(sample)).toBe(expected);
    }
  });

  it("produces identical digest when fed small irregular chunks", () => {
    const payload = randomBytes(50_000);
    const expected = createHash("sha256").update(payload).digest("hex");

    const hasher = new IncrementalSha256();
    let offset = 0;
    while (offset < payload.length) {
      const step = Math.min(137, payload.length - offset);
      hasher.update(payload.subarray(offset, offset + step));
      offset += step;
    }

    expect(hasher.digestHex()).toBe(expected);
  });
});
