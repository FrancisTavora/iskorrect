# iskorrect

A free reviewer app. Paste your notes and get an interactive reviewer: learn tab, practice and mock exams, flashcards, step-by-step walkthroughs, and essay practice.

- No account, no backend, no subscription.
- Works offline after the first visit, and can be installed to your home screen.
- Your reviewers stay on your device. Nothing leaves it unless you share it.
- Works for any subject.

## Three ways to make a reviewer

1. **No AI (default).** Paste notes in **New**. Headings become topics, `Term: meaning` lines become key terms, numbered lists become step walkthroughs, and sentences become facts. Labels such as `TL;DR:`, `Remember:`, `Edge:`, `T:`/`F:`, `Q:`/`A:`, `Essay:` and `Exam: 20 TF 15 MC` are recognized.
2. **Any free chatbot.** In **New**, tap **Copy prompt**, paste it into any free AI chat, then paste the JSON reply back into iskorrect.
3. **Optional on-device AI.** Off by default. In the Library, tap **On-device AI**, pick a model (Small, about 1 GB, or Better, about 2.5 GB) and download it once. It runs in your browser through WebGPU (recent Chrome or Edge, Chrome on Android), so it is free and private. It adds TL;DRs, edge cases and traps to a reviewer, and helps the tweak box with requests the rules don't understand. Nothing AI-related loads until you turn it on.

Tweak any reviewer by typing a plain request in its box, such as `harder, 40 questions, only multiple choice`.

## Use it

Open the GitHub Pages link on your phone or computer. To install, use **Add to Home Screen** (iPhone, Safari) or the install icon in the address bar (Chrome, Edge). Open it once while online so it can cache for offline use.

To move reviewers between devices, use **Export** and **Import** in the Library, or **Share** to create a link.

## Run it locally

No install is needed. Serve the folder with any static server:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Run the tests

Uses Node's built-in test runner. Nothing to install. Node 22 (the version the tests run on).

```sh
npm test
```

## Deploy to GitHub Pages

The workflow in `.github/workflows/pages.yml` tests and then deploys on every push to `main`.

One-time setup:

1. In the repo, go to **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Push to `main`, or run the workflow by hand from the **Actions** tab.

GitHub Pages on a private repo needs a paid GitHub plan. To publish for free, make the repo public first (**Settings → General → Change visibility**).

## Project layout

- `index.html`, `css/app.css`: the shell and styles.
- `js/`: pure logic with no DOM access (engine, questions, exams, tweaks, storage). Tested in Node.
- `js/ui/`: one file per screen or tab.
- `sw.js`, `manifest.webmanifest`, `icons/`: offline support and install.
- `samples/`: example notes with the reviewers they produce.
- `docs/`: decisions, plan, and format notes. Start with `docs/DECISIONS.md`.

When a cached file changes, bump `VERSION` in `sw.js` so phones pick up the new version.
