import { describe, expect, it } from "vitest";
import { findSameFileGroups } from "./duplicates";

const lyrics = "[00:01.00]first line\n[00:02.00]second line\n";

describe("findSameFileGroups", () => {
  it("finds nothing when every box has a different file", () => {
    expect(
      findSameFileGroups([
        ["original", lyrics],
        ["translation", "[00:01.00]another line\n"],
        ["pronunciation", null],
      ]),
    ).toEqual([]);
  });

  it("names the two boxes that hold the same file", () => {
    expect(
      findSameFileGroups([
        ["original", lyrics],
        ["translation", lyrics],
        ["pronunciation", "[00:01.00]another line\n"],
      ]),
    ).toEqual([["original", "translation"]]);
  });

  it("names all three boxes when they hold the same file", () => {
    expect(
      findSameFileGroups([
        ["original", lyrics],
        ["translation", lyrics],
        ["pronunciation", lyrics],
      ]),
    ).toEqual([["original", "translation", "pronunciation"]]);
  });

  it("does not treat empty boxes as the same file", () => {
    expect(
      findSameFileGroups([
        ["original", null],
        ["translation", null],
        ["pronunciation", lyrics],
      ]),
    ).toEqual([]);
  });

  it("treats files that differ by one character as different", () => {
    expect(
      findSameFileGroups([
        ["original", lyrics],
        ["translation", lyrics + " "],
      ]),
    ).toEqual([]);
  });
});
