import { describe, expect, it } from "vitest";
import { applyEdits, type Edit } from "./edit";
import {
  boxesStillHoldingExample,
  EXAMPLE_ORIGINAL,
  exampleTranslation,
} from "./example";
import { parseLrc } from "./lrc";
import { mergeLyrics } from "./merge";

const merged = () =>
  mergeLyrics(
    parseLrc(EXAMPLE_ORIGINAL.text),
    parseLrc(exampleTranslation("en").text),
    null,
    500,
  );

describe("the example song", () => {
  it("spells the numbers in the interface language", () => {
    expect(parseLrc(exampleTranslation("zh").text).lines[2]?.text).toBe("三");
  });

  it("leaves a line out and makes a wrong pair, to practice on", () => {
    const result = merged();
    expect(result.unusedTranslation.map((line) => line.text)).toEqual([
      "three",
      "five",
    ]);
    expect(result.lines[4]?.translation).toBe("six");
    expect(result.lines[5]?.translation).toBeNull();
  });

  it("can be fixed completely with Simple edit", () => {
    const fixes: Edit[] = [
      {
        type: "pair",
        kind: "translation",
        line: { timeMs: 11_400, text: "three" },
        originalIndex: 2,
      },
      { type: "split", kind: "translation", originalIndex: 4 },
      {
        type: "pair",
        kind: "translation",
        line: { timeMs: 17_000, text: "five" },
        originalIndex: 4,
      },
      {
        type: "pair",
        kind: "translation",
        line: { timeMs: 18_900, text: "six" },
        originalIndex: 5,
      },
    ];
    const result = applyEdits(merged(), fixes);
    expect(result.unusedTranslation).toEqual([]);
    expect(result.missingTranslation).toEqual([]);
    expect(result.lines[4]?.translation).toBe("five");
    expect(result.lines[5]?.translation).toBe("six");
  });
});

describe("choosing a file after the example song", () => {
  it("empties the other box still holding the example", () => {
    const boxes = {
      original: { kind: "loaded", example: true },
      translation: { kind: "loaded", example: true },
      pronunciation: { kind: "empty" },
    };
    expect(boxesStillHoldingExample(boxes, "original")).toEqual([
      "translation",
    ]);
  });

  it("leaves a box alone once it holds a file of the user's own", () => {
    const boxes = {
      original: { kind: "loaded" },
      translation: { kind: "loaded", example: true },
      pronunciation: { kind: "empty" },
    };
    expect(boxesStillHoldingExample(boxes, "translation")).toEqual([]);
  });
});
