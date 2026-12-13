import { describe, expect, it } from "vitest";
import { parseLrc } from "./lrc";
import { formatMergedLrc, mergeLyrics } from "./merge";
import {
  hasWordTimes,
  parseWordTimes,
  withoutWordTimes,
  withoutWordTimesInFile,
} from "./wordTiming";

describe("parseWordTimes", () => {
  it("takes the tags out and notes where each one stood", () => {
    expect(parseWordTimes("<00:04.656>炎<00:05.025>を<00:05.30>")).toEqual({
      plain: "炎を",
      times: [
        { position: 0, tag: "<00:04.656>" },
        { position: 1, tag: "<00:05.025>" },
        { position: 2, tag: "<00:05.30>" },
      ],
    });
  });

  it("returns null for a line without tags", () => {
    expect(parseWordTimes("空は青い")).toBeNull();
    // Angle brackets that are not times are words like any other.
    expect(parseWordTimes("<intro>")).toBeNull();
  });
});

describe("withoutWordTimes", () => {
  it("keeps the words and spaces between the tags", () => {
    expect(withoutWordTimes("<00:01.00>Hello <00:01.50>world")).toBe(
      "Hello world",
    );
  });
});

describe("removing word-by-word times from files", () => {
  // From a word-by-word file the owner has, with a made-up translation.
  const original = parseLrc(`[ti:Test]
[00:10.707]<00:10.707>虚<00:11.052>し<00:11.228>く<00:11.424>な<00:11.606>る<00:11.801>か<00:12.000>ら<00:12.500>
[00:13.000]<00:13.000>Police <00:13.500>Piccadilly`);
  const translation = parseLrc(`[00:10.70]因为会变得空虚
[00:13.00]Police Piccadilly`);

  it("tells word-by-word files from line-by-line ones", () => {
    expect(hasWordTimes(original)).toBe(true);
    expect(hasWordTimes(translation)).toBe(false);
  });

  it("leaves a merged file with no time tags, at the same line times", () => {
    const merged = formatMergedLrc(
      mergeLyrics(withoutWordTimesInFile(original), translation, null, 500),
    );
    expect(merged).toBe(`[ti:Test]
[00:10.71]虚しくなるから
[00:10.71]因为会变得空虚
[00:13.00]Police Piccadilly
[00:13.00]Police Piccadilly
`);
  });

  it("changes nothing in a line-by-line file", () => {
    expect(withoutWordTimesInFile(translation)).toEqual(translation);
  });
});
