import { createHash } from "node:crypto";
import { createReadStream, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { patchKuromojiLoader } from "./src/kuromojiLoaderPatch.ts";
import { serviceWorkerSource } from "./src/serviceWorkerSource.ts";

const DICTIONARY_SOURCE = "node_modules/kuromoji/dict";
const DICTIONARY_URL = "kuromoji-dict";

/**
 * Serves kuromoji's Japanese dictionary at /kuromoji-dict/ while developing,
 * and copies it into the build. The files are sent as plain bytes: kuromoji
 * unzips them itself, so the browser must not be told they are gzipped.
 */
function kuromojiDictionary(): Plugin {
  const fileNames = () => readdirSync(DICTIONARY_SOURCE);
  return {
    name: "kuromoji-dictionary",
    configureServer(server) {
      server.middlewares.use(
        `/${DICTIONARY_URL}`,
        (request, response, next) => {
          const fileName = (request.url ?? "")
            .split("?")[0]
            ?.replace(/^\//, "");
          if (fileName === undefined || !fileNames().includes(fileName)) {
            next();
            return;
          }
          response.setHeader("Content-Type", "application/octet-stream");
          createReadStream(join(DICTIONARY_SOURCE, fileName)).pipe(response);
        },
      );
    },
    generateBundle() {
      for (const fileName of fileNames()) {
        this.emitFile({
          type: "asset",
          fileName: `${DICTIONARY_URL}/${fileName}`,
          source: readFileSync(join(DICTIONARY_SOURCE, fileName)),
        });
      }
    },
  };
}

/**
 * Makes kuromoji accept dictionary files the browser has already unzipped,
 * and report a broken file instead of hanging (see src/kuromojiLoaderPatch.ts).
 */
function kuromojiLoaderPatch(): Plugin {
  return {
    name: "kuromoji-loader-patch",
    transform(code, id) {
      if (!id.replace(/\\/g, "/").endsWith("kuromoji/build/kuromoji.js")) {
        return null;
      }
      return { code: patchKuromojiLoader(code), map: null };
    },
  };
}

const PUBLIC_FOLDER = "public";
const SERVICE_WORKER_FILE = "sw.js";

/**
 * Adds sw.js to the build, listing every file of the build so the installed
 * app can save them all and work offline (see src/serviceWorkerSource.ts).
 * Runs after the other plugins, so the dictionary files are in the list. The
 * version is a hash of every file's contents, so any change makes a new one.
 */
function offlineServiceWorker(): Plugin {
  return {
    name: "offline-service-worker",
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        const hash = createHash("sha256");
        const files: string[] = [];
        for (const [fileName, output] of Object.entries(bundle).sort()) {
          files.push(fileName === "index.html" ? "./" : fileName);
          hash.update(fileName);
          hash.update(output.type === "chunk" ? output.code : output.source);
        }
        for (const fileName of readdirSync(PUBLIC_FOLDER).sort()) {
          files.push(fileName);
          hash.update(fileName);
          hash.update(readFileSync(join(PUBLIC_FOLDER, fileName)));
        }
        const version = hash.digest("hex").slice(0, 12);
        this.emitFile({
          type: "asset",
          fileName: SERVICE_WORKER_FILE,
          source: serviceWorkerSource(files, version),
        });
      },
    },
  };
}

export default defineConfig({
  plugins: [
    kuromojiDictionary(),
    kuromojiLoaderPatch(),
    offlineServiceWorker(),
  ],
});
