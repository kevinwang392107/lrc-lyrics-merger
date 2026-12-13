import { describe, expect, it } from "vitest";
import { formatTimestamp, parseLrc, parseTimestamp } from "./lrc";

describe("parseTimestamp", () => {
  it("reads a time with or without brackets", () => {
    expect(parseTimestamp("00:00.50")).toBe(500);
    expect(parseTimestamp("[01:23.45]")).toBe(83_450);
    expect(parseTimestamp("  00:02.00  ")).toBe(2000);
  });

  it("reads one, two or three digits after the point as a fraction", () => {
    expect(parseTimestamp("0:12.3")).toBe(12_300);
    expect(parseTimestamp("0:12.34")).toBe(12_340);
    expect(parseTimestamp("0:12.345")).toBe(12_345);
    expect(parseTimestamp("00:12")).toBe(12_000);
  });

  it("returns null for text that is not a time", () => {
    expect(parseTimestamp("")).toBeNull();
    expect(parseTimestamp("12.34")).toBeNull();
    expect(parseTimestamp("half a second")).toBeNull();
  });
});

describe("parseLrc", () => {
  it("keeps tag lines and reads timed lines", () => {
    const parsed = parseLrc("[ti:Title]\n[ar:Singer]\n[00:01.00]first");
    expect(parsed.metadata).toEqual(["[ti:Title]", "[ar:Singer]"]);
    expect(parsed.lines).toEqual([{ timeMs: 1000, text: "first" }]);
  });

  it("writes a line once for each of its timestamps, sorted by time", () => {
    const parsed = parseLrc("[00:10.00][01:10.00]chorus\n[00:20.00]verse");
    expect(parsed.lines).toEqual([
      { timeMs: 10_000, text: "chorus" },
      { timeMs: 20_000, text: "verse" },
      { timeMs: 70_000, text: "chorus" },
    ]);
  });

  it("accepts a colon before the hundredths, as some files write it", () => {
    expect(parseLrc("[00:05:50]line").lines).toEqual([
      { timeMs: 5500, text: "line" },
    ]);
  });

  it("keeps lines that share a time in file order", () => {
    const parsed = parseLrc("[00:03.00]b\n[00:01.00]a\n[00:03.00]c");
    expect(parsed.lines.map((line) => line.text)).toEqual(["a", "b", "c"]);
  });

  it("handles a byte order mark, Windows line endings and stray text", () => {
    const parsed = parseLrc("﻿[00:01.00]one\r\nnot a lyric\r\n[00:02.00]two");
    expect(parsed.metadata).toEqual([]);
    expect(parsed.lines).toEqual([
      { timeMs: 1000, text: "one" },
      { timeMs: 2000, text: "two" },
    ]);
  });
});

describe("formatTimestamp", () => {
  it("writes minutes, seconds and hundredths", () => {
    expect(formatTimestamp(29_970)).toBe("[00:29.97]");
    expect(formatTimestamp(0)).toBe("[00:00.00]");
    expect(formatTimestamp(83_450)).toBe("[01:23.45]");
  });

  it("rounds to the nearest hundredth, carrying into the next minute", () => {
    expect(formatTimestamp(10_123)).toBe("[00:10.12]");
    expect(formatTimestamp(59_999)).toBe("[01:00.00]");
  });
});
