/** What happened when the user asked to save a file. */
export type SaveOutcome =
  | { kind: "saved"; fileName: string }
  | { kind: "downloaded" }
  | { kind: "cancelled" }
  | { kind: "fellBack" };

// The parts of the File System Access API used here. TypeScript does not
// describe showSaveFilePicker yet, since only Chromium browsers have it.
interface WritableFile {
  write(data: Blob): Promise<void>;
  close(): Promise<void>;
}
interface SavedFileHandle {
  name: string;
  createWritable(): Promise<WritableFile>;
}
type ShowSaveFilePicker = (options: {
  id: string;
  suggestedName: string;
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<SavedFileHandle>;

// The browser remembers the last folder separately for each id, so the save
// dialog reopens where the last merged file went, apart from the folder the
// lyric files were picked from.
const SAVE_DIALOG_ID = "merged-lyrics";

function findSavePicker(): ShowSaveFilePicker | null {
  const picker: unknown = Reflect.get(window, "showSaveFilePicker");
  return typeof picker === "function"
    ? // Checked to be a function; its shape is the one the API documents.
      (picker.bind(window) as ShowSaveFilePicker)
    : null;
}

/** Saves through the browser's usual download, into its downloads folder. */
function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Lets the user choose where to save the text, where the browser allows it,
 * and otherwise downloads it. Must be called straight from a click, since
 * browsers only open the save dialog in answer to one.
 */
export async function saveTextFile(
  fileText: string,
  suggestedName: string,
): Promise<SaveOutcome> {
  const blob = new Blob([fileText], { type: "text/plain;charset=utf-8" });
  const showSaveFilePicker = findSavePicker();
  if (showSaveFilePicker === null) {
    download(blob, suggestedName);
    return { kind: "downloaded" };
  }

  let handle: SavedFileHandle;
  try {
    handle = await showSaveFilePicker({
      id: SAVE_DIALOG_ID,
      suggestedName,
      types: [{ description: "LRC", accept: { "text/plain": [".lrc"] } }],
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return { kind: "cancelled" };
    }
    download(blob, suggestedName);
    return { kind: "fellBack" };
  }

  try {
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    return { kind: "saved", fileName: handle.name };
  } catch {
    // Writing can fail, for example in a folder the user may not change.
    download(blob, suggestedName);
    return { kind: "fellBack" };
  }
}
