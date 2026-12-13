import type { LyricLine } from "./lrc";
import {
  placeNotice,
  withMissingLines,
  type MergedLine,
  type MergeResult,
  type PartnerKind,
} from "./merge";

export type { PartnerKind };

/**
 * One change made by hand. Lines are named by their text and the time they
 * have in their own file, which stays the same however often they move.
 */
export type Edit =
  /** Joins a left-out line to an original line, taking the original's time. */
  | { type: "pair"; kind: PartnerKind; line: LyricLine; originalIndex: number }
  /** Takes a line off an original line, leaving it out at its own time. */
  | { type: "split"; kind: PartnerKind; originalIndex: number }
  /** Turns a translation line, paired or left out, into a copyright notice. */
  | { type: "markNotice"; line: LyricLine }
  /** Turns a copyright notice back into a left-out translation line. */
  | { type: "unmarkNotice"; line: LyricLine }
  /** Marks an original line with no partner as standing alone, or unmarks it. */
  | { type: "standaloneOriginal"; originalIndex: number; standalone: boolean }
  /** Writes a left-out line as a line of its own. */
  | { type: "markStandalone"; kind: PartnerKind; line: LyricLine }
  /** Turns a standalone line back into a left-out line. */
  | { type: "unmarkStandalone"; kind: PartnerKind; line: LyricLine };

const sameLine = (a: LyricLine, b: LyricLine) =>
  a.timeMs === b.timeMs && a.text === b.text;

const UNUSED_KEY = {
  translation: "unusedTranslation",
  pronunciation: "unusedPronunciation",
} as const;

const TIME_KEY = {
  translation: "translationTimeMs",
  pronunciation: "pronunciationTimeMs",
} as const;

function without(lines: LyricLine[], line: LyricLine): LyricLine[] {
  const index = lines.findIndex((other) => sameLine(other, line));
  return index === -1
    ? lines
    : [...lines.slice(0, index), ...lines.slice(index + 1)];
}

function withLine(lines: LyricLine[], line: LyricLine): LyricLine[] {
  return [...lines, line].sort((a, b) => a.timeMs - b.timeMs);
}

/** The line of this kind on an original line, at its own time, if any. */
export function partnerLine(
  merged: MergedLine,
  kind: PartnerKind,
): LyricLine | null {
  const text = merged[kind];
  const timeMs = merged[TIME_KEY[kind]];
  return text === null || timeMs === null ? null : { timeMs, text };
}

/**
 * Whether an original line can be marked as standing alone: it has words and
 * nothing paired with it. A line already marked always can, to be unmarked.
 */
export function canStandAlone(merged: MergedLine): boolean {
  return (
    merged.original !== "" &&
    merged.translation === null &&
    merged.pronunciation === null
  );
}

function replaceLine(
  result: MergeResult,
  originalIndex: number,
  changes: Partial<MergedLine>,
): MergedLine[] {
  return result.lines.map((merged, index) =>
    index === originalIndex ? { ...merged, ...changes } : merged,
  );
}

function pair(
  result: MergeResult,
  kind: PartnerKind,
  line: LyricLine,
  originalIndex: number,
): MergeResult | null {
  const target = result.lines[originalIndex];
  const unused = result[UNUSED_KEY[kind]];
  if (
    target === undefined ||
    target.original === "" ||
    !unused.some((other) => sameLine(other, line))
  ) {
    return null;
  }
  // A line already on the original is left out in its place.
  const displaced = partnerLine(target, kind);
  const nowUnused = without(unused, line);
  return {
    ...result,
    // A line with a partner no longer stands alone.
    lines: replaceLine(result, originalIndex, {
      [kind]: line.text,
      [TIME_KEY[kind]]: line.timeMs,
      standalone: false,
    }),
    [UNUSED_KEY[kind]]:
      displaced === null ? nowUnused : withLine(nowUnused, displaced),
  };
}

function split(
  result: MergeResult,
  kind: PartnerKind,
  originalIndex: number,
): MergeResult | null {
  const target = result.lines[originalIndex];
  const line = target === undefined ? null : partnerLine(target, kind);
  if (line === null) {
    return null;
  }
  return {
    ...result,
    lines: replaceLine(result, originalIndex, {
      [kind]: null,
      [TIME_KEY[kind]]: null,
    }),
    [UNUSED_KEY[kind]]: withLine(result[UNUSED_KEY[kind]], line),
  };
}

function markNotice(result: MergeResult, line: LyricLine): MergeResult | null {
  const pairedIndex = result.lines.findIndex((merged) => {
    const translation = partnerLine(merged, "translation");
    return translation !== null && sameLine(translation, line);
  });
  const isLeftOut = result.unusedTranslation.some((other) =>
    sameLine(other, line),
  );
  if (pairedIndex === -1 && !isLeftOut) {
    return null;
  }
  const pairedWith = result.lines[pairedIndex];
  if (pairedWith === undefined) {
    // A left-out line is not near any original line, so it keeps its time.
    return {
      ...result,
      notices: [...result.notices, placeNotice(line, result.lines)],
      unusedTranslation: without(result.unusedTranslation, line),
    };
  }
  // A paired line is placed by its original line's time, as if the notice
  // had been written there, so it is not shown only a moment after it.
  return {
    ...result,
    lines: replaceLine(result, pairedIndex, {
      translation: null,
      translationTimeMs: null,
    }),
    notices: [
      ...result.notices,
      placeNotice(
        { timeMs: pairedWith.timeMs, text: line.text },
        result.lines,
        line.timeMs,
      ),
    ],
  };
}

function unmarkNotice(
  result: MergeResult,
  line: LyricLine,
): MergeResult | null {
  const index = result.notices.findIndex(
    (notice) =>
      notice.sourceTimeMs === line.timeMs && notice.text === line.text,
  );
  if (index === -1) {
    return null;
  }
  return {
    ...result,
    notices: result.notices.filter((_, other) => other !== index),
    unusedTranslation: withLine(result.unusedTranslation, line),
  };
}

function standaloneOriginal(
  result: MergeResult,
  originalIndex: number,
  standalone: boolean,
): MergeResult | null {
  const target = result.lines[originalIndex];
  if (
    target === undefined ||
    !canStandAlone(target) ||
    target.standalone === standalone
  ) {
    return null;
  }
  return {
    ...result,
    lines: replaceLine(result, originalIndex, { standalone }),
  };
}

function markStandalone(
  result: MergeResult,
  kind: PartnerKind,
  line: LyricLine,
): MergeResult | null {
  const unused = result[UNUSED_KEY[kind]];
  if (!unused.some((other) => sameLine(other, line))) {
    return null;
  }
  return {
    ...result,
    standaloneLines: [
      ...result.standaloneLines,
      { ...placeNotice(line, result.lines), kind },
    ],
    [UNUSED_KEY[kind]]: without(unused, line),
  };
}

function unmarkStandalone(
  result: MergeResult,
  kind: PartnerKind,
  line: LyricLine,
): MergeResult | null {
  const index = result.standaloneLines.findIndex(
    (standalone) =>
      standalone.kind === kind &&
      standalone.sourceTimeMs === line.timeMs &&
      standalone.text === line.text,
  );
  if (index === -1) {
    return null;
  }
  return {
    ...result,
    standaloneLines: result.standaloneLines.filter(
      (_, other) => other !== index,
    ),
    [UNUSED_KEY[kind]]: withLine(result[UNUSED_KEY[kind]], line),
  };
}

/**
 * Applies one edit. Returns the result unchanged when the edit no longer
 * fits it, such as after a re-merge.
 */
export function applyEdit(result: MergeResult, edit: Edit): MergeResult {
  let edited: MergeResult | null;
  switch (edit.type) {
    case "pair":
      edited = pair(result, edit.kind, edit.line, edit.originalIndex);
      break;
    case "split":
      edited = split(result, edit.kind, edit.originalIndex);
      break;
    case "markNotice":
      edited = markNotice(result, edit.line);
      break;
    case "unmarkNotice":
      edited = unmarkNotice(result, edit.line);
      break;
    case "standaloneOriginal":
      edited = standaloneOriginal(result, edit.originalIndex, edit.standalone);
      break;
    case "markStandalone":
      edited = markStandalone(result, edit.kind, edit.line);
      break;
    case "unmarkStandalone":
      edited = unmarkStandalone(result, edit.kind, edit.line);
      break;
  }
  return edited === null ? result : withMissingLines(edited);
}

/** Applies edits in the order they were made. */
export function applyEdits(result: MergeResult, edits: Edit[]): MergeResult {
  return edits.reduce(applyEdit, result);
}
