# Lyrics Merger

Lyrics Merger combines the separate LRC lyric files of one song (the original, a translation, and optionally romaji or pinyin) into a single file that local music players such as Salt Player show as one synced line per verse. It is for people who keep their music and lyrics on their own devices. It can also write LRC lyrics from scratch, line by line or word by word, including timing them to the song as it plays. Everything runs in the browser: your files are never uploaded.

![The merger with the practice song loaded: the chosen files on the left, and the merged lyrics in Simple edit on the right, with two left-out translation lines marked in yellow](docs/screenshot-merge.png)

## Try it

Open **https://lrc-lyrics-merger.netlify.app**. No account is needed.

- **Merge:** choose an original and a translation LRC file, or press "Practice on an example song" if you have none. The preview shows the merged lyrics and lists any lines that found no partner. Simple edit lets you pair or split those lines by clicking, and "Download merged file" saves the result.
- **Romaji:** for Japanese lyrics, "Generate romaji" makes a pronunciation line from the original. It is made by a program and may not always be right.
- **Make:** switch to "Make" at the top left to type lyrics with their times, or import an LRC file and time each character by pressing Space while the song plays.

The interface is in English and Simplified Chinese. The "Install app" button installs it on a phone or computer, where it then works offline.

## Run it from the code

You need [Node.js](https://nodejs.org/) 20 or newer.

```bash
npm install     # install dependencies (once after cloning)
npm run dev     # run the app locally; open the printed address
npm test        # run the tests
npm run build   # type-check and build into dist/
npm run format  # format the code with Prettier
```

The offline service worker exists only in the build, not in `npm run dev`, so check offline behaviour on a deployed HTTPS address.

## Built with

- TypeScript and [Vite](https://vite.dev/), with no UI framework, and [Vitest](https://vitest.dev/) for the tests.
- [kuromoji](https://github.com/takuyaa/kuromoji.js) for reading Japanese words. Its dictionary ships with the app, so romaji is generated offline.
- A hand-written service worker for offline use (`src/serviceWorkerSource.ts`).
- Hosted on [Netlify](https://www.netlify.com/) as a static site.

I built this app by directing [Claude Code](https://claude.com/claude-code): I decided what it should do and how it should behave, tried every feature, and Claude wrote the code. [PLAN.md](PLAN.md) records what was built, the decisions behind it and the problems along the way.

## Deploying

The site is published by hand from `dist/`; there is no automatic deploy from GitHub.

```bash
npx netlify-cli login                      # once per computer
npm run build
npx netlify-cli deploy --dir dist --prod   # publish dist/ to the live site
```

The first deploy from a fresh clone asks which Netlify site to use (or run `npx netlify-cli link`).

The icons in `public/` are drawn by `node scripts/make-icons.mjs`.

## License

[MIT](LICENSE)
