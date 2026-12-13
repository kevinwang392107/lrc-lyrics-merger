import type { ProblemKind } from "./check";
import type { PartnerKind } from "./edit";

export type Language = "en" | "zh";

/** Each language's own name, shown on the language switch. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  en: "English",
  zh: "中文",
};

/** Text that sits in the page and never changes with the data. */
interface PageText {
  title: string;
  intro: string;
  languageSwitch: string;
  themeSwitch: string;
  themeAuto: string;
  themeLight: string;
  themeDark: string;
  filesHeading: string;
  filesHint: string;
  originalLabel: string;
  translationLabel: string;
  includePronunciation: string;
  pronunciationLabel: string;
  generateRomaji: string;
  settings: string;
  settingsRomajiHeading: string;
  settingSkipCreditLines: string;
  settingSkipCreditLinesHint: string;
  settingWordTimedRomaji: string;
  settingWordTimedRomajiHint: string;
  romajiWordTimesQuestion: string;
  romajiWordTimes: string;
  romajiDontAsk: string;
  stripWordTimes: string;
  wordTimesHeading: string;
  wordTimesHint: string;
  save: string;
  toleranceHeading: string;
  /** The sentence around the tolerance field: the part before the field. */
  toleranceBefore: string;
  /** The part after the field; empty when the sentence ends with the field. */
  toleranceAfter: string;
  toleranceError: string;
  resultHeading: string;
  download: string;
  previewLabel: string;
  editSwitch: string;
  editView: string;
  editSimple: string;
  editManual: string;
  manualHint: string;
  manualEditorLabel: string;
  split: string;
  markNotice: string;
  markStandalone: string;
  undo: string;
  discardTitle: string;
  discardConfirm: string;
  downloadAnyway: string;
  enterManualConfirm: string;
  cancel: string;
  exampleOffer: string;
  tryExample: string;
  guideTitle: string;
  guidePair: string;
  guideSplit: string;
  guideNotice: string;
  guideStandalone: string;
  guideUndo: string;
  guideExample: string;
  guideBefore: string;
  guideAfter: string;
  guideLeftOutTag: string;
  /** The translation of the line "3" in the guide's example. */
  guideThree: string;
  help: string;
  installApp: string;
  installTitle: string;
  installStepsIos: string;
  installStepsOther: string;
  installClose: string;
  pageSwitch: string;
  pageMerger: string;
  pageMaker: string;
  makerTitle: string;
  makerIntro: string;
  makerHeading: string;
  makerHint: string;
  makerTimeColumn: string;
  makerTextColumn: string;
  makerAddRow: string;
  makerSave: string;
  makerTagTitle: string;
  makerTagArtist: string;
  makerTagAlbum: string;
  makerTagAuthor: string;
  makerTagsHint: string;
  makerClear: string;
  makerClearBody: string;
  makerPreviewHeading: string;
  makerPreviewHint: string;
  makerPreviewEmpty: string;
  makerModeSwitch: string;
  makerModeLines: string;
  makerModeTiming: string;
  makerModeWords: string;
  wordsHint: string;
  makerImport: string;
  makerImportBody: string;
  timingHint: string;
  timingChooseSong: string;
  timingNoSong: string;
  timingUndo: string;
  timingManual: string;
  timingEmpty: string;
  chooserTitle: string;
  chooserMergerDetail: string;
  chooserMakerDetail: string;
  chooserHint: string;
  chooserRemember: string;
  settingsStartHeading: string;
  settingAskStartPage: string;
}

/** The welcome window, which has a language switch of its own. */
interface HelpText {
  title: string;
  useHeading: string;
  useFiles: string;
  useTime: string;
  useResult: string;
  mergeHeading: string;
  mergeMatched: string;
  mergeLeftOut: string;
  warningHeading: string;
  warningChanges: string;
  warningManual: string;
  reminder: string;
  hide: string;
  close: string;
}

/** Why the user is asked to confirm losing their edits. */
export type DiscardReason =
  | "file"
  | "pronunciation"
  | "romaji"
  | "tolerance"
  | "wordTimes"
  | "leaveManual";

/** Everything the interface says, in one language. */
export interface Messages {
  /** The value for the page's `lang` attribute. */
  htmlLang: string;
  page: PageText;
  help: HelpText;
  noFile: string;
  reading: (fileName: string) => string;
  loaded: (fileName: string, lineCount: number) => string;
  noTimedLines: (fileName: string) => string;
  notUtf8: (fileName: string) => string;
  unreadable: (fileName: string) => string;
  generatingRomaji: string;
  /** Says romaji was made from the original for this many lines. */
  generatedRomaji: (lineCount: number) => string;
  romajiNeedsOriginal: string;
  romajiFailed: string;
  /** Says, before romaji is generated, that it may have mistakes. */
  romajiNotice: string;
  /** Says that the boxes with these labels were given the same file. */
  sameFile: (boxLabels: string[]) => string;
  emptyResult: string;
  needPronunciation: string;
  fixTolerance: string;
  mergedSummary: (matched: number, total: number) => string;
  /** The summary when only a pronunciation, and no translation, is merged. */
  pronunciationSummary: (matched: number, total: number) => string;
  missingTranslationTitle: string;
  missingPronunciationTitle: string;
  unusedTranslationTitle: string;
  unusedPronunciationTitle: string;
  /** Joins a warning's title and its number of lines. */
  countedTitle: (title: string, count: number) => string;
  missingTranslationBody: string;
  missingPronunciationBody: string;
  unusedBody: string;
  noticeHeading: (count: number) => string;
  noticeBody: string;
  ignore: string;
  /** The tag on a left-out line shown in the preview while editing. */
  leftOutTag: (kind: PartnerKind) => string;
  /** The tag on a copyright notice shown in the preview while editing. */
  noticeTag: string;
  /** The tag on a line marked as standing alone, shown while editing. */
  standaloneTag: string;
  editHint: string;
  editHintNothingLeft: string;
  selectedLeftOut: (lineText: string, kind: PartnerKind) => string;
  selectedPaired: (lineText: string, kind: PartnerKind) => string;
  selectedNotice: (lineText: string) => string;
  /** Picked an original line with nothing paired; `standalone` if marked. */
  selectedOriginal: (lineText: string, standalone: boolean) => string;
  selectedStandalone: (lineText: string) => string;
  paired: (lineText: string, originalText: string) => string;
  splitDone: (lineText: string) => string;
  markedNotice: (lineText: string) => string;
  unmarkedNotice: (lineText: string) => string;
  markedStandalone: (lineText: string) => string;
  unmarkedStandalone: (lineText: string) => string;
  /** Says what would clear the edits. */
  discardBody: (reason: DiscardReason) => string;
  /** Says, before Manual edit opens, that leaving it discards typed text. */
  enterManualBody: string;
  /** Says the merged file was saved under this name. */
  saved: (fileName: string) => string;
  saveFellBack: string;
  /** Asks whether to download a file that still has format errors. */
  downloadWithErrors: (errorCount: number) => string;
  formatErrorsTitle: string;
  formatErrorsBody: string;
  outOfOrderTitle: string;
  outOfOrderBody: string;
  noFormatProblems: string;
  problem: (kind: ProblemKind) => string;
  /** Labels a problem with the line it is on, counted from 1. */
  problemAt: (lineNumber: number, problem: string) => string;
  /** The tooltip on a problem, which selects its line in the text box. */
  locateProblem: string;
  /** The tooltip on a left-out line in a warning, which finds it. */
  locate: string;
  /** The names of a row's boxes on the lyric maker page, counted from 1. */
  makerTimeLabel: (rowNumber: number) => string;
  makerTextLabel: (rowNumber: number) => string;
  makerRemoveRow: (rowNumber: number) => string;
  makerNothingToSave: string;
  /** Shown when the pointer rests on a red line in the maker's preview. */
  makerPreviewBadTime: (rowNumber: number) => string;
  /** Names the rows, counted from 1, whose time cannot be read. */
  makerBadTimes: (rowNumbers: number[]) => string;
  /** Shown when an imported file cannot be read or has no timed lines. */
  makerImportFailed: (fileName: string) => string;
  /** The name of one character's time box in timing mode. */
  timingTimeLabel: (rowNumber: number, unit: string) => string;
  timingNeedsSong: string;
  /** The names of a pair's boxes in word-by-word mode, counted from 1. */
  wordsTimeLabel: (rowNumber: number, pairNumber: number) => string;
  wordsTextLabel: (rowNumber: number, pairNumber: number) => string;
  /** The stamp button's label: timing, waiting to resume, or counting down. */
  timingStampLabel: (state: "stamp" | "resume" | number) => string;
  timingAllDone: string;
}

/** Writes labels as a quoted list, such as “A” and “B”, in the given language. */
function joinQuoted(locale: string, labels: string[]): string {
  return new Intl.ListFormat(locale, { type: "conjunction" }).format(
    labels.map((label) => `“${label}”`),
  );
}

const en: Messages = {
  htmlLang: "en",
  page: {
    title: "Lyrics Merger",
    intro:
      "Combine a song's original lyrics, translation and pronunciation guide into one file your music player can show line by line. Your files stay on this device.",
    languageSwitch: "Language",
    themeSwitch: "Theme",
    themeAuto: "Auto",
    themeLight: "Light",
    themeDark: "Dark",
    filesHeading: "1. Choose your lyric files",
    filesHint: "Pick each LRC file, or drop it onto its box.",
    originalLabel: "Original lyrics",
    translationLabel: "Translation",
    includePronunciation: "Include pronunciation, such as romaji or pinyin",
    pronunciationLabel: "Pronunciation",
    generateRomaji: "Generate romaji",
    settings: "Settings",
    settingsRomajiHeading: "Romaji",
    settingSkipCreditLines:
      "Don’t generate romaji for credit lines, such as “Composer: …” or “Arranger: …”",
    settingSkipCreditLinesHint:
      "Credit lines may not be written in Japanese, which the dictionary cannot read. When this is ticked, credit lines get no romaji line.",
    settingWordTimedRomaji:
      "Give romaji made from word-by-word lyrics a time on each character",
    settingWordTimedRomajiHint:
      "When this is ticked, the romaji keeps each character's time, such as “<00:04.65>ho no o”. Some players, such as AMPod, do not read word-by-word lyrics and show the times as text.",
    romajiWordTimesQuestion:
      "These lyrics are word-by-word. Should the romaji keep each character's time too? Some players, such as AMPod, show the times as text.",
    romajiWordTimes: "Keep each character's time",
    romajiDontAsk: "Don't ask again. You can change this in Settings.",
    stripWordTimes:
      "Remove word-by-word times, for players that do not read word-by-word lyrics, such as AMPod",
    wordTimesHeading: "Word-by-word lyrics",
    wordTimesHint:
      "A file you chose has a time on each word or character, written like <00:04.65>.",
    save: "Save",
    toleranceHeading: "2. Set how close timestamps must be",
    toleranceBefore: "Merge lines whose timestamps are within",
    toleranceAfter: "of each other",
    toleranceError:
      "Enter a time written like an LRC timestamp, such as 00:00.50.",
    resultHeading: "3. Get the merged lyrics",
    download: "Download merged file",
    previewLabel: "Merged lyrics",
    editSwitch: "Editing",
    editView: "View",
    editSimple: "Simple edit",
    editManual: "Manual edit",
    manualHint:
      "Edit the merged lyrics by hand: timestamps, words, or whole lines. The download uses your edited text.",
    manualEditorLabel: "Merged lyrics, editable",
    split: "Split",
    markNotice: "Copyright notice",
    markStandalone: "Standalone line",
    undo: "Undo",
    discardTitle: "Warning",
    discardConfirm: "Discard and continue",
    downloadAnyway: "Download anyway",
    enterManualConfirm: "Open Manual edit",
    cancel: "Cancel",
    exampleOffer:
      "No lyric files at hand? Try an example song to see how merging and Simple edit work.",
    tryExample: "Practice on an example song",
    guideTitle: "How Simple edit works",
    guidePair:
      "Pair a left-out line: click it in its dashed box, then click the original line it belongs to.",
    guideSplit:
      "Fix a wrong pair: click the translation or pronunciation that is on the wrong line, then press “Split”. It goes back to a dashed box, ready to pair again.",
    guideNotice:
      "Copyright notice: click a translation line, then press “Copyright notice” to make it a line of its own.",
    guideStandalone:
      "Standalone line: for a line with no partner that needs none, click it (an original line with nothing paired, or a left-out line), then press “Standalone line”. Its warning goes away, and a left-out line is written as a line of its own.",
    guideUndo: "Made a mistake? “Undo” takes back the last edit.",
    guideExample:
      "For example, this translation came a little late, so it was left out. Click it, then click the original line:",
    guideBefore: "Before",
    guideAfter: "After",
    guideLeftOutTag: "Left out · translation",
    guideThree: "three",
    help: "Help",
    installApp: "Install app",
    installTitle: "Install the app",
    installStepsIos:
      "Open this page in Safari, tap the Share button (a square with an arrow pointing up), then choose “Add to Home Screen”. The app then opens from its icon and works without the internet.",
    installStepsOther:
      "This browser has no install window to open. Look in its menu for “Install app” or “Add to Home screen”; in Safari on a Mac, choose File › Add to Dock. Firefox cannot install apps, but Chrome and Edge can.",
    installClose: "Got it",
    pageSwitch: "Page",
    pageMerger: "Merge",
    pageMaker: "Make",
    makerTitle: "Lyrics Maker",
    makerIntro:
      "Write a song's lyrics line by line with their timestamps, and save them as an LRC file. Your lyrics stay on this device.",
    makerHeading: "Type your lyrics",
    makerHint:
      "Give each line a time written like 00:12.34 and its words. Press Enter in a line's words to add the next line.",
    makerTimeColumn: "Time",
    makerTextColumn: "Lyrics",
    makerAddRow: "Add line",
    makerSave: "Save LRC file",
    makerTagTitle: "Title",
    makerTagArtist: "Artist",
    makerTagAlbum: "Album",
    makerTagAuthor: "Made by",
    makerTagsHint:
      "All four are optional. The ones filled in are written at the top of the file.",
    makerClear: "Clear",
    makerClearBody:
      "This removes the title, artist, album, author and every line you typed. It cannot be undone.",
    makerPreviewHeading: "Preview",
    makerPreviewHint:
      "The file as it will be saved. Lines in red have a time that cannot be read yet.",
    makerPreviewEmpty: "Lines you type appear here.",
    makerModeSwitch: "How to time the lyrics",
    makerModeLines: "Line by line",
    makerModeTiming: "Time to song",
    makerModeWords: "Word by word",
    wordsHint:
      "Type the line's time, then press Enter for a box for the first characters' time and Enter again for their lyrics. Each Enter in lyrics adds the next time. A box may hold several characters. Shift or Ctrl with Enter starts a new line; Backspace in an empty box goes back.",
    makerImport: "Import LRC file",
    makerImportBody:
      "Importing replaces the title, artist, album, author and every line on this page with those in the file. This cannot be undone.",
    timingHint:
      "Import a song and play it. Each time a character is sung, press Space or Enter, or the button. Backspace or Undo takes back the last time and pauses 2 s earlier; press Space or Enter again to play on after a 3 s countdown. ← and → move the chosen character's time by 0.05 s. Click a character to start again from there. To type a time yourself, tick “Edit times by hand”.",
    timingChooseSong: "Import song",
    timingNoSong: "No song imported",
    timingUndo: "Undo",
    timingManual: "Edit times by hand",
    timingEmpty:
      "There are no lyrics to time yet. Import an LRC file, or type lines in Line by line.",
    chooserTitle: "What would you like to do?",
    chooserMergerDetail:
      "Combine original lyrics, a translation and a pronunciation guide into one file.",
    chooserMakerDetail: "Type lyrics and their timestamps yourself.",
    chooserHint:
      "You can switch at any time with the buttons at the top left. To be asked again after remembering, use Settings.",
    chooserRemember: "Remember my choice and open this page directly next time",
    settingsStartHeading: "Starting the app",
    settingAskStartPage: "Ask which page to open every time the app starts",
  },
  help: {
    title: "Welcome to Lyrics Merger",
    useHeading: "How to use it",
    useFiles:
      "Choose the original and translation LRC files, plus pronunciation if you have one.",
    useTime: "Set how close two timestamps must be to count as one line.",
    useResult:
      "Check the result, fix it in Simple edit or Manual edit if needed, then download.",
    mergeHeading: "How lines are merged",
    mergeMatched:
      "Lines close enough in time become one line under the original's timestamp.",
    mergeLeftOut:
      "A translation or pronunciation line with no match is left out of the file and listed on the page. Pair it by hand or allow a longer time.",
    warningHeading: "Before you edit",
    warningChanges:
      "Changing the time, replacing a file, or changing whether pronunciation is included clears all your edits.",
    warningManual:
      "Going from Manual edit back to View or Simple edit clears what you typed there.",
    reminder:
      "Need this again? Press “Help” at the top of the page at any time.",
    hide: "Don't show this when the app opens",
    close: "Got it",
  },
  noFile: "No file chosen yet.",
  reading: (fileName) => `Reading ${fileName}…`,
  loaded: (fileName, lineCount) => `${fileName}: ${lineCount} timed lines`,
  noTimedLines: (fileName) =>
    `${fileName} has no timed lines such as [00:12.34]. Is it an LRC file?`,
  notUtf8: (fileName) =>
    `Could not read ${fileName}. It is not saved as UTF-8. Open it in a text editor and save it as UTF-8.`,
  unreadable: (fileName) => `Could not read ${fileName}.`,
  generatingRomaji:
    "Generating romaji… The first time takes a few seconds while the Japanese dictionary loads.",
  generatedRomaji: (lineCount) =>
    `Romaji generated from the original: ${lineCount} lines. A few readings may be wrong; fix them in Manual edit.`,
  romajiNeedsOriginal: "Choose an original file first, then generate romaji.",
  romajiNotice:
    "The romaji is made by the program from a dictionary and may not be completely correct. Check it before you use it.",
  romajiFailed:
    "Could not load the Japanese dictionary, so no romaji was made. Reload the page and try again.",
  sameFile: (boxLabels) =>
    `${joinQuoted("en", boxLabels)} have the same file. Check that each box has the right one.`,
  emptyResult:
    "Choose an original and a translation file, or generate romaji, to see the merged lyrics here.",
  needPronunciation:
    "Choose a pronunciation file, or untick “Include pronunciation”.",
  fixTolerance: "Fix the time above to see the merged lyrics.",
  mergedSummary: (matched, total) =>
    `Merged ${matched} of ${total} lines with their translation.`,
  pronunciationSummary: (matched, total) =>
    `Merged ${matched} of ${total} lines with their pronunciation.`,
  missingTranslationTitle: "Original lines with no translation",
  missingPronunciationTitle: "Original lines with no pronunciation",
  unusedTranslationTitle: "Translation lines left out",
  unusedPronunciationTitle: "Pronunciation lines left out",
  countedTitle: (title, count) => `${title}: ${count}`,
  missingTranslationBody:
    "They are in the merged file with no matching translation. If these should have matched, try a longer time above.",
  missingPronunciationBody:
    "They are in the merged file with no matching pronunciation. If these should have matched, try a longer time above.",
  unusedBody:
    "No original line was close enough in time to match. Click one to pair it with an original line by hand, or try a longer time above.",
  noticeHeading: (count) =>
    `Note: a copyright notice was found where a translation would be (${count})`,
  noticeBody:
    "The notice is in the merged file as a line of its own, which leaves the lines below with no translation. If they need none, such as a title, ignore this.",
  ignore: "Ignore",
  leftOutTag: (kind) =>
    kind === "translation"
      ? "Left out · translation"
      : "Left out · pronunciation",
  noticeTag: "Copyright notice",
  standaloneTag: "Standalone line",
  editHint:
    "Click a left-out line in a dashed box, then click the original line it belongs to. Click a translation or pronunciation that is already paired to split it off or mark it as a copyright notice.",
  editHintNothingLeft:
    "Every translation and pronunciation line is in place. Click one to split it off or mark it as a copyright notice.",
  selectedLeftOut: (lineText, kind) =>
    kind === "translation"
      ? `Selected “${lineText}”. Click the original line it belongs to, or press “Copyright notice” or “Standalone line” to make it a line of its own. Click it again to cancel.`
      : `Selected “${lineText}”. Click the original line it belongs to, or press “Standalone line” to make it a line of its own. Click it again to cancel.`,
  selectedPaired: (lineText, kind) =>
    kind === "translation"
      ? `Selected “${lineText}”. Press “Split” to leave it out, or “Copyright notice” to make it a line of its own. Click it again to cancel.`
      : `Selected “${lineText}”. Press “Split” to leave it out, or click it again to cancel.`,
  selectedNotice: (lineText) =>
    `Selected the copyright notice “${lineText}”. Press “Copyright notice” again to turn it back into a translation line.`,
  selectedOriginal: (lineText, standalone) =>
    standalone
      ? `Selected the standalone line “${lineText}”. Press “Standalone line” again to undo this.`
      : `Selected “${lineText}”, which has nothing paired. If it needs no translation or pronunciation, press “Standalone line”. Click it again to cancel.`,
  selectedStandalone: (lineText) =>
    `Selected the standalone line “${lineText}”. Press “Standalone line” again to turn it back into a left-out line.`,
  paired: (lineText, originalText) =>
    `Paired “${lineText}” with “${originalText}”.`,
  splitDone: (lineText) => `Split off “${lineText}”.`,
  markedNotice: (lineText) =>
    `Marked “${lineText}” as a copyright notice. Press “Copyright notice” again to undo this.`,
  unmarkedNotice: (lineText) =>
    `“${lineText}” is no longer a copyright notice.`,
  markedStandalone: (lineText) =>
    `Marked “${lineText}” as a standalone line. Press “Standalone line” again to undo this.`,
  unmarkedStandalone: (lineText) =>
    `“${lineText}” is no longer a standalone line.`,
  discardBody: (reason) =>
    ({
      file: "Choosing another file discards all the edits you have made.",
      romaji: "Generating romaji discards all the edits you have made.",
      pronunciation:
        "Changing whether pronunciation is included discards all the edits you have made.",
      tolerance:
        "Changing how close timestamps must be discards all the edits you have made.",
      wordTimes:
        "Changing whether word-by-word times are removed discards all the edits you have made.",
      leaveManual:
        "Leaving Manual edit discards the changes you typed. Edits made in Simple edit are kept.",
    })[reason],
  saved: (fileName) => `Saved ${fileName}.`,
  saveFellBack:
    "Could not save to the chosen folder, so the file went to your downloads folder instead.",
  enterManualBody:
    "Going back to View or Simple edit from Manual edit discards everything you typed there.",
  downloadWithErrors: (errorCount) =>
    `${errorCount === 1 ? "1 line has a format error" : `${errorCount} lines have format errors`}, so your player may not read the file correctly. Download anyway?`,
  formatErrorsTitle: "Format errors",
  formatErrorsBody:
    "A player may not read these timestamps. Click one to go to its line.",
  outOfOrderTitle: "Lines that may be out of order",
  outOfOrderBody:
    "These start earlier than the line before. Check whether they are right.",
  noFormatProblems: "No format problems found.",
  problem: (kind) =>
    ({
      noTimestamp: "no timestamp",
      badTimestamp:
        "timestamp not in the form [mm:ss.xx]: two digits each for minutes and seconds",
      fullWidth: "full-width symbol in the timestamp, such as 【】 or ：",
      secondsOver59: "seconds above 59",
      outOfOrder: "earlier than the line before",
    })[kind],
  problemAt: (lineNumber, problem) => `Line ${lineNumber}: ${problem}`,
  locateProblem: "Go to this line",
  locate: "Find this line in the merged lyrics",
  makerTimeLabel: (rowNumber) => `Time of line ${rowNumber}`,
  makerTextLabel: (rowNumber) => `Lyrics of line ${rowNumber}`,
  makerRemoveRow: (rowNumber) => `Remove line ${rowNumber}`,
  makerNothingToSave: "Type at least one line before saving.",
  makerPreviewBadTime: (rowNumber) =>
    `Line ${rowNumber}: write its time like 00:12.34.`,
  makerBadTimes: (rowNumbers) =>
    `Write the time of ${rowNumbers.length === 1 ? "line" : "lines"} ${rowNumbers.join(", ")} like 00:12.34, then save again.`,
  makerImportFailed: (fileName) =>
    `“${fileName}” could not be imported. Choose an LRC file with timed lines, saved as UTF-8 or UTF-16.`,
  timingTimeLabel: (rowNumber, unit) =>
    `Time of “${unit.trim()}” in line ${rowNumber}`,
  timingNeedsSong: "Import a song first, then play it while you time.",
  wordsTimeLabel: (rowNumber, pairNumber) =>
    `Line ${rowNumber}, time ${pairNumber}`,
  wordsTextLabel: (rowNumber, pairNumber) =>
    `Line ${rowNumber}, lyrics ${pairNumber}`,
  timingStampLabel: (state) =>
    state === "stamp"
      ? "Insert timestamp"
      : state === "resume"
        ? "Play on (Space / Enter)"
        : `Playing in ${state}…`,
  timingAllDone:
    "Every character has a time. Save the file, or click a character to time it again.",
};

const zh: Messages = {
  htmlLang: "zh-Hans",
  page: {
    title: "歌词合并器",
    intro:
      "将歌曲歌词的原文，翻译与注音合并成一个文件，让播放器逐句同步显示。文件只在本设备上处理，不会上传。",
    languageSwitch: "语言",
    themeSwitch: "主题",
    themeAuto: "自动",
    themeLight: "浅色",
    themeDark: "深色",
    filesHeading: "1. 选择歌词文件",
    filesHint: "选择对应的 LRC 文件，或把文件拖入对应的框中。",
    originalLabel: "原文歌词",
    translationLabel: "翻译",
    includePronunciation: "加入注音（例如罗马音、拼音）",
    pronunciationLabel: "注音",
    generateRomaji: "生成罗马音",
    settings: "设置",
    settingsRomajiHeading: "罗马音",
    settingSkipCreditLines: "不为署名行生成罗马音，例如“作曲：…”“编曲：…”",
    settingSkipCreditLinesHint:
      "署名可能由非日文书写，词典无法识别。勾选后将不会生成署名行罗马音。",
    settingWordTimedRomaji: "为逐字歌词生成带逐字时间的罗马音",
    settingWordTimedRomajiHint:
      "勾选后，罗马音会给每个字带上时间，例如“<00:04.65>ho no o”。部分播放器（例如 AMPod）不认识逐字歌词，会把时间当作文字显示出来。",
    romajiWordTimesQuestion:
      "这份原文是逐字歌词。是否生成罗马音逐字时间戳？部分播放器（例如 AMPod）会把时间当作文字显示出来。",
    romajiWordTimes: "带上逐字时间",
    romajiDontAsk: "不再询问。以后可以在“设置”中更改。",
    stripWordTimes: "去掉逐字时间（用于不支持逐字歌词的播放器，例如 AMPod）",
    wordTimesHeading: "逐字歌词",
    wordTimesHint: "所选文件中有逐字歌词，每个字带有形如 <00:04.65> 的时间。",
    save: "保存",
    toleranceHeading: "2. 设置最小时间戳差",
    toleranceBefore: "两行时间戳相差不超过",
    toleranceAfter: "时，视为同一句",
    toleranceError: "请按 LRC 时间戳的写法输入时间，例如 00:00.50。",
    resultHeading: "3. 获取合并后的歌词",
    download: "下载合并文件",
    previewLabel: "合并后的歌词",
    editSwitch: "编辑",
    editView: "查看",
    editSimple: "简单编辑",
    editManual: "手动编辑",
    manualHint:
      "手动修改合并后的歌词，时间戳、文字或整行。最终下载将按照手动修改后的内容下载。",
    manualEditorLabel: "合并后的歌词（可编辑）",
    split: "拆开",
    markNotice: "版权声明",
    markStandalone: "独立行",
    undo: "撤销",
    discardTitle: "注意！",
    discardConfirm: "清空并继续",
    downloadAnyway: "仍然下载",
    enterManualConfirm: "进入手动编辑",
    cancel: "取消",
    exampleOffer: "手边没有歌词文件？可以用示例歌曲试试合并和简单编辑。",
    tryExample: "用示例歌曲练习",
    guideTitle: "简单编辑使用说明",
    guidePair: "配对未写入的行：点击虚线框中的行，再点击其归属的原文。",
    guideSplit:
      "拆开错误的配对：点击配错的翻译或注音，再点击“拆开”。它会回到虚线框中，可以重新配对。",
    guideNotice: "版权声明：点击一行翻译，再点击“版权声明”使其单独成为一句。",
    guideStandalone:
      "独立行：没有搭档、也不需要搭档的行，先点击它（没配上任何行的原文，或虚线框中未写入的行），再点击“独立行”。它的黄色提醒会消失，未写入的行会单独成为一句写入文件。",
    guideUndo: "操作有误？点击“撤销”可撤回上一步。",
    guideExample: "例如，这行翻译的时间稍晚，没有配上。先点击它，再点击原文：",
    guideBefore: "配对前",
    guideAfter: "配对后",
    guideLeftOutTag: "未写入 · 翻译",
    guideThree: "三",
    help: "帮助",
    installApp: "安装应用",
    installTitle: "安装应用",
    installStepsIos:
      "请用 Safari 打开这个页面，点“分享”按钮（方框加向上的箭头），再选“添加到主屏幕”。之后从主屏幕的图标打开，没有网络也能使用。",
    installStepsOther:
      "这个浏览器不能用按钮直接安装。请在浏览器菜单里找“安装应用”或“添加到主屏幕”；Mac 上的 Safari 请选“文件 › 添加到程序坞”。Firefox 不能安装应用，可以换用 Chrome 或 Edge。",
    installClose: "知道了",
    pageSwitch: "页面",
    pageMerger: "合并",
    pageMaker: "制作",
    makerTitle: "歌词制作器",
    makerIntro:
      "逐行输入歌词和对应的时间戳，保存为 LRC 文件。歌词只保存在本设备上，不会上传。",
    makerHeading: "输入歌词",
    makerHint:
      "为每一行填写时间（例如 00:12.34）和歌词。在歌词框中按回车可添加下一行。",
    makerTimeColumn: "时间",
    makerTextColumn: "歌词",
    makerAddRow: "添加一行",
    makerSave: "保存 LRC 文件",
    makerTagTitle: "歌名",
    makerTagArtist: "歌手",
    makerTagAlbum: "专辑",
    makerTagAuthor: "作者",
    makerTagsHint: "以上四项都可不填，填了的会写在文件开头。",
    makerClear: "清空",
    makerClearBody: "将删除歌名、歌手、专辑、作者和所有输入的歌词，无法撤销。",
    makerPreviewHeading: "预览",
    makerPreviewHint: "最终文件的预览。红色行为时间戳不正确的行。",
    makerPreviewEmpty: "输入的歌词会显示在这里。",
    makerModeSwitch: "打轴方式",
    makerModeLines: "逐行",
    makerModeTiming: "打轴",
    makerModeWords: "逐字",
    wordsHint:
      "先填这一行的时间，按回车会在后面生成第一个字的时间框，再按回车进入歌词框。在歌词框里按回车会生成下一个时间框。一个框里可以写多个字。Shift 或 Ctrl + 回车换行；在空框里按退格可以退回上一格。",
    makerImport: "导入 LRC 文件",
    makerImportBody:
      "导入会用文件中的内容替换本页的歌名、歌手、专辑、作者和所有歌词，无法撤销。",
    timingHint:
      "导入歌曲并播放，每唱到一个字按一次空格或回车，也可以点按钮。退格键或“撤回”会撤回上一个时间，倒回 2 秒并暂停，再按空格或回车会倒数 3 秒后继续播放；← 和 → 把选中字的时间前后移动 0.05 秒。点一个字可从那里重新开始。要自己输入时间，请勾选“手动编辑”。",
    timingChooseSong: "导入歌曲",
    timingNoSong: "未导入歌曲",
    timingUndo: "撤回",
    timingManual: "手动编辑",
    timingEmpty:
      "还没有可以打轴的歌词。请导入 LRC 文件，或在“逐行”中输入歌词。",
    chooserTitle: "想要做什么？",
    chooserMergerDetail: "将原文、翻译和注音歌词合并成一个文件。",
    chooserMakerDetail: "自己输入歌词和时间戳。",
    chooserHint:
      "之后随时可以用左上角的按钮切换。记住选择后如需再次询问，可在设置中更改。",
    chooserRemember: "记住我的选择，下次直接打开这个页面",
    settingsStartHeading: "启动",
    settingAskStartPage: "每次打开时询问要进入哪个页面",
  },
  help: {
    title: "欢迎使用歌词合并器",
    useHeading: "使用方法",
    useFiles: "选择原文和翻译的 LRC 文件，如有注音也可一并加入。",
    useTime: "设置两行时间戳相差多少以内视为同一句。",
    useResult: "检查合并结果，如有需要可在简单编辑或手动编辑中修改，然后下载。",
    mergeHeading: "合并规则",
    mergeMatched: "时间足够接近的行会合并为一句，并使用原文的时间戳。",
    mergeLeftOut:
      "未配对的翻译或注音不会写入文件，并会在页面上列出。可手动配对，或增大时间。",
    warningHeading: "编辑前请注意",
    warningChanges: "修改时间、替换文件或改变是否加入注音，将会清空所有修改。",
    warningManual: "从手动编辑返回查看或简单编辑，将会清空手动输入的内容。",
    reminder: "需要再次查看？随时点击页面顶部的“帮助”。",
    hide: "打开应用时不再显示",
    close: "知道了",
  },
  noFile: "未选择文件",
  reading: (fileName) => `正在读取 ${fileName}…`,
  loaded: (fileName, lineCount) => `${fileName}：${lineCount} 行带时间戳的歌词`,
  noTimedLines: (fileName) =>
    `${fileName} 里没有像 [00:12.34] 这样带时间戳的行。它是 LRC 文件吗？`,
  notUtf8: (fileName) =>
    `无法读取 ${fileName}。它不是 UTF-8 编码，请用文本编辑器打开并另存为 UTF-8。`,
  unreadable: (fileName) => `无法读取 ${fileName}。`,
  generatingRomaji: "正在生成罗马音…第一次需要几秒钟加载日语词典。",
  generatedRomaji: (lineCount) =>
    `已根据原文生成罗马音，共 ${lineCount} 行。少数读音可能有误，可以在“手动编辑”中修改。`,
  romajiNeedsOriginal: "请先选择原文文件，再生成罗马音。",
  romajiNotice: "罗马音由程序根据词典生成，不保证完全正确，使用前请检查。",
  romajiFailed: "无法加载日语词典，没有生成罗马音。请刷新页面后重试。",
  sameFile: (boxLabels) =>
    `${joinQuoted("zh-Hans", boxLabels)}选择了同一文件，请检查文件是否正确。`,
  emptyResult: "选择原文和翻译文件，或生成罗马音后，合并结果会显示在这里。",
  needPronunciation: "请选择注音文件，或取消勾选“加入注音”。",
  fixTolerance: "请先修正上面的时间，才能看到合并结果。",
  mergedSummary: (matched, total) =>
    `共 ${total} 句，其中 ${matched} 句配上了翻译。`,
  pronunciationSummary: (matched, total) =>
    `共 ${total} 句，其中 ${matched} 句配上了注音。`,
  missingTranslationTitle: "未带有翻译的原文",
  missingPronunciationTitle: "未带有注音的原文",
  unusedTranslationTitle: "未写入的翻译行",
  unusedPronunciationTitle: "未写入的注音行",
  countedTitle: (title, count) => `${title}：${count}`,
  missingTranslationBody:
    "以下行已写入合并文件，但未发现配对翻译。如有，请增大上面的时间。",
  missingPronunciationBody:
    "以下行已写入合并文件，但未发现配对注音。如有，请增大上面的时间。",
  unusedBody:
    "没有时间足够接近的配对原文。点击下列任意一行以手动配对，或增大上面的时间。",
  noticeHeading: (count) => `注意：在翻译的位置发现了版权声明（${count}）`,
  noticeBody:
    "版权声明已作为单独的一句写入合并文件，导致下面这些行没有翻译。如果本就无需翻译（例如标题），请忽略。",
  ignore: "忽略",
  leftOutTag: (kind) =>
    kind === "translation" ? "未写入 · 翻译" : "未写入 · 注音",
  noticeTag: "版权声明",
  standaloneTag: "独立行",
  editHint:
    "点击虚线框中未写入的一行，再点击其归属原文进行配对。点击已配上的翻译或注音，可以将它拆开或标为版权声明。",
  editHintNothingLeft:
    "所有翻译和注音都已配上。点击其中一行，可以将它拆开或标为版权声明。",
  selectedLeftOut: (lineText, kind) =>
    kind === "translation"
      ? `已选中“${lineText}”。点击其归属的原文进行配对，或点击“版权声明”或“独立行”使其单独成为一句。再次点击选中行将取消选择。`
      : `已选中“${lineText}”。点击其归属的原文进行配对，或点击“独立行”使其单独成为一句。再次点击选中行将取消选择。`,
  selectedPaired: (lineText, kind) =>
    kind === "translation"
      ? `已选中“${lineText}”。点击“拆开”使其回到未写入的行，或点击“版权声明”使其单独成为一句。再次点击选中行将取消选择。`
      : `已选中“${lineText}”。点击“拆开”使其回到未写入的行，再次点击选中行将取消选择。`,
  selectedNotice: (lineText) =>
    `已选中版权声明“${lineText}”。再次点击“版权声明”可使其变回普通的翻译行。`,
  selectedOriginal: (lineText, standalone) =>
    standalone
      ? `已选中独立行“${lineText}”。再次点击“独立行”以撤销。`
      : `已选中“${lineText}”，它没有配上任何行。如果它不需要翻译或注音，点击“独立行”。再次点击选中行将取消选择。`,
  selectedStandalone: (lineText) =>
    `已选中独立行“${lineText}”。再次点击“独立行”可使其变回未写入的行。`,
  paired: (lineText, originalText) =>
    `已将“${lineText}”与“${originalText}”配对。`,
  splitDone: (lineText) => `已拆开“${lineText}”。`,
  markedNotice: (lineText) =>
    `已将“${lineText}”标为版权声明。再次点“版权声明”以撤销。`,
  unmarkedNotice: (lineText) => `“${lineText}”已不再是版权声明。`,
  markedStandalone: (lineText) =>
    `已将“${lineText}”标为独立行。再次点“独立行”以撤销。`,
  unmarkedStandalone: (lineText) => `“${lineText}”已不再是独立行。`,
  discardBody: (reason) =>
    ({
      file: "替换文件将会清空你所做出的所有修改。",
      romaji: "生成罗马音将会清空你所做出的所有修改。",
      pronunciation: "改变是否加入注音将会清空你所做出的所有修改。",
      tolerance: "修改时间戳差将会清空你所做出的所有修改。",
      wordTimes: "改变是否去掉逐字时间将会清空你所做出的所有修改。",
      leaveManual:
        "离开手动编辑将会清空你手动输入的修改，简单编辑中的修改会保留。",
    })[reason],
  saved: (fileName) => `已保存 ${fileName}。`,
  saveFellBack: "无法保存到所选位置，已改为下载到默认的下载文件夹。",
  enterManualBody:
    "进入手动编辑后，返回简单编辑或查看将会清空所有手动编辑的内容。",
  downloadWithErrors: (errorCount) =>
    `有 ${errorCount} 行格式错误，播放器可能无法正确识别。仍要下载吗？`,
  formatErrorsTitle: "格式错误",
  formatErrorsBody: "播放器可能无法识别这些时间戳，点击即可跳转到对应的行。",
  outOfOrderTitle: "时间顺序可能有误的行",
  outOfOrderBody: "以下行的时间早于上一行。请检查是否有误。",
  noFormatProblems: "未发现格式问题。",
  problem: (kind) =>
    ({
      noTimestamp: "缺少时间戳",
      badTimestamp: "时间戳格式不正确，应为 [分:秒.xx]，分和秒各两位",
      fullWidth: "时间戳中有全角符号，例如【】或：",
      secondsOver59: "秒数超过 59",
      outOfOrder: "时间早于上一行",
    })[kind],
  problemAt: (lineNumber, problem) => `第 ${lineNumber} 行：${problem}`,
  locateProblem: "跳到这一行",
  locate: "在合并后的歌词中找到这一行",
  makerTimeLabel: (rowNumber) => `第 ${rowNumber} 行的时间`,
  makerTextLabel: (rowNumber) => `第 ${rowNumber} 行的歌词`,
  makerRemoveRow: (rowNumber) => `删除第 ${rowNumber} 行`,
  makerNothingToSave: "请先输入至少一行歌词再保存。",
  makerPreviewBadTime: (rowNumber) =>
    `第 ${rowNumber} 行：请按 00:12.34 的写法填写时间。`,
  makerBadTimes: (rowNumbers) =>
    `请按 00:12.34 的写法填写第 ${rowNumbers.join("、")} 行的时间，然后再保存。`,
  makerImportFailed: (fileName) =>
    `无法导入“${fileName}”。请选择含有时间戳的 LRC 文件，编码为 UTF-8 或 UTF-16。`,
  timingTimeLabel: (rowNumber, unit) =>
    `第 ${rowNumber} 行“${unit.trim()}”的时间`,
  timingNeedsSong: "请先导入歌曲，播放时再打轴。",
  wordsTimeLabel: (rowNumber, pairNumber) =>
    `第 ${rowNumber} 行第 ${pairNumber} 个时间`,
  wordsTextLabel: (rowNumber, pairNumber) =>
    `第 ${rowNumber} 行第 ${pairNumber} 段歌词`,
  timingStampLabel: (state) =>
    state === "stamp"
      ? "插入时间戳"
      : state === "resume"
        ? "继续播放（空格 / 回车）"
        : `${state} 秒后继续播放…`,
  timingAllDone: "所有字都已打上时间。可以保存文件，或点一个字重新打。",
};

export const MESSAGES: Record<Language, Messages> = { en, zh };

function isLanguage(value: string | null): value is Language {
  return value !== null && Object.hasOwn(MESSAGES, value);
}

/**
 * Picks the language to start in: the one saved from an earlier visit, or
 * else the first of the browser's preferred languages that the app has, or
 * else English.
 */
export function chooseLanguage(
  saved: string | null,
  browserLanguages: readonly string[],
): Language {
  if (isLanguage(saved)) {
    return saved;
  }
  for (const browserLanguage of browserLanguages) {
    // "zh-CN" and "en-US" start with the language's two-letter code.
    const code = browserLanguage.toLowerCase().split("-")[0] ?? "";
    if (isLanguage(code)) {
      return code;
    }
  }
  return "en";
}

const QUOTE_LENGTH = 30;

/**
 * Cuts a lyric line quoted in the edit hint to a fixed length, so a long line
 * cannot make the hint taller and push the lyrics below it down.
 */
export function shortenQuote(line: string): string {
  // Array.from counts characters, so a Chinese or Japanese one counts once.
  const characters = Array.from(line);
  if (characters.length <= QUOTE_LENGTH) {
    return line;
  }
  return `${characters.slice(0, QUOTE_LENGTH).join("").trimEnd()}…`;
}
