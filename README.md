# iskorrect

A free reviewer app. Add your PDFs (slides, handouts, books, reviewers, past exams), photos or notes and get an interactive reviewer: an answer key for real exams, learn tab, practice and mock exams, flashcards, step-by-step walkthroughs and tools, and essay practice.

- No account, no backend, no subscription.
- Works offline after the first visit, and can be installed to your home screen.
- Your reviewers stay on your device. Nothing leaves it unless you share it.
- Works for any subject.

## Three ways to make a reviewer

1. **No AI (default).** In **New**, choose files or paste notes. See "Any PDF, any size" below. In pasted notes, headings become topics, `Term: meaning` lines become key terms, numbered lists become step walkthroughs, and sentences become facts. Labels such as `TL;DR:`, `Remember:`, `Edge:`, `T:`/`F:`, `Q:`/`A:`, `Essay:` and `Exam: 20 TF 15 MC` are recognized.
2. **Any free chatbot.** In **New**, tap **Copy prompt**, paste it into any free AI chat (with your PDF attached if you like), then paste the JSON reply back into iskorrect.
3. **Optional on-device AI.** Off by default. In **Settings**, tap **On-device AI**, pick a model (Small, about 1 GB, or Better, about 2.5 GB) and download it once. It runs in your browser through WebGPU (recent Chrome or Edge, Chrome on Android), so it is free and private. It adds TL;DRs, edge cases and traps to a reviewer, and helps the tweak box with requests the rules don't understand. Nothing AI-related loads until you turn it on.

## Studying

- **Home** shows the next thing to do for the reviewer you used last, then all your reviewers.
- Each reviewer opens on an **Overview**: what to do next, how well you know each topic (weak, getting there, strong), a countdown to your exam, and every way to study.
- **Quick quiz** asks up to 10 questions, mostly from weak topics, topics you haven't tried, and questions you missed.
- **Fix your mistakes** brings back questions you got wrong until you get them right.
- Quizzes save as you go. Close the app halfway and continue later.

## Any PDF, any size

Pick any file in **New** and iskorrect works out what it is: lessons, an exam, or both. You can change it with **Read as**. Everything happens on your device.

- **Slides**: slide titles become topics, and lines repeated by animations are kept once.
- **Handouts and books**: headings become topics. Two-column pages are read one column at a time.
- **Reviewers with problems**: they become an exam, with the worked answers from the back as solutions.
- **Pictures**: scans, photos, and slides whose words are drawn as shapes go through a built-in picture reader. It downloads once (about 7 MB) the first time it is needed, then works offline. It reads printed English letters well; handwriting mostly does not work.
- **Big files**: pages are read one at a time, so a 1,200-page, 200 MB PDF does not fill the phone's memory. You can cancel, or skip the pictures.

## More than PDFs

- **Word (.docx) and PowerPoint (.pptx)**: read directly. Old `.doc` and `.ppt` files: save them as PDF or in the new format first.
- **ZIP**: a zipped lab or a downloaded Google Drive folder is opened, and every file in it that can be read is read. Videos are skipped.
- **Code files** (C, Java, C#, Python and others): shown in Learn, grouped by folder. No questions are made from code.

## What's covered

Under **What's covered?**, add a screenshot of your prof's post (for example in Google Classroom) or type it: "Stacks to AVL Trees, except heaps", "Chapters 3 to 5", "mula stacks hanggang trees". Only those topics are quizzed, everything between the two ends included. iskorrect shows how it read the post, and you can tick topics by hand. Change it later with **What’s covered?** on the reviewer's overview. Topics left out stay in Learn under "Not covered".

## Past exams and sample exams

Add one or more exam PDFs in **New** (or paste the exam text). iskorrect reads them on your device, with no AI:

- the title, instructions, total points and "graded over"
- parts like `Part 1 : Number Systems` or `I. True or False`
- numbered problems with points (`1. [ 5 pts ]`), sub-items (`(a) [ 3 pts ]`), and A–E choices, even two per line
- figures and tables (cut out of the PDF as pictures), linked to the problems that mention them
- answers it finds: an answer key at the end, `Answer: B`, or a choice marked with `*`

The **Exams** tab is the answer key: quiz mode, "Show answer and solution", a "See it" visual, your own answer with points you give yourself, and a timed exam mode scored over the exam's own "graded over".

iskorrect can't solve problems by itself. To get answers and step-by-step solutions for free, tap **Get answers with a free chatbot**: copy the prompt (it uses the exam-reviewer method), paste it into any AI chat with the exam PDF attached, and paste the reply back. The same reply can add lessons, flashcards, practice questions and tools. You can also type answers in yourself. Once one person has the answers, **Share** gives classmates the whole reviewer, free.

**Tools** are interactive step-by-step tracers you can open on your own input: resistor networks, base conversion, K-map minimizer, truth tables, flip-flop circuits and pattern-detector state machines. A problem's "See it" can open one already set up for that problem.

**HTML reviewers** (like the ones the exam-reviewer skill makes) can be picked in **New** or opened from **Settings**. They open inside iskorrect, offline, in a locked-down frame.

Tweak any reviewer: tap **⋯**, then **Customize**, and type a plain request such as `harder, 40 questions, only multiple choice`.

## Use it

Open the GitHub Pages link on your phone or computer. To install, use **Add to Home Screen** (iPhone, Safari) or the install icon in the address bar (Chrome, Edge). Open it once while online so it can cache for offline use.

To move reviewers between devices, tap **⋯** on it: **Save as a file** (then pick that file in **New** on the other device) or **Share with classmates** to create a link.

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
- `js/tools/`: the step-by-step tools (pure logic, drawing, and their screens).
- `vendor/pdfjs/`: pdf.js 4.10.38 (Apache 2.0), used to read PDFs offline.
- `vendor/tesseract/`: Tesseract.js 7.0.0 and its English data (Apache 2.0), the picture reader.
- `sw.js`, `manifest.webmanifest`, `icons/`: offline support and install.
- `samples/`: example notes with the reviewers they produce.
- `docs/`: decisions, plan, and format notes. Start with `docs/DECISIONS.md`.

When a cached file changes, bump `VERSION` in `sw.js` so phones pick up the new version.
