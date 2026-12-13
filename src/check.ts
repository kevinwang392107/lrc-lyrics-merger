/** What can be wrong with one line of an LRC file. */
export type ProblemKind =
  "noTimestamp" | "badTimestamp" | "fullWidth" | "secondsOver59" | "outOfOrder";

export interface LrcProblem {
  /** Counted from 1, as a text editor shows it. */
  lineNumber: number;
  kind: ProblemKind;
  /**
   * An error may stop a player from reading the file at all. A warning is
   * allowed by the format but is usually a typo.
   */
  severity: "error" | "warning";
  /** The line as written, for showing next to the problem. */
  lineText: string;
}

// A timestamp written the way players read it: [mm:ss], [mm:ss.x] up to
// [mm:ss.xxx]. This is stricter than parseLrc, which also accepts slips such
// as [0:12.34] so that imperfect files can still be merged.
const STRICT_TIMESTAMP = /^\[(\d{2,3}):(\d{2})(?:\.(\d{1,3}))?\]/;
// The start of something meant as a timestamp: a bracket, either width,
// then a digit.
const TIMESTAMP_START = /^[[［【]\s*\d/;
// Matches a tag line such as [ti:Title] or [offset:+100].
const METADATA = /^\[[a-zA-Z][^:\]]*:.*\]$/;
const FULL_WIDTH: Record<string, string> = {
  "［": "[",
  "］": "]",
  "【": "[",
  "】": "]",
  "：": ":",
  "．": ".",
  "。": ".",
};

function toHalfWidth(source: string): string {
  return source.replace(
    /[［］【】：．。]/g,
    (char) => FULL_WIDTH[char] ?? char,
  );
}

/**
 * Says what is wrong with something that starts like a timestamp but is not
 * one. If it becomes one once its symbols are half-width, those were the slip.
 */
function timestampProblem(rest: string): ProblemKind {
  return STRICT_TIMESTAMP.test(toHalfWidth(rest))
    ? "fullWidth"
    : "badTimestamp";
}

/**
 * Finds the lines of an LRC file that a music player may fail to read. Empty
 * lines and tag lines such as [ti:Title] are fine.
 */
export function checkLrcText(source: string): LrcProblem[] {
  const problems: LrcProblem[] = [];
  let previousTimeMs: number | null = null;

  source
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .forEach((rawLine, index) => {
      const lineNumber = index + 1;
      const add = (kind: ProblemKind, severity: "error" | "warning") =>
        problems.push({ lineNumber, kind, severity, lineText: rawLine });

      let rest = rawLine.trim();
      if (rest === "" || METADATA.test(rest)) {
        return;
      }

      // A line may repeat for several times: [00:10.00][01:10.00]text
      const times: number[] = [];
      let match = STRICT_TIMESTAMP.exec(rest);
      while (match !== null) {
        const seconds = Number(match[2]);
        if (seconds > 59) {
          add("secondsOver59", "error");
          return;
        }
        times.push(
          Number(match[1]) * 60_000 +
            seconds * 1000 +
            Number((match[3] ?? "").padEnd(3, "0")),
        );
        rest = rest.slice(match[0].length);
        match = STRICT_TIMESTAMP.exec(rest);
      }

      if (TIMESTAMP_START.test(rest)) {
        add(timestampProblem(rest), "error");
        return;
      }
      const firstTime = times[0];
      if (firstTime === undefined) {
        add("noTimestamp", "error");
        return;
      }
      // Only the first time counts, since a repeated line such as a chorus
      // lists later times on purpose.
      if (previousTimeMs !== null && firstTime < previousTimeMs) {
        add("outOfOrder", "warning");
      }
      previousTimeMs = firstTime;
    });

  return problems;
}
