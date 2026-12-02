import { describe, expect, it } from "vitest";
import { decodeChunkFrame, encodeChunkFrame } from "./chunk-manager";

describe("chunk-manager binary framing", () => {
  it("encodes and decodes chunk header and payload", () => {
    const payload = new Uint8Array([10, 20, 30, 40, 255]);
    const frame = encodeChunkFrame(3, 42, payload);
    const decoded = decodeChunkFrame(frame);

    expect(decoded.fileIndex).toBe(3);
    expect(decoded.chunkIndex).toBe(42);
    expect(Array.from(decoded.payload)).toEqual([10, 20, 30, 40, 255]);
  });

  it("rejects corrupted magic headers", () => {
    const frame = encodeChunkFrame(0, 0, new Uint8Array([1, 2, 3]));
    new DataView(frame).setUint32(0, 0xdeadbeef, false);
    expect(() => decodeChunkFrame(frame)).toThrow(/magic/i);
  });
});
