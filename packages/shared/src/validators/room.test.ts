import { describe, expect, it } from "vitest";
import {
  formatShareCode,
  isValidRoomId,
  isValidShareCode,
  normalizeShareCode,
  sanitizeRelativePath,
} from "./room";

describe("room and path validators", () => {
  it("normalizes and formats 8-character share codes", () => {
    expect(normalizeShareCode(" abcd-2345 ")).toBe("ABCD2345");
    expect(formatShareCode("abcd2345")).toBe("ABCD-2345");
    expect(formatShareCode("ab")).toBe("AB");
  });

  it("validates unambiguous share codes", () => {
    expect(isValidShareCode("ABCD-2345")).toBe(true);
    expect(isValidShareCode("abcd2345")).toBe(true);
    // Excluded ambiguous characters: I, O, 0, 1
    expect(isValidShareCode("ABCD-10IO")).toBe(false);
    expect(isValidShareCode("SHORT")).toBe(false);
  });

  it("validates room IDs", () => {
    expect(isValidRoomId("sd_Ab34Xy90")).toBe(true);
    expect(isValidRoomId("bad")).toBe(false);
    expect(isValidRoomId("room/../../etc")).toBe(false);
  });

  it("sanitizes relative paths against directory traversal", () => {
    expect(sanitizeRelativePath("../../secret/file.txt", "file.txt")).toBe(
      "secret/file.txt"
    );
    expect(sanitizeRelativePath("\\folder\\sub\\image.png", "image.png")).toBe(
      "folder/sub/image.png"
    );
    expect(sanitizeRelativePath("../..", "fallback.bin")).toBe("fallback.bin");
  });
});
