import { describe, expect, it } from "vitest";
import { decodeLyricFile, NotUtf8Error } from "./decode";

const LYRIC = "[00:01.00]空は青い";

function bufferOf(bytes: number[]): ArrayBuffer {
  return new Uint8Array(bytes).buffer;
}

/** The text as UTF-16 code units, low byte first or high byte first. */
function utf16Bytes(text: string, littleEndian: boolean): number[] {
  const bytes: number[] = [];
  for (let index = 0; index < text.length; index++) {
    const unit = text.charCodeAt(index);
    const high = unit >> 8;
    const low = unit & 0xff;
    bytes.push(...(littleEndian ? [low, high] : [high, low]));
  }
  return bytes;
}

describe("decodeLyricFile", () => {
  it("reads UTF-8, with or without a byte order mark", () => {
    const utf8 = [...new TextEncoder().encode(LYRIC)];
    expect(decodeLyricFile(bufferOf(utf8))).toBe(LYRIC);
    expect(decodeLyricFile(bufferOf([0xef, 0xbb, 0xbf, ...utf8]))).toBe(LYRIC);
  });

  it("reads UTF-16 in either byte order", () => {
    const little = [0xff, 0xfe, ...utf16Bytes(LYRIC, true)];
    const big = [0xfe, 0xff, ...utf16Bytes(LYRIC, false)];
    expect(decodeLyricFile(bufferOf(little))).toBe(LYRIC);
    expect(decodeLyricFile(bufferOf(big))).toBe(LYRIC);
  });

  it("refuses a Shift_JIS file instead of returning garbled text", () => {
    // [00:01.00]あ in Shift_JIS, where あ is the bytes 82 A0.
    const shiftJis = [...new TextEncoder().encode("[00:01.00]"), 0x82, 0xa0];
    expect(() => decodeLyricFile(bufferOf(shiftJis))).toThrow(NotUtf8Error);
  });

  it("reads an empty file as empty text", () => {
    expect(decodeLyricFile(bufferOf([]))).toBe("");
  });
});
