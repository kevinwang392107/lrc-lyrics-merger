/**
 * kuromoji's browser build always unzips the dictionary files it downloads.
 * Some servers (such as `vite preview`) send `.gz` files with
 * `Content-Encoding: gzip`, so the browser has already unzipped them, and
 * kuromoji's second unzip throws inside a network callback where no caller
 * can catch it, leaving romaji generation waiting forever.
 *
 * This rewrites that one spot so that a file the browser already unzipped is
 * used as it is, and a file that cannot be unzipped is reported as an error.
 */

/** The exact code in kuromoji/build/kuromoji.js (version 0.1.2) to replace. */
const ORIGINAL_UNZIP = `        var gz = new zlib.Zlib.Gunzip(new Uint8Array(arraybuffer));
        var typed_array = gz.decompress();
        callback(null, typed_array.buffer);`;

const TOLERANT_UNZIP = `        var bytes = new Uint8Array(arraybuffer);
        // Every gzip file starts with the bytes 1f 8b; without them, the
        // browser has already unzipped the file.
        if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
            callback(null, arraybuffer);
            return;
        }
        var typed_array;
        try {
            typed_array = new zlib.Zlib.Gunzip(bytes).decompress();
        } catch (error) {
            callback(error, null);
            return;
        }
        callback(null, typed_array.buffer);`;

/**
 * Returns kuromoji's browser build with the tolerant unzip. Throws if the
 * code to replace is missing, so a kuromoji update cannot silently undo it.
 */
export function patchKuromojiLoader(code: string): string {
  // Compare with Unix line endings, whatever the file was saved with.
  const unixCode = code.replace(/\r\n/g, "\n");
  if (!unixCode.includes(ORIGINAL_UNZIP)) {
    throw new Error(
      "kuromoji's dictionary loader has changed; update src/kuromojiLoaderPatch.ts.",
    );
  }
  return unixCode.replace(ORIGINAL_UNZIP, TOLERANT_UNZIP);
}
