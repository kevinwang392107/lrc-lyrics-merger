import { describe, expect, it } from "vitest";
import { parseLrc } from "./lrc";
import {
  draftIsEmpty,
  emptyDraft,
  makeLrc,
  MAKER_DRAFT_STORAGE_KEY,
  parseMakerDraft,
  parseSavedPage,
  previewMadeLines,
  punctuateTypedTime,
  rowTimeIsValid,
} from "./maker";

describe("makeLrc", () => {
  it("writes each typed row as one timed line", () => {
    const made = makeLrc([
      { time: "00:12.34", text: "first line" },
      { time: "[00:15.5]", text: "  second line " },
    ]);
    expect(made).toEqual({
      kind: "ok",
      fileText: "[00:12.34]first line\n[00:15.50]second line\n",
      lineCount: 2,
    });
  });

  it("makes a file the merger can read back", () => {
    const made = makeLrc([
      { time: "01:02.03", text: "歌詞" },
      { time: "01:05.00", text: "" },
    ]);
    if (made.kind !== "ok") {
      throw new Error(`Expected a file, got ${made.kind}`);
    }
    expect(parseLrc(made.fileText).lines).toEqual([
      { timeMs: 62_030, text: "歌詞" },
      { timeMs: 65_000, text: "" },
    ]);
  });

  it("skips rows left completely empty", () => {
    const made = makeLrc([
      { time: "", text: "" },
      { time: "00:01.00", text: "only line" },
      { time: " ", text: " " },
    ]);
    expect(made).toMatchObject({ kind: "ok", lineCount: 1 });
  });

  it("says there is nothing to save when every row is empty", () => {
    expect(makeLrc([])).toEqual({ kind: "empty" });
    expect(makeLrc([{ time: "", text: "" }])).toEqual({ kind: "empty" });
  });

  it("names every row whose time cannot be read", () => {
    const made = makeLrc([
      { time: "00:01.00", text: "fine" },
      { time: "", text: "no time" },
      { time: "1.5", text: "not a timestamp" },
    ]);
    expect(made).toEqual({ kind: "badTimes", rowIndexes: [1, 2] });
  });
});

describe("rowTimeIsValid", () => {
  it("accepts a timestamp with or without brackets", () => {
    expect(rowTimeIsValid({ time: "00:00.50", text: "a" })).toBe(true);
    expect(rowTimeIsValid({ time: "[00:00.50]", text: "a" })).toBe(true);
  });

  it("rejects a full-width colon and a missing time", () => {
    expect(rowTimeIsValid({ time: "00：00.50", text: "a" })).toBe(false);
    expect(rowTimeIsValid({ time: "", text: "a" })).toBe(false);
  });
});

describe("parseSavedPage", () => {
  it("keeps a page chosen on an earlier visit", () => {
    expect(parseSavedPage("merger")).toBe("merger");
    expect(parseSavedPage("maker")).toBe("maker");
  });

  it("asks again when nothing usable was saved", () => {
    expect(parseSavedPage(null)).toBeNull();
    expect(parseSavedPage("editor")).toBeNull();
  });
});

describe("punctuateTypedTime", () => {
  it("adds the colon and point as the digits are typed", () => {
    const shown: string[] = [];
    let box = "";
    for (const key of "001234") {
      box = punctuateTypedTime(box + key);
      shown.push(box);
    }
    expect(shown).toEqual([
      "0",
      "00:",
      "00:1",
      "00:12.",
      "00:12.3",
      "00:12.34",
    ]);
  });

  it("does not double a colon or point the user types anyway", () => {
    expect(punctuateTypedTime("00::")).toBe("00:");
    expect(punctuateTypedTime("00:12..")).toBe("00:12.");
  });

  it("puts back a colon or point deleted before the next digit", () => {
    expect(punctuateTypedTime("001")).toBe("00:1");
    expect(punctuateTypedTime("00:123")).toBe("00:12.3");
  });

  it("leaves a pasted or one-digit-minute time alone", () => {
    expect(punctuateTypedTime("00:12.34")).toBe("00:12.34");
    expect(punctuateTypedTime("1:05")).toBe("1:05");
  });
});

describe("previewMadeLines", () => {
  it("shows exactly the lines that saving writes", () => {
    const rows = [
      { time: "0:5.5", text: " first " },
      { time: "", text: "" },
      { time: "[01:02.034]", text: "歌詞" },
      { time: "01:05.00", text: "" },
    ];
    const made = makeLrc(rows);
    if (made.kind !== "ok") {
      throw new Error(`Expected a file, got ${made.kind}`);
    }
    const preview = previewMadeLines(rows);
    expect(`${preview.map((line) => line.text).join("\n")}\n`).toBe(
      made.fileText,
    );
    expect(preview.map((line) => line.rowNumber)).toEqual([1, 3, 4]);
    expect(preview.every((line) => line.timeIsValid)).toBe(true);
  });

  it("marks an unreadable or missing time and shows it as typed", () => {
    const preview = previewMadeLines([
      { time: "00:12.34", text: "fine" },
      { time: "0012", text: "half typed" },
      { time: "", text: "no time" },
    ]);
    expect(preview).toEqual([
      { text: "[00:12.34]fine", timeIsValid: true, rowNumber: 1 },
      { text: "[0012]half typed", timeIsValid: false, rowNumber: 2 },
      { text: "[--:--.--]no time", timeIsValid: false, rowNumber: 3 },
    ]);
  });

  it("is empty when nothing has been typed", () => {
    expect(previewMadeLines([{ time: "", text: "" }])).toEqual([]);
  });
});

describe("tags", () => {
  const tags = { ti: " 夜に駆ける ", ar: "YOASOBI", al: "", by: "" };

  it("writes the filled-in tags first, in the usual order", () => {
    const made = makeLrc([{ time: "00:01.00", text: "沈むように" }], {
      ti: "Title",
      ar: "",
      al: "Album",
      by: "Author",
    });
    expect(made).toEqual({
      kind: "ok",
      fileText: "[ti:Title]\n[al:Album]\n[by:Author]\n[00:01.00]沈むように\n",
      lineCount: 1,
    });
  });

  it("leaves tags out of the file when none are filled in", () => {
    const made = makeLrc([{ time: "00:01.00", text: "line" }]);
    expect(made.kind === "ok" && made.fileText).toBe("[00:01.00]line\n");
  });

  it("shows the tags in the preview exactly as saved", () => {
    const rows = [{ time: "00:01.00", text: "沈むように" }];
    const made = makeLrc(rows, tags);
    const preview = previewMadeLines(rows, tags);
    expect(made.kind === "ok" && made.fileText).toBe(
      `${preview.map((line) => line.text).join("\n")}\n`,
    );
    expect(preview[0]).toEqual({
      text: "[ti:夜に駆ける]",
      timeIsValid: true,
      rowNumber: null,
    });
  });

  it("still asks for a line when only tags are filled in", () => {
    expect(makeLrc([{ time: "", text: "" }], tags)).toEqual({ kind: "empty" });
  });

  it("can be read back by the merger", () => {
    const made = makeLrc([{ time: "00:01.00", text: "line" }], tags);
    if (made.kind !== "ok") {
      throw new Error(`Expected a file, got ${made.kind}`);
    }
    expect(parseLrc(made.fileText).lines.map((line) => line.text)).toEqual([
      "line",
    ]);
  });
});

describe("parseMakerDraft", () => {
  it("reads back a saved draft", () => {
    const draft = {
      tags: { ti: "Title", ar: "Artist", al: "", by: "" },
      rows: [
        { time: "00:12.34", text: "first" },
        { time: "00:1", text: "" },
      ],
    };
    expect(parseMakerDraft(JSON.stringify(draft))).toEqual(draft);
  });

  it("starts empty when nothing or something unreadable is saved", () => {
    expect(parseMakerDraft(null)).toEqual(emptyDraft());
    expect(parseMakerDraft("{not json")).toEqual(emptyDraft());
    expect(parseMakerDraft('"a string"')).toEqual(emptyDraft());
  });

  it("fills in missing or wrong fields and keeps one row", () => {
    expect(
      parseMakerDraft(JSON.stringify({ tags: { ti: 5, ar: "A" }, rows: [] })),
    ).toEqual({
      tags: { ti: "", ar: "A", al: "", by: "" },
      rows: [{ time: "", text: "" }],
    });
    expect(
      parseMakerDraft(JSON.stringify({ rows: [null, { time: "00:01.00" }] }))
        .rows,
    ).toEqual([
      { time: "", text: "" },
      { time: "00:01.00", text: "" },
    ]);
  });

  it("has a key of its own in storage", () => {
    expect(MAKER_DRAFT_STORAGE_KEY).toBe("lyrics-merger-maker-draft");
  });
});

describe("draftIsEmpty", () => {
  it("is true only when nothing at all has been typed", () => {
    expect(draftIsEmpty(emptyDraft())).toBe(true);
    expect(
      draftIsEmpty({
        tags: { ti: "  ", ar: "", al: "", by: "" },
        rows: [{ time: " ", text: "" }],
      }),
    ).toBe(true);
    expect(
      draftIsEmpty({
        ...emptyDraft(),
        tags: { ...emptyDraft().tags, by: "Y" },
      }),
    ).toBe(false);
    expect(
      draftIsEmpty({ ...emptyDraft(), rows: [{ time: "", text: "a" }] }),
    ).toBe(false);
  });
});
