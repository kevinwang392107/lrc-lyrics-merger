import { describe, expect, it } from "vitest";
import { formatTimestamp, parseLrc, parseTimestamp } from "./lrc";
import { formatMergedLrc, mergeLyrics } from "./merge";

// Made-up lines, not from a real song.
const ORIGINAL = `[ti:Test Song]
[ar:Nobody]
[00:10.00]空は青い
[00:15.50]海は広い
[00:20.00]
[00:25.00]風が吹く`;

const TRANSLATION = `[ti:Test Song]
[00:10.20]The sky is blue
[00:15.10]The sea is wide
[00:25.40]The wind blows`;

const PRONUNCIATION = `[00:09.90]sora wa aoi
[00:15.60]umi wa hiroi
[00:25.00]kaze ga fuku`;

describe("parseLrc", () => {
  it("reads tags and timed lines", () => {
    const parsed = parseLrc(ORIGINAL);
    expect(parsed.metadata).toEqual(["[ti:Test Song]", "[ar:Nobody]"]);
    expect(parsed.lines).toEqual([
      { timeMs: 10_000, text: "空は青い" },
      { timeMs: 15_500, text: "海は広い" },
      { timeMs: 20_000, text: "" },
      { timeMs: 25_000, text: "風が吹く" },
    ]);
  });

  it("accepts timestamps with one, two, three or no fraction digits", () => {
    const parsed = parseLrc("[00:01.5]a\n[00:02.25]b\n[00:03.125]c\n[01:04]d");
    expect(parsed.lines.map((line) => line.timeMs)).toEqual([
      1500, 2250, 3125, 64_000,
    ]);
  });

  it("repeats a line that has several timestamps", () => {
    const parsed = parseLrc("[00:30.00][00:10.00]chorus");
    expect(parsed.lines).toEqual([
      { timeMs: 10_000, text: "chorus" },
      { timeMs: 30_000, text: "chorus" },
    ]);
  });

  it("ignores a byte order mark, Windows line endings and stray text", () => {
    const parsed = parseLrc("\uFEFF[ti:x]\r\nnot a lyric\r\n[00:01.00]a\r\n");
    expect(parsed.metadata).toEqual(["[ti:x]"]);
    expect(parsed.lines).toEqual([{ timeMs: 1000, text: "a" }]);
  });

  it("returns nothing for an empty file", () => {
    expect(parseLrc("")).toEqual({ metadata: [], lines: [] });
  });
});

describe("formatTimestamp", () => {
  it("writes minutes, seconds and hundredths", () => {
    expect(formatTimestamp(29_970)).toBe("[00:29.97]");
    expect(formatTimestamp(125_000)).toBe("[02:05.00]");
  });
});

describe("parseTimestamp", () => {
  it("reads a time with or without brackets", () => {
    expect(parseTimestamp("00:00.50")).toBe(500);
    expect(parseTimestamp(" [01:02.5] ")).toBe(62_500);
    expect(parseTimestamp("00:01")).toBe(1000);
  });

  it("rejects text that is not written as a timestamp", () => {
    expect(parseTimestamp("0.5")).toBeNull();
    expect(parseTimestamp("")).toBeNull();
    expect(parseTimestamp("00:00.50 extra")).toBeNull();
    expect(parseTimestamp("-00:01.00")).toBeNull();
  });
});

describe("mergeLyrics", () => {
  it("merges only a pronunciation when there is no translation", () => {
    const result = mergeLyrics(
      parseLrc(ORIGINAL),
      null,
      parseLrc(PRONUNCIATION),
      500,
    );
    expect(result.missingTranslation).toEqual([]);
    expect(formatMergedLrc(result)).toBe(
      [
        "[ti:Test Song]",
        "[ar:Nobody]",
        "[00:10.00]空は青い",
        "[00:10.00]sora wa aoi",
        "[00:15.50]海は広い",
        "[00:15.50]umi wa hiroi",
        "[00:20.00]",
        "[00:25.00]風が吹く",
        "[00:25.00]kaze ga fuku",
        "",
      ].join("\n"),
    );
  });

  it("joins lines whose timestamps differ slightly into one line", () => {
    const result = mergeLyrics(
      parseLrc(ORIGINAL),
      parseLrc(TRANSLATION),
      null,
      500,
    );
    expect(formatMergedLrc(result)).toBe(
      [
        "[ti:Test Song]",
        "[ar:Nobody]",
        "[00:10.00]空は青い",
        "[00:10.00]The sky is blue",
        "[00:15.50]海は広い",
        "[00:15.50]The sea is wide",
        "[00:20.00]",
        "[00:25.00]風が吹く",
        "[00:25.00]The wind blows",
        "",
      ].join("\n"),
    );
    expect(result.missingTranslation).toEqual([]);
    expect(result.unusedTranslation).toEqual([]);
  });

  it("adds pronunciation as a third line when a pronunciation file is given", () => {
    const result = mergeLyrics(
      parseLrc(ORIGINAL),
      parseLrc(TRANSLATION),
      parseLrc(PRONUNCIATION),
      500,
    );
    expect(formatMergedLrc(result)).toContain(
      "[00:10.00]空は青い\n[00:10.00]The sky is blue\n[00:10.00]sora wa aoi\n",
    );
    expect(result.missingPronunciation).toEqual([]);
  });

  it("reports lines that are further apart than the tolerance", () => {
    const result = mergeLyrics(
      parseLrc(ORIGINAL),
      parseLrc(TRANSLATION),
      null,
      300,
    );
    // 15.50 vs 15.10 and 25.00 vs 25.40 are 400 ms apart.
    expect(result.missingTranslation.map((line) => line.text)).toEqual([
      "海は広い",
      "風が吹く",
    ]);
    expect(result.unusedTranslation.map((line) => line.text)).toEqual([
      "The sea is wide",
      "The wind blows",
    ]);
    expect(formatMergedLrc(result)).not.toContain("The sea is wide");
  });

  it("gives each translation line to the closest original line only", () => {
    const original = parseLrc("[00:10.00]one\n[00:10.40]two");
    const translation = parseLrc("[00:10.30]second");
    const result = mergeLyrics(original, translation, null, 500);
    expect(result.lines.map((line) => line.translation)).toEqual([
      null,
      "second",
    ]);
  });

  it("does not ask for a translation of an empty line", () => {
    const result = mergeLyrics(parseLrc("[00:05.00]"), parseLrc(""), null, 500);
    expect(result.missingTranslation).toEqual([]);
  });

  it("writes a copyright notice as its own line after the title group", () => {
    const result = mergeLyrics(
      parseLrc("[00:00.00]Title - Artist\n[00:04.00]空は青い"),
      parseLrc(
        "[00:00.00]TME享有本翻译作品的著作权\n[00:04.00]The sky is blue",
      ),
      parseLrc("[00:00.00]taitoru\n[00:04.00]sora wa aoi"),
      500,
    );
    expect(formatMergedLrc(result)).toBe(
      [
        "[00:00.00]Title - Artist",
        "[00:00.00]taitoru",
        "[00:02.00]TME享有本翻译作品的著作权",
        "[00:04.00]空は青い",
        "[00:04.00]The sky is blue",
        "[00:04.00]sora wa aoi",
        "",
      ].join("\n"),
    );
    expect(result.unusedTranslation).toEqual([]);
  });

  it("reports a line that only had a notice separately from missing ones", () => {
    const result = mergeLyrics(
      parseLrc("[00:00.00]Title - Artist\n[00:04.00]空は青い"),
      parseLrc("[00:00.00]TME享有本翻译作品的著作权"),
      null,
      500,
    );
    expect(result.noticeInsteadOfTranslation.map((line) => line.text)).toEqual([
      "Title - Artist",
    ]);
    expect(result.missingTranslation.map((line) => line.text)).toEqual([
      "空は青い",
    ]);
  });

  it("keeps a notice at its own time when no original line shares it", () => {
    const result = mergeLyrics(
      parseLrc("[00:04.00]空は青い"),
      parseLrc("[00:01.00]版权所有\n[00:04.00]The sky is blue"),
      null,
      500,
    );
    expect(result.notices).toEqual([
      { timeMs: 1000, text: "版权所有", sourceTimeMs: 1000 },
    ]);
  });
});

describe("translation placeholders", () => {
  // Made-up lines. The translation file comes from a line-by-line source with
  // credit lines, which the original, from another source, does not have.
  const original = parseLrc(`[00:10.00]空は青い
[00:15.00]海は広い`);

  it("drops a left-over // line without a warning", () => {
    const translation = parseLrc(`[00:00.00]//
[00:02.00]//
[00:10.00]The sky is blue
[00:15.00]The sea is wide`);
    const result = mergeLyrics(original, translation, null, 500);
    expect(result.unusedTranslation).toEqual([]);
    expect(formatMergedLrc(result)).not.toContain("//");
  });

  it("keeps a paired // line, so its original line counts as translated", () => {
    const translation = parseLrc(`[00:10.00]//
[00:15.00]The sea is wide`);
    const result = mergeLyrics(original, translation, null, 500);
    expect(result.missingTranslation).toEqual([]);
    expect(formatMergedLrc(result)).toContain(
      "[00:10.00]空は青い\n[00:10.00]//\n",
    );
  });

  it("still warns about other left-over translation lines", () => {
    const translation = parseLrc(`[00:05.00]//
[00:07.00]Not a placeholder
[00:10.00]The sky is blue
[00:15.00]The sea is wide`);
    const result = mergeLyrics(original, translation, null, 500);
    expect(result.unusedTranslation).toEqual([
      { timeMs: 7000, text: "Not a placeholder" },
    ]);
  });
});
