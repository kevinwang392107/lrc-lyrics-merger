import type { Language } from "./i18n";

/**
 * A song to practice Simple edit on. Its lines are numbers, and the
 * translation spells each number in the interface language, so anyone can
 * tell which lines belong together. Merged within 0.5 s it needs fixing by
 * hand: the third translation is too late to match, and the fifth line takes
 * the sixth line's translation, which is early, while its own is too early to
 * match.
 */
export const EXAMPLE_ORIGINAL = {
  fileName: "example-original.lrc",
  text: `[ti:Example]
[00:01.00]1
[00:05.20]2
[00:09.80]3
[00:14.10]4
[00:18.50]5
[00:22.90]6
`,
};

const NUMBER_WORDS: Record<Language, string[]> = {
  en: ["one", "two", "three", "four", "five", "six"],
  zh: ["一", "二", "三", "四", "五", "六"],
};

/** When each translation line comes, in order from one to six. */
const TRANSLATION_TIMES = [
  "00:01.10",
  "00:05.30",
  "00:11.40",
  "00:14.20",
  "00:17.00",
  "00:18.90",
];

export function exampleTranslation(language: Language) {
  const lines = TRANSLATION_TIMES.map(
    (time, index) => `[${time}]${NUMBER_WORDS[language][index]}`,
  );
  return {
    fileName: "example-translation.lrc",
    text: ["[ti:Example]", ...lines].join("\n") + "\n",
  };
}

/**
 * The boxes other than the one just given a file that still hold the example
 * song. They are emptied, so the example never ends up merged with a real song.
 */
export function boxesStillHoldingExample<Box extends string>(
  boxes: Record<Box, object>,
  chosenBox: Box,
): Box[] {
  return (Object.keys(boxes) as Box[]).filter((box) => {
    const state = boxes[box];
    return box !== chosenBox && "example" in state && state.example === true;
  });
}
