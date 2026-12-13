import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveTextFile } from "./save";

// Tests run in Node, which has no window or document, so the few browser
// parts save.ts uses are replaced with fakes that record what happened.
let downloadedNames: string[];
let writtenFiles: Map<string, string>;

function fakeBrowser(showSaveFilePicker?: unknown) {
  vi.stubGlobal("window", { showSaveFilePicker });
  vi.stubGlobal("document", {
    createElement: () => {
      const link = { href: "", download: "", click: () => {} };
      link.click = () => downloadedNames.push(link.download);
      return link;
    },
  });
}

/** A save dialog whose user picks a file with the given name. */
function pickerChoosing(fileName: string, failWrite = false) {
  return vi.fn(async () => ({
    name: fileName,
    createWritable: async () => ({
      write: async (data: Blob) => {
        if (failWrite) {
          throw new DOMException("Not allowed", "NotAllowedError");
        }
        writtenFiles.set(fileName, await data.text());
      },
      close: async () => {},
    }),
  }));
}

beforeEach(() => {
  downloadedNames = [];
  writtenFiles = new Map();
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:fake");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("saveTextFile", () => {
  it("downloads when the browser has no save dialog", async () => {
    fakeBrowser(undefined);
    const outcome = await saveTextFile("[00:01.00]a", "song.lrc");
    expect(outcome).toEqual({ kind: "downloaded" });
    expect(downloadedNames).toEqual(["song.lrc"]);
  });

  it("writes the text into the file the user chose", async () => {
    const picker = pickerChoosing("my song.lrc");
    fakeBrowser(picker);
    const outcome = await saveTextFile("[00:01.00]空", "song.lrc");
    expect(outcome).toEqual({ kind: "saved", fileName: "my song.lrc" });
    expect(writtenFiles.get("my song.lrc")).toBe("[00:01.00]空");
    expect(downloadedNames).toEqual([]);
    // The dialog suggests the original's name and reopens in its own folder.
    expect(picker).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "merged-lyrics",
        suggestedName: "song.lrc",
      }),
    );
  });

  it("does nothing when the user closes the dialog", async () => {
    fakeBrowser(async () => {
      throw new DOMException("Closed", "AbortError");
    });
    expect(await saveTextFile("x", "song.lrc")).toEqual({ kind: "cancelled" });
    expect(downloadedNames).toEqual([]);
  });

  it("downloads instead when the dialog cannot open", async () => {
    fakeBrowser(async () => {
      throw new DOMException("Blocked", "SecurityError");
    });
    expect(await saveTextFile("x", "song.lrc")).toEqual({ kind: "fellBack" });
    expect(downloadedNames).toEqual(["song.lrc"]);
  });

  it("downloads instead when the chosen folder cannot be written to", async () => {
    fakeBrowser(pickerChoosing("song.lrc", true));
    expect(await saveTextFile("x", "song.lrc")).toEqual({ kind: "fellBack" });
    expect(downloadedNames).toEqual(["song.lrc"]);
  });
});
