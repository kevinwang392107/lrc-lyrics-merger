import { describe, expect, it } from "vitest";
import { parseThemeChoice } from "./theme";

describe("parseThemeChoice", () => {
  it("follows the system when nothing is saved", () => {
    expect(parseThemeChoice(null)).toBe("auto");
  });

  it("keeps a saved light or dark choice", () => {
    expect(parseThemeChoice("light")).toBe("light");
    expect(parseThemeChoice("dark")).toBe("dark");
  });

  it("follows the system when the saved value is not a theme", () => {
    expect(parseThemeChoice("purple")).toBe("auto");
    expect(parseThemeChoice("")).toBe("auto");
  });
});
