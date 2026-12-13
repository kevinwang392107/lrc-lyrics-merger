import type { ParsedLrc } from "./lrc";

// A word-by-word line times each character or word with a tag written before
// it, such as `<00:04.656>炎<00:05.025>を`. The line's own timestamp stays at
// the front, so merging treats it like any other line.
const WORD_TIME = /<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g;

/** A time tag, as written, and where it stands in the line's plain text. */
export interface WordTime {
  /** The index in the plain text of the character the tag comes before. */
  position: number;
  tag: string;
}

/** A word-by-word line split into its words and their time tags. */
export interface TimedText {
  /** The line with its time tags taken out. */
  plain: string;
  /** In order; a tag at the end of the line has `position` = `plain.length`. */
  times: WordTime[];
}

/** Takes the time tags out of a line, or returns null if it has none. */
export function parseWordTimes(text: string): TimedText | null {
  const times: WordTime[] = [];
  let plain = "";
  let lastEnd = 0;
  for (const match of text.matchAll(WORD_TIME)) {
    plain += text.slice(lastEnd, match.index);
    times.push({ position: plain.length, tag: match[0] });
    lastEnd = match.index + match[0].length;
  }
  if (times.length === 0) {
    return null;
  }
  return { plain: plain + text.slice(lastEnd), times };
}

/** The line's words without time tags; a line without tags is unchanged. */
export function withoutWordTimes(text: string): string {
  return text.replace(WORD_TIME, "");
}

/** Whether any line of a file is timed word by word. */
export function hasWordTimes(lrc: ParsedLrc): boolean {
  return lrc.lines.some((line) => parseWordTimes(line.text) !== null);
}

/**
 * The file with every line's time tags taken out, leaving ordinary
 * line-by-line lyrics for players that do not read word-by-word ones, such as
 * AMPod, which shows the tags as text.
 */
export function withoutWordTimesInFile(lrc: ParsedLrc): ParsedLrc {
  return {
    ...lrc,
    lines: lrc.lines.map((line) => ({
      ...line,
      text: withoutWordTimes(line.text),
    })),
  };
}
