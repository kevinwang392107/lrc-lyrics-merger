import { checkLrcText, type LrcProblem } from "./check";
import { decodeLyricFile, NotUtf8Error } from "./decode";
import { findSameFileGroups } from "./duplicates";
import {
  applyEdits,
  canStandAlone,
  partnerLine,
  type Edit,
  type PartnerKind,
} from "./edit";
import {
  boxesStillHoldingExample,
  EXAMPLE_ORIGINAL,
  exampleTranslation,
} from "./example";
import { HELP_HIDDEN_STORAGE_KEY, opensOnStart } from "./help";
import {
  chooseLanguage,
  LANGUAGE_NAMES,
  MESSAGES,
  shortenQuote,
  type DiscardReason,
  type Language,
  type Messages,
} from "./i18n";
import { installStepsFor, type BeforeInstallPromptEvent } from "./install";
import { loadJapaneseTokenizer } from "./japaneseTokenizer";
import {
  draftIsEmpty,
  emptyDraft,
  MAKER_DRAFT_STORAGE_KEY,
  MAKER_TAG_NAMES,
  importLyrics,
  makeLrc,
  parseMakerDraft,
  parseSavedPage,
  previewMadeLines,
  rowTimeIsValid,
  START_PAGE_STORAGE_KEY,
  type AppPage,
  type MadeLrc,
  type MakerDraft,
} from "./maker";
import {
  formatTimestamp,
  parseLrc,
  parseTimestamp,
  type LyricLine,
  type ParsedLrc,
} from "./lrc";
import {
  formatMergedLrc,
  mergedLineTexts,
  mergeLyrics,
  type MergedLine,
  type MergeResult,
  type Notice,
  type StandaloneLine,
} from "./merge";
import { generateRomaji, isCreditLine } from "./romaji";
import { parseSettings, SETTINGS_STORAGE_KEY, type Settings } from "./settings";
import { saveTextFile, type SaveOutcome } from "./save";
import { addSlidingHighlight } from "./switchHighlight";
import { parseThemeChoice, THEME_STORAGE_KEY, type ThemeChoice } from "./theme";
import {
  hasWordTimes,
  parseWordTimes,
  withoutWordTimesInFile,
} from "./wordTiming";
import { punctuateAsTyped } from "./timeBox";
import { setRowTime } from "./timing";
import { createTimingView } from "./timingView";
import { createWordEditor } from "./wordEditor";
import "./style.css";

type SlotName = "original" | "translation" | "pronunciation";
type EditMode = "view" | "simple" | "manual";

/** What a file box currently holds, kept as data so it can be re-worded. */
type SlotState =
  | { kind: "empty" }
  | { kind: "reading"; fileName: string }
  | {
      kind: "loaded";
      fileName: string;
      fileText: string;
      lrc: ParsedLrc;
      /** True for romaji made from the original instead of read from a file. */
      generated?: boolean;
      /** True when that romaji left out credit lines on purpose. */
      skippedCreditLines?: boolean;
      /** True for the example song loaded for practice. */
      example?: boolean;
    }
  | { kind: "generating" }
  | { kind: "noTimedLines"; fileName: string }
  | { kind: "notUtf8"; fileName: string }
  | { kind: "unreadable"; fileName: string };

const SLOT_NAMES: SlotName[] = ["original", "translation", "pronunciation"];
const LANGUAGE_STORAGE_KEY = "lyrics-merger-language";
const GUIDE_SEEN_STORAGE_KEY = "lyrics-merger-simple-guide-seen";

const slots: Record<SlotName, SlotState> = {
  original: { kind: "empty" },
  translation: { kind: "empty" },
  pronunciation: { kind: "empty" },
};
let mergedText: string | null = null;
let editMode: EditMode = "view";
/** Edits made by hand since the files or the tolerance last changed. */
let edits: Edit[] = [];
/**
 * The text in the Manual edit box, which starts as the merged text. It is
 * null outside Manual edit and until the merge is shown there.
 */
let manualText: string | null = null;
/** True once the user has typed in the Manual edit box. */
let manualTextChanged = false;

/**
 * The line picked in Simple edit. A notice or standalone line is named by the
 * time it has in its own file, which stays the same wherever it is written.
 */
type Selection =
  | { where: "leftOut"; kind: PartnerKind; line: LyricLine }
  | { where: "paired"; kind: PartnerKind; originalIndex: number }
  | { where: "notice"; line: LyricLine }
  /** An original line with nothing paired, which can be marked standalone. */
  | { where: "original"; originalIndex: number }
  | { where: "standalone"; kind: PartnerKind; line: LyricLine };
let selection: Selection | null = null;

/** What the latest edit did, shown until the next click. */
type LastEdit =
  | {
      type: "paired";
      lineText: string;
      originalText: string;
      originalIndex: number;
    }
  | {
      type:
        | "split"
        | "marked"
        | "unmarked"
        | "markedStandalone"
        | "unmarkedStandalone";
      lineText: string;
    };
let lastEdit: LastEdit | null = null;
/** The merge shown now, which the edit buttons act on. */
let shownResult: MergeResult | null = null;
/** The warnings the user has opened, so a redraw keeps them open. */
const openWarnings = new Set<string>();
/** True once the user has dismissed the notice check for the loaded files. */
let noticeCheckIgnored = false;
let language: Language = chooseLanguage(
  readSaved(LANGUAGE_STORAGE_KEY),
  navigator.languages,
);
/** The welcome window's language, which leaves the rest of the page alone. */
let helpLanguage: Language = language;
let themeChoice: ThemeChoice = parseThemeChoice(readSaved(THEME_STORAGE_KEY));
let settings: Settings = parseSettings(readSaved(SETTINGS_STORAGE_KEY));
/** Null unless the user asked to skip the question on start. */
const rememberedPage: AppPage | null = parseSavedPage(
  readSaved(START_PAGE_STORAGE_KEY),
);
let page: AppPage = rememberedPage ?? "merger";
/**
 * Everything typed on the lyric maker page. It is saved in the browser on
 * every change, so it survives switching pages, a reload and a restart.
 */
let makerDraft: MakerDraft = parseMakerDraft(
  readSaved(MAKER_DRAFT_STORAGE_KEY),
);
/** Rows, counted from 0, whose time was found unreadable. */
const badMakerRows = new Set<number>();
/** Why the last press of Save made no file, or null if it did. */
let makerSaveProblem: Exclude<MadeLrc, { kind: "ok" }> | null = null;
/**
 * Typing lines with their times, typing each character's time by hand, or
 * timing each character to a song. All three edit the same rows.
 */
type MakerMode = "lines" | "words" | "timing";
let makerMode: MakerMode = "lines";
const makerHost = { rows: () => makerDraft.rows, changed: makerChanged, text };
const timingView = createTimingView(makerHost);
const wordEditor = createWordEditor(makerHost);

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`Missing element #${id}`);
  }
  return element as T;
}

const languageSwitch = byId<HTMLDivElement>("language-switch");
const themeSwitch = byId<HTMLDivElement>("theme-switch");
const pageSwitch = byId<HTMLDivElement>("page-switch");
const pageTitle = byId<HTMLHeadingElement>("page-title");
const helpButton = byId<HTMLButtonElement>("open-help");
const installButton = byId<HTMLButtonElement>("open-install");
const installDialog = byId<HTMLDialogElement>("install-dialog");
const installSteps = byId<HTMLParagraphElement>("install-steps");
const mergerPage = byId<HTMLDivElement>("merger-page");
const makerPage = byId<HTMLDivElement>("maker-page");
const makerRowList = byId<HTMLOListElement>("maker-rows");
const makerError = byId<HTMLParagraphElement>("maker-error");
const makerSaveStatus = byId<HTMLParagraphElement>("maker-save-status");
const makerPreview = byId<HTMLDivElement>("maker-preview");
const makerModeSwitch = byId<HTMLDivElement>("maker-mode-switch");
const makerToolbar = byId<HTMLDivElement>("maker-toolbar");
const makerLinesMode = byId<HTMLDivElement>("maker-lines-mode");
const makerWordsMode = byId<HTMLDivElement>("maker-words-mode");
const makerTimingMode = byId<HTMLDivElement>("maker-timing-mode");
const makerImportInput = byId<HTMLInputElement>("maker-import");
const makerImportError = byId<HTMLParagraphElement>("maker-import-error");
const makerTagInputs = MAKER_TAG_NAMES.map((name) => ({
  name,
  input: byId<HTMLInputElement>(`maker-tag-${name}`),
}));
const pageChooser = byId<HTMLDialogElement>("page-chooser");
const rememberPageBox = byId<HTMLInputElement>("remember-page");
const askStartPageBox = byId<HTMLInputElement>("setting-ask-start-page");
const includePronunciation = byId<HTMLInputElement>("include-pronunciation");
const pronunciationSlot = byId<HTMLDivElement>("slot-pronunciation");
const generateRomajiButton = byId<HTMLButtonElement>("generate-romaji");
const generateError = byId<HTMLParagraphElement>("generate-error");
const sameFileWarning = byId<HTMLDivElement>("same-file-warning");
const toleranceInput = byId<HTMLInputElement>("tolerance");
const wordTimesCard = byId<HTMLElement>("word-times-card");
const stripWordTimesBox = byId<HTMLInputElement>("strip-word-times");
const toleranceError = byId<HTMLParagraphElement>("tolerance-error");
/** The latest valid text of the tolerance field. */
let lastValidTolerance = toleranceInput.value.trim();
/** The tolerance field's text the merge was last made with. */
let acceptedToleranceText = toleranceInput.value;
const resultStatus = byId<HTMLParagraphElement>("result-status");
const exampleOffer = byId<HTMLDivElement>("example-offer");
const simpleGuide = byId<HTMLDetailsElement>("simple-guide");
const warnings = byId<HTMLDivElement>("warnings");
const resultActions = byId<HTMLDivElement>("result-actions");
const editSwitch = byId<HTMLDivElement>("edit-switch");
const editBar = byId<HTMLDivElement>("edit-bar");
const editHint = byId<HTMLParagraphElement>("edit-hint");
const splitButton = byId<HTMLButtonElement>("split");
const noticeButton = byId<HTMLButtonElement>("mark-notice");
const standaloneButton = byId<HTMLButtonElement>("mark-standalone");
const undoButton = byId<HTMLButtonElement>("undo");
const confirmDialog = byId<HTMLDialogElement>("confirm-dialog");
const confirmBody = byId<HTMLParagraphElement>("confirm-body");
const confirmProceed = byId<HTMLButtonElement>("confirm-proceed");
const helpDialog = byId<HTMLDialogElement>("help-dialog");
const settingsDialog = byId<HTMLDialogElement>("settings-dialog");
const skipCreditLinesBox = byId<HTMLInputElement>("setting-skip-credit-lines");
const wordTimedRomajiBox = byId<HTMLInputElement>("setting-word-timed-romaji");
const romajiDialog = byId<HTMLDialogElement>("romaji-dialog");
const romajiBody = byId<HTMLParagraphElement>("romaji-body");
const romajiWordTimesBox = byId<HTMLInputElement>("romaji-word-times");
const romajiDontAskBox = byId<HTMLInputElement>("romaji-dont-ask");
const helpLanguageSwitch = byId<HTMLDivElement>("help-language-switch");
const hideHelp = byId<HTMLInputElement>("hide-help");
const preview = byId<HTMLDivElement>("preview");
const manualEdit = byId<HTMLDivElement>("manual-edit");
const manualEditor = byId<HTMLTextAreaElement>("manual-editor");
const formatProblems = byId<HTMLDivElement>("format-problems");
const downloadButton = byId<HTMLButtonElement>("download");
const saveStatus = byId<HTMLParagraphElement>("save-status");

// Storage can be unavailable, for example in a private window. The language
// and theme then simply follow the browser on every visit.
function readSaved(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // See readSaved: the choice still holds until the page closes.
  }
}

function forget(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // See readSaved: there is nothing saved to remove.
  }
}

/** Shows the chosen theme; "auto" leaves it to the system setting. */
function renderTheme() {
  if (themeChoice === "auto") {
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = themeChoice;
  }
  for (const button of themeSwitch.querySelectorAll("button")) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.themeChoice === themeChoice),
    );
  }
}

function text(): Messages {
  return MESSAGES[language];
}

function pageText(key: string | undefined): string {
  const page: Record<string, string> = { ...text().page };
  const value = key === undefined ? undefined : page[key];
  if (value === undefined) {
    throw new Error(`Missing interface text "${key}"`);
  }
  return value;
}

function renderPageText() {
  document.documentElement.lang = text().htmlLang;
  const title = page === "maker" ? text().page.makerTitle : text().page.title;
  document.title = title;
  pageTitle.textContent = title;
  for (const element of document.querySelectorAll<HTMLElement>("[data-i18n]")) {
    element.textContent = pageText(element.dataset.i18n);
  }
  for (const element of document.querySelectorAll<HTMLElement>(
    "[data-i18n-aria-label]",
  )) {
    element.setAttribute("aria-label", pageText(element.dataset.i18nAriaLabel));
  }
  for (const element of document.querySelectorAll<HTMLElement>(
    "[data-i18n-title]",
  )) {
    element.title = pageText(element.dataset.i18nTitle);
  }
  for (const button of languageSwitch.querySelectorAll("button")) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.language === language),
    );
  }
}

function renderHelpText() {
  const help = MESSAGES[helpLanguage];
  const helpText: Record<string, string> = { ...help.help };
  helpDialog.lang = help.htmlLang;
  for (const element of helpDialog.querySelectorAll<HTMLElement>(
    "[data-help]",
  )) {
    const value = helpText[element.dataset.help ?? ""];
    if (value === undefined) {
      throw new Error(`Missing help text "${element.dataset.help}"`);
    }
    element.textContent = value;
  }
  helpLanguageSwitch.setAttribute("aria-label", help.page.languageSwitch);
  for (const button of helpLanguageSwitch.querySelectorAll("button")) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.language === helpLanguage),
    );
  }
}

function openHelp() {
  helpLanguage = language;
  hideHelp.checked = !opensOnStart(readSaved(HELP_HIDDEN_STORAGE_KEY));
  renderHelpText();
  helpDialog.showModal();
}

function slotMessage(state: SlotState): string {
  switch (state.kind) {
    case "empty":
      return text().noFile;
    case "reading":
      return text().reading(state.fileName);
    case "loaded":
      return state.generated === true
        ? text().generatedRomaji(state.lrc.lines.length)
        : text().loaded(state.fileName, state.lrc.lines.length);
    case "generating":
      return text().generatingRomaji;
    case "noTimedLines":
      return text().noTimedLines(state.fileName);
    case "notUtf8":
      return text().notUtf8(state.fileName);
    case "unreadable":
      return text().unreadable(state.fileName);
  }
}

function renderSlots() {
  generateError.hidden = generateProblem === null;
  generateError.textContent =
    generateProblem === null ? "" : text()[generateProblem];
  for (const slot of SLOT_NAMES) {
    const state = slots[slot];
    const status = byId<HTMLParagraphElement>(`status-${slot}`);
    status.textContent = slotMessage(state);
    status.classList.toggle(
      "error",
      state.kind === "noTimedLines" ||
        state.kind === "notUtf8" ||
        state.kind === "unreadable",
    );
  }
}

/**
 * Warns when two or three boxes were given the same file, which is almost
 * always a slip. The files are still merged, so this only points it out.
 */
function renderSameFileWarning() {
  const labels: Record<SlotName, string> = {
    original: text().page.originalLabel,
    translation: text().page.translationLabel,
    pronunciation: text().page.pronunciationLabel,
  };
  const groups = findSameFileGroups(
    SLOT_NAMES.map((slot) => {
      const state = slots[slot];
      const inUse = slot !== "pronunciation" || includePronunciation.checked;
      return [slot, inUse && state.kind === "loaded" ? state.fileText : null];
    }),
  );
  sameFileWarning.replaceChildren(
    ...groups.map((group) => {
      const paragraph = document.createElement("p");
      paragraph.textContent = text().sameFile(
        group.map((slot) => labels[slot]),
      );
      return paragraph;
    }),
  );
  sameFileWarning.hidden = groups.length === 0;
}

async function readSlotFile(file: File): Promise<SlotState> {
  const fileName = file.name;
  try {
    const fileText = decodeLyricFile(await file.arrayBuffer());
    const lrc = parseLrc(fileText);
    return lrc.lines.length === 0
      ? { kind: "noTimedLines", fileName }
      : { kind: "loaded", fileName, fileText, lrc };
  } catch (error) {
    return {
      kind: error instanceof NotUtf8Error ? "notUtf8" : "unreadable",
      fileName,
    };
  }
}

/** Drops typed changes, so Manual edit starts again from the merge. */
function resetManualText() {
  manualText = null;
  manualTextChanged = false;
}

/** Drops hand-made edits, which only fit the merge they were made on. */
function resetEdits() {
  edits = [];
  selection = null;
  lastEdit = null;
  resetManualText();
}

/** Whether there are edits of either kind that a change would clear. */
function hasEdits(): boolean {
  return edits.length > 0 || manualTextChanged;
}

/** What to do once the user agrees in the confirm dialog. */
let afterConfirm: (() => void) | null = null;

function askToConfirm(body: string, proceedLabel: string, proceed: () => void) {
  afterConfirm = proceed;
  confirmBody.textContent = body;
  confirmProceed.textContent = proceedLabel;
  confirmDialog.showModal();
}

/**
 * Runs `proceed` straight away when there are no edits to lose, and
 * otherwise only once the user agrees that their edits will be cleared.
 * Leaving Manual edit clears only the typed changes, so only those count.
 */
function confirmDiscardingEdits(reason: DiscardReason, proceed: () => void) {
  const wouldLose = reason === "leaveManual" ? manualTextChanged : hasEdits();
  if (!wouldLose) {
    proceed();
    return;
  }
  askToConfirm(text().discardBody(reason), text().page.discardConfirm, proceed);
}

/** Why the last press of "Generate romaji" made nothing, if it did not. */
let generateProblem: "romajiNeedsOriginal" | "romajiFailed" | null = null;

/** Whether the pronunciation box holds romaji made from the original. */
function hasGeneratedRomaji(): boolean {
  const state = slots.pronunciation;
  return (
    state.kind === "generating" ||
    (state.kind === "loaded" && state.generated === true)
  );
}

/**
 * Counts changes to the pronunciation box, so romaji that finishes after the
 * box was given something else is dropped instead of replacing it.
 */
let pronunciationChanges = 0;

async function loadFile(slot: SlotName, file: File) {
  noticeCheckIgnored = false;
  resetEdits();
  if (slot === "pronunciation") {
    pronunciationChanges += 1;
  } else if (slot === "original") {
    generateProblem = null;
  }
  for (const leftover of boxesStillHoldingExample(slots, slot)) {
    slots[leftover] = { kind: "empty" };
  }
  slots[slot] = { kind: "reading", fileName: file.name };
  render();
  slots[slot] = await readSlotFile(file);
  if (slot === "original" && hasGeneratedRomaji()) {
    // Romaji made from the old original no longer fits; make it again.
    await fillWithRomaji();
    return;
  }
  render();
}

/**
 * Puts romaji made from the original into the pronunciation box and
 * includes it in the merge. The dictionary loads the first time, which takes
 * a few seconds, so the box says so meanwhile.
 */
async function fillWithRomaji() {
  const original = slots.original;
  if (original.kind !== "loaded") {
    generateProblem = "romajiNeedsOriginal";
    render();
    return;
  }
  generateProblem = null;
  resetEdits();
  pronunciationChanges += 1;
  const thisChange = pronunciationChanges;
  slots.pronunciation = { kind: "generating" };
  byId<HTMLInputElement>("file-pronunciation").value = "";
  includePronunciation.checked = true;
  pronunciationSlot.hidden = false;
  render();
  try {
    const tokenize = await loadJapaneseTokenizer();
    if (thisChange !== pronunciationChanges) {
      return;
    }
    const romaji = generateRomaji(original.lrc, tokenize, settings);
    slots.pronunciation = {
      kind: "loaded",
      fileName: text().page.generateRomaji,
      fileText: romaji.fileText,
      lrc: romaji.lrc,
      generated: true,
      skippedCreditLines: settings.skipCreditLines,
    };
  } catch {
    if (thisChange !== pronunciationChanges) {
      return;
    }
    slots.pronunciation = { kind: "empty" };
    generateProblem = "romajiFailed";
  }
  render();
}

// One window says the romaji may have mistakes and, if there are edits, that
// they will be cleared, since two windows in a row would be tiresome. For
// word-by-word lyrics the same window asks whether to keep their time tags,
// until the user ticks "don't ask again".
generateRomajiButton.addEventListener("click", () => {
  const original = slots.original;
  if (original.kind !== "loaded") {
    void fillWithRomaji();
    return;
  }
  const body = hasEdits()
    ? `${text().romajiNotice}

${text().discardBody("romaji")}`
    : text().romajiNotice;
  const wordByWord = original.lrc.lines.some(
    (line) => parseWordTimes(line.text) !== null,
  );
  // Time tags that would be removed before the merge are not worth asking about.
  if (wordByWord && settings.askWordTimedRomaji && !settings.stripWordTimes) {
    romajiBody.textContent = body;
    romajiWordTimesBox.checked = settings.wordTimedRomaji;
    romajiDontAskBox.checked = false;
    romajiDialog.showModal();
    return;
  }
  askToConfirm(body, text().page.generateRomaji, () => void fillWithRomaji());
});
// The answer becomes the setting, so it is used whenever the window is not
// shown, and Settings shows it.
byId<HTMLButtonElement>("romaji-proceed").addEventListener("click", () => {
  settings = {
    ...settings,
    wordTimedRomaji: romajiWordTimesBox.checked,
    askWordTimedRomaji: !romajiDontAskBox.checked,
  };
  save(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  romajiDialog.close();
  void fillWithRomaji();
});
byId<HTMLButtonElement>("romaji-cancel").addEventListener("click", () => {
  romajiDialog.close();
});

/**
 * Returns the tolerance in milliseconds, or null if the field is invalid. An
 * emptied field still counts as its last valid time, which is put back when
 * the user leaves the field without typing anything.
 */
function toleranceMsOf(fieldText: string): number | null {
  const typed = fieldText.trim();
  return parseTimestamp(typed === "" ? lastValidTolerance : typed);
}

function readToleranceMs(): number | null {
  return toleranceMsOf(toleranceInput.value);
}

/**
 * Lists lines in a message. When `locate` is given, each line is a button
 * that finds the line in the preview so it can be paired by hand.
 */
function lineList(
  lines: LyricLine[],
  locate?: (line: LyricLine) => void,
): HTMLUListElement {
  const list = document.createElement("ul");
  for (const line of lines) {
    const item = document.createElement("li");
    const label = `${formatTimestamp(line.timeMs)} ${line.text}`;
    if (locate === undefined) {
      item.textContent = label;
    } else {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "link-button";
      button.title = text().locate;
      button.textContent = label;
      button.addEventListener("click", () => locate(line));
      item.append(button);
    }
    list.append(item);
  }
  return list;
}

function addWarning(
  id: string,
  title: string,
  advice: string,
  lines: LyricLine[],
  locate: (line: LyricLine) => void,
) {
  if (lines.length === 0) {
    return;
  }
  const details = document.createElement("details");
  details.className = "message warning";
  details.open = openWarnings.has(id);
  details.addEventListener("toggle", () => {
    if (details.open) {
      openWarnings.add(id);
    } else {
      openWarnings.delete(id);
    }
  });
  const summary = document.createElement("summary");
  summary.textContent = text().countedTitle(title, lines.length);
  const paragraph = document.createElement("p");
  paragraph.textContent = advice;
  details.append(summary, paragraph, lineList(lines, locate));
  warnings.append(details);
}

/**
 * Asks the user to check lines whose translation slot held a copyright
 * notice. Unlike a warning, this is often fine as it is, so it can be ignored.
 */
function addNoticeCheck(lines: LyricLine[], locate: (line: LyricLine) => void) {
  if (lines.length === 0 || noticeCheckIgnored) {
    return;
  }
  const box = document.createElement("div");
  box.className = "message check-request";
  const heading = document.createElement("strong");
  heading.textContent = text().noticeHeading(lines.length);
  const paragraph = document.createElement("p");
  paragraph.textContent = text().noticeBody;
  const ignoreButton = document.createElement("button");
  ignoreButton.type = "button";
  ignoreButton.className = "secondary";
  ignoreButton.textContent = text().ignore;
  ignoreButton.addEventListener("click", () => {
    noticeCheckIgnored = true;
    render();
  });
  box.append(heading, paragraph, lineList(lines, locate), ignoreButton);
  warnings.append(box);
}

function showNoResult(message: string) {
  mergedText = null;
  shownResult = null;
  resultStatus.textContent = message;
  preview.hidden = true;
  manualEdit.hidden = true;
  resultActions.hidden = true;
  editBar.hidden = true;
  simpleGuide.hidden = true;
}

const UNUSED_KEY = {
  translation: "unusedTranslation",
  pronunciation: "unusedPronunciation",
} as const;

const sameLine = (a: LyricLine, b: LyricLine) =>
  a.timeMs === b.timeMs && a.text === b.text;

/** A notice or standalone line named by the time it has in its own file. */
const noticeSource = (notice: Notice): LyricLine => ({
  timeMs: notice.sourceTimeMs,
  text: notice.text,
});

/**
 * Each redraw merges again, which makes new line objects, so selections are
 * compared by what they name rather than by identity.
 */
function sameSelection(a: Selection | null, b: Selection): boolean {
  if (a === null) {
    return false;
  }
  switch (b.where) {
    case "leftOut":
      return (
        a.where === "leftOut" && a.kind === b.kind && sameLine(a.line, b.line)
      );
    case "paired":
      return (
        a.where === "paired" &&
        a.kind === b.kind &&
        a.originalIndex === b.originalIndex
      );
    case "notice":
      return a.where === "notice" && sameLine(a.line, b.line);
    case "original":
      return a.where === "original" && a.originalIndex === b.originalIndex;
    case "standalone":
      return (
        a.where === "standalone" &&
        a.kind === b.kind &&
        sameLine(a.line, b.line)
      );
  }
}

/** The line a selection names, or null if the merge no longer has it. */
function selectedLyricLine(
  result: MergeResult,
  picked: Selection,
): LyricLine | null {
  switch (picked.where) {
    case "leftOut":
      return result[UNUSED_KEY[picked.kind]].some((line) =>
        sameLine(line, picked.line),
      )
        ? picked.line
        : null;
    case "paired": {
      const merged = result.lines[picked.originalIndex];
      return merged === undefined ? null : partnerLine(merged, picked.kind);
    }
    case "notice":
      return result.notices.some((notice) =>
        sameLine(noticeSource(notice), picked.line),
      )
        ? picked.line
        : null;
    case "original": {
      const merged = result.lines[picked.originalIndex];
      return merged === undefined || !canStandAlone(merged)
        ? null
        : { timeMs: merged.timeMs, text: merged.original };
    }
    case "standalone":
      return result.standaloneLines.some(
        (standalone) =>
          standalone.kind === picked.kind &&
          sameLine(noticeSource(standalone), picked.line),
      )
        ? picked.line
        : null;
  }
}

/** The line picked now, if the merge shown still has it. */
function shownSelectedLine(): LyricLine | null {
  return shownResult === null || selection === null
    ? null
    : selectedLyricLine(shownResult, selection);
}

/** Picks a left-out line in the preview, switching to simple edit. */
function locateLine(kind: PartnerKind, line: LyricLine) {
  editMode = "simple";
  selection = { where: "leftOut", kind, line };
  lastEdit = null;
  render();
  preview
    .querySelector(".lrc-block.selected")
    ?.scrollIntoView({ block: "center", behavior: "smooth" });
}

/**
 * Finds an original line in the preview, switching to simple edit so the
 * left-out lines near it can be paired. The line flashes to show where it is.
 * A line with nothing paired is picked, ready to be marked standalone.
 */
function locateOriginalLine(originalIndex: number) {
  editMode = "simple";
  const merged = shownResult?.lines[originalIndex];
  selection =
    merged !== undefined && canStandAlone(merged)
      ? { where: "original", originalIndex }
      : null;
  lastEdit = null;
  render();
  const block = preview.querySelector(`[data-key="original-${originalIndex}"]`);
  block?.scrollIntoView({ block: "center", behavior: "smooth" });
  block?.classList.add("flash");
}

function selectOrUnselect(picked: Selection | null) {
  selection =
    picked === null || sameSelection(selection, picked) ? null : picked;
  lastEdit = null;
  render();
}

function addEdit(edit: Edit, nextSelection: Selection | null, done: LastEdit) {
  edits.push(edit);
  selection = nextSelection;
  lastEdit = done;
  render();
}

function pairSelectedWith(result: MergeResult, originalIndex: number) {
  const original = result.lines[originalIndex];
  if (selection?.where !== "leftOut" || original === undefined) {
    return;
  }
  const { kind, line } = selection;
  addEdit({ type: "pair", kind, line, originalIndex }, null, {
    type: "paired",
    lineText: line.text,
    originalText: original.original,
    originalIndex,
  });
}

function splitSelected() {
  const line = shownSelectedLine();
  if (selection?.where !== "paired" || line === null) {
    return;
  }
  const { kind, originalIndex } = selection;
  addEdit({ type: "split", kind, originalIndex }, null, {
    type: "split",
    lineText: line.text,
  });
}

/** Whether the notice button can act on the picked line. */
function canToggleNotice(picked: Selection | null): boolean {
  if (picked === null) {
    return false;
  }
  switch (picked.where) {
    case "notice":
      return true;
    case "leftOut":
    case "paired":
      return picked.kind === "translation";
    case "original":
    case "standalone":
      return false;
  }
}

/**
 * Turns the picked translation line into a notice, or the picked notice back
 * into a translation line. Either way it stays picked, so a second press
 * turns it back.
 */
function toggleNoticeOnSelected() {
  const line = shownSelectedLine();
  if (!canToggleNotice(selection) || line === null) {
    return;
  }
  if (selection?.where === "notice") {
    addEdit(
      { type: "unmarkNotice", line },
      { where: "leftOut", kind: "translation", line },
      { type: "unmarked", lineText: line.text },
    );
  } else {
    addEdit(
      { type: "markNotice", line },
      { where: "notice", line },
      { type: "marked", lineText: line.text },
    );
  }
}

/** Whether the standalone button can act on the picked line. */
function canToggleStandalone(picked: Selection | null): boolean {
  return (
    picked?.where === "original" ||
    picked?.where === "leftOut" ||
    picked?.where === "standalone"
  );
}

/** Whether the picked line is marked standalone now. */
function isStandaloneSelected(): boolean {
  if (selection?.where === "standalone") {
    return true;
  }
  return (
    selection?.where === "original" &&
    shownResult?.lines[selection.originalIndex]?.standalone === true
  );
}

/**
 * Marks the picked line as standing alone, or unmarks it. It stays picked,
 * so a second press turns it back.
 */
function toggleStandaloneOnSelected() {
  const line = shownSelectedLine();
  if (selection === null || line === null) {
    return;
  }
  const standalone = isStandaloneSelected();
  const done: LastEdit = {
    type: standalone ? "unmarkedStandalone" : "markedStandalone",
    lineText: line.text,
  };
  switch (selection.where) {
    case "original":
      addEdit(
        {
          type: "standaloneOriginal",
          originalIndex: selection.originalIndex,
          standalone: !standalone,
        },
        selection,
        done,
      );
      break;
    case "leftOut":
      addEdit(
        { type: "markStandalone", kind: selection.kind, line },
        { where: "standalone", kind: selection.kind, line },
        done,
      );
      break;
    case "standalone":
      addEdit(
        { type: "unmarkStandalone", kind: selection.kind, line },
        { where: "leftOut", kind: selection.kind, line },
        done,
      );
      break;
  }
}

/** One group of lines in the preview that shares a timestamp. */
type PreviewBlock =
  | { type: "original"; timeMs: number; index: number; merged: MergedLine }
  | { type: "notice"; timeMs: number; index: number; notice: Notice }
  | {
      type: "standalone";
      timeMs: number;
      index: number;
      standalone: StandaloneLine;
    }
  | {
      type: "leftOut";
      timeMs: number;
      index: number;
      kind: PartnerKind;
      line: LyricLine;
    };

function previewBlocks(result: MergeResult): PreviewBlock[] {
  const blocks: PreviewBlock[] = result.lines.map((merged, index) => ({
    type: "original",
    timeMs: merged.timeMs,
    index,
    merged,
  }));
  result.notices.forEach((notice, index) => {
    blocks.push({ type: "notice", timeMs: notice.timeMs, index, notice });
  });
  result.standaloneLines.forEach((standalone, index) => {
    blocks.push({
      type: "standalone",
      timeMs: standalone.timeMs,
      index,
      standalone,
    });
  });
  if (editMode === "simple") {
    for (const kind of ["translation", "pronunciation"] as const) {
      result[UNUSED_KEY[kind]].forEach((line, index) => {
        blocks.push({
          type: "leftOut",
          timeMs: line.timeMs,
          index,
          kind,
          line,
        });
      });
    }
  }
  // The sort is stable, so at equal times original lines come first.
  return blocks.sort((a, b) => a.timeMs - b.timeMs);
}

function blockKey(block: PreviewBlock): string {
  return block.type === "leftOut"
    ? `${block.kind}-${block.index}`
    : `${block.type}-${block.index}`;
}

/** One written line of a block, as a button when it can be clicked. */
function lineElement(
  timeMs: number,
  lineText: string,
  click?: { key: string; onClick: () => void },
): HTMLElement {
  const line = document.createElement(click === undefined ? "span" : "button");
  line.className = "lrc-line";
  line.textContent = formatTimestamp(timeMs) + lineText;
  if (line instanceof HTMLButtonElement && click !== undefined) {
    line.type = "button";
    line.dataset.key = click.key;
    line.addEventListener("click", click.onClick);
  }
  return line;
}

function addTag(element: HTMLElement, tagText: string) {
  const tag = document.createElement("span");
  tag.className = "block-tag";
  tag.textContent = tagText;
  element.append(tag);
}

/**
 * An original line with its translation and pronunciation. While editing,
 * each of its lines is a button: with a left-out line picked, any of them
 * pairs it here; otherwise a translation or pronunciation is picked itself.
 */
function originalBlockElement(
  block: Extract<PreviewBlock, { type: "original" }>,
  result: MergeResult,
): HTMLElement {
  const element = document.createElement("div");
  element.className = "lrc-block";
  const key = blockKey(block);
  element.dataset.key = key;
  const { merged, index, timeMs } = block;
  // An empty original line is a pause, which takes no translation.
  if (editMode !== "simple" || merged.original === "") {
    for (const lineText of mergedLineTexts(merged)) {
      element.append(lineElement(timeMs, lineText));
    }
    return element;
  }

  const pairingNow = selection?.where === "leftOut";
  element.classList.add("editable");
  element.classList.toggle("target", pairingNow);
  element.classList.toggle(
    "just-paired",
    lastEdit?.type === "paired" && lastEdit.originalIndex === index,
  );
  const pairHere = () => pairSelectedWith(result, index);
  if (merged.standalone) {
    element.classList.add("standalone");
    addTag(element, text().standaloneTag);
  }
  // With nothing to pair, clicking an original line with no partner picks it,
  // so it can be marked standalone; clicking any other drops the selection.
  const pickedOriginal: Selection | null = canStandAlone(merged)
    ? { where: "original", originalIndex: index }
    : null;
  const originalLine = lineElement(timeMs, merged.original, {
    key: `${key}-original`,
    onClick: pairingNow ? pairHere : () => selectOrUnselect(pickedOriginal),
  });
  if (pickedOriginal !== null) {
    originalLine.classList.add("pickable");
    originalLine.classList.toggle(
      "selected",
      sameSelection(selection, pickedOriginal),
    );
  }
  element.append(originalLine);
  for (const kind of ["translation", "pronunciation"] as const) {
    const lineText = merged[kind];
    if (lineText === null) {
      continue;
    }
    const picked: Selection = { where: "paired", kind, originalIndex: index };
    const line = lineElement(timeMs, lineText, {
      key: `${key}-${kind}`,
      onClick: pairingNow ? pairHere : () => selectOrUnselect(picked),
    });
    line.classList.add("partner");
    line.classList.toggle("selected", sameSelection(selection, picked));
    element.append(line);
  }
  return element;
}

function previewBlockElement(
  block: PreviewBlock,
  result: MergeResult,
): HTMLElement {
  if (block.type === "original") {
    return originalBlockElement(block, result);
  }
  const editing = editMode === "simple";
  const element = document.createElement(editing ? "button" : "div");
  element.className = "lrc-block";
  element.dataset.key = blockKey(block);
  if (element instanceof HTMLButtonElement) {
    element.type = "button";
  }

  let picked: Selection | null = null;
  if (block.type === "leftOut") {
    element.classList.add("left-out");
    addTag(element, text().leftOutTag(block.kind));
    picked = { where: "leftOut", kind: block.kind, line: block.line };
    element.append(lineElement(block.timeMs, block.line.text));
  } else if (block.type === "standalone") {
    const { standalone } = block;
    if (editing) {
      element.classList.add("standalone");
      addTag(element, text().standaloneTag);
      picked = {
        where: "standalone",
        kind: standalone.kind,
        line: noticeSource(standalone),
      };
    }
    element.append(lineElement(block.timeMs, standalone.text));
  } else {
    if (editing) {
      element.classList.add("notice");
      addTag(element, text().noticeTag);
      picked = { where: "notice", line: noticeSource(block.notice) };
    }
    element.append(lineElement(block.timeMs, block.notice.text));
  }
  if (picked !== null) {
    const thisLine = picked;
    element.classList.toggle("selected", sameSelection(selection, thisLine));
    element.addEventListener("click", () => selectOrUnselect(thisLine));
  }
  return element;
}

function renderPreview(result: MergeResult) {
  // Redrawing replaces every block, so keep the scroll position and focus.
  const scrollTop = preview.scrollTop;
  const focusedKey =
    document.activeElement instanceof HTMLElement &&
    preview.contains(document.activeElement)
      ? document.activeElement.dataset.key
      : undefined;

  preview.classList.toggle("editing", editMode === "simple");
  preview.replaceChildren(
    ...previewBlocks(result).map((block) => previewBlockElement(block, result)),
  );
  preview.hidden = false;
  preview.scrollTop = scrollTop;
  if (focusedKey !== undefined) {
    preview
      .querySelector<HTMLElement>(`[data-key="${focusedKey}"]`)
      ?.focus({ preventScroll: true });
  }
}

function editHintText(result: MergeResult): string {
  if (lastEdit !== null) {
    switch (lastEdit.type) {
      case "paired":
        return text().paired(
          shortenQuote(lastEdit.lineText),
          shortenQuote(lastEdit.originalText),
        );
      case "split":
        return text().splitDone(shortenQuote(lastEdit.lineText));
      case "marked":
        return text().markedNotice(shortenQuote(lastEdit.lineText));
      case "unmarked":
        return text().unmarkedNotice(shortenQuote(lastEdit.lineText));
      case "markedStandalone":
        return text().markedStandalone(shortenQuote(lastEdit.lineText));
      case "unmarkedStandalone":
        return text().unmarkedStandalone(shortenQuote(lastEdit.lineText));
    }
  }
  const line = shownSelectedLine();
  if (selection !== null && line !== null) {
    const quote = shortenQuote(line.text);
    switch (selection.where) {
      case "leftOut":
        return text().selectedLeftOut(quote, selection.kind);
      case "paired":
        return text().selectedPaired(quote, selection.kind);
      case "notice":
        return text().selectedNotice(quote);
      case "original":
        return text().selectedOriginal(quote, isStandaloneSelected());
      case "standalone":
        return text().selectedStandalone(quote);
    }
  }
  const nothingLeft =
    result.unusedTranslation.length === 0 &&
    result.unusedPronunciation.length === 0;
  return nothingLeft ? text().editHintNothingLeft : text().editHint;
}

function renderEditBar(result: MergeResult) {
  for (const button of editSwitch.querySelectorAll("button")) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.editMode === editMode),
    );
  }
  editBar.hidden = editMode !== "simple";
  simpleGuide.hidden = editMode !== "simple";
  // The guide opens by itself only the first time; after that it stays as
  // the user leaves it.
  if (editMode === "simple" && readSaved(GUIDE_SEEN_STORAGE_KEY) === null) {
    simpleGuide.open = true;
    save(GUIDE_SEEN_STORAGE_KEY, "yes");
  }
  editHint.textContent = editHintText(result);
  splitButton.disabled = selection?.where !== "paired";
  noticeButton.disabled = !canToggleNotice(selection);
  noticeButton.setAttribute(
    "aria-pressed",
    String(selection?.where === "notice"),
  );
  standaloneButton.disabled = !canToggleStandalone(selection);
  standaloneButton.setAttribute("aria-pressed", String(isStandaloneSelected()));
  undoButton.disabled = edits.length === 0;
}

/** Selects a line of the Manual edit box, counted from 1, and shows it. */
function selectEditorLine(lineNumber: number) {
  const lines = manualEditor.value.split("\n");
  const start = lines
    .slice(0, lineNumber - 1)
    .reduce((length, line) => length + line.length + 1, 0);
  manualEditor.focus();
  manualEditor.setSelectionRange(
    start,
    start + (lines[lineNumber - 1] ?? "").length,
  );
  // Browsers do not always scroll a text box to its selection, so scroll to
  // the line's place, assuming lines do not wrap, which lyric lines rarely do.
  const lineHeight = parseFloat(getComputedStyle(manualEditor).lineHeight);
  if (!Number.isNaN(lineHeight)) {
    manualEditor.scrollTop =
      (lineNumber - 1) * lineHeight - manualEditor.clientHeight / 2;
  }
}

function problemGroup(
  className: string,
  title: string,
  body: string,
  problems: LrcProblem[],
): HTMLElement {
  const box = document.createElement("div");
  box.className = `message ${className}`;
  const heading = document.createElement("strong");
  heading.textContent = text().countedTitle(title, problems.length);
  const paragraph = document.createElement("p");
  paragraph.textContent = body;
  const list = document.createElement("ul");
  for (const problem of problems) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "link-button";
    button.title = text().locateProblem;
    button.textContent = text().problemAt(
      problem.lineNumber,
      text().problem(problem.kind),
    );
    button.addEventListener("click", () =>
      selectEditorLine(problem.lineNumber),
    );
    const line = document.createElement("code");
    line.textContent = problem.lineText;
    item.append(button, line);
    list.append(item);
  }
  box.append(heading, paragraph, list);
  return box;
}

/** Lists the format problems in the Manual edit box as it changes. */
function renderFormatProblems() {
  const problems = checkLrcText(manualEditor.value);
  const errors = problems.filter((problem) => problem.severity === "error");
  const outOfOrder = problems.filter(
    (problem) => problem.severity === "warning",
  );
  const groups: HTMLElement[] = [];
  if (errors.length > 0) {
    groups.push(
      problemGroup(
        "format-error",
        text().formatErrorsTitle,
        text().formatErrorsBody,
        errors,
      ),
    );
  }
  if (outOfOrder.length > 0) {
    groups.push(
      problemGroup(
        "warning",
        text().outOfOrderTitle,
        text().outOfOrderBody,
        outOfOrder,
      ),
    );
  }
  if (groups.length === 0) {
    const fine = document.createElement("p");
    fine.className = "format-fine";
    fine.textContent = text().noFormatProblems;
    groups.push(fine);
  }
  formatProblems.replaceChildren(...groups);
}

/** Shows the Manual edit box, which starts as the merge with simple edits. */
function renderManualEdit(merged: string) {
  manualText ??= merged;
  // Setting the value moves the cursor, so only do it when the text differs.
  if (manualEditor.value !== manualText) {
    manualEditor.value = manualText;
  }
  manualEdit.hidden = false;
  preview.hidden = true;
  renderFormatProblems();
}

function loadedLrc(slot: SlotName): ParsedLrc | null {
  const state = slots[slot];
  return state.kind === "loaded" ? state.lrc : null;
}

function renderResult() {
  warnings.replaceChildren();
  // A message about an earlier save would be stale once anything changes.
  saveStatus.hidden = true;
  const toleranceMs = readToleranceMs();
  toleranceError.hidden = toleranceMs !== null;

  const original = loadedLrc("original");
  const translation = loadedLrc("translation");
  const pronunciation = includePronunciation.checked
    ? loadedLrc("pronunciation")
    : null;
  const canMerge =
    original !== null && (translation !== null || pronunciation !== null);
  exampleOffer.hidden = canMerge;
  wordTimesCard.hidden = ![original, translation, pronunciation].some(
    (lrc) => lrc !== null && hasWordTimes(lrc),
  );
  stripWordTimesBox.checked = settings.stripWordTimes;
  const forMerge = (lrc: ParsedLrc) =>
    settings.stripWordTimes ? withoutWordTimesInFile(lrc) : lrc;

  if (original === null || !canMerge) {
    showNoResult(text().emptyResult);
    return;
  }
  if (includePronunciation.checked && pronunciation === null) {
    showNoResult(text().needPronunciation);
    return;
  }
  if (toleranceMs === null) {
    showNoResult(text().fixTolerance);
    return;
  }

  const result = applyEdits(
    mergeLyrics(
      forMerge(original),
      translation && forMerge(translation),
      pronunciation && forMerge(pronunciation),
      toleranceMs,
    ),
    edits,
  );
  shownResult = result;
  mergedText = formatMergedLrc(result);
  // A selection the merge no longer has, such as after an undo, is dropped.
  if (selection !== null && selectedLyricLine(result, selection) === null) {
    selection = null;
  }

  // Credit lines left without romaji on purpose are not missing anything.
  const pronunciationState = slots.pronunciation;
  const creditsSkipped =
    pronunciationState.kind === "loaded" &&
    pronunciationState.skippedCreditLines === true;
  const missingPronunciation = result.missingPronunciation.filter(
    (line) => !(creditsSkipped && isCreditLine(line.text)),
  );
  const skippedCreditCount =
    result.missingPronunciation.length - missingPronunciation.length;
  // Standalone lines need no partner, so they are not counted.
  const sungLineCount = result.lines.filter(
    (line) => line.original !== "" && !line.standalone,
  ).length;
  if (result.hasTranslation) {
    const matchedCount =
      sungLineCount -
      result.missingTranslation.length -
      result.noticeInsteadOfTranslation.length;
    resultStatus.textContent = text().mergedSummary(
      matchedCount,
      sungLineCount,
    );
  } else {
    resultStatus.textContent = text().pronunciationSummary(
      sungLineCount - skippedCreditCount - missingPronunciation.length,
      sungLineCount - skippedCreditCount,
    );
  }
  resultActions.hidden = false;
  renderEditBar(result);

  // The merge's warnings are about the files, not the typed text, and
  // finding a line from one would leave Manual edit, so they are not shown.
  if (editMode === "manual") {
    renderManualEdit(mergedText);
    return;
  }
  manualEdit.hidden = true;

  const locateOriginal = (line: LyricLine) =>
    locateOriginalLine(
      result.lines.findIndex(
        (merged) =>
          merged.timeMs === line.timeMs && merged.original === line.text,
      ),
    );
  addNoticeCheck(result.noticeInsteadOfTranslation, locateOriginal);
  addWarning(
    "missingTranslation",
    text().missingTranslationTitle,
    text().missingTranslationBody,
    result.missingTranslation,
    locateOriginal,
  );
  addWarning(
    "unusedTranslation",
    text().unusedTranslationTitle,
    text().unusedBody,
    result.unusedTranslation,
    (line) => locateLine("translation", line),
  );
  addWarning(
    "missingPronunciation",
    text().missingPronunciationTitle,
    text().missingPronunciationBody,
    missingPronunciation,
    locateOriginal,
  );
  addWarning(
    "unusedPronunciation",
    text().unusedPronunciationTitle,
    text().unusedBody,
    result.unusedPronunciation,
    (line) => locateLine("pronunciation", line),
  );
  renderPreview(result);
}

/** Redraws everything that depends on the language, files or settings. */
function render() {
  renderPageText();
  renderPage();
  renderSlots();
  renderSameFileWarning();
  renderResult();
  renderMakerRows();
  renderMakerMode();
}

/** Shows the chosen page; the other keeps its state while hidden. */
function renderPage() {
  mergerPage.hidden = page !== "merger";
  makerPage.hidden = page !== "maker";
  // The welcome window explains merging, so it belongs to the merger page.
  helpButton.hidden = page !== "merger";
  for (const button of pageSwitch.querySelectorAll("button")) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.pageChoice === page),
    );
  }
}

function usePage(chosen: AppPage) {
  page = chosen;
  renderPageText();
  renderPage();
}

function makerInput(
  className: string,
  value: string,
  label: string,
  onInput: (value: string) => void,
): HTMLInputElement {
  const input = document.createElement("input");
  input.type = "text";
  input.className = className;
  input.value = value;
  input.autocomplete = "off";
  input.spellcheck = false;
  input.setAttribute("aria-label", label);
  input.addEventListener("input", () => onInput(input.value));
  return input;
}

function markTimeInput(input: HTMLInputElement, bad: boolean) {
  input.classList.toggle("invalid", bad);
  if (bad) {
    input.setAttribute("aria-invalid", "true");
  } else {
    input.removeAttribute("aria-invalid");
  }
}

/** Draws one row per lyric line: its time, its words and a remove button. */
function renderMakerRows(focus?: { row: number; box: "time" | "text" }) {
  renderMakerError();
  makerChanged();
  makerRowList.replaceChildren();
  makerDraft.rows.forEach((row, index) => {
    const item = document.createElement("li");
    item.className = "maker-row";

    const timeInput = makerInput(
      "maker-time",
      row.time,
      text().makerTimeLabel(index + 1),
      (value) => {
        setRowTime(row, value);
        if (badMakerRows.delete(index)) {
          markTimeInput(timeInput, false);
        }
        makerChanged();
      },
    );
    timeInput.placeholder = "00:00.00";
    timeInput.inputMode = "decimal";
    // Fills in ":" and "." while typing at the end, but not while deleting,
    // so Backspace can still remove them.
    timeInput.addEventListener("input", (event) => {
      if (punctuateAsTyped(timeInput, event)) {
        setRowTime(row, timeInput.value);
        makerChanged();
      }
    });
    markTimeInput(timeInput, badMakerRows.has(index));
    // A time is checked once the user leaves its box, not while typing it.
    timeInput.addEventListener("blur", () => {
      if (row.time.trim() !== "" && !rowTimeIsValid(row)) {
        badMakerRows.add(index);
        markTimeInput(timeInput, true);
      }
    });

    const textInput = makerInput(
      "maker-text",
      row.text,
      text().makerTextLabel(index + 1),
      (value) => {
        row.text = value;
        makerChanged();
      },
    );

    timeInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        textInput.focus();
      }
    });
    // Enter while choosing characters in a Japanese or Chinese input method
    // confirms them, so it must not add a line.
    textInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        addMakerRow(index + 1);
      }
    });

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "secondary icon-button maker-remove";
    removeButton.textContent = "×";
    removeButton.setAttribute("aria-label", text().makerRemoveRow(index + 1));
    removeButton.title = text().makerRemoveRow(index + 1);
    removeButton.addEventListener("click", () => removeMakerRow(index));

    item.append(timeInput, textInput, removeButton);
    makerRowList.append(item);
  });

  if (focus !== undefined) {
    makerRowList
      .querySelectorAll<HTMLInputElement>(`.maker-${focus.box}`)
      [focus.row]?.focus();
  }
}

/**
 * Shows the typed rows as the file they will be saved as, redrawn on every
 * key press. A song is at most a few hundred short lines, so redrawing it
 * all is far quicker than typing. Lines whose time cannot be read are red.
 */
function renderMakerPreview() {
  const lines = previewMadeLines(makerDraft.rows, makerDraft.tags);
  if (lines.length === 0) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = text().page.makerPreviewEmpty;
    makerPreview.replaceChildren(empty);
    return;
  }
  makerPreview.replaceChildren(
    ...lines.map((line) => {
      const element = document.createElement("span");
      element.className = "lrc-line";
      element.textContent = line.text;
      if (!line.timeIsValid && line.rowNumber !== null) {
        element.classList.add("bad-time");
        element.title = text().makerPreviewBadTime(line.rowNumber);
      }
      return element;
    }),
  );
}

/** Keeps the preview and the saved draft up to date after any edit. */
function makerChanged() {
  renderMakerPreview();
  save(MAKER_DRAFT_STORAGE_KEY, JSON.stringify(makerDraft));
}

/** Shows the saved tags in their boxes. */
function renderMakerTags() {
  for (const { name, input } of makerTagInputs) {
    input.value = makerDraft.tags[name];
  }
}

/** Starts the page afresh: no tags, one empty row, no messages. */
function clearMaker() {
  makerDraft = emptyDraft();
  badMakerRows.clear();
  makerSaveProblem = null;
  makerSaveStatus.hidden = true;
  timingView.reset();
  renderMakerTags();
  renderMakerRows();
  renderMakerMode();
  if (makerMode === "lines") {
    makerTagInputs[0]?.input.focus();
  }
}

/** Moves the marks on unreadable times along when a row is added or removed. */
function shiftBadMakerRows(from: number, by: 1 | -1) {
  const shifted = [...badMakerRows]
    .filter((index) => by === 1 || index !== from)
    .map((index) => (index >= from ? index + by : index));
  badMakerRows.clear();
  for (const index of shifted) {
    badMakerRows.add(index);
  }
}

function addMakerRow(at: number) {
  shiftBadMakerRows(at, 1);
  makerDraft.rows.splice(at, 0, { time: "", text: "" });
  renderMakerRows({ row: at, box: "time" });
}

function removeMakerRow(at: number) {
  shiftBadMakerRows(at, -1);
  makerDraft.rows.splice(at, 1);
  // The page always keeps one row to type in.
  if (makerDraft.rows.length === 0) {
    makerDraft.rows = [{ time: "", text: "" }];
  }
  renderMakerRows({
    row: Math.min(at, makerDraft.rows.length - 1),
    box: "time",
  });
}

/** Shows the chosen mode of the maker; all three edit the same rows. */
function renderMakerMode() {
  makerLinesMode.hidden = makerMode !== "lines";
  makerWordsMode.hidden = makerMode !== "words";
  makerTimingMode.hidden = makerMode !== "timing";
  for (const button of makerModeSwitch.querySelectorAll("button")) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.makerMode === makerMode),
    );
  }
  if (makerMode === "timing") {
    timingView.render();
  } else if (makerMode === "words") {
    wordEditor.render();
  }
}

function useMakerMode(chosen: MakerMode) {
  makerMode = chosen;
  // The other modes may have changed a line, so the rows are drawn again.
  renderMakerRows();
  renderMakerMode();
}

/** Fills the maker from an LRC file, replacing what is on the page. */
async function importMakerFile(file: File) {
  makerImportError.hidden = true;
  let imported: MakerDraft | null = null;
  try {
    imported = importLyrics(decodeLyricFile(await file.arrayBuffer()));
  } catch {
    // An unreadable file is reported below, like one with no timed lines.
  }
  if (imported === null) {
    makerImportError.textContent = text().makerImportFailed(file.name);
    makerImportError.hidden = false;
    return;
  }
  const draft = imported;
  const replace = () => {
    makerDraft = draft;
    badMakerRows.clear();
    makerSaveProblem = null;
    makerSaveStatus.hidden = true;
    timingView.reset();
    renderMakerTags();
    renderMakerRows();
    renderMakerMode();
  };
  if (draftIsEmpty(makerDraft)) {
    replace();
  } else {
    askToConfirm(text().page.makerImportBody, text().page.makerImport, replace);
  }
}

/** Says why the last save did not happen, in the current language. */
function renderMakerError() {
  if (makerSaveProblem === null) {
    makerError.hidden = true;
    return;
  }
  makerError.textContent =
    makerSaveProblem.kind === "empty"
      ? text().makerNothingToSave
      : text().makerBadTimes(
          makerSaveProblem.rowIndexes.map((index) => index + 1),
        );
  makerError.hidden = false;
}

function saveMadeLyrics() {
  makerSaveStatus.hidden = true;
  const made = makeLrc(makerDraft.rows, makerDraft.tags);
  badMakerRows.clear();
  switch (made.kind) {
    case "empty":
      makerSaveProblem = made;
      renderMakerRows();
      return;
    case "badTimes": {
      makerSaveProblem = made;
      for (const index of made.rowIndexes) {
        badMakerRows.add(index);
      }
      const firstBad = made.rowIndexes[0];
      renderMakerRows(
        firstBad === undefined ? undefined : { row: firstBad, box: "time" },
      );
      return;
    }
    case "ok":
      makerSaveProblem = null;
      renderMakerRows();
      void saveTextFile(made.fileText, "lyrics.lrc").then((outcome) =>
        showSaveOutcome(outcome, makerSaveStatus),
      );
  }
}

/** Says how the latest save went; a plain download needs no message. */
function showSaveOutcome(outcome: SaveOutcome, status: HTMLElement) {
  status.classList.toggle("error", outcome.kind === "fellBack");
  switch (outcome.kind) {
    case "saved":
      status.textContent = text().saved(outcome.fileName);
      break;
    case "fellBack":
      status.textContent = text().saveFellBack;
      break;
    case "downloaded":
    case "cancelled":
      status.textContent = "";
  }
  status.hidden = status.textContent === "";
}

function saveFile(fileText: string) {
  const original = slots.original;
  if (original.kind !== "loaded") {
    return;
  }
  // Players find lyrics by file name, so keep the original's name.
  const fileName = original.fileName.replace(/\.[^.]*$/, "") + ".lrc";
  void saveTextFile(fileText, fileName).then((outcome) =>
    showSaveOutcome(outcome, saveStatus),
  );
}

/**
 * Downloads the merge, or in Manual edit the typed text, after asking first
 * if that text has format errors.
 */
function downloadMergedFile() {
  if (editMode !== "manual" || manualText === null) {
    if (mergedText !== null) {
      saveFile(mergedText);
    }
    return;
  }
  const typed = manualText;
  const errorCount = checkLrcText(typed).filter(
    (problem) => problem.severity === "error",
  ).length;
  if (errorCount === 0) {
    saveFile(typed);
    return;
  }
  askToConfirm(
    text().downloadWithErrors(errorCount),
    text().page.downloadAnyway,
    () => saveFile(typed),
  );
}

function languageButton(code: Language, choose: () => void) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.language = code;
  // Each name is written in its own language, so it carries its own lang.
  button.lang = MESSAGES[code].htmlLang;
  button.textContent = LANGUAGE_NAMES[code];
  button.addEventListener("click", choose);
  return button;
}

for (const code of Object.keys(LANGUAGE_NAMES) as Language[]) {
  languageSwitch.append(
    languageButton(code, () => {
      language = code;
      save(LANGUAGE_STORAGE_KEY, language);
      render();
    }),
  );
  helpLanguageSwitch.append(
    languageButton(code, () => {
      helpLanguage = code;
      renderHelpText();
    }),
  );
}

for (const button of themeSwitch.querySelectorAll("button")) {
  button.addEventListener("click", () => {
    themeChoice = parseThemeChoice(button.dataset.themeChoice ?? null);
    save(THEME_STORAGE_KEY, themeChoice);
    renderTheme();
  });
}

/** Set while a file box opens because the user agreed to lose their edits. */
let pickingAfterDiscard = false;

for (const slot of SLOT_NAMES) {
  const input = byId<HTMLInputElement>(`file-${slot}`);
  // The edits are cleared only once a file is chosen, not if picking is
  // cancelled.
  input.addEventListener("click", (event) => {
    if (pickingAfterDiscard || !hasEdits()) {
      pickingAfterDiscard = false;
      return;
    }
    event.preventDefault();
    confirmDiscardingEdits("file", () => {
      pickingAfterDiscard = true;
      input.click();
    });
  });
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (file !== undefined) {
      void loadFile(slot, file);
    }
  });

  const dropZone = input.closest<HTMLElement>(".slot");
  if (dropZone === null) {
    throw new Error(`Missing drop zone for ${slot}`);
  }
  dropZone.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropZone.classList.add("drag-over");
  });
  dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("drag-over");
  });
  dropZone.addEventListener("drop", (event) => {
    event.preventDefault();
    dropZone.classList.remove("drag-over");
    const file = event.dataTransfer?.files[0];
    if (file !== undefined) {
      confirmDiscardingEdits("file", () => {
        // Clear the picker so it does not keep showing an older file's name.
        input.value = "";
        void loadFile(slot, file);
      });
    }
  });
}

// Without this, a file dropped outside a box replaces the page with the file.
for (const eventName of ["dragover", "drop"]) {
  window.addEventListener(eventName, (event) => event.preventDefault());
}

/**
 * Loads the example song with the settings it was made for and opens it in
 * Simple edit with the guide showing, so its mistakes can be fixed for practice.
 */
function loadExample() {
  noticeCheckIgnored = false;
  resetEdits();
  for (const [slot, example] of [
    ["original", EXAMPLE_ORIGINAL],
    ["translation", exampleTranslation(language)],
  ] as const) {
    slots[slot] = {
      kind: "loaded",
      fileName: example.fileName,
      fileText: example.text,
      lrc: parseLrc(example.text),
      example: true,
    };
    // Clear the picker so it does not keep showing an older file's name.
    byId<HTMLInputElement>(`file-${slot}`).value = "";
  }
  includePronunciation.checked = false;
  pronunciationSlot.hidden = true;
  if (hasGeneratedRomaji()) {
    pronunciationChanges += 1;
    slots.pronunciation = { kind: "empty" };
  }
  generateProblem = null;
  toleranceInput.value = toleranceInput.defaultValue;
  lastValidTolerance = toleranceInput.defaultValue;
  acceptedToleranceText = toleranceInput.defaultValue;
  editMode = "simple";
  simpleGuide.open = true;
  render();
  byId("result-heading").scrollIntoView({ behavior: "smooth" });
}

for (const button of document.querySelectorAll(".try-example")) {
  button.addEventListener("click", () =>
    confirmDiscardingEdits("file", loadExample),
  );
}

function usePronunciation(include: boolean) {
  includePronunciation.checked = include;
  pronunciationSlot.hidden = !include;
  resetEdits();
  render();
}

includePronunciation.addEventListener("click", (event) => {
  if (!hasEdits()) {
    return;
  }
  // The box has already changed; it changes back unless the user agrees.
  event.preventDefault();
  const include = includePronunciation.checked;
  confirmDiscardingEdits("pronunciation", () => usePronunciation(include));
});
includePronunciation.addEventListener("change", () =>
  usePronunciation(includePronunciation.checked),
);
function useStripWordTimes(strip: boolean) {
  settings = { ...settings, stripWordTimes: strip };
  save(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  // The lines' text changes, so edits made on it no longer fit.
  resetEdits();
  render();
}
stripWordTimesBox.addEventListener("click", (event) => {
  if (!hasEdits()) {
    return;
  }
  // The box has already changed; it changes back unless the user agrees.
  event.preventDefault();
  const strip = stripWordTimesBox.checked;
  confirmDiscardingEdits("wordTimes", () => useStripWordTimes(strip));
});
stripWordTimesBox.addEventListener("change", () =>
  useStripWordTimes(stripWordTimesBox.checked),
);
function useToleranceText(fieldText: string) {
  const toleranceBefore = toleranceMsOf(acceptedToleranceText);
  toleranceInput.value = fieldText;
  acceptedToleranceText = fieldText;
  if (parseTimestamp(fieldText) !== null) {
    lastValidTolerance = fieldText.trim();
  }
  if (readToleranceMs() !== toleranceBefore) {
    resetEdits();
  }
  render();
}

toleranceInput.addEventListener("input", () => {
  const typed = toleranceInput.value;
  if (
    !hasEdits() ||
    toleranceMsOf(typed) === toleranceMsOf(acceptedToleranceText)
  ) {
    useToleranceText(typed);
    return;
  }
  // The field keeps the time the edits were made with unless the user agrees.
  toleranceInput.value = acceptedToleranceText;
  confirmDiscardingEdits("tolerance", () => {
    useToleranceText(typed);
    toleranceInput.focus();
  });
});
toleranceInput.addEventListener("blur", () => {
  if (toleranceInput.value.trim() === "") {
    toleranceInput.value = lastValidTolerance;
    acceptedToleranceText = lastValidTolerance;
  }
});
downloadButton.addEventListener("click", downloadMergedFile);
function parseEditMode(value: string | undefined): EditMode {
  return value === "simple" || value === "manual" ? value : "view";
}

function useEditMode(mode: EditMode) {
  if (editMode === "manual" && mode !== "manual") {
    resetManualText();
  }
  editMode = mode;
  selection = null;
  lastEdit = null;
  render();
}

for (const button of editSwitch.querySelectorAll("button")) {
  button.addEventListener("click", () => {
    const mode = parseEditMode(button.dataset.editMode);
    if (editMode === "manual" && mode !== "manual") {
      confirmDiscardingEdits("leaveManual", () => useEditMode(mode));
    } else if (editMode !== "manual" && mode === "manual") {
      // Typed text cannot be carried back, so say so before any is typed.
      askToConfirm(text().enterManualBody, text().page.enterManualConfirm, () =>
        useEditMode(mode),
      );
    } else {
      useEditMode(mode);
    }
  });
}
manualEditor.addEventListener("input", () => {
  manualText = manualEditor.value;
  manualTextChanged = true;
  renderFormatProblems();
});
splitButton.addEventListener("click", splitSelected);
noticeButton.addEventListener("click", toggleNoticeOnSelected);
standaloneButton.addEventListener("click", toggleStandaloneOnSelected);
undoButton.addEventListener("click", () => {
  edits.pop();
  selection = null;
  lastEdit = null;
  render();
});
confirmProceed.addEventListener("click", () => {
  const proceed = afterConfirm;
  confirmDialog.close();
  proceed?.();
});
byId<HTMLButtonElement>("confirm-cancel").addEventListener("click", () => {
  confirmDialog.close();
});
confirmDialog.addEventListener("close", () => {
  afterConfirm = null;
});
helpButton.addEventListener("click", openHelp);

function pageOf(button: HTMLElement): AppPage {
  return button.dataset.pageChoice === "maker" ? "maker" : "merger";
}

for (const button of pageSwitch.querySelectorAll<HTMLButtonElement>("button")) {
  button.addEventListener("click", () => usePage(pageOf(button)));
}
for (const button of pageChooser.querySelectorAll<HTMLButtonElement>(
  "button",
)) {
  button.addEventListener("click", () => {
    usePage(pageOf(button));
    if (rememberPageBox.checked) {
      save(START_PAGE_STORAGE_KEY, page);
    }
    pageChooser.close();
    if (page === "merger" && opensOnStart(readSaved(HELP_HIDDEN_STORAGE_KEY))) {
      openHelp();
    }
  });
}
// The first-visit question must be answered, so Escape does not close it.
pageChooser.addEventListener("cancel", (event) => event.preventDefault());
byId<HTMLButtonElement>("maker-add-row").addEventListener("click", () =>
  addMakerRow(makerDraft.rows.length),
);
byId<HTMLButtonElement>("maker-save").addEventListener("click", saveMadeLyrics);
// Clearing asks first, unless there is nothing to lose.
byId<HTMLButtonElement>("maker-clear").addEventListener("click", () => {
  if (draftIsEmpty(makerDraft)) {
    clearMaker();
    return;
  }
  askToConfirm(text().page.makerClearBody, text().page.makerClear, clearMaker);
});
// Timing mode's player sticks just below the toolbar, which can wrap onto a
// second line on a narrow screen, so its height is measured as it changes.
new ResizeObserver(() => {
  makerPage.style.setProperty(
    "--maker-toolbar-height",
    `${makerToolbar.offsetHeight}px`,
  );
}).observe(makerToolbar);
for (const button of makerModeSwitch.querySelectorAll<HTMLButtonElement>(
  "button",
)) {
  button.addEventListener("click", () =>
    useMakerMode(
      button.dataset.makerMode === "timing" ||
        button.dataset.makerMode === "words"
        ? button.dataset.makerMode
        : "lines",
    ),
  );
}
makerImportInput.addEventListener("change", () => {
  const file = makerImportInput.files?.[0];
  // Emptied so choosing the same file again imports it again.
  makerImportInput.value = "";
  if (file !== undefined) {
    void importMakerFile(file);
  }
});
for (const { name, input } of makerTagInputs) {
  input.addEventListener("input", () => {
    makerDraft.tags[name] = input.value;
    makerChanged();
  });
}
renderMakerTags();
// The window always opens showing the saved settings, so ticks that were
// not saved last time are gone.
byId<HTMLButtonElement>("open-settings").addEventListener("click", () => {
  skipCreditLinesBox.checked = settings.skipCreditLines;
  wordTimedRomajiBox.checked = settings.wordTimedRomaji;
  askStartPageBox.checked = readSaved(START_PAGE_STORAGE_KEY) === null;
  settingsDialog.showModal();
});
byId<HTMLButtonElement>("settings-cancel").addEventListener("click", () => {
  settingsDialog.close();
});
byId<HTMLButtonElement>("settings-save").addEventListener("click", () => {
  const changed =
    skipCreditLinesBox.checked !== settings.skipCreditLines ||
    wordTimedRomajiBox.checked !== settings.wordTimedRomaji;
  settings = {
    ...settings,
    skipCreditLines: skipCreditLinesBox.checked,
    wordTimedRomaji: wordTimedRomajiBox.checked,
  };
  save(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  // Not asking means opening the page in use now on every start.
  if (askStartPageBox.checked) {
    forget(START_PAGE_STORAGE_KEY);
  } else if (readSaved(START_PAGE_STORAGE_KEY) === null) {
    save(START_PAGE_STORAGE_KEY, page);
  }
  settingsDialog.close();
  // Romaji made with the old settings is made again, so the change shows.
  if (changed && hasGeneratedRomaji()) {
    confirmDiscardingEdits("romaji", () => void fillWithRomaji());
  }
});
byId<HTMLButtonElement>("close-help").addEventListener("click", () => {
  helpDialog.close();
});
// Saved on close, not on the tick, so pressing Escape keeps the choice too.
helpDialog.addEventListener("close", () => {
  save(HELP_HIDDEN_STORAGE_KEY, String(hideHelp.checked));
});
// Timing mode's keys work anywhere on the page but in a text box or window.
// They are caught on the way down, before the song player's own controls,
// which would otherwise take Space to pause the song.
window.addEventListener(
  "keydown",
  (event) => {
    const dialogOpen = document.querySelector("dialog[open]") !== null;
    if (
      page === "maker" &&
      makerMode === "timing" &&
      !dialogOpen &&
      timingView.handleKey(event)
    ) {
      event.preventDefault();
      event.stopPropagation();
    }
  },
  { capture: true },
);
document.addEventListener("keydown", (event) => {
  if (
    event.key === "Escape" &&
    selection !== null &&
    !confirmDialog.open &&
    !helpDialog.open &&
    !settingsDialog.open &&
    !installDialog.open &&
    !romajiDialog.open
  ) {
    selection = null;
    render();
  }
});

// Installing. Chrome, Edge and Android browsers send an event when the app
// can be installed; keeping it lets the button open their install window.
// Elsewhere (iPhones, Safari on a Mac, Firefox) the button explains the steps.
// Running installed, the app needs no Install button.
/** The browser's install window, while it can still be opened. */
let installPrompt: BeforeInstallPromptEvent | null = null;
const runsInstalled =
  window.matchMedia("(display-mode: standalone)").matches ||
  ("standalone" in navigator && navigator.standalone === true);
installButton.hidden = runsInstalled;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event as BeforeInstallPromptEvent;
});
window.addEventListener("appinstalled", () => {
  installPrompt = null;
  installButton.hidden = true;
});
installButton.addEventListener("click", () => {
  if (installPrompt !== null) {
    // The window can be opened only once; the browser sends a new event if
    // the user closes it without installing.
    void installPrompt.prompt();
    installPrompt = null;
    return;
  }
  installSteps.dataset.i18n = installStepsFor(
    navigator.userAgent,
    navigator.maxTouchPoints,
  );
  installSteps.textContent = pageText(installSteps.dataset.i18n);
  installDialog.showModal();
});
byId<HTMLButtonElement>("close-install").addEventListener("click", () => {
  installDialog.close();
});
// The built app saves its files to work offline (see src/serviceWorkerSource.ts).
// While developing there is no sw.js, and without it the app still works
// online, so a failure is left silent.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => undefined);
}

for (const group of document.querySelectorAll<HTMLElement>(".switch")) {
  addSlidingHighlight(group);
}
renderTheme();
render();
if (rememberedPage === null) {
  pageChooser.showModal();
} else if (
  page === "merger" &&
  opensOnStart(readSaved(HELP_HIDDEN_STORAGE_KEY))
) {
  openHelp();
}
