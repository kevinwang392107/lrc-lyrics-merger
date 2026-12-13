/** One timed lyric line. */
export interface LyricLine {
  timeMs: number;
  text: string;
}

/** The contents of one LRC file. */
export interface ParsedLrc {
  /** Tag lines such as `[ti:Title]`, kept exactly as written. */
  metadata: string[];
  /** Timed lines, sorted by time. */
  lines: LyricLine[];
}

// Matches one leading timestamp: [mm:ss], [mm:ss.xx], [mm:ss.xxx] or [mm:ss:xx].
const TIMESTAMP = /^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/;
// Matches a whole string holding one time, with or without the brackets.
const BARE_TIMESTAMP = /^\[?(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]?$/;
// Matches a tag line such as [ti:Title]; the key must start with a letter.
const METADATA = /^\[[a-zA-Z][^:\]]*:.*\]$/;

function fractionToMs(fraction: string | undefined): number {
  if (fraction === undefined) {
    return 0;
  }
  // "5" means 500 ms, "50" means 500 ms, "500" means 500 ms.
  return Number(fraction.padEnd(3, "0"));
}

function toMs(
  minutes: string | undefined,
  seconds: string | undefined,
  fraction: string | undefined,
): number {
  return (
    Number(minutes) * 60_000 + Number(seconds) * 1000 + fractionToMs(fraction)
  );
}

/**
 * Reads a time written like an LRC timestamp, such as `00:00.50` or
 * `[01:23.45]`. Returns null if the text is not written that way.
 */
export function parseTimestamp(source: string): number | null {
  const match = BARE_TIMESTAMP.exec(source.trim());
  return match === null ? null : toMs(match[1], match[2], match[3]);
}

/**
 * Reads the text of an LRC file. Lines that are neither a tag nor a timed
 * lyric are ignored.
 */
export function parseLrc(source: string): ParsedLrc {
  const metadata: string[] = [];
  const lines: LyricLine[] = [];

  for (const rawLine of source.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    let rest = rawLine.trim();
    const times: number[] = [];

    // A line may repeat for several times: [00:10.00][01:10.00]text
    let match = TIMESTAMP.exec(rest);
    while (match !== null) {
      times.push(toMs(match[1], match[2], match[3]));
      rest = rest.slice(match[0].length);
      match = TIMESTAMP.exec(rest);
    }

    if (times.length > 0) {
      for (const timeMs of times) {
        lines.push({ timeMs, text: rest.trim() });
      }
    } else if (METADATA.test(rest)) {
      metadata.push(rest);
    }
  }

  // Array.prototype.sort is stable, so lines sharing a time keep file order.
  lines.sort((a, b) => a.timeMs - b.timeMs);
  return { metadata, lines };
}

/** Writes a time as an LRC timestamp with hundredths, such as `[00:29.97]`. */
export function formatTimestamp(timeMs: number): string {
  const totalHundredths = Math.round(timeMs / 10);
  const hundredths = totalHundredths % 100;
  const totalSeconds = Math.floor(totalHundredths / 100);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `[${pad(minutes)}:${pad(seconds)}.${pad(hundredths)}]`;
}
