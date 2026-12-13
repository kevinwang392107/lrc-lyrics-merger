/**
 * Finds the boxes that were given the same file. Takes each box's name and
 * the text of its file, or null if it has none, and returns the names that
 * share exactly the same text, grouped. Boxes holding a file of their own
 * are left out.
 */
export function findSameFileGroups<Name>(
  files: readonly (readonly [Name, string | null])[],
): Name[][] {
  const namesByText = new Map<string, Name[]>();
  for (const [name, fileText] of files) {
    if (fileText === null) {
      continue;
    }
    const names = namesByText.get(fileText);
    if (names === undefined) {
      namesByText.set(fileText, [name]);
    } else {
      names.push(name);
    }
  }
  return [...namesByText.values()].filter((names) => names.length > 1);
}
