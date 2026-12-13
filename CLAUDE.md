# Lyrics Merger

A personal web app for merging and making LRC lyrics, built for the owner's own music listening.

## The App

- **What it does:** Takes separate LRC files for one song (original, translation, and optionally a pronunciation guide such as romaji or pinyin) and merges them into one LRC file where each line's versions share the same timestamp, so local players such as Salt Player, Pure Music and AMPod show them as one synced line. Unmatched lines can be fixed by hand, romaji can be generated from Japanese lyrics, and standalone lines can be marked. A second page, the lyric maker, writes lyrics line by line with tags, a live preview and autosave, and writes word-by-word lyrics by hand or by timing them to a song.
- **Out of scope:** No downloading of lyrics. Users bring their own files, and everything is processed in the browser; nothing is uploaded.
- **Status:** No current milestone. `PLAN.md` lists what comes next.

## Platform and Stack

- Web app, laid out for desktop first and usable on a phone. Installable as a PWA that works offline on both, the romaji dictionary included.
- TypeScript, Vite and Vitest, formatted with Prettier. Romaji readings come from kuromoji, whose dictionary ships with the app.
- The service worker is written by hand (`src/serviceWorkerSource.ts`; `vite.config.ts` writes `sw.js` at build time). It exists only in the build, so check offline behaviour on the deployed HTTPS site.
- Interface text lives in `src/i18n.ts`, in English and Simplified Chinese.
- Hosted at https://lrc-lyrics-merger.netlify.app, published by hand with the Netlify command line from `dist/`. There is no automatic deploy from GitHub.

## Commands

```bash
npm install                                # once after cloning
npm run dev                                # run locally
npm test                                   # run the tests
npm run build                              # type-check and build into dist/
npm run format                             # format with Prettier
npx netlify-cli deploy --dir dist --prod   # publish dist/ to the live site
```

`README.md` has the full setup and deploy notes.

## Testing

- After every change, run `npm test` and `npm run build`. Treat compiler warnings and failing tests as bugs to fix, not to suppress.
- Each feature's rules live in their own file with a Vitest test beside it. Every bug fix gets a test that would have caught it.
- `src/simulatedSongs.test.ts` merges 500 random songs with known answers on every run; a failure prints its seed, and `SIMULATION_SEED=<n> npx vitest run src/simulatedSongs.test.ts` repeats it.
- The screen itself (`main.ts`) is checked by the whole-app workflow: build, serve with `npx vite preview`, and click through it in the desktop app's built-in browser. Playwright was removed on purpose (see `PLAN.md`); do not add it back.

## Keeping PLAN.md

`PLAN.md` is the project's running plan and history, kept by Claude. Read it at the start of every session, and update it before committing, so a reader who never saw the conversation can follow the project.

- **The app:** what it does, who it is for, and why.
- **Done:** features that work, newest last, one line each.
- **Next:** what the owner wants to build next, in order.
- **Decisions:** each significant choice with the reason and the alternatives considered, recorded in the owner's terms.
- **Problems:** bugs or obstacles that took real effort, what caused them, and how they were resolved.

Keep entries short and dated. Do not invent progress or reasons; if a reason is unclear, ask.

## Working Together

- **Collaboration style:** Explained. Claude writes the code and explains what it is doing and why as it goes.
- **Before building:** When the owner asks a question before Claude makes something, stop and explain how the new feature will be built and how it will work.
- **After building:** Ask whether the owner understands how the new function works.
- **What done looks like:** The owner says what done looks like before asking for a change. Build towards that, and ask only if a request arrives without it.
- **Choices they did not ask for:** When Claude makes a choice the owner did not ask for, say so in a sentence so they can overrule it.
- **Interface text:** The English and Chinese in `src/i18n.ts` are written separately and only need to mean the same. When the owner rewords the Chinese, do not re-translate the English to match it word for word. Say whether the existing English still fits, and change it only if it does not.
- **Conversation language:** Reply in the language the owner writes in: in Chinese when they write Chinese, keeping technical terms in English; entirely in English when they write English.
