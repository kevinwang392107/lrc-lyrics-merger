/** Thrown when a file's bytes are neither UTF-8 nor UTF-16. */
export class NotUtf8Error extends Error {}

/**
 * Turns the bytes of a lyric file into text. Accepts UTF-8 and UTF-16, and
 * throws for anything else rather than returning garbled text.
 */
export function decodeLyricFile(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(buffer);
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(buffer);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    throw new NotUtf8Error("The file is not UTF-8 or UTF-16.");
  }
}
