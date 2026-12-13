import { describe, expect, it } from "vitest";
import { opensOnStart } from "./help";

describe("opensOnStart", () => {
  it("opens the window on a first visit", () => {
    expect(opensOnStart(null)).toBe(true);
  });

  it("stays closed once the user chose not to see it again", () => {
    expect(opensOnStart("true")).toBe(false);
  });

  it("opens again once the user unticks that choice", () => {
    expect(opensOnStart("false")).toBe(true);
  });
});
