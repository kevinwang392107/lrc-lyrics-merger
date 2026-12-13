import { describe, expect, it } from "vitest";
import { applyEdit, applyEdits, type Edit } from "./edit";
import { parseLrc } from "./lrc";
import { formatMergedLrc, mergeLyrics } from "./merge";

// Made-up lines, not from a real song. The second translation is too far off
// to match within 0.5 s, so it is left out.
const ORIGINAL = parseLrc(`[00:10.00]空は青い
[00:15.50]海は広い
[00:20.00]
[00:25.00]風が吹く`);
const TRANSLATION = parseLrc(`[00:10.20]The sky is blue
[00:17.00]The sea is wide
[00:25.40]The wind blows`);
const PRONUNCIATION = parseLrc(`[00:10.00]sora wa aoi
[00:13.00]umi wa hiroi
[00:25.00]kaze ga fuku`);

const merged = () => mergeLyrics(ORIGINAL, TRANSLATION, PRONUNCIATION, 500);
const leftOutTranslation = { timeMs: 17_000, text: "The sea is wide" };
const pairedTranslation = { timeMs: 10_200, text: "The sky is blue" };
const pairLeftOut: Edit = {
  type: "pair",
  kind: "translation",
  line: leftOutTranslation,
  originalIndex: 1,
};

describe("pairing", () => {
  it("joins a left-out translation to the chosen original line", () => {
    const result = applyEdit(merged(), pairLeftOut);
    expect(result.lines[1]?.translation).toBe("The sea is wide");
    expect(result.unusedTranslation).toEqual([]);
    expect(result.missingTranslation).toEqual([]);
  });

  it("writes the paired line with the original's timestamp", () => {
    const result = applyEdit(merged(), pairLeftOut);
    expect(formatMergedLrc(result)).toContain(
      "[00:15.50]海は広い\n[00:15.50]The sea is wide\n",
    );
  });

  it("pairs pronunciation lines the same way", () => {
    const result = applyEdit(merged(), {
      type: "pair",
      kind: "pronunciation",
      line: { timeMs: 13_000, text: "umi wa hiroi" },
      originalIndex: 1,
    });
    expect(result.lines[1]?.pronunciation).toBe("umi wa hiroi");
    expect(result.unusedPronunciation).toEqual([]);
    expect(result.missingPronunciation).toEqual([]);
  });

  it("leaves out the line it replaces, at that line's own time", () => {
    const result = applyEdit(merged(), { ...pairLeftOut, originalIndex: 0 });
    expect(result.lines[0]?.translation).toBe("The sea is wide");
    expect(result.unusedTranslation).toEqual([pairedTranslation]);
  });

  it("does not pair with an empty original line", () => {
    const before = merged();
    const after = applyEdit(before, { ...pairLeftOut, originalIndex: 2 });
    expect(after).toBe(before);
  });
});

describe("splitting", () => {
  it("leaves the line out at the time it has in its own file", () => {
    const result = applyEdit(merged(), {
      type: "split",
      kind: "translation",
      originalIndex: 0,
    });
    expect(result.lines[0]?.translation).toBeNull();
    expect(result.unusedTranslation).toEqual([
      pairedTranslation,
      leftOutTranslation,
    ]);
    expect(result.missingTranslation.map((line) => line.text)).toContain(
      "空は青い",
    );
    expect(formatMergedLrc(result)).not.toContain("The sky is blue");
  });

  it("can split a line that was paired by hand", () => {
    const result = applyEdits(merged(), [
      pairLeftOut,
      { type: "split", kind: "translation", originalIndex: 1 },
    ]);
    expect(result).toEqual(merged());
  });

  it("splits pronunciation lines without touching the translation", () => {
    const result = applyEdit(merged(), {
      type: "split",
      kind: "pronunciation",
      originalIndex: 0,
    });
    expect(result.lines[0]?.pronunciation).toBeNull();
    expect(result.lines[0]?.translation).toBe("The sky is blue");
    expect(result.unusedPronunciation[0]).toEqual({
      timeMs: 10_000,
      text: "sora wa aoi",
    });
  });
});

describe("copyright notices", () => {
  it("turns a paired translation into a line of its own", () => {
    const result = applyEdit(merged(), {
      type: "markNotice",
      line: pairedTranslation,
    });
    expect(result.lines[0]?.translation).toBeNull();
    // Halfway between 00:10.00 and the next original line at 00:15.50.
    expect(formatMergedLrc(result)).toContain(
      "[00:10.00]sora wa aoi\n[00:12.75]The sky is blue\n",
    );
    expect(result.noticeInsteadOfTranslation.map((line) => line.text)).toEqual([
      "空は青い",
    ]);
  });

  it("turns a left-out translation into a line of its own", () => {
    const result = applyEdit(merged(), {
      type: "markNotice",
      line: leftOutTranslation,
    });
    expect(result.unusedTranslation).toEqual([]);
    expect(result.notices).toEqual([
      { ...leftOutTranslation, sourceTimeMs: 17_000 },
    ]);
  });

  it("unmarking a notice leaves it out at its own time", () => {
    const mergedWithNotice = mergeLyrics(
      parseLrc("[00:00.00]Title - Artist\n[00:04.00]空は青い"),
      parseLrc("[00:00.00]TME享有本翻译作品的著作权"),
      null,
      500,
    );
    const notice = { timeMs: 0, text: "TME享有本翻译作品的著作权" };
    const result = applyEdit(mergedWithNotice, {
      type: "unmarkNotice",
      line: notice,
    });
    expect(result.notices).toEqual([]);
    expect(result.unusedTranslation).toEqual([notice]);
    expect(result.noticeInsteadOfTranslation).toEqual([]);
    expect(result.missingTranslation.map((line) => line.text)).toEqual([
      "Title - Artist",
      "空は青い",
    ]);
  });

  it("marking and then unmarking a paired line leaves it out", () => {
    const result = applyEdits(merged(), [
      { type: "markNotice", line: pairedTranslation },
      { type: "unmarkNotice", line: pairedTranslation },
    ]);
    expect(result.notices).toEqual([]);
    expect(result.unusedTranslation).toEqual([
      pairedTranslation,
      leftOutTranslation,
    ]);
  });
});

describe("applyEdits", () => {
  it("skips an edit that no longer fits", () => {
    const once = applyEdits(merged(), [pairLeftOut]);
    const twice = applyEdits(merged(), [pairLeftOut, pairLeftOut]);
    expect(twice).toEqual(once);
  });
});

describe("standalone lines", () => {
  // Without the translation of 海は広い, the original line has no partner.
  const withoutPronunciation = () =>
    mergeLyrics(ORIGINAL, TRANSLATION, null, 500);
  const markOriginal: Edit = {
    type: "standaloneOriginal",
    originalIndex: 1,
    standalone: true,
  };

  it("takes an original line with nothing paired off the warning", () => {
    expect(withoutPronunciation().missingTranslation).toEqual([
      { timeMs: 15_500, text: "海は広い" },
    ]);
    const result = applyEdit(withoutPronunciation(), markOriginal);
    expect(result.lines[1]?.standalone).toBe(true);
    expect(result.missingTranslation).toEqual([]);
    expect(formatMergedLrc(result)).toBe(
      formatMergedLrc(withoutPronunciation()),
    );
  });

  it("puts the warning back when the original line is unmarked", () => {
    const result = applyEdits(withoutPronunciation(), [
      markOriginal,
      { ...markOriginal, standalone: false },
    ]);
    expect(result.missingTranslation).toEqual([
      { timeMs: 15_500, text: "海は広い" },
    ]);
  });

  it("cannot mark an original line that has a partner", () => {
    const result = applyEdit(withoutPronunciation(), {
      ...markOriginal,
      originalIndex: 0,
    });
    expect(result.lines[0]?.standalone).toBe(false);
  });

  it("stops standing alone once a line is paired with it", () => {
    const result = applyEdits(withoutPronunciation(), [
      markOriginal,
      pairLeftOut,
    ]);
    expect(result.lines[1]?.standalone).toBe(false);
    expect(result.lines[1]?.translation).toBe("The sea is wide");
  });

  it("writes a left-out line as a line of its own and drops its warning", () => {
    const result = applyEdit(withoutPronunciation(), {
      type: "markStandalone",
      kind: "translation",
      line: leftOutTranslation,
    });
    expect(result.unusedTranslation).toEqual([]);
    expect(result.standaloneLines).toEqual([
      { ...leftOutTranslation, sourceTimeMs: 17_000, kind: "translation" },
    ]);
    expect(formatMergedLrc(result)).toContain(
      "[00:15.50]海は広い\n[00:17.00]The sea is wide\n[00:20.00]\n",
    );
  });

  it("turns a standalone line back into a left-out line", () => {
    const line = { type: "markStandalone", kind: "translation" } as const;
    const result = applyEdits(withoutPronunciation(), [
      { ...line, line: leftOutTranslation },
      { ...line, type: "unmarkStandalone", line: leftOutTranslation },
    ]);
    expect(result.standaloneLines).toEqual([]);
    expect(result.unusedTranslation).toEqual([leftOutTranslation]);
  });
});
