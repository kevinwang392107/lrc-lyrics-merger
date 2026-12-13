import type { Messages } from "./i18n";
import { formatTimestamp, parseTimestamp } from "./lrc";
import type { MakerRow } from "./maker";
import { punctuateAsTyped } from "./timeBox";
import { nudgeTime, unitsForRow, type TimedUnit } from "./timing";

// Timing mode on the maker page: the lines split into characters, each with a
// time box above it, timed by pressing a key while the song plays.

/** What the timing view needs from the rest of the page. */
export interface TimingHost {
  /** The maker's rows, the same ones line-by-line mode edits. */
  rows(): MakerRow[];
  /** Saves the draft and redraws the preview after a time changes. */
  changed(): void;
  text(): Messages;
}

/** How far Backspace and clicking a character go back before it, in ms. */
const REWIND_MS = 2000;
/** How far ← and → move a character's time, in ms. */
const NUDGE_MS = 50;
/** Seconds counted down before the song plays on after an undo. */
const COUNTDOWN_SECONDS = 3;

/** Where a unit sits: its row and its place in that row's units. */
interface UnitPlace {
  rowIndex: number;
  unitIndex: number;
  unit: TimedUnit;
  item: HTMLElement;
  input: HTMLInputElement;
}

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`Missing element #${id}`);
  }
  return element as T;
}

function timeText(timeMs: number | null): string {
  return timeMs === null ? "" : formatTimestamp(timeMs).slice(1, -1);
}

export function createTimingView(host: TimingHost) {
  const lineList = byId<HTMLOListElement>("timing-lines");
  const emptyHint = byId<HTMLParagraphElement>("timing-empty");
  const audio = byId<HTMLAudioElement>("timing-audio");
  const songInput = byId<HTMLInputElement>("timing-song");
  const songName = byId<HTMLSpanElement>("timing-song-name");
  const stampButton = byId<HTMLButtonElement>("timing-stamp");
  const undoButton = byId<HTMLButtonElement>("timing-undo");
  const manualBox = byId<HTMLInputElement>("timing-manual");
  const status = byId<HTMLParagraphElement>("timing-status");

  /** Every unit of every line, in the order they are sung. */
  let places: UnitPlace[] = [];
  /** The unit the next press times. */
  let next = 0;
  /** The unit ← and → move: the one timed, taken back or clicked last. */
  let chosen: number | null = null;
  let songUrl: string | null = null;
  /**
   * After an undo the song waits paused: "ready" until Space or Enter starts
   * the countdown, then the seconds left, during which presses are ignored.
   */
  let resume: "playing" | "ready" | number = "playing";
  let countdownTimer: number | undefined;

  function renderStampLabel() {
    stampButton.textContent = host
      .text()
      .timingStampLabel(
        resume === "playing" ? "stamp" : resume === "ready" ? "resume" : resume,
      );
  }

  function setResume(state: typeof resume) {
    resume = state;
    if (state === "playing" || state === "ready") {
      window.clearInterval(countdownTimer);
      countdownTimer = undefined;
    }
    renderStampLabel();
  }

  /** Counts down, then plays on from where the undo left the song. */
  function startCountdown() {
    setResume(COUNTDOWN_SECONDS);
    countdownTimer = window.setInterval(() => {
      if (typeof resume !== "number") {
        return;
      }
      if (resume > 1) {
        setResume(resume - 1);
        return;
      }
      setResume("playing");
      void audio.play();
    }, 1000);
  }

  function showStatus(message: string | null) {
    status.textContent = message ?? "";
    status.hidden = message === null;
  }

  /** Gives every row with lyrics its units, keeping times already set. */
  function prepareRows() {
    for (const row of host.rows()) {
      const hasTimes = row.words?.some((unit) => unit.timeMs !== null);
      if (row.text.trim() === "" && hasTimes !== true) {
        delete row.words;
        continue;
      }
      const lineTimeMs = parseTimestamp(row.time);
      const words = unitsForRow(row, lineTimeMs);
      // A first character with no time yet starts at the line's time.
      const first = words[0];
      if (first !== undefined && first.timeMs === null) {
        first.timeMs = lineTimeMs;
      }
      row.words = words;
    }
  }

  /** Writes a unit's time into the row and its box, and saves. */
  function setTime(index: number, timeMs: number | null) {
    const place = places[index];
    if (place === undefined) {
      return;
    }
    place.unit.timeMs = timeMs;
    // The first character starts the line, so the line's time follows it.
    const row = host.rows()[place.rowIndex];
    if (place.unitIndex === 0 && timeMs !== null && row !== undefined) {
      row.time = timeText(timeMs);
    }
    place.input.value = timeText(timeMs);
    markInput(place.input, false);
    place.item.classList.toggle("timed", timeMs !== null);
    host.changed();
  }

  function markInput(input: HTMLInputElement, bad: boolean) {
    input.classList.toggle("invalid", bad);
    if (bad) {
      input.setAttribute("aria-invalid", "true");
    } else {
      input.removeAttribute("aria-invalid");
    }
  }

  /** Moves the outlines to the next unit and the chosen one. */
  function markPlaces() {
    places.forEach((place, index) => {
      place.item.classList.toggle("next", index === next);
      place.item.classList.toggle("chosen", index === chosen);
    });
    places[next]?.item.scrollIntoView({ block: "nearest" });
  }

  /** Plays the song from a little before a time, so the line can be heard. */
  function rewindTo(timeMs: number | null) {
    if (songUrl !== null && timeMs !== null) {
      audio.currentTime = Math.max(0, timeMs - REWIND_MS) / 1000;
    }
  }

  /** Times the next unit with where the song is now. */
  function stamp() {
    if (songUrl === null) {
      showStatus(host.text().timingNeedsSong);
      return;
    }
    if (typeof resume === "number") {
      return;
    }
    if (resume === "ready") {
      startCountdown();
      return;
    }
    if (next >= places.length) {
      showStatus(host.text().timingAllDone);
      return;
    }
    setTime(next, Math.round(audio.currentTime * 1000));
    chosen = next;
    next += 1;
    showStatus(next >= places.length ? host.text().timingAllDone : null);
    markPlaces();
  }

  /** Takes back the last time and plays again from before it. */
  function undo() {
    if (next === 0) {
      return;
    }
    next -= 1;
    chosen = next;
    const place = places[next];
    const oldTimeMs = place?.unit.timeMs ?? null;
    // The first character keeps its time, since the line needs one; the
    // next press overwrites it.
    if (place !== undefined && place.unitIndex > 0) {
      setTime(next, null);
    }
    rewindTo(oldTimeMs);
    // Paused, so the next character can be found calmly; Space or Enter
    // plays on after a countdown.
    if (songUrl !== null) {
      audio.pause();
      setResume("ready");
    }
    showStatus(null);
    markPlaces();
  }

  /** Starts again from a clicked character, a little before its time. */
  function choose(index: number) {
    next = index;
    chosen = index;
    const earlierTime = places
      .slice(0, index + 1)
      .map((place) => place.unit.timeMs)
      .filter((timeMs): timeMs is number => timeMs !== null)
      .pop();
    rewindTo(earlierTime ?? null);
    // Chosen while paused, the song plays on after the same countdown.
    if (songUrl !== null && audio.paused && typeof resume !== "number") {
      setResume("ready");
    }
    showStatus(null);
    markPlaces();
  }

  function nudge(direction: 1 | -1) {
    const timeMs = chosen === null ? null : places[chosen]?.unit.timeMs;
    if (chosen !== null && timeMs !== null && timeMs !== undefined) {
      setTime(chosen, nudgeTime(timeMs, direction * NUDGE_MS));
    }
  }

  function unitElement(row: MakerRow, rowIndex: number, unitIndex: number) {
    const unit = row.words?.[unitIndex];
    if (unit === undefined) {
      return null;
    }
    const index = places.length;
    const item = document.createElement("span");
    item.className = "timing-unit";
    item.classList.toggle("timed", unit.timeMs !== null);

    // Typing a time by hand: punctuation fills in as in line-by-line mode,
    // and the time counts once the box is left or Enter is pressed.
    const input = document.createElement("input");
    input.type = "text";
    input.value = timeText(unit.timeMs);
    input.placeholder = "--:--.--";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.inputMode = "decimal";
    input.readOnly = !manualBox.checked;
    // A box that cannot be edited is not clicked or tabbed into, so focus
    // stays on the page and Space and Backspace keep timing.
    input.tabIndex = manualBox.checked ? 0 : -1;
    input.addEventListener("mousedown", (event) => {
      if (input.readOnly) {
        event.preventDefault();
      }
    });
    input.setAttribute(
      "aria-label",
      host.text().timingTimeLabel(rowIndex + 1, unit.text),
    );
    input.addEventListener("input", (event) => punctuateAsTyped(input, event));
    input.addEventListener("change", () => {
      const typed = input.value.trim();
      const timeMs = parseTimestamp(typed);
      if (typed === "" && unitIndex > 0) {
        setTime(index, null);
      } else if (timeMs === null) {
        markInput(input, true);
      } else {
        setTime(index, timeMs);
        chosen = index;
        markPlaces();
      }
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        input.blur();
      }
    });

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = unit.text;
    button.addEventListener("click", () => {
      choose(index);
      // Left focused, the button would be pressed again by Space or Enter.
      button.blur();
    });

    item.append(input, button);
    places.push({ rowIndex, unitIndex, unit, item, input });
    return item;
  }

  /** Draws every line as its characters, each with its time box. */
  function render() {
    renderStampLabel();
    prepareRows();
    host.changed();
    places = [];
    lineList.replaceChildren();
    host.rows().forEach((row, rowIndex) => {
      if (row.words === undefined) {
        return;
      }
      const line = document.createElement("li");
      line.className = "timing-line";
      const number = document.createElement("span");
      number.className = "timing-line-number";
      number.textContent = String(rowIndex + 1);
      line.append(number);
      row.words.forEach((_unit, unitIndex) => {
        const element = unitElement(row, rowIndex, unitIndex);
        if (element !== null) {
          line.append(element);
        }
      });
      lineList.append(line);
    });
    emptyHint.hidden = places.length > 0;
    next = Math.min(next, places.length);
    if (chosen !== null && chosen >= places.length) {
      chosen = null;
    }
    markPlaces();
  }

  /** Starts timing again from the first character, as for new lyrics. */
  function reset() {
    next = 0;
    chosen = null;
    setResume("playing");
    showStatus(null);
  }

  /**
   * Handles a key pressed in timing mode, outside a time box: Space or
   * Enter times the next character, Backspace takes the last time back, and
   * ← and → move the chosen time. Returns whether the key was used.
   */
  function handleKey(event: KeyboardEvent): boolean {
    const target = event.target;
    if (
      target instanceof HTMLInputElement &&
      target.type === "text" &&
      !target.readOnly
    ) {
      return false;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return false;
    }
    switch (event.key) {
      case " ":
      case "Enter":
        if (!event.repeat) {
          stamp();
        }
        return true;
      case "Backspace":
        undo();
        return true;
      case "ArrowLeft":
        nudge(-1);
        return true;
      case "ArrowRight":
        nudge(1);
        return true;
      default:
        return false;
    }
  }

  songInput.addEventListener("change", () => {
    const file = songInput.files?.[0];
    if (file === undefined) {
      return;
    }
    if (songUrl !== null) {
      URL.revokeObjectURL(songUrl);
    }
    songUrl = URL.createObjectURL(file);
    audio.src = songUrl;
    setResume("playing");
    // The file's name replaces "No song imported" in every language.
    delete songName.dataset.i18n;
    songName.textContent = file.name;
    showStatus(null);
  });
  // Clicking the player's buttons leaves it focused, and its controls would
  // then take Space for themselves, so focus goes back to the page.
  // Played with the player's own button, the song needs no countdown.
  audio.addEventListener("play", () => {
    if (resume !== "playing") {
      setResume("playing");
    }
  });
  for (const event of ["play", "pause", "seeked"]) {
    audio.addEventListener(event, () => {
      if (document.activeElement === audio) {
        audio.blur();
      }
    });
  }
  stampButton.addEventListener("click", () => {
    stamp();
    stampButton.blur();
  });
  undoButton.addEventListener("click", () => {
    undo();
    undoButton.blur();
  });
  manualBox.addEventListener("change", () => {
    for (const place of places) {
      place.input.readOnly = !manualBox.checked;
      place.input.tabIndex = manualBox.checked ? 0 : -1;
    }
    // Left focused, the tick box would be toggled again by Space.
    manualBox.blur();
  });

  return { render, reset, handleKey };
}
