import type { Messages } from "./i18n";
import { formatTimestamp, parseTimestamp } from "./lrc";
import type { MakerRow } from "./maker";
import { punctuateAsTyped } from "./timeBox";
import { setRowTime, unitsForRow, unitsMatchText, unitsText } from "./timing";

// Word-by-word mode on the maker page: each line is typed by hand as its
// time, then pairs of a character's time and the characters sung from it.
// Enter moves on along the line, and Shift or Ctrl with Enter starts a new
// line. It edits the same rows as line-by-line and timing mode.

/** What the word editor needs from the rest of the page. */
export interface WordEditorHost {
  rows(): MakerRow[];
  /** Saves the draft and redraws the preview after any change. */
  changed(): void;
  text(): Messages;
}

/** A box to focus after drawing: a line's time, or a pair's time or text. */
interface Focus {
  row: number;
  /** Null for the line's own time box. */
  pair: number | null;
  box: "time" | "text";
  /** Selects the box's text, so typing replaces a time filled in for you. */
  select?: boolean;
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

function textInput(className: string, value: string, label: string) {
  const input = document.createElement("input");
  input.type = "text";
  input.className = className;
  input.value = value;
  input.autocomplete = "off";
  input.spellcheck = false;
  input.setAttribute("aria-label", label);
  return input;
}

function timeInput(className: string, value: string, label: string) {
  const input = textInput(className, value, label);
  input.inputMode = "decimal";
  input.placeholder = "00:00.00";
  // A time is checked once its box is left, not while it is typed.
  input.addEventListener("blur", () => {
    const bad =
      input.value.trim() !== "" && parseTimestamp(input.value) === null;
    input.classList.toggle("invalid", bad);
    if (bad) {
      input.setAttribute("aria-invalid", "true");
    } else {
      input.removeAttribute("aria-invalid");
    }
  });
  input.addEventListener("input", () => input.classList.remove("invalid"));
  return input;
}

/**
 * Widens a lyrics box to fit what is typed, so each pair stays compact. A
 * kanji or kana takes about 1em; a Latin letter or space about half that.
 */
function fitWidth(input: HTMLInputElement) {
  const width = Array.from(input.value).reduce(
    (sum, character) => sum + (character.charCodeAt(0) > 0x2e80 ? 1 : 0.6),
    0,
  );
  input.style.width = `calc(${Math.max(2, width)}em + 20px)`;
}

/** Whether Enter was pressed with Shift or Ctrl, which starts a new line. */
function isNewLineKey(event: KeyboardEvent): boolean {
  return event.key === "Enter" && (event.shiftKey || event.ctrlKey);
}

export function createWordEditor(host: WordEditorHost) {
  const list = byId<HTMLOListElement>("word-rows");
  const addButton = byId<HTMLButtonElement>("word-add-row");

  function addRow(at: number) {
    host.rows().splice(at, 0, { time: "", text: "" });
    render({ row: at, pair: null, box: "time" });
  }

  function removeRow(at: number) {
    const rows = host.rows();
    rows.splice(at, 1);
    if (rows.length === 0) {
      rows.push({ time: "", text: "" });
    }
    render({ row: Math.min(at, rows.length - 1), pair: null, box: "time" });
  }

  /** Adds an empty pair after `after`, or the first pair when it is -1. */
  function addPair(rowIndex: number, after: number) {
    const row = host.rows()[rowIndex];
    if (row === undefined) {
      return;
    }
    const words = row.words ?? [];
    // The first character starts, unless retimed, at the line's own time.
    const timeMs = words.length === 0 ? parseTimestamp(row.time) : null;
    words.splice(after + 1, 0, { text: "", timeMs });
    row.words = words;
    render({
      row: rowIndex,
      pair: after + 1,
      box: "time",
      select: timeMs !== null,
    });
  }

  function removePair(rowIndex: number, pairIndex: number) {
    const row = host.rows()[rowIndex];
    if (row?.words === undefined) {
      return;
    }
    row.words.splice(pairIndex, 1);
    if (row.words.length === 0) {
      delete row.words;
    }
    row.text = unitsText(row.words ?? []);
    render(
      pairIndex === 0
        ? { row: rowIndex, pair: null, box: "time" }
        : { row: rowIndex, pair: pairIndex - 1, box: "text" },
    );
  }

  function pairElement(row: MakerRow, rowIndex: number, pairIndex: number) {
    const unit = row.words?.[pairIndex];
    if (unit === undefined) {
      return null;
    }
    const pair = document.createElement("span");
    pair.className = "word-pair";
    const labels = host.text();

    const time = timeInput(
      "word-time",
      timeText(unit.timeMs),
      labels.wordsTimeLabel(rowIndex + 1, pairIndex + 1),
    );
    time.dataset.pair = String(pairIndex);
    time.addEventListener("input", (event) => {
      punctuateAsTyped(time, event);
      const typed = time.value.trim();
      const timeMs = parseTimestamp(typed);
      // A time half typed keeps the old one until it can be read.
      if (typed === "" || timeMs !== null) {
        unit.timeMs = timeMs;
        host.changed();
      }
    });
    time.addEventListener("keydown", (event) => {
      if (isNewLineKey(event)) {
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        lyrics.focus();
      } else if (
        event.key === "Backspace" &&
        time.value === "" &&
        unit.text === ""
      ) {
        event.preventDefault();
        removePair(rowIndex, pairIndex);
      }
    });

    const lyrics = textInput(
      "word-text",
      unit.text,
      labels.wordsTextLabel(rowIndex + 1, pairIndex + 1),
    );
    lyrics.dataset.pair = String(pairIndex);
    fitWidth(lyrics);
    lyrics.addEventListener("input", () => {
      unit.text = lyrics.value;
      row.text = unitsText(row.words ?? []);
      fitWidth(lyrics);
      host.changed();
    });
    lyrics.addEventListener("keydown", (event) => {
      if (isNewLineKey(event)) {
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        addPair(rowIndex, pairIndex);
      } else if (event.key === "Backspace" && lyrics.value === "") {
        // From an empty lyrics box, Backspace goes back to its time.
        event.preventDefault();
        time.focus();
      }
    });

    pair.append(time, lyrics);
    return pair;
  }

  function rowElement(row: MakerRow, rowIndex: number) {
    const item = document.createElement("li");
    item.className = "word-row";
    item.dataset.row = String(rowIndex);
    const labels = host.text();

    const lineTime = timeInput(
      "word-line-time",
      row.time,
      labels.makerTimeLabel(rowIndex + 1),
    );
    lineTime.addEventListener("input", (event) => {
      punctuateAsTyped(lineTime, event);
      setRowTime(row, lineTime.value);
      // The first character's time may have followed the line's.
      const firstTime = item.querySelector<HTMLInputElement>(".word-time");
      if (firstTime !== null && firstTime !== document.activeElement) {
        firstTime.value = timeText(row.words?.[0]?.timeMs ?? null);
      }
      host.changed();
    });
    lineTime.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || isNewLineKey(event)) {
        return;
      }
      event.preventDefault();
      if (row.words === undefined || row.words.length === 0) {
        addPair(rowIndex, -1);
      } else {
        item.querySelector<HTMLInputElement>(".word-time")?.focus();
      }
    });
    item.append(lineTime);

    row.words?.forEach((_unit, pairIndex) => {
      const pair = pairElement(row, rowIndex, pairIndex);
      if (pair !== null) {
        item.append(pair);
      }
    });

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "secondary icon-button word-remove";
    remove.textContent = "×";
    remove.setAttribute("aria-label", labels.makerRemoveRow(rowIndex + 1));
    remove.title = labels.makerRemoveRow(rowIndex + 1);
    remove.addEventListener("click", () => removeRow(rowIndex));
    item.append(remove);

    // Shift or Ctrl with Enter in any box of the line starts the next line.
    item.addEventListener("keydown", (event) => {
      if (isNewLineKey(event)) {
        event.preventDefault();
        addRow(rowIndex + 1);
      }
    });
    return item;
  }

  /** Draws every line as its time followed by its pairs. */
  function render(focus?: Focus) {
    // Lines typed in line-by-line mode, or retyped there, are split into
    // characters as in timing mode, the first starting at the line's time.
    for (const row of host.rows()) {
      if (row.text.trim() !== "" && !unitsMatchText(row)) {
        row.words = unitsForRow(row, parseTimestamp(row.time));
      }
    }
    host.changed();
    list.replaceChildren(
      ...host.rows().map((row, rowIndex) => rowElement(row, rowIndex)),
    );
    if (focus === undefined) {
      return;
    }
    const item = list.querySelector(`[data-row="${focus.row}"]`);
    const box =
      focus.pair === null
        ? item?.querySelector<HTMLInputElement>(".word-line-time")
        : item?.querySelector<HTMLInputElement>(
            `.word-${focus.box}[data-pair="${focus.pair}"]`,
          );
    box?.focus();
    if (focus.select === true) {
      box?.select();
    }
  }

  addButton.addEventListener("click", () => addRow(host.rows().length));

  return { render };
}
