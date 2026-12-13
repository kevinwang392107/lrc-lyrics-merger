import { describe, expect, it } from "vitest";
import { formatTimestamp, parseLrc } from "./lrc";
import { formatMergedLrc, mergeLyrics } from "./merge";

/*
 * Simulated songs whose correct merge is known in advance.
 *
 * Each song is first made as a list of true lines, then written out as the
 * separate original, translation and pronunciation files a user would bring,
 * with the untidiness real files have. The merge of those files is compared
 * with the answer worked out from the true lines.
 *
 * What the files look like follows what the owner sees in their own lyrics
 * (2026-11-16): translation and pronunciation lines are off by at most
 * 00:00.10, lines are not missing, Chinese songs have no translation, and an
 * English line in a Japanese song is either skipped by the translation or
 * translated, never repeated. Rarer untidiness the merge also handles (a
 * missing line, a line further off than the tolerance) is mixed into some
 * songs. All lyrics are made up.
 */

const SONG_COUNT = 500;
const TOLERANCE_MS = 500;
/** How far a translation or pronunciation line may be from its original. */
const USUAL_OFFSET_MS = 100;
/** Lines are at least this far apart, so the right partner is never in doubt. */
const MIN_GAP_MS = 2000;
const NOTICE = "TME享有本翻译作品的著作权";

/** A small seeded random number generator (mulberry32), so a song can be remade. */
function randomFrom(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    /** A whole number from `low` to `high`, both included. */
    int: (low: number, high: number) =>
      low + Math.floor(next() * (high - low + 1)),
    chance: (probability: number) => next() < probability,
  };
}
type Random = ReturnType<typeof randomFrom>;

/** A time offset in whole hundredths, as LRC files write them. */
function offset(random: Random, lowMs: number, highMs: number): number {
  const sign = random.chance(0.5) ? 1 : -1;
  return sign * random.int(lowMs / 10, highMs / 10) * 10;
}

/** What happens to one line of the translation or pronunciation file. */
type Fate = "matched" | "missing" | "tooFar";

interface TrueLine {
  timeMs: number;
  original: string;
  /** The line's translation, or null if the translation file skips it. */
  translation: string | null;
  pronunciation: string | null;
  translationFate: Fate;
  pronunciationFate: Fate;
  translationOffsetMs: number;
  pronunciationOffsetMs: number;
}

interface Song {
  description: string[];
  metadata: string[];
  title: { timeMs: number; text: string } | null;
  /** Whether the translation file carries a copyright notice at the title. */
  noticeOffsetMs: number | null;
  lines: TrueLine[];
  hasTranslation: boolean;
  hasPronunciation: boolean;
}

/** Makes one song: what is sung when, and how each file will differ. */
function makeSong(random: Random): Song {
  const isChinese = random.chance(0.2);
  const hasTranslation = !isChinese;
  const hasPronunciation = isChinese || random.chance(0.8);
  const skipsEnglish = random.chance(0.5);
  const untidy = random.chance(0.3);
  const description = [
    isChinese ? "Chinese song" : "Japanese song",
    hasTranslation ? "with translation" : "no translation",
    hasPronunciation ? "with pronunciation" : "no pronunciation",
  ];
  if (hasTranslation) {
    description.push(
      skipsEnglish
        ? "translation skips English lines"
        : "translation translates English lines",
    );
  }
  if (untidy) {
    description.push("rare untidiness mixed in");
  }

  let timeMs = random.int(0, 300) * 10;
  const title = random.chance(0.6) ? { timeMs, text: "测试歌曲 - 无名" } : null;
  const noticeOffsetMs =
    title !== null && hasTranslation && random.chance(0.5)
      ? // Often exactly at the title, as in TME's files, and never before
        // the start of the song.
        random.chance(0.5)
        ? 0
        : Math.max(-title.timeMs, offset(random, 10, USUAL_OFFSET_MS))
      : null;
  if (title !== null) {
    description.push(
      noticeOffsetMs === null
        ? "title line"
        : `title line with a copyright notice ${noticeOffsetMs} ms from it`,
    );
  }

  const fateFor = (): Fate =>
    untidy && random.chance(0.1)
      ? random.chance(0.5)
        ? "missing"
        : "tooFar"
      : "matched";
  const lines: TrueLine[] = [];
  const lineCount = random.int(5, 40);
  for (let number = 1; number <= lineCount; number++) {
    timeMs += random.int(MIN_GAP_MS / 10, 800) * 10;
    if (random.chance(0.05)) {
      // An empty line is a pause; only the original file has it.
      lines.push({
        timeMs,
        original: "",
        translation: null,
        pronunciation: null,
        translationFate: "missing",
        pronunciationFate: "missing",
        translationOffsetMs: 0,
        pronunciationOffsetMs: 0,
      });
      continue;
    }
    const isEnglish = !isChinese && random.chance(0.1);
    const original = isChinese
      ? `中文第${number}行`
      : isEnglish
        ? `English line ${number}`
        : `歌詞${number}行目`;
    const translation = isChinese
      ? null
      : isEnglish
        ? skipsEnglish
          ? null
          : `英文第${number}行`
        : `第${number}行歌词`;
    const pronunciation = isChinese
      ? `zhong wen di ${number} hang`
      : isEnglish
        ? original
        : `ka shi ${number} gyo u me`;
    const translationFate = translation === null ? "missing" : fateFor();
    const pronunciationFate = fateFor();
    const offsetFor = (fate: Fate) =>
      fate === "tooFar"
        ? offset(random, TOLERANCE_MS + 100, TOLERANCE_MS + 400)
        : offset(random, 0, USUAL_OFFSET_MS);
    lines.push({
      timeMs,
      original,
      translation,
      pronunciation,
      translationFate,
      pronunciationFate,
      translationOffsetMs: offsetFor(translationFate),
      pronunciationOffsetMs: offsetFor(pronunciationFate),
    });
  }
  return {
    description,
    metadata: ["[ti:测试歌曲]"],
    title,
    noticeOffsetMs,
    lines,
    hasTranslation,
    hasPronunciation,
  };
}

function lrc(lines: { timeMs: number; text: string }[]): string {
  return lines
    .map((line) => formatTimestamp(line.timeMs) + line.text)
    .join("\n");
}

/** The three files a user would bring for this song. */
function writeFiles(song: Song) {
  const titleLines = song.title === null ? [] : [song.title];
  const original =
    song.metadata.join("\n") +
    "\n" +
    lrc([
      ...titleLines,
      ...song.lines.map((line) => ({
        timeMs: line.timeMs,
        text: line.original,
      })),
    ]);

  const otherFile = (
    textOf: (line: TrueLine) => string | null,
    fateOf: (line: TrueLine) => Fate,
    offsetOf: (line: TrueLine) => number,
  ) =>
    song.lines.flatMap((line) => {
      const text = textOf(line);
      return text === null || line.original === "" || fateOf(line) === "missing"
        ? []
        : [{ timeMs: line.timeMs + offsetOf(line), text }];
    });

  let translation: string | null = null;
  if (song.hasTranslation) {
    const titleLine =
      song.title === null
        ? []
        : song.noticeOffsetMs === null
          ? [song.title]
          : [{ timeMs: song.title.timeMs + song.noticeOffsetMs, text: NOTICE }];
    translation = lrc([
      ...titleLine,
      ...otherFile(
        (line) => line.translation,
        (line) => line.translationFate,
        (line) => line.translationOffsetMs,
      ),
    ]);
  }

  const pronunciation = song.hasPronunciation
    ? lrc([
        ...titleLines,
        ...otherFile(
          (line) => line.pronunciation,
          (line) => line.pronunciationFate,
          (line) => line.pronunciationOffsetMs,
        ),
      ])
    : null;
  return { original, translation, pronunciation };
}

/** The merged file and warnings the app should produce, from the true lines. */
function expectedMerge(song: Song) {
  const groups: { timeMs: number; texts: string[] }[] = [];
  const missingTranslation: string[] = [];
  const noticeInsteadOfTranslation: string[] = [];
  const missingPronunciation: string[] = [];
  const unusedTranslation: string[] = [];
  const unusedPronunciation: string[] = [];

  if (song.title !== null) {
    const texts = [song.title.text];
    if (song.hasTranslation) {
      if (song.noticeOffsetMs === null) {
        texts.push(song.title.text);
      } else {
        noticeInsteadOfTranslation.push(song.title.text);
      }
    }
    if (song.hasPronunciation) {
      texts.push(song.title.text);
    }
    groups.push({ timeMs: song.title.timeMs, texts });
  }

  for (const line of song.lines) {
    if (line.original === "") {
      groups.push({ timeMs: line.timeMs, texts: [""] });
      continue;
    }
    const texts = [line.original];
    if (song.hasTranslation) {
      if (line.translationFate === "matched" && line.translation !== null) {
        texts.push(line.translation);
      } else {
        missingTranslation.push(line.original);
        if (line.translationFate === "tooFar" && line.translation !== null) {
          unusedTranslation.push(line.translation);
        }
      }
    }
    if (song.hasPronunciation && line.pronunciation !== null) {
      if (line.pronunciationFate === "matched") {
        texts.push(line.pronunciation);
      } else {
        missingPronunciation.push(line.original);
        if (line.pronunciationFate === "tooFar") {
          unusedPronunciation.push(line.pronunciation);
        }
      }
    }
    groups.push({ timeMs: line.timeMs, texts });
  }

  if (song.title !== null && song.noticeOffsetMs !== null) {
    // A notice written at the title's time is moved halfway to the next
    // line, so players show it as a line of its own; otherwise it keeps the
    // time it already has.
    const noticeTimeMs = song.title.timeMs + song.noticeOffsetMs;
    const sharesTitleTime =
      formatTimestamp(noticeTimeMs) === formatTimestamp(song.title.timeMs);
    const nextTimeMs = song.lines[0]?.timeMs ?? song.title.timeMs + 2000;
    groups.push({
      timeMs: sharesTitleTime
        ? Math.round((song.title.timeMs + nextTimeMs) / 2)
        : noticeTimeMs,
      texts: [NOTICE],
    });
    groups.sort((a, b) => a.timeMs - b.timeMs);
  }

  const merged =
    [
      ...song.metadata,
      ...groups.flatMap((group) =>
        group.texts.map((text) => formatTimestamp(group.timeMs) + text),
      ),
    ].join("\n") + "\n";
  return {
    merged,
    missingTranslation,
    noticeInsteadOfTranslation,
    missingPronunciation,
    unusedTranslation,
    unusedPronunciation,
  };
}

const baseSeed = Number(process.env.SIMULATION_SEED ?? Date.now() % 1_000_000);

describe(`${SONG_COUNT} simulated songs (SIMULATION_SEED=${baseSeed})`, () => {
  it("merge into exactly the lines and warnings known in advance", () => {
    for (let songNumber = 0; songNumber < SONG_COUNT; songNumber++) {
      const song = makeSong(randomFrom(baseSeed * 1000 + songNumber));
      const files = writeFiles(song);
      const result = mergeLyrics(
        parseLrc(files.original),
        files.translation === null ? null : parseLrc(files.translation),
        files.pronunciation === null ? null : parseLrc(files.pronunciation),
        TOLERANCE_MS,
      );
      const texts = (lines: { text: string }[]) => lines.map((l) => l.text);
      const actual = {
        merged: formatMergedLrc(result),
        missingTranslation: texts(result.missingTranslation),
        noticeInsteadOfTranslation: texts(result.noticeInsteadOfTranslation),
        missingPronunciation: texts(result.missingPronunciation),
        unusedTranslation: texts(result.unusedTranslation),
        unusedPronunciation: texts(result.unusedPronunciation),
      };
      const why = [
        `Song ${songNumber} of SIMULATION_SEED=${baseSeed}: ${song.description.join(", ")}.`,
        "Original file:",
        files.original,
        "Translation file:",
        files.translation ?? "(none)",
        "Pronunciation file:",
        files.pronunciation ?? "(none)",
      ].join("\n");
      expect(actual, why).toEqual(expectedMerge(song));
    }
  });
});
