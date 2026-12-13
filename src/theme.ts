/** "auto" follows the browser or system setting. */
export type ThemeChoice = "auto" | "light" | "dark";

// index.html reads this key too, before the page is first drawn.
export const THEME_STORAGE_KEY = "lyrics-merger-theme";

/** Reads a saved choice, falling back to "auto" for anything unexpected. */
export function parseThemeChoice(saved: string | null): ThemeChoice {
  return saved === "light" || saved === "dark" ? saved : "auto";
}
