import { formatTimestamp, parseLrc, parseTimestamp } from "./lrc";
import {
  rowIsWordTimed,
  timedLineText,
  unitsFromTags,
  type TimedUnit,
} from "./timing";
import { withoutWordTimes } from "./wordTiming";

/** The two pages of the app, chosen with the switch at the top left. */
export type AppPage = "merger" | "maker";

/**
 * The page to open on start without asking, saved only when the user ticks
 * "remember my choice" in the window that asks.
 */
export const START_PAGE_STORAGE_KEY = "lyrics-merger-start-page";

/**
 * Reads the remembered start page. Null means nothing is remembered, so the
 * app asks which page to open.
 */
export function parseSavedPage(saved: string | null): AppPage | null {
  return saved === "merger" || saved === "maker" ? saved : null;
}

/** One row on the lyric maker page, holding what the user typed. */
export interface MakerRow {
  time: string;
  text: string;
  /**
   * The line's characters and their times, set in timing mode. They count
   * only while they still spell `text`; after the lyrics are retyped the
   * line is split again.
   */
  words?: TimedUnit[];
}

/** The LRC tags the maker offers, in the order they are written. */
export const MAKER_TAG_NAMES = ["ti", "ar", "al", "by"] as const;

/** ti is the song's title, ar its artist, al its album, by who wrote the file. */
export type MakerTagName = (typeof MAKER_TAG_NAMES)[number];

/** What the user typed in each tag box; an empty one is left out of the file. */
export type MakerTags = Record<MakerTagName, string>;

export function emptyTags(): MakerTags {
  return { ti: "", ar: "", al: "", by: "" };
}

/** The tag lines for the boxes filled in, such as `[ti:Song title]`. */
export function tagLines(tags: MakerTags): string[] {
  return MAKER_TAG_NAMES.filter((name) => tags[name].trim() !== "").map(
    (name) => `[${name}:${tags[name].trim()}]`,
  );
}

/** Everything typed on the maker page, kept in the browser between visits. */
export interface MakerDraft {
  tags: MakerTags;
  rows: MakerRow[];
}

export const MAKER_DRAFT_STORAGE_KEY = "lyrics-merger-maker-draft";

/** A fresh page: no tags and one empty row to type in. */
export function emptyDraft(): MakerDraft {
  return { tags: emptyTags(), rows: [{ time: "", text: "" }] };
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/**
 * Reads the saved draft. Anything missing or unreadable is treated as empty,
 * and the page always keeps at least one row to type in.
 */
export function parseMakerDraft(saved: string | null): MakerDraft {
  let stored: unknown = null;
  try {
    stored = saved === null ? null : JSON.parse(saved);
  } catch {
    // An unreadable draft is treated as never saved.
  }
  const draft = emptyDraft();
  if (typeof stored !== "object" || stored === null) {
    return draft;
  }
  const { tags, rows } = stored as Record<string, unknown>;
  if (typeof tags === "object" && tags !== null) {
    for (const name of MAKER_TAG_NAMES) {
      draft.tags[name] = asString((tags as Record<string, unknown>)[name]);
    }
  }
  if (Array.isArray(rows) && rows.length > 0) {
    draft.rows = rows.map((row: unknown) => {
      const fields =
        typeof row === "object" && row !== null
          ? (row as Record<string, unknown>)
          : {};
      const parsed: MakerRow = {
        time: asString(fields.time),
        text: asString(fields.text),
      };
      const words = parseUnits(fields.words);
      if (words !== undefined) {
        parsed.words = words;
      }
      return parsed;
    });
  }
  return draft;
}

/** Reads saved units, dropping any that are not written as expected. */
function parseUnits(saved: unknown): TimedUnit[] | undefined {
  if (!Array.isArray(saved)) {
    return undefined;
  }
  const units = saved.flatMap((unit: unknown): TimedUnit[] => {
    if (typeof unit !== "object" || unit === null) {
      return [];
    }
    const { text, timeMs } = unit as Record<string, unknown>;
    return typeof text === "string"
      ? [{ text, timeMs: typeof timeMs === "number" ? timeMs : null }]
      : [];
  });
  return units.length > 0 ? units : undefined;
}

/** Whether nothing at all has been typed, so clearing would lose nothing. */
export function draftIsEmpty(draft: MakerDraft): boolean {
  return (
    tagLines(draft.tags).length === 0 && draft.rows.every((row) => isBlank(row))
  );
}

/** The result of turning the typed rows into an LRC file. */
export type MadeLrc =
  | { kind: "ok"; fileText: string; lineCount: number }
  | { kind: "empty" }
  /** Positions, counted from 0, of rows whose time cannot be read. */
  | { kind: "badTimes"; rowIndexes: number[] };

function isBlank(row: MakerRow): boolean {
  return row.time.trim() === "" && row.text.trim() === "";
}

/**
 * Whether a row's time box is written like an LRC timestamp. A row left
 * completely empty counts as fine, since it is skipped when saving.
 */
export function rowTimeIsValid(row: MakerRow): boolean {
  return isBlank(row) || parseTimestamp(row.time) !== null;
}

/**
 * Writes the typed rows as an LRC file, in the order they were typed, with
 * every time written as `[mm:ss.xx]`. Rows left completely empty are skipped.
 */
export function makeLrc(
  rows: MakerRow[],
  tags: MakerTags = emptyTags(),
): MadeLrc {
  const badRows = rows
    .map((row, index) => (rowTimeIsValid(row) ? -1 : index))
    .filter((index) => index !== -1);
  if (badRows.length > 0) {
    return { kind: "badTimes", rowIndexes: badRows };
  }
  const lines = previewMadeLines(rows, tags);
  const lineCount = lines.filter((line) => line.rowNumber !== null).length;
  if (lineCount === 0) {
    return { kind: "empty" };
  }
  return {
    kind: "ok",
    fileText: `${lines.map((line) => line.text).join("\n")}\n`,
    lineCount,
  };
}

/** One line of the lyric maker's preview, as it will be written to the file. */
export interface PreviewLine {
  /** The line as saved, or for an unreadable time, as typed. */
  text: string;
  /** False when the line's time cannot be read, so it would stop a save. */
  timeIsValid: boolean;
  /** The row this line comes from, counted from 1; null for a tag line. */
  rowNumber: number | null;
}

/**
 * The lines of the file: first the tags filled in, then the lines the typed
 * rows will become, in the order typed, with rows left completely empty
 * skipped. A readable time is written `[mm:ss.xx]` exactly
 * as saving writes it; an unreadable one is shown as typed so it can be
 * found, with "--:--.--" standing in for a time box left empty.
 */
export function previewMadeLines(
  rows: MakerRow[],
  tags: MakerTags = emptyTags(),
): PreviewLine[] {
  const lines: PreviewLine[] = tagLines(tags).map((text) => ({
    text,
    timeIsValid: true,
    rowNumber: null,
  }));
  rows.forEach((row, index) => {
    if (isBlank(row)) {
      return;
    }
    const timeMs = parseTimestamp(row.time);
    const typedTime = row.time.trim() === "" ? "--:--.--" : row.time.trim();
    lines.push({
      text:
        timeMs === null
          ? `[${typedTime.replace(/^\[|\]$/g, "")}]${row.text.trim()}`
          : `${formatTimestamp(timeMs)}${lyricsAsSaved(row)}`,
      timeIsValid: timeMs !== null,
      rowNumber: index + 1,
    });
  });
  return lines;
}

/** A row's lyrics, with each unit's time when it is timed word by word. */
function lyricsAsSaved(row: MakerRow): string {
  return rowIsWordTimed(row) && row.words !== undefined
    ? timedLineText(row.words)
    : row.text.trim();
}

/**
 * Reads an LRC file into a maker draft: each timed line becomes a row, the
 * title, artist, album and author tags fill their boxes, and the times of a
 * word-by-word line are kept on its units. Returns null if the file has no
 * timed lines.
 */
export function importLyrics(source: string): MakerDraft | null {
  const lrc = parseLrc(source);
  if (lrc.lines.length === 0) {
    return null;
  }
  const tags = emptyTags();
  for (const line of lrc.metadata) {
    const match = /^\[([a-zA-Z]+):(.*)\]$/.exec(line);
    const name = MAKER_TAG_NAMES.find((tag) => tag === match?.[1]);
    if (name !== undefined) {
      tags[name] = match?.[2]?.trim() ?? "";
    }
  }
  const rows = lrc.lines.map((line): MakerRow => {
    const row: MakerRow = {
      time: formatTimestamp(line.timeMs).slice(1, -1),
      text: withoutWordTimes(line.text).trim(),
    };
    const words = unitsFromTags(line.text);
    if (words !== undefined) {
      row.words = words;
    }
    return row;
  });
  return { tags, rows };
}

/**
 * Fills in the punctuation of a time while it is typed: after two digits of
 * minutes comes ":", and after two digits of seconds comes ".". A ":" or "."
 * typed right after the one filled in is not doubled, and one deleted with
 * Backspace comes back when the next digit is typed. Call it only after the
 * user added text at the end of the box, so deleting still works.
 */
export function punctuateTypedTime(typed: string): string {
  if (/^\d{2}::$/.test(typed) || /^\d{2}:\d{2}\.\.$/.test(typed)) {
    return typed.slice(0, -1);
  }
  if (/^\d{2}$/.test(typed)) {
    return `${typed}:`;
  }
  if (/^\d{2}:\d{2}$/.test(typed)) {
    return `${typed}.`;
  }
  // A digit typed where the ":" or "." was deleted puts it back first.
  return typed
    .replace(/^(\d{2})(\d)$/, "$1:$2")
    .replace(/^(\d{2}:\d{2})(\d)$/, "$1.$2");
}
