import kuromoji from "kuromoji";
import { beforeAll, describe, expect, it } from "vitest";
import { parseLrc } from "./lrc";
import {
  generateRomaji,
  isCreditLine,
  kanaToRomaji,
  type Tokenize,
} from "./romaji";

// The real dictionary, read from disk by kuromoji's Node build.
let tokenize: Tokenize;
beforeAll(async () => {
  const tokenizer = await new Promise<
    kuromoji.Tokenizer<kuromoji.IpadicFeatures>
  >((resolve, reject) =>
    kuromoji
      .builder({ dicPath: "node_modules/kuromoji/dict" })
      .build((error, built) =>
        error === null ? resolve(built) : reject(error),
      ),
  );
  tokenize = (text) => tokenizer.tokenize(text);
}, 30_000);

function romajiOf(
  line: string,
  options: Parameters<typeof generateRomaji>[2] = {},
): string | undefined {
  return generateRomaji(parseLrc(`[00:01.00]${line}`), tokenize, options).lrc
    .lines[0]?.text;
}

/** Romaji with each character's time kept, as the setting asks. */
const timedRomajiOf = (line: string) =>
  romajiOf(line, { wordTimedRomaji: true });

describe("kanaToRomaji", () => {
  it("spells one syllable at a time, including small tsu and ー", () => {
    expect(kanaToRomaji("トウキョウ")).toBe("to u kyo u");
    expect(kanaToRomaji("マッチャ")).toBe("ma 't cha");
    expect(kanaToRomaji("コーヒー")).toBe("ko o hi i");
    // At the end, っ has no consonant to double and is left out.
    expect(kanaToRomaji("アッ")).toBe("a");
  });
});

describe("generateRomaji", () => {
  it("puts a space between every syllable, keeping the word's reading", () => {
    expect(romajiOf("虚しくなるから")).toBe("mu na shi ku na ru ka ra");
    expect(romajiOf("東京へ行こう")).toBe("to u kyo u e i ko u");
  });

  it("writes っ as an apostrophe and the consonant it doubles", () => {
    expect(romajiOf("紛い物だった不埒な喝采")).toBe(
      "ma ga i mo no da 't ta fu ra chi na ka 's sa i",
    );
  });

  it("keeps a doubled sound that spans two dictionary words", () => {
    expect(romajiOf("ずっと待ってるよ")).toBe("zu 't to ma 't te ru yo");
  });

  it("writes Japanese punctuation as ASCII punctuation", () => {
    expect(romajiOf("空は青い、海は広い！")).toBe(
      "so ra wa a o i, u mi wa hi ro i!",
    );
  });

  it("keeps English as written, including inside a Japanese line", () => {
    expect(romajiOf("Hello world")).toBe("Hello world");
    expect(romajiOf("僕らのdon't stop")).toBe("bo ku ra no don't stop");
  });

  it("skips credit lines only when asked to", () => {
    const original = parseLrc(
      "[00:01.00]编曲 : 某人\n[00:02.00]作词：誰か\n[00:05.00]空",
    );
    const skipped = generateRomaji(original, tokenize, {
      skipCreditLines: true,
    }).lrc.lines;
    expect(skipped).toEqual([{ timeMs: 5000, text: "so ra" }]);
    const romanized = generateRomaji(original, tokenize).lrc.lines;
    // 词 is simplified Chinese, so the dictionary has no reading for it.
    expect(romanized[1]?.text).toBe("sa ku 词： da re ka");
  });

  it("does not take a sung line with a colon for a credit line", () => {
    expect(isCreditLine("さよなら：また明日")).toBe(false);
    expect(isCreditLine("君が好きだと叫びたい")).toBe(false);
  });

  it("gives each line the original's exact time and skips empty lines", () => {
    const original = parseLrc("[00:10.123]空\n[00:12.00]\n[00:15.00]海");
    const { lrc, fileText } = generateRomaji(original, tokenize);
    expect(lrc.lines).toEqual([
      { timeMs: 10_123, text: "so ra" },
      { timeMs: 15_000, text: "u mi" },
    ]);
    expect(fileText).toBe("[00:10.12]so ra\n[00:15.00]u mi");
  });
});

describe("generateRomaji for word-by-word lines", () => {
  it("leaves the time tags out by default, reading whole words", () => {
    expect(
      romajiOf(
        "<00:10.707>虚<00:11.052>し<00:11.228>く<00:11.424>な<00:11.606>る<00:11.801>か<00:12.000>ら",
      ),
    ).toBe("mu na shi ku na ru ka ra");
    expect(romajiOf("<00:01.00>Hello <00:01.50>world")).toBe("Hello world");
  });

  // Lines from a word-by-word LRC file the owner has, with a time on each character.
  it("gives each character's romaji its time, reading whole words", () => {
    expect(
      timedRomajiOf(
        "<00:10.707>虚<00:11.052>し<00:11.228>く<00:11.424>な<00:11.606>る<00:11.801>か<00:12.000>ら",
      ),
    ).toBe(
      "<00:10.707>mu na <00:11.052>shi <00:11.228>ku <00:11.424>na <00:11.606>ru <00:11.801>ka <00:12.000>ra",
    );
    expect(
      timedRomajiOf(
        "<00:04.656>炎<00:05.025>を<00:05.197>見<00:05.369>た<00:05.525>い<00:05.700>な<00:05.912>ら<00:07.076>蟠<00:07.829>り<00:08.157>を<00:08.421>灰<00:09.048>に<00:09.394>し<00:09.743>て",
      ),
    ).toBe(
      "<00:04.656>ho no o <00:05.025>wo <00:05.197>mi <00:05.369>ta <00:05.525>i <00:05.700>na <00:05.912>ra <00:07.076>wa da ka ma <00:07.829>ri <00:08.157>wo <00:08.421>ha i <00:09.048>ni <00:09.394>shi <00:09.743>te",
    );
  });

  it("gives っ its own time and keeps a time at the end of the line", () => {
    expect(
      timedRomajiOf("<00:01.00>だ<00:01.20>っ<00:01.40>た<00:01.60>"),
    ).toBe("<00:01.00>da <00:01.20>'t <00:01.40>ta<00:01.60>");
  });

  it("gives several kanji read together the first one's time", () => {
    expect(timedRomajiOf("<00:01.00>喝<00:01.20>采")).toBe(
      "<00:01.00>ka 's sa i",
    );
  });

  it("keeps a word-by-word line without Japanese as it is", () => {
    expect(timedRomajiOf("<00:01.00>Hello <00:01.50>world")).toBe(
      "<00:01.00>Hello <00:01.50>world",
    );
  });

  it("recognises a word-by-word credit line despite the colons in its tags", () => {
    expect(
      isCreditLine(
        "<00:01.00>作<00:01.10>词<00:01.20> : <00:01.30>ナユタン星人",
      ),
    ).toBe(true);
    expect(isCreditLine("<00:10.707>虚<00:11.052>し<00:11.228>く")).toBe(false);
  });
});
