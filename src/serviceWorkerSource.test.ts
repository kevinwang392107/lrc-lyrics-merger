import { describe, expect, it } from "vitest";
import { serviceWorkerSource } from "./serviceWorkerSource";

type Listener = (event: FakeEvent) => void;

interface FakeEvent {
  request?: { method: string; url: string; mode: string };
  waitUntil(work: Promise<unknown>): void;
  respondWith(response: Promise<unknown>): void;
}

const ORIGIN = "https://lyrics.example";

/**
 * Runs the service worker in a stand-in for the browser's background: the
 * caches are maps of addresses to text, and the network can be switched off.
 */
function startWorker(
  files: string[],
  version: string,
  oldCaches: string[] = [],
) {
  const listeners = new Map<string, Listener>();
  const caches = new Map<string, Map<string, string>>();
  for (const name of oldCaches) caches.set(name, new Map());
  let online = true;
  const resolve = (address: string) => new URL(address, `${ORIGIN}/sw.js`).href;
  const fakeFetch = async (request: { url: string } | string) => {
    if (!online) throw new TypeError("Failed to fetch");
    const url = typeof request === "string" ? resolve(request) : request.url;
    return `network copy of ${url}`;
  };
  const fakeCaches = {
    async open(name: string) {
      const cache = caches.get(name) ?? new Map<string, string>();
      caches.set(name, cache);
      return {
        async addAll(addresses: string[]) {
          for (const address of addresses) {
            cache.set(resolve(address), await fakeFetch(address));
          }
        },
      };
    },
    async keys() {
      return [...caches.keys()];
    },
    async delete(name: string) {
      return caches.delete(name);
    },
    async match(key: { url: string } | string) {
      const url = typeof key === "string" ? resolve(key) : key.url;
      for (const cache of caches.values()) {
        if (cache.has(url)) return cache.get(url);
      }
      return undefined;
    },
  };
  const self = {
    location: new URL(`${ORIGIN}/sw.js`),
    addEventListener(type: string, listener: Listener) {
      listeners.set(type, listener);
    },
    skipWaiting: async () => undefined,
    clients: { claim: async () => undefined },
  };
  new Function("self", "caches", "fetch", serviceWorkerSource(files, version))(
    self,
    fakeCaches,
    fakeFetch,
  );

  async function dispatch(type: string, request?: FakeEvent["request"]) {
    let work: Promise<unknown> = Promise.resolve(undefined);
    let response: Promise<unknown> | undefined;
    listeners.get(type)?.({
      request,
      waitUntil: (promise) => (work = promise),
      respondWith: (promise) => (response = promise),
    });
    await work;
    return response;
  }

  return {
    caches,
    goOffline: () => (online = false),
    install: () => dispatch("install"),
    activate: () => dispatch("activate"),
    load: (path: string, mode = "no-cors") =>
      dispatch("fetch", {
        method: "GET",
        url: new URL(path, ORIGIN).href,
        mode,
      }),
  };
}

const FILES = ["./", "assets/index-abc.js", "kuromoji-dict/base.dat.gz"];

describe("serviceWorkerSource", () => {
  it("saves every file of the build when installed", async () => {
    const worker = startWorker(FILES, "v1");
    await worker.install();
    expect([...(worker.caches.get("lyrics-merger-v1")?.keys() ?? [])]).toEqual([
      `${ORIGIN}/`,
      `${ORIGIN}/assets/index-abc.js`,
      `${ORIGIN}/kuromoji-dict/base.dat.gz`,
    ]);
  });

  it("opens the page and the dictionary without the network", async () => {
    const worker = startWorker(FILES, "v1");
    await worker.install();
    worker.goOffline();
    await expect(worker.load("/?from=home", "navigate")).resolves.toBe(
      `network copy of ${ORIGIN}/`,
    );
    await expect(worker.load("/kuromoji-dict/base.dat.gz")).resolves.toBe(
      `network copy of ${ORIGIN}/kuromoji-dict/base.dat.gz`,
    );
  });

  it("deletes the caches of older versions, and only its own", async () => {
    const worker = startWorker(FILES, "v2", ["lyrics-merger-v1", "other-site"]);
    await worker.install();
    await worker.activate();
    expect([...worker.caches.keys()].sort()).toEqual([
      "lyrics-merger-v2",
      "other-site",
    ]);
  });

  it("leaves requests to other sites to the browser", async () => {
    const worker = startWorker(FILES, "v1");
    await worker.install();
    await expect(
      worker.load("https://other.example/a.js"),
    ).resolves.toBeUndefined();
  });
});
