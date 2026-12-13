import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, parseSettings } from "./settings";

describe("parseSettings", () => {
  it("reads saved settings back", () => {
    const saved = JSON.stringify({
      skipCreditLines: false,
      wordTimedRomaji: true,
      askWordTimedRomaji: false,
      stripWordTimes: true,
    });
    expect(parseSettings(saved)).toEqual({
      skipCreditLines: false,
      wordTimedRomaji: true,
      askWordTimedRomaji: false,
      stripWordTimes: true,
    });
  });

  it("gives settings added later their defaults", () => {
    // Saved before the word-by-word romaji settings existed.
    const saved = JSON.stringify({ skipCreditLines: false });
    expect(parseSettings(saved)).toEqual({
      skipCreditLines: false,
      wordTimedRomaji: false,
      askWordTimedRomaji: true,
      stripWordTimes: false,
    });
  });

  it("uses the defaults when nothing was saved or it cannot be read", () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("not json")).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{"skipCreditLines":"yes"}')).toEqual(
      DEFAULT_SETTINGS,
    );
  });
});
