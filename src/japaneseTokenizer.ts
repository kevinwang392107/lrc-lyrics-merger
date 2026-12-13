// The browser build of kuromoji, which carries its own copy of Node's `path`.
import kuromoji from "kuromoji/build/kuromoji.js";
import type { Tokenize } from "./romaji";

/** Where vite.config.ts serves kuromoji's dictionary files. */
const DICTIONARY_PATH = `${import.meta.env.BASE_URL}kuromoji-dict/`;

let loading: Promise<Tokenize> | null = null;

/**
 * Loads the Japanese dictionary once and returns a function that splits text
 * into dictionary words with their readings. A failed load is tried again on
 * the next call.
 */
export function loadJapaneseTokenizer(): Promise<Tokenize> {
  loading ??= new Promise<Tokenize>((resolve, reject) => {
    kuromoji.builder({ dicPath: DICTIONARY_PATH }).build((error, tokenizer) => {
      // kuromoji reports success with null or undefined, depending on version.
      if (error) {
        loading = null;
        reject(error);
        return;
      }
      resolve((text) => tokenizer.tokenize(text));
    });
  });
  return loading;
}
