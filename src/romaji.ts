import type { IpadicFeatures } from "kuromoji";
import { formatTimestamp, type LyricLine, type ParsedLrc } from "./lrc";
import {
  parseWordTimes,
  withoutWordTimes,
  type TimedText,
  type WordTime,
} from "./wordTiming";

/** Turns one line of text into the words of a Japanese dictionary. */
export type Tokenize = (text: string) => IpadicFeatures[];

// Kana and kanji. A line without any is left as it is, such as English.
const JAPANESE = /[぀-ヿ㐀-鿿豈-﫿ｦ-ﾟ]/;

// Two-kana sounds, tried before single kana.
// prettier-ignore
const KANA_PAIRS: Record<string, string> = {
  きゃ: "kya", きゅ: "kyu", きょ: "kyo",
  ぎゃ: "gya", ぎゅ: "gyu", ぎょ: "gyo",
  しゃ: "sha", しゅ: "shu", しょ: "sho", しぇ: "she",
  じゃ: "ja", じゅ: "ju", じょ: "jo", じぇ: "je",
  ちゃ: "cha", ちゅ: "chu", ちょ: "cho", ちぇ: "che",
  ぢゃ: "ja", ぢゅ: "ju", ぢょ: "jo",
  にゃ: "nya", にゅ: "nyu", にょ: "nyo",
  ひゃ: "hya", ひゅ: "hyu", ひょ: "hyo",
  びゃ: "bya", びゅ: "byu", びょ: "byo",
  ぴゃ: "pya", ぴゅ: "pyu", ぴょ: "pyo",
  みゃ: "mya", みゅ: "myu", みょ: "myo",
  りゃ: "rya", りゅ: "ryu", りょ: "ryo",
  ふぁ: "fa", ふぃ: "fi", ふぇ: "fe", ふぉ: "fo",
  てぃ: "ti", でぃ: "di", とぅ: "tu", どぅ: "du",
  うぃ: "wi", うぇ: "we", うぉ: "wo",
  つぁ: "tsa", つぃ: "tsi", つぇ: "tse", つぉ: "tso",
  ゔぁ: "va", ゔぃ: "vi", ゔぇ: "ve", ゔぉ: "vo",
};

// prettier-ignore
const KANA: Record<string, string> = {
  あ: "a", い: "i", う: "u", え: "e", お: "o",
  か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
  が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go",
  さ: "sa", し: "shi", す: "su", せ: "se", そ: "so",
  ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
  た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
  だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do",
  な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no",
  は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
  ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo",
  ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po",
  ま: "ma", み: "mi", む: "mu", め: "me", も: "mo",
  や: "ya", ゆ: "yu", よ: "yo",
  ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro",
  わ: "wa", ゐ: "i", ゑ: "e", を: "wo", ん: "n", ゔ: "vu",
  ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o",
  ゃ: "ya", ゅ: "yu", ょ: "yo", ゎ: "wa",
};

// Japanese punctuation written the way romaji text usually is.
// prettier-ignore
const PUNCTUATION: Record<string, string> = {
  "、": ",", "。": ".", "，": ",", "．": ".", "！": "!", "？": "?",
  "～": "~", "〜": "~", "・": " ", "（": "(", "）": ")",
};

function toHiragana(kana: string): string {
  // Katakana ァ–ヶ sit exactly 0x60 above their hiragana.
  return kana.replace(/[ァ-ヶ]/g, (char) =>
    String.fromCharCode(char.charCodeAt(0) - 0x60),
  );
}

/**
 * A character to spell, with the index in the line of the character it comes
 * from. A kanji's reading has several kana that all come from the kanji.
 */
interface SourcedChar {
  char: string;
  source: number;
}

/** A syllable of romaji, with the index in the line it comes from. */
interface Syllable {
  text: string;
  source: number;
}

/**
 * Spells kana in romaji one syllable at a time. Long vowels follow the kana
 * (とうきょう is "to u kyo u"), a two-kana sound such as しゃ is one syllable,
 * っ is written as an apostrophe and the consonant after it (まって is
 * "ma 't te"), and ー repeats the vowel before it as a syllable of its own.
 * Text that is not kana, such as punctuation, joins the syllable before it
 * unchanged.
 */
function spellSyllables(chars: SourcedChar[]): Syllable[] {
  const hiragana = chars.map(({ char }) => toHiragana(char));
  const syllables: Syllable[] = [];
  // Where a っ waiting for the consonant it doubles came from.
  let doubledFrom: number | null = null;
  let index = 0;
  while (index < chars.length) {
    const char = hiragana[index] ?? "";
    const source = chars[index]?.source ?? 0;
    const pair = char + (hiragana[index + 1] ?? "");
    let sound: string;
    if (KANA_PAIRS[pair] !== undefined) {
      sound = KANA_PAIRS[pair];
      index += 2;
    } else {
      index += 1;
      if (char === "っ") {
        doubledFrom = source;
        continue;
      }
      if (char === "ー") {
        sound = /[aeiou]$/.exec(syllables.at(-1)?.text ?? "")?.[0] ?? "";
      } else if (KANA[char] !== undefined) {
        sound = KANA[char];
      } else {
        const last = syllables.at(-1);
        if (last !== undefined) {
          last.text += char;
        } else {
          syllables.push({ text: char, source });
        }
        continue;
      }
    }
    // っ is a syllable of its own, written as an apostrophe and the consonant
    // it doubles, so each kana has its own piece of romaji. At the end or
    // before a vowel there is no consonant to double, so it is left out.
    if (doubledFrom !== null && /^[bcdfghjkmprstvwz]/.test(sound)) {
      syllables.push({
        text: `'${sound.startsWith("ch") ? "t" : sound.charAt(0)}`,
        source: doubledFrom,
      });
    }
    doubledFrom = null;
    if (sound !== "") {
      syllables.push({ text: sound, source });
    }
  }
  return syllables;
}

/** Spells kana in romaji with a space between syllables (むなしく is "mu na shi ku"). */
export function kanaToRomaji(kana: string): string {
  return spellSyllables([...kana].map((char) => ({ char, source: 0 })))
    .map((syllable) => syllable.text)
    .join(" ");
}

/**
 * How a word sounds, in kana. Text that is not Japanese, and punctuation, is
 * returned as it is, since spelling it in romaji leaves it unchanged.
 */
function tokenKana(token: IpadicFeatures): string {
  const surface = token.surface_form;
  if (token.pos === "記号") {
    return PUNCTUATION[surface] ?? surface;
  }
  if (!JAPANESE.test(surface)) {
    return surface;
  }
  // These three particles are said differently from how they are spelled.
  if (token.pos === "助詞") {
    const spoken = { は: "わ", へ: "え", を: "を" }[surface];
    if (spoken !== undefined) {
      return spoken;
    }
  }
  return token.reading !== undefined && token.reading !== "*"
    ? token.reading
    : surface;
}

// Kana as written in a word, including the long-vowel mark.
const KANA_RUN = /[ぁ-ゖァ-ヺー]+|[^ぁ-ゖァ-ヺー]+/g;

/**
 * Which character of the word each kana of its reading comes from, counted
 * from the word's start. Kana written in the word come from themselves; the
 * reading of a kanji, or of several kanji in a row (喝采 is かっさい), comes
 * from the first of them. A reading that does not line up with the word,
 * such as a particle said differently from how it is written, all comes from
 * the word's first character.
 */
function readingSources(surface: string, kana: string): number[] {
  const runs = surface.match(KANA_RUN) ?? [];
  const isKana = (run: string) => /^[ぁ-ゖァ-ヺー]/.test(run);
  const pattern = new RegExp(
    `^${runs.map((run) => (isKana(run) ? toHiragana(run) : "(.+?)")).join("")}$`,
  );
  const match = pattern.exec(toHiragana(kana));
  if (match === null) {
    return [...kana].map(() => 0);
  }
  const sources: number[] = [];
  let surfaceIndex = 0;
  let group = 1;
  for (const run of runs) {
    if (isKana(run)) {
      for (let offset = 0; offset < run.length; offset += 1) {
        sources.push(surfaceIndex + offset);
      }
    } else {
      const reading = match[group] ?? "";
      group += 1;
      for (let offset = 0; offset < reading.length; offset += 1) {
        sources.push(surfaceIndex);
      }
    }
    surfaceIndex += run.length;
  }
  return sources;
}

/** The characters to spell for one dictionary word starting at `start`. */
function tokenChars(token: IpadicFeatures, start: number): SourcedChar[] {
  const surface = token.surface_form;
  const kana = tokenKana(token);
  const sources =
    JAPANESE.test(surface) && token.pos !== "記号"
      ? readingSources(surface, kana)
      : // Text kept as it is lines up character by character; punctuation
        // written differently comes from its first character.
        [...kana].map((_, index) =>
          kana.length === surface.length ? index : 0,
        );
  return [...kana].map((char, index) => ({
    char,
    source: start + (sources[index] ?? 0),
  }));
}

/**
 * Splits a line into the words written with a space between them, each as
 * its syllables. Punctuation joins the syllable before it, and text that is
 * not Japanese keeps its own spacing. A word ending in っ is spelled together
 * with the next one, since っ doubles the sound that follows (待って is
 * "ma 't te"); words are spelled in kana first for this reason.
 */
function romanizeWords(tokens: IpadicFeatures[]): Syllable[][] {
  const words: SourcedChar[][] = [];
  let start = 0;
  let spaceInText = false;
  let afterOpeningBracket = false;
  let previousJapanese = false;
  for (const token of tokens) {
    const surface = token.surface_form;
    const tokenStart = start;
    start += surface.length;
    if (surface.trim() === "" || token.pos_detail_1 === "空白") {
      spaceInText = true;
      continue;
    }
    const japanese = JAPANESE.test(surface);
    const lastWord = words.at(-1);
    const joins =
      afterOpeningBracket ||
      (token.pos === "記号" && token.pos_detail_1 !== "括弧開") ||
      (!japanese && !previousJapanese) ||
      /[っッ]/.test(lastWord?.at(-1)?.char ?? "");
    const chars = tokenChars(token, tokenStart);
    if (lastWord !== undefined && joins && !spaceInText) {
      lastWord.push(...chars);
    } else {
      words.push(chars);
    }
    afterOpeningBracket = token.pos_detail_1 === "括弧開";
    previousJapanese = japanese;
    spaceInText = false;
  }
  return words.map(spellSyllables);
}

const tidySpaces = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * Writes a line in romaji with a space between syllables, which the owner found
 * clearer than whole words.
 */
export function romanizeTokens(tokens: IpadicFeatures[]): string {
  return tidySpaces(
    romanizeWords(tokens)
      .map((word) => word.map((syllable) => syllable.text).join(" "))
      .join(" "),
  );
}

/**
 * Writes a word-by-word line in romaji, keeping its timing: each syllable
 * takes the time tag of the character it comes from, written before it the
 * first time that tag is reached (`<00:04.656>ho no o <00:05.025>wo`). The
 * reading of several kanji in a row takes the first one's tag, and a tag at
 * the end of the line stays at the end.
 */
export function romanizeTimedTokens(
  tokens: IpadicFeatures[],
  timed: TimedText,
): string {
  // The tag in effect at a character: the last one written before it.
  const tagAt = (source: number): WordTime | null => {
    let found: WordTime | null = null;
    for (const time of timed.times) {
      if (time.position <= source) {
        found = time;
      }
    }
    return found;
  };
  let lastTag: WordTime | null = null;
  const words = romanizeWords(tokens).map((word) =>
    word
      .map((syllable) => {
        const tag = tagAt(syllable.source);
        const written = tag !== null && tag !== lastTag ? tag.tag : "";
        lastTag = tag ?? lastTag;
        return written + syllable.text;
      })
      .join(" "),
  );
  const endTag = timed.times.at(-1);
  const ending =
    endTag !== undefined && endTag.position === timed.plain.length
      ? endTag.tag
      : "";
  return tidySpaces(words.join(" ")) + ending;
}

// A credit line, such as "作曲：…" or "编曲 : …": a label of at most ten
// characters without kana, then a colon. Such labels are often in Chinese
// (编 is not a Japanese character), so they are not romanized.
const CREDIT_LINE = /^[^:：぀-ヿ]{1,10}[:：]/;

/** Whether a line credits someone, such as "作词：…", instead of being sung. */
export function isCreditLine(text: string): boolean {
  // A word-by-word line's time tags hold colons of their own.
  return CREDIT_LINE.test(withoutWordTimes(text).trim());
}

/**
 * The romaji of one line. A word-by-word line keeps its time tags only with
 * `keepWordTimes`; otherwise its romaji, like its text, has none.
 */
function romanizeLine(
  text: string,
  tokenize: Tokenize,
  keepWordTimes: boolean,
): string {
  const timed = parseWordTimes(text);
  // The dictionary reads the words without their tags, so a word split by
  // tags (虚<…>し<…>く) is still read as one word.
  const words = timed?.plain ?? text;
  if (!JAPANESE.test(words)) {
    return keepWordTimes ? text : words;
  }
  const tokens = tokenize(words);
  return timed !== null && keepWordTimes
    ? romanizeTimedTokens(tokens, timed)
    : romanizeTokens(tokens);
}

/**
 * Makes a pronunciation file from the original lyrics: each line with text
 * gets its romaji at exactly the original's time. Lines without Japanese,
 * such as English ones, are kept as they are. With `skipCreditLines`, credit
 * lines get no romaji line at all. With `wordTimedRomaji`, the romaji of a
 * word-by-word line keeps each character's time tag.
 */
export function generateRomaji(
  original: ParsedLrc,
  tokenize: Tokenize,
  { skipCreditLines = false, wordTimedRomaji = false } = {},
): { lrc: ParsedLrc; fileText: string } {
  const lines: LyricLine[] = original.lines
    .filter(
      (line) =>
        line.text !== "" && !(skipCreditLines && isCreditLine(line.text)),
    )
    .map((line) => ({
      timeMs: line.timeMs,
      text: romanizeLine(line.text, tokenize, wordTimedRomaji),
    }));
  const fileText = lines
    .map((line) => `${formatTimestamp(line.timeMs)}${line.text}`)
    .join("\n");
  return { lrc: { metadata: [], lines }, fileText };
}
