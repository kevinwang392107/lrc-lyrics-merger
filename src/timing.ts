import { formatTimestamp, parseTimestamp } from "./lrc";
import type { MakerRow } from "./maker";
import { parseWordTimes } from "./wordTiming";

// Timing lyrics word by word on the maker page: each line is split into
// characters (whole words for Latin letters), and each gets its own time,
// written as `<00:10.70>虚<00:11.05>し`.

/** One character or word of a line, with the time it is sung, if set. */
export interface TimedUnit {
  text: string;
  timeMs: number | null;
}

// A Latin word (with the spaces after it) is timed as one unit; any other
// character, such as one kanji or kana, is a unit of its own, and spaces
// stay with the unit before them.
const UNIT = /[A-Za-zÀ-ɏ0-9'’]+\s*|\S\s*|\s+/gu;

/** Splits a line into the units that each get a time. */
export function splitIntoUnits(line: string): string[] {
  return line.trim().match(UNIT) ?? [];
}

/** A line's lyrics as spelled by its units, as the row's lyrics box holds it. */
export function unitsText(units: TimedUnit[]): string {
  return units.map((unit) => unit.text).join("");
}

/** Whether a row's saved units still spell its lyrics exactly. */
export function unitsMatchText(row: MakerRow): boolean {
  return (
    row.words !== undefined &&
    row.words.length > 0 &&
    unitsText(row.words).trim() === row.text.trim()
  );
}

/**
 * The units of a row: those saved, if they still spell its lyrics, and
 * otherwise the lyrics freshly split, with the first unit starting at the
 * line's own time.
 */
export function unitsForRow(row: MakerRow, lineTimeMs: number | null) {
  if (unitsMatchText(row) && row.words !== undefined) {
    return row.words;
  }
  return splitIntoUnits(row.text).map((text, index): TimedUnit => ({
    text,
    timeMs: index === 0 ? lineTimeMs : null,
  }));
}

/**
 * Whether a row is saved word by word: a unit after the first has a time,
 * or the first unit's time differs from the line's. A line split but not yet
 * timed has only the line's own time, so it stays line by line.
 */
export function rowIsWordTimed(row: MakerRow): boolean {
  const words = row.words ?? [];
  const firstTimeMs = words[0]?.timeMs ?? null;
  return (
    unitsMatchText(row) &&
    (words.slice(1).some((unit) => unit.timeMs !== null) ||
      (firstTimeMs !== null && firstTimeMs !== parseTimestamp(row.time)))
  );
}

/**
 * Changes a line's time as typed. The first unit follows it while the two
 * were the same, so retyping a line's time moves its first character too;
 * a first character timed on its own keeps its time.
 */
export function setRowTime(row: MakerRow, typed: string) {
  const first = row.words?.[0];
  const oldTimeMs = parseTimestamp(row.time);
  const newTimeMs = parseTimestamp(typed);
  if (first !== undefined && first.timeMs === oldTimeMs && newTimeMs !== null) {
    first.timeMs = newTimeMs;
  }
  row.time = typed;
}

/** A unit's time as written before it in the file, such as `<00:10.70>`. */
export function formatWordTag(timeMs: number): string {
  return `<${formatTimestamp(timeMs).slice(1, -1)}>`;
}

/**
 * A line's lyrics with each unit's time written before it. A unit with no
 * time yet is written without a tag, so it is sung with the unit before.
 */
export function timedLineText(units: TimedUnit[]): string {
  return units
    .map((unit) =>
      unit.timeMs === null ? unit.text : formatWordTag(unit.timeMs) + unit.text,
    )
    .join("")
    .trim();
}

/** Moves a time by `byMs`, never before the start of the song. */
export function nudgeTime(timeMs: number, byMs: number): number {
  return Math.max(0, timeMs + byMs);
}

/**
 * The units of a line from a word-by-word file, split where its time tags
 * stand, or undefined if the line has no tags.
 */
export function unitsFromTags(text: string): TimedUnit[] | undefined {
  const timed = parseWordTimes(text);
  if (timed === null) {
    return undefined;
  }
  const units: TimedUnit[] = [];
  const firstPosition = timed.times[0]?.position ?? 0;
  if (firstPosition > 0) {
    units.push({ text: timed.plain.slice(0, firstPosition), timeMs: null });
  }
  timed.times.forEach((time, index) => {
    const end = timed.times[index + 1]?.position ?? timed.plain.length;
    units.push({
      text: timed.plain.slice(time.position, end),
      timeMs: parseTimestamp(time.tag.slice(1, -1)),
    });
  });
  // Spaces around the line are dropped, as from the row's lyrics, and a tag
  // at the very end, marking when the line stops, leaves an empty unit.
  const first = units[0];
  const last = units[units.length - 1];
  if (first !== undefined && last !== undefined) {
    first.text = first.text.trimStart();
    last.text = last.text.trimEnd();
  }
  return units.filter((unit) => unit.text !== "");
}
