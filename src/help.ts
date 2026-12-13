export const HELP_HIDDEN_STORAGE_KEY = "lyrics-merger-help-hidden";

/** The welcome window opens on every visit until the user turns it off. */
export function opensOnStart(saved: string | null): boolean {
  return saved !== "true";
}
