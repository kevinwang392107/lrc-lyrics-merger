/// <reference types="node" />
// Reads the real dictionary from disk, which needs Node's file functions.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { gunzipSync } from "node:zlib";
import type * as Kuromoji from "kuromoji";
import { describe, expect, it } from "vitest";
import { patchKuromojiLoader } from "./kuromojiLoaderPatch";

const KUROMOJI_BUILD = "node_modules/kuromoji/build/kuromoji.js";
const DICTIONARY = "node_modules/kuromoji/dict";

type Serve = (fileName: string) => Uint8Array;

/**
 * Runs the patched browser build of kuromoji with a fake XMLHttpRequest that
 * answers each dictionary request with `serve`, as a web server would.
 */
function patchedKuromoji(serve: Serve): typeof Kuromoji {
  class FakeXMLHttpRequest {
    status = 0;
    response: ArrayBuffer | null = null;
    responseType = "";
    onload: (() => void) | null = null;
    onerror: ((error: unknown) => void) | null = null;
    private url = "";
    open(_method: string, url: string) {
      this.url = url;
    }
    send() {
      setTimeout(() => {
        const bytes = serve(this.url.split("/").pop() ?? "");
        this.status = 200;
        this.response = bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength,
        ) as ArrayBuffer;
        this.onload?.call(this);
      });
    }
  }
  const code = patchKuromojiLoader(readFileSync(KUROMOJI_BUILD, "utf8"));
  const context: Record<string, unknown> = {
    XMLHttpRequest: FakeXMLHttpRequest,
    setTimeout,
    Uint8Array,
    Uint16Array,
    Uint32Array,
    Int32Array,
    Int16Array,
    Int8Array,
    ArrayBuffer,
  };
  context.window = context;
  runInNewContext(code, context);
  return context.kuromoji as typeof Kuromoji;
}

/** Builds a tokenizer, or gives the error kuromoji reports. */
function build(serve: Serve) {
  return new Promise<Kuromoji.Tokenizer<Kuromoji.IpadicFeatures>>(
    (resolve, reject) => {
      patchedKuromoji(serve)
        .builder({ dicPath: "kuromoji-dict/" })
        .build((error, tokenizer) =>
          error ? reject(error) : resolve(tokenizer),
        );
    },
  );
}

const asStored: Serve = (fileName) => readFileSync(join(DICTIONARY, fileName));
const alreadyUnzipped: Serve = (fileName) => gunzipSync(asStored(fileName));

describe("kuromoji dictionary loading", () => {
  it("reads 雨 when the server sends the .gz files as stored", async () => {
    const tokenizer = await build(asStored);
    expect(tokenizer.tokenize("雨")[0]?.reading).toBe("アメ");
  });

  it("reads 雨 when the browser has already unzipped the files, as with vite preview", async () => {
    const tokenizer = await build(alreadyUnzipped);
    expect(tokenizer.tokenize("雨")[0]?.reading).toBe("アメ");
  });

  it("reports an error instead of waiting forever when a file is broken", async () => {
    const broken: Serve = (fileName) =>
      fileName === "base.dat.gz"
        ? new Uint8Array([0x1f, 0x8b, 1, 2, 3])
        : asStored(fileName);
    await expect(build(broken)).rejects.toBeDefined();
  });

  it("refuses to build if kuromoji's loader code has changed", () => {
    expect(() => patchKuromojiLoader("other code")).toThrow(
      /kuromojiLoaderPatch/,
    );
  });
});
