export const SETTINGS_STORAGE_KEY = "lyrics-merger-settings";

/** Choices made in the Settings window, kept in the browser. */
export interface Settings {
  /** Whether credit lines such as "作曲：…" are left without romaji. */
  skipCreditLines: boolean;
  /**
   * Whether romaji made from word-by-word lyrics keeps each character's time
   * tag. Off by default, since some players, such as AMPod, show the tags as
   * text.
   */
  wordTimedRomaji: boolean;
  /** Whether generating romaji for word-by-word lyrics asks about the tags. */
  askWordTimedRomaji: boolean;
  /**
   * Whether word-by-word time tags are taken out of every file before the
   * merge. Chosen with a tick box on the page rather than in Settings, since
   * it changes the merged lyrics shown there.
   */
  stripWordTimes: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  skipCreditLines: true,
  wordTimedRomaji: false,
  askWordTimedRomaji: true,
  stripWordTimes: false,
};

/**
 * Reads saved settings. A setting that is missing or not readable, such as
 * one added after the settings were last saved, takes its default.
 */
export function parseSettings(saved: string | null): Settings {
  let stored: unknown = null;
  try {
    stored = saved === null ? null : JSON.parse(saved);
  } catch {
    // Unreadable settings are treated as never saved.
  }
  const values =
    typeof stored === "object" && stored !== null
      ? (stored as Record<string, unknown>)
      : {};
  const flag = (name: keyof Settings): boolean => {
    const value = values[name];
    return typeof value === "boolean" ? value : DEFAULT_SETTINGS[name];
  };
  return {
    skipCreditLines: flag("skipCreditLines"),
    wordTimedRomaji: flag("wordTimedRomaji"),
    askWordTimedRomaji: flag("askWordTimedRomaji"),
    stripWordTimes: flag("stripWordTimes"),
  };
}
