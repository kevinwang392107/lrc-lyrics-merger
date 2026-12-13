import { describe, expect, it } from "vitest";
import { checkLrcText } from "./check";

/** The problems found in the text, as "line:kind" for short comparisons. */
function problemsIn(source: string): string[] {
  return checkLrcText(source).map(
    (problem) => `${problem.lineNumber}:${problem.kind}`,
  );
}

describe("checkLrcText", () => {
  it("accepts a well-formed file with tags and empty lines", () => {
    const source = [
      "﻿[ti:Made-up song]",
      "[ar:Nobody]",
      "[offset:+100]",
      "",
      "[00:01.00]first line",
      "[00:01.00]its translation",
      "[00:05.5]short fraction",
      "[00:07]no fraction",
      "[00:09.123]three digits",
      "[00:12.00]",
      "[00:15.00][01:15.00]chorus",
      "[01:00.00]after the chorus",
    ].join("\r\n");
    expect(checkLrcText(source)).toEqual([]);
  });

  it("finds each kind of broken timestamp", () => {
    const source = [
      "[0:29.97]one-digit minutes",
      "[00:29:97]colon instead of a point",
      "[00:29.9a]a letter in the time",
      "【00:29.97】full-width brackets",
      "[00：29.97]full-width colon",
      "[00:75.00]too many seconds",
      "a line with no time",
    ].join("\n");
    expect(problemsIn(source)).toEqual([
      "1:badTimestamp",
      "2:badTimestamp",
      "3:badTimestamp",
      "4:fullWidth",
      "5:fullWidth",
      "6:secondsOver59",
      "7:noTimestamp",
    ]);
    expect(checkLrcText(source).every((p) => p.severity === "error")).toBe(
      true,
    );
  });

  it("finds a broken time after a good one on the same line", () => {
    expect(problemsIn("[00:10.00][0:20.00]repeated")).toEqual([
      "1:badTimestamp",
    ]);
  });

  it("warns about a line earlier than the one before", () => {
    const problems = checkLrcText(
      ["[00:10.00]a", "[00:20.00]b", "[00:02.00]typo", "[00:30.00]c"].join(
        "\n",
      ),
    );
    expect(problems).toEqual([
      {
        lineNumber: 3,
        kind: "outOfOrder",
        severity: "warning",
        lineText: "[00:02.00]typo",
      },
    ]);
  });

  it("does not count the later times of a repeated line as out of order", () => {
    expect(problemsIn("[00:10.00][01:10.00]chorus\n[00:20.00]verse")).toEqual(
      [],
    );
  });
});
