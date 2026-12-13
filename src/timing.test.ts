import { describe, expect, it } from "vitest";
import { importLyrics, makeLrc, parseMakerDraft } from "./maker";
import {
  formatWordTag,
  nudgeTime,
  rowIsWordTimed,
  setRowTime,
  splitIntoUnits,
  timedLineText,
  unitsForRow,
  unitsFromTags,
} from "./timing";

describe("splitIntoUnits", () => {
  it("gives each kanji and kana a unit of its own", () => {
    expect(splitIntoUnits("虚しく")).toEqual(["虚", "し", "く"]);
  });

  it("keeps a Latin word whole, with the space after it", () => {
    expect(splitIntoUnits("Hello world 世界")).toEqual([
      "Hello ",
      "world ",
      "世",
      "界",
    ]);
  });

  it("keeps a space after a kanji with that kanji", () => {
    expect(splitIntoUnits(" 花 火 ")).toEqual(["花 ", "火"]);
  });

  it("gives an empty line no units", () => {
    expect(splitIntoUnits("   ")).toEqual([]);
  });
});

describe("unitsForRow", () => {
  it("starts a freshly split line at the line's own time", () => {
    expect(unitsForRow({ time: "00:10.70", text: "虚し" }, 10700)).toEqual([
      { text: "虚", timeMs: 10700 },
      { text: "し", timeMs: null },
    ]);
  });

  it("keeps saved times while they still spell the lyrics", () => {
    const words = [
      { text: "虚", timeMs: 10700 },
      { text: "し", timeMs: 11050 },
    ];
    expect(unitsForRow({ time: "00:10.70", text: "虚し", words }, 0)).toBe(
      words,
    );
  });

  it("splits again once the lyrics are retyped", () => {
    const words = [
      { text: "虚", timeMs: 10700 },
      { text: "し", timeMs: 11050 },
    ];
    expect(
      unitsForRow({ time: "00:10.70", text: "空し", words }, 10700),
    ).toEqual([
      { text: "空", timeMs: 10700 },
      { text: "し", timeMs: null },
    ]);
  });
});

describe("timedLineText", () => {
  it("writes each time before its unit, in the owner's word-by-word format", () => {
    expect(
      timedLineText([
        { text: "虚", timeMs: 10700 },
        { text: "し", timeMs: 11050 },
      ]),
    ).toBe("<00:10.70>虚<00:11.05>し");
  });

  it("writes a unit with no time yet without a tag", () => {
    expect(
      timedLineText([
        { text: "虚", timeMs: 10700 },
        { text: "し", timeMs: null },
      ]),
    ).toBe("<00:10.70>虚し");
  });

  it("formats a tag with hundredths", () => {
    expect(formatWordTag(65_432)).toBe("<01:05.43>");
  });
});

describe("rowIsWordTimed", () => {
  it("is false when only the first unit has a time, the line's own", () => {
    expect(
      rowIsWordTimed({
        time: "00:10.70",
        text: "虚し",
        words: [
          { text: "虚", timeMs: 10700 },
          { text: "し", timeMs: null },
        ],
      }),
    ).toBe(false);
  });

  it("is true once a later unit has a time", () => {
    expect(
      rowIsWordTimed({
        time: "00:10.70",
        text: "虚し",
        words: [
          { text: "虚", timeMs: 10700 },
          { text: "し", timeMs: 11050 },
        ],
      }),
    ).toBe(true);
  });
});

describe("nudgeTime", () => {
  it("moves a time but never before the start", () => {
    expect(nudgeTime(1000, 50)).toBe(1050);
    expect(nudgeTime(20, -50)).toBe(0);
  });
});

describe("saving word-by-word rows", () => {
  it("writes timed rows word by word and leaves the others line by line", () => {
    const made = makeLrc([
      {
        time: "00:10.70",
        text: "虚し",
        words: [
          { text: "虚", timeMs: 10700 },
          { text: "し", timeMs: 11050 },
        ],
      },
      { time: "00:12.00", text: "plain line" },
    ]);
    expect(made).toEqual({
      kind: "ok",
      fileText: "[00:10.70]<00:10.70>虚<00:11.05>し\n[00:12.00]plain line\n",
      lineCount: 2,
    });
  });

  it("writes retyped lyrics line by line, since the old times no longer fit", () => {
    const made = makeLrc([
      {
        time: "00:10.70",
        text: "空し",
        words: [
          { text: "虚", timeMs: 10700 },
          { text: "し", timeMs: 11050 },
        ],
      },
    ]);
    expect(made.kind === "ok" && made.fileText).toBe("[00:10.70]空し\n");
  });

  it("keeps the times through the saved draft", () => {
    const words = [
      { text: "虚", timeMs: 10700 },
      { text: "し", timeMs: null },
    ];
    const draft = parseMakerDraft(
      JSON.stringify({ rows: [{ time: "00:10.70", text: "虚し", words }] }),
    );
    expect(draft.rows[0]?.words).toEqual(words);
  });
});

describe("importLyrics", () => {
  it("fills rows and the tag boxes from a line-by-line file", () => {
    const draft = importLyrics(
      "[ti:Song]\n[ar:Singer]\n[offset:0]\n[00:10.70]虚しく\n[00:12.5]次\n",
    );
    expect(draft?.tags).toEqual({ ti: "Song", ar: "Singer", al: "", by: "" });
    expect(draft?.rows).toEqual([
      { time: "00:10.70", text: "虚しく" },
      { time: "00:12.50", text: "次" },
    ]);
  });

  it("keeps the times of a word-by-word line on its units", () => {
    const draft = importLyrics("[00:10.70]<00:10.70>虚<00:11.05>しく\n");
    expect(draft?.rows).toEqual([
      {
        time: "00:10.70",
        text: "虚しく",
        words: [
          { text: "虚", timeMs: 10700 },
          { text: "しく", timeMs: 11050 },
        ],
      },
    ]);
  });

  it("saves an imported word-by-word line exactly as it came in", () => {
    const source = "[00:10.70]<00:10.70>虚<00:11.05>し<00:11.40>く\n";
    const draft = importLyrics(source);
    const made = draft === null ? null : makeLrc(draft.rows);
    expect(made?.kind === "ok" && made.fileText).toBe(source);
  });

  it("refuses a file with no timed lines", () => {
    expect(importLyrics("just some text")).toBeNull();
  });
});

describe("unitsFromTags", () => {
  it("drops the tag that marks when the line ends", () => {
    expect(unitsFromTags("<00:01.00>花<00:02.00>")).toEqual([
      { text: "花", timeMs: 1000 },
    ]);
  });
});

describe("setRowTime", () => {
  it("moves the first character with the line while they match", () => {
    const row = {
      time: "00:10.70",
      text: "虚し",
      words: [
        { text: "虚", timeMs: 10700 },
        { text: "し", timeMs: 11050 },
      ],
    };
    setRowTime(row, "00:10.50");
    expect(row.words[0]?.timeMs).toBe(10500);
  });

  it("leaves a first character timed on its own", () => {
    const row = {
      time: "00:10.00",
      text: "虚",
      words: [{ text: "虚", timeMs: 10300 }],
    };
    setRowTime(row, "00:09.00");
    expect(row.words[0]?.timeMs).toBe(10300);
  });
});

describe("hand-typed word-by-word lines", () => {
  it("saves a line whose first character starts after the line's time", () => {
    const made = makeLrc([
      { time: "00:10.00", text: "虚", words: [{ text: "虚", timeMs: 10300 }] },
    ]);
    expect(made.kind === "ok" && made.fileText).toBe(
      "[00:10.00]<00:10.30>虚\n",
    );
  });

  it("lets a box hold several characters and a word end with a space", () => {
    const made = makeLrc([
      {
        time: "00:01.00",
        text: "Hello しく",
        words: [
          { text: "Hello ", timeMs: 1000 },
          { text: "しく", timeMs: 1500 },
        ],
      },
    ]);
    expect(made.kind === "ok" && made.fileText).toBe(
      "[00:01.00]<00:01.00>Hello <00:01.50>しく\n",
    );
  });
});
