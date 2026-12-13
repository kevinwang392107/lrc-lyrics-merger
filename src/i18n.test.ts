import { describe, expect, it } from "vitest";
import { chooseLanguage, shortenQuote } from "./i18n";

describe("shortenQuote", () => {
  it("keeps a short line as it is", () => {
    expect(shortenQuote("one")).toBe("one");
  });

  it("cuts a long line so the edit hint keeps its height", () => {
    const romaji = "ho no o wo mi ta i na ra wa da ka ma ri wo ha i ni shi te";
    expect(shortenQuote(romaji)).toBe("ho no o wo mi ta i na ra wa da…");
  });

  it("counts Chinese and Japanese characters one by one", () => {
    expect(shortenQuote("一".repeat(40))).toBe(`${"一".repeat(30)}…`);
  });
});

describe("chooseLanguage", () => {
  it("follows the browser's language on a first visit", () => {
    expect(chooseLanguage(null, ["zh-CN", "en-US"])).toBe("zh");
    expect(chooseLanguage(null, ["en-US", "zh-CN"])).toBe("en");
  });

  it("skips browser languages the app does not have", () => {
    expect(chooseLanguage(null, ["ja-JP", "zh-TW"])).toBe("zh");
  });

  it("falls back to English when no browser language is available", () => {
    expect(chooseLanguage(null, ["ja-JP", "ko"])).toBe("en");
    expect(chooseLanguage(null, [])).toBe("en");
  });

  it("keeps the language saved from an earlier visit", () => {
    expect(chooseLanguage("en", ["zh-CN"])).toBe("en");
    expect(chooseLanguage("zh", ["en-US"])).toBe("zh");
  });

  it("ignores a saved value that is not a language", () => {
    expect(chooseLanguage("toString", ["zh-CN"])).toBe("zh");
  });
});
