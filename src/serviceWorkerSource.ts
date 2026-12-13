/**
 * Writes the service worker, the script the browser runs in the background to
 * make the installed app work offline. vite.config.ts calls this while
 * building, with the list of every file in the build, and saves the result as
 * sw.js.
 *
 * - Installing: every file, the Japanese dictionary included, is saved in a
 *   cache named after this version of the app.
 * - Loading a page or a file: the saved copy is used, so nothing needs the
 *   network; anything not saved is fetched as usual.
 * - Updating: a new build has a different list or page, so a different
 *   version and a changed sw.js. The browser notices the change when the app
 *   is opened online, saves the new files in the background, and deletes the
 *   old cache. The new version shows the next time the app is opened.
 */
export function serviceWorkerSource(files: string[], version: string): string {
  const cacheName = `lyrics-merger-${version}`;
  return `// Made by src/serviceWorkerSource.ts while building; do not edit.
const CACHE_NAME = ${JSON.stringify(cacheName)};
const FILES = ${JSON.stringify(files, null, 2)};

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith("lyrics-merger-") && name !== CACHE_NAME)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) {
    return;
  }
  // Every page address opens the one page the app has.
  const key = request.mode === "navigate" ? "./" : request;
  event.respondWith(
    caches.match(key, { ignoreSearch: request.mode === "navigate" })
      .then((saved) => saved ?? fetch(request)),
  );
});
`;
}
