import { formatTimestamp, type LyricLine, type ParsedLrc } from "./lrc";

/** The kinds of line that can be paired with an original line. */
export type PartnerKind = "translation" | "pronunciation";

/** An original line together with the lines matched to it. */
export interface MergedLine {
  timeMs: number;
  original: string;
  translation: string | null;
  pronunciation: string | null;
  /** The time the translation has in its own file, kept for when it is split off. */
  translationTimeMs: number | null;
  /** The time the pronunciation has in its own file. */
  pronunciationTimeMs: number | null;
  /**
   * Marked by hand as a line that stands alone: it has no translation or
   * pronunciation, and needs none, so it is not listed as missing one.
   */
  standalone: boolean;
}

/** A copyright notice, written as a line of its own. */
export interface Notice extends LyricLine {
  /** The time the notice has in the translation file. */
  sourceTimeMs: number;
}

/**
 * A translation or pronunciation line marked by hand as standing alone. It is
 * written as a line of its own, placed like a notice.
 */
export interface StandaloneLine extends Notice {
  kind: PartnerKind;
}

export interface MergeResult {
  metadata: string[];
  /** How far apart, at most, the times of one line's versions may be. */
  toleranceMs: number;
  /** Whether a translation file is part of the merge. */
  hasTranslation: boolean;
  /** Whether a pronunciation file is part of the merge. */
  hasPronunciation: boolean;
  lines: MergedLine[];
  /**
   * Copyright notices found in the translation file. Each is written as a
   * line of its own, at a time no original line uses.
   */
  notices: Notice[];
  /** Translation and pronunciation lines written as lines of their own. */
  standaloneLines: StandaloneLine[];
  /** Original lines with text for which no translation was close enough. */
  missingTranslation: LyricLine[];
  /**
   * Original lines whose only partner in the translation file was a copyright
   * notice, such as a title line. They may simply have no translation.
   */
  noticeInsteadOfTranslation: LyricLine[];
  /** Original lines with text for which no pronunciation was close enough. */
  missingPronunciation: LyricLine[];
  /** Translation lines that matched no original line; not in the output. */
  unusedTranslation: LyricLine[];
  /** Pronunciation lines that matched no original line; not in the output. */
  unusedPronunciation: LyricLine[];
}

// A translation file may carry a notice such as "TME享有本翻译作品的著作权".
// It translates nothing, so it must not be attached to an original line.
const COPYRIGHT_NOTICE = /著作[权權]|版[权權]/;

// A translation file marks a line it does not translate, such as "作词：…",
// with "//". Paired, it is kept, so the line counts as translated; left over,
// as when the original comes from another source without those lines, it
// says nothing worth a warning.
const isPlaceholder = (line: LyricLine) => line.text.trim() === "//";

interface Candidate {
  originalIndex: number;
  otherIndex: number;
  distanceMs: number;
}

/**
 * Pairs each original line with at most one line of the other file. The
 * closest pairs are settled first, so a line is never taken by a worse match
 * when a better one exists. Returns, for each original line, the index of its
 * partner or null.
 */
function matchByTime(
  original: LyricLine[],
  other: LyricLine[],
  toleranceMs: number,
): (number | null)[] {
  const candidates: Candidate[] = [];
  original.forEach((originalLine, originalIndex) => {
    other.forEach((otherLine, otherIndex) => {
      const distanceMs = Math.abs(originalLine.timeMs - otherLine.timeMs);
      if (distanceMs <= toleranceMs) {
        candidates.push({ originalIndex, otherIndex, distanceMs });
      }
    });
  });
  // Ties go to the earlier lines, which keeps both files in order.
  candidates.sort(
    (a, b) =>
      a.distanceMs - b.distanceMs ||
      a.originalIndex - b.originalIndex ||
      a.otherIndex - b.otherIndex,
  );

  const partnerOf: (number | null)[] = original.map(() => null);
  const otherTaken = new Set<number>();
  for (const { originalIndex, otherIndex } of candidates) {
    if (partnerOf[originalIndex] === null && !otherTaken.has(otherIndex)) {
      partnerOf[originalIndex] = otherIndex;
      otherTaken.add(otherIndex);
    }
  }
  return partnerOf;
}

function unusedLines(
  other: LyricLine[],
  partnerOf: (number | null)[],
): LyricLine[] {
  const used = new Set(partnerOf);
  return other.filter((line, index) => !used.has(index) && line.text !== "");
}

/**
 * Gives a notice a time of its own. Players join lines that share a
 * timestamp, so a notice written at an original line's time is moved halfway
 * towards the next original line. `sourceTimeMs` is the notice's time in the
 * translation file, when it is placed by another time.
 */
export function placeNotice(
  notice: LyricLine,
  lines: MergedLine[],
  sourceTimeMs = notice.timeMs,
): Notice {
  const written = formatTimestamp(notice.timeMs);
  const sharesTime = lines.find(
    (line) => formatTimestamp(line.timeMs) === written,
  );
  if (sharesTime === undefined) {
    return { ...notice, sourceTimeMs };
  }
  const next = lines.find((line) => line.timeMs > sharesTime.timeMs);
  const timeMs =
    next === undefined
      ? sharesTime.timeMs + 1000
      : Math.round((sharesTime.timeMs + next.timeMs) / 2);
  return { timeMs, text: notice.text, sourceTimeMs };
}

/**
 * Works out which original lines lack a translation or pronunciation. It is
 * run after the merge and again after every edit by hand.
 */
export function withMissingLines(result: MergeResult): MergeResult {
  // An empty original line is a pause in the song, and a standalone line
  // was marked as needing none, so neither needs a partner.
  const sungLines = result.lines.filter(
    (line) => line.original !== "" && !line.standalone,
  );
  const asLyricLine = (line: MergedLine): LyricLine => ({
    timeMs: line.timeMs,
    text: line.original,
  });
  // Without a translation file, no line is missing a translation.
  const untranslated = result.hasTranslation
    ? sungLines.filter((line) => line.translation === null)
    : [];
  const isNearNotice = (line: MergedLine) =>
    result.notices.some(
      (notice) =>
        Math.abs(notice.sourceTimeMs - line.timeMs) <= result.toleranceMs,
    );
  return {
    ...result,
    missingTranslation: untranslated
      .filter((line) => !isNearNotice(line))
      .map(asLyricLine),
    noticeInsteadOfTranslation: untranslated
      .filter(isNearNotice)
      .map(asLyricLine),
    missingPronunciation: result.hasPronunciation
      ? sungLines.filter((line) => line.pronunciation === null).map(asLyricLine)
      : [],
  };
}

/**
 * Merges a translation, a pronunciation, or both into the original lyrics.
 * Lines whose times differ by at most `toleranceMs` count as the same line
 * and take the original's time.
 */
export function mergeLyrics(
  original: ParsedLrc,
  translationFile: ParsedLrc | null,
  pronunciation: ParsedLrc | null,
  toleranceMs: number,
): MergeResult {
  const isNotice = (line: LyricLine) => COPYRIGHT_NOTICE.test(line.text);
  const translationLines = translationFile?.lines ?? [];
  const notices = translationLines.filter(isNotice);
  const translation: ParsedLrc = {
    metadata: translationFile?.metadata ?? [],
    lines: translationLines.filter((line) => !isNotice(line)),
  };

  const translationPartner = matchByTime(
    original.lines,
    translation.lines,
    toleranceMs,
  );
  const pronunciationPartner =
    pronunciation === null
      ? null
      : matchByTime(original.lines, pronunciation.lines, toleranceMs);

  const partner = (
    other: ParsedLrc | null,
    partnerOf: (number | null)[] | null,
    originalIndex: number,
  ): LyricLine | null => {
    const otherIndex = partnerOf?.[originalIndex] ?? null;
    return otherIndex === null ? null : (other?.lines[otherIndex] ?? null);
  };

  const lines: MergedLine[] = original.lines.map((line, index) => {
    const translationLine = partner(translation, translationPartner, index);
    const pronunciationLine = partner(
      pronunciation,
      pronunciationPartner,
      index,
    );
    return {
      timeMs: line.timeMs,
      original: line.text,
      translation: translationLine?.text ?? null,
      pronunciation: pronunciationLine?.text ?? null,
      translationTimeMs: translationLine?.timeMs ?? null,
      pronunciationTimeMs: pronunciationLine?.timeMs ?? null,
      standalone: false,
    };
  });

  return withMissingLines({
    metadata: original.metadata,
    toleranceMs,
    hasTranslation: translationFile !== null,
    hasPronunciation: pronunciation !== null,
    lines,
    notices: notices.map((notice) => placeNotice(notice, lines)),
    standaloneLines: [],
    missingTranslation: [],
    noticeInsteadOfTranslation: [],
    missingPronunciation: [],
    unusedTranslation: unusedLines(
      translation.lines,
      translationPartner,
    ).filter((line) => !isPlaceholder(line)),
    unusedPronunciation:
      pronunciation === null || pronunciationPartner === null
        ? []
        : unusedLines(pronunciation.lines, pronunciationPartner),
  });
}

/**
 * The texts written for one merged line, in order. An empty original line is
 * a pause and is written alone.
 */
export function mergedLineTexts(line: MergedLine): string[] {
  return line.original === ""
    ? [""]
    : [line.original, line.translation, line.pronunciation].filter(
        (text) => text !== null,
      );
}

/**
 * Writes the merged lyrics as LRC text. The versions of a line are written
 * as consecutive lines with the same timestamp, which is how players such as
 * Salt Player recognise them as one line.
 */
export function formatMergedLrc(result: MergeResult): string {
  const groups = result.lines.map((line) => ({
    timeMs: line.timeMs,
    texts: mergedLineTexts(line),
  }));
  for (const notice of [...result.notices, ...result.standaloneLines]) {
    groups.push({ timeMs: notice.timeMs, texts: [notice.text] });
  }
  // The sort is stable, so a notice follows an original line of equal time.
  groups.sort((a, b) => a.timeMs - b.timeMs);

  const output: string[] = [...result.metadata];
  for (const group of groups) {
    const timestamp = formatTimestamp(group.timeMs);
    for (const text of group.texts) {
      output.push(timestamp + text);
    }
  }
  return output.join("\n") + "\n";
}
