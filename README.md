# Resume Forge

An ATS CV builder that runs entirely in the browser. It aims at a
specific problem: most "pretty" resume builders export documents that an Applicant
Tracking System mangles — text inside canopies, two-column grids, icon-only contact
details, letter-spaced headings that extract as `P R O F E S S I O N A L`. Resume Forge
renders only real, single-column text and then scores the result the way a parser reads it.

```
npm install
npm run dev        # http://127.0.0.1:5178
npm run build      # typecheck + production build into dist/
```

Or use the helper scripts, which run it detached with a log and PID file:

```
./run.sh           # start on http://127.0.0.1:5178 (background)
./run.sh --prod    # build, then serve the production bundle
PORT=8080 ./run.sh # any other port
./status.sh        # is it up? which pid, does it answer 200?
./stop.sh          # graceful stop (TERM, then KILL after 8s)
```

Logs go to `.run/app.log`, the PID to `.run/app.pid`. `run.sh` refuses to start if the
port is already taken, and waits for the server to answer before reporting success.

No account, no server, no upload. Resumes live in `localStorage` and exports are
generated locally. The only optional network call is to a model you run yourself — see
[Optional: a local model](#optional-a-local-model).

---

## What it does

**Import**
- **Upload an existing CV or resume as PDF.** Text is extracted with pdf.js in the
  browser, then parsed into profile, sections, dates and bullets. You see a review screen
  (contact fields, sections found, confidence, warnings) before anything is added, and the
  import always creates a *new* resume rather than overwriting one.
- Handles single-column PDFs, two-column layouts (columns are detected and merged into one
  flow) and table-based Word exports. Scanned/image-only PDFs are detected and explained
  instead of producing an empty resume.

**Structure**
- **The ATS skeleton always stays on screen.** Summary, Experience, Education and Skills are
  listed with their state (ready / needs work / empty / hidden / missing) even when they are
  not on the resume, so deleting one never leaves you guessing what ATS wants back.
- Deleting one of those four asks first and offers "Hide instead"; "Add" restores it in the
  right position, one at a time or all four at once. Anything else (projects, certifications)
  deletes immediately — it is optional.
- Empty required sections show what belongs in them, and the ATS report repeats the same
  checklist with a one-click fix. Empty sections never print, so the scaffold costs nothing
  in the exported PDF.

**Writing**
- **Write the professional summary for you.** One click turns your years of experience, your
  headline and skill groups, the skills your target job description asks for, and your
  strongest measured bullet into four styles — Impact, Skills, Short, Career change — each
  with three variations. Toggle which skills to feature, edit the opening title, insert the
  one you like, undo if you change your mind.
- It reads the resume and the job ad; it never invents an employer, a metric or a job title.
  Everything it writes can be traced to a line you typed, and each option is audited for
  first person, buzzwords, missing numbers and length before you see it.

**Editor**
- **Ideas for a blank Experience box.** Three ways in, from the entry you are editing:
  - *Examples* — role-aware bullets (engineering, data, design, product, teaching, finance,
    support, sales, admin, first job) filtered by Impact / Ownership / Quality / Team, each
    with a note on why it works. Numbers sit in `[brackets]` so nothing is invented.
  - *Build one* — three plain questions: what did you do, what changed because of it, and the
    number. The result choices are written in everyday words with a worked example
    ("Saved time or money — saving 6 hours a week"), and "What counts as a number?" lists the
    kinds of evidence that count (count, frequency, time, %, money, people). The preview shows
    the sentence and whether it has a verb and a number before you add it.
  - *Rephrase* — type it how you would say it ("I do maintenance on lab pc then upgrade from
    local user to use active directory") and get one ATS-shaped bullet per action:
    "Maintained lab PCs" and "Upgraded lab PCs from local user accounts to Active Directory".
    Verbs become past tense, "I"/"my" are dropped, product names get their real casing, and
    each bullet is shown with an editable draft plus the number it is missing. It only
    restructures what you typed; it never adds a fact or a figure.
- Multiple resumes per browser, with duplicate / rename / delete and JSON import-export.
- Sections: Summary, Experience, Education, Skills, Projects, Certifications, Awards,
  Publications, Languages, plus free-form custom sections. Reorder, rename, hide, delete.
- Entries with dates, location, employer, credential IDs and achievement bullets.
- Inline bullet coaching: weak openers ("Responsible for…"), missing metrics, first-person
  pronouns, over-long and thin bullets, with a one-click rewrite where the rewrite is safe.
- Paste an old resume's bullet blob and it splits into clean bullets.
- Debounced autosave to `localStorage`.

**ATS engine** (see `src/lib/ats.ts`)
- Weighted 0–100 score across six categories, with every point traceable to a rule.
- ~25 individual checks: section structure, contact parseability, quantified achievements,
  action verbs, passive/duty phrasing, pronouns, bullet length, duplicate bullets, heading
  standardisation, typos, clichés, date completeness, repeated verbs, soft-skills-only lists,
  page length and typographic safety.
- **Job match**: paste a job ad and get weighted term coverage, matched/missing terms, and
  one-click "add to skills". Terms are extracted with frequency weighting, stopword
  removal, phrase (bigram) detection, stemming and `front end` ≡ `frontend` equivalence.
- **No ad to hand?** Type the target title and level and (with a model running) write one,
  so the fit score still has something to measure against — see
  [Optional: a local model](#optional-a-local-model).
- **Parse view**: a literal simulation of what an ATS extracts — detected name/email/phone/
  links, recognised vs unrecognised headings, and the roles it can read — plus the raw text
  for copying into an application form.

**Design**
- Six single-column templates: Classic, Modern, Executive, Compact, Technical, Academic CV.
- Controls: typeface (12 ATS-safe families), body size, line height, name size, heading size,
  heading style (rule / underline / bar / block / caps / plain), heading case, letter spacing,
  date format, page size (A4 / US Letter), four margins, three spacing scales, accent / text /
  secondary / paper colours, header alignment, bullet glyph, bold and italic toggles.
- Live A4 sheet preview with zoom-to-fit and an estimated page-break line.

**Export**
- **PDF** via the browser print dialog — the printed DOM *is* the preview, so the PDF keeps a
  real text layer (verified by extracting text with `pdftotext`).
- **DOCX** with the `docx` library — no tables, real heading styles, right-tabbed dates.
- **TXT** for pasting into an ATS web form.
- **JSON** for backup and moving between machines.

---

## Optional: a local model

The **Rephrase** tab has a second, optional half: a local model that reads the same
description and offers three more angles. It stays off unless a model server is running on
your machine, and the rule-based rewriter above it remains the default.

To reach it, expand any role in Professional Experience and press **Draft with AI** beside the
bullets — that opens the Rephrase tab directly. The **AI** button in the toolbar shows whether
a model is answering (green dot = ready) and explains where the feature lives.

```
ollama serve                 # or launch the Ollama app
ollama pull qwen3.5:4b       # 3.3 GB; needs no CPU offload on a 6 GB GPU
```

Open Rephrase on any role, type what you did, press **Rewrite with the local model**. The
card underneath reports what it found — `qwen3.5:4b is ready on this machine` — or the exact
command that fixes it (`ollama pull …`, `ollama serve`). The gear holds the model name, the
server address and an optional key.

Any model on the same wire works; the field accepts any tag you have pulled. Qwen 3.5 is the
default because it follows the format rules more closely than 2.5 at the same size
(it writes plain headings, keeps "2+ years" for a junior ad, resumes the checkout page as
`4.2 seconds to 1.1 seconds`), and at 3.3 GB it fits a 6 GB card whole. It is a reasoning
model, so every request sets `reasoning_effort: "none"`: with thinking on it spent 15 s and
its entire 700-token budget reasoning and returned an empty answer. Off, the same call
answers in 0.7 s. If a server ignores that field, the error says so instead of showing blank.

**Write the ad for me.** Job match takes a title and a level (Intern → Principal) and, with
a model running, writes a plain-text ad for that role — one-line opener, *What you will do*,
*What we are looking for*, the years the level implies. It is labelled as a target, not as
your history: the fit score runs on it exactly as it would on a pasted ad, so you can see
what the level asks for before you apply — and edit or replace it with the real ad.

**Fix it, with the model reading the resume.** ATS check → **Fix it** lists the repairs ranked by
what they cost, each worth points measured by re-scoring. **Read it for me** has the model write
one instruction per repair: the area and the quoted line come from the fix list, not from the
model, so advice cannot drift onto a line that is not on the resume. The panel shows the quoted
line under each instruction.

**Add a number.** A bullet with no figure is the one thing no model can fix honestly, because it
would have to invent the figure. So the model asks instead — one question, such as *How many
payments did you process?* — and the answer you type is the fact; the rewrite is then held to it,
and a number that is neither on the line nor in your answer is still rejected. In the test above,
`Maintained the payments checkout` became `Maintained checkout processing for 12,000 monthly
payments across 4 markets`, and bullets with a metric went 57% → 71%.

It speaks the OpenAI chat-completions shape to `POST /v1/chat/completions`, which Ollama
serves on `127.0.0.1:11434`; a hosted endpoint that speaks the same shape works too. A key,
if you set one, lives in this browser's `localStorage` only — never in the resume, an export
or the source. Nothing is baked into the build, so the repo stays key-free.

What keeps it honest:

- The prompt forbids first person, invented numbers/tools/employers, clichés and markdown,
  and caps a bullet at 24 words.
- Every returned line is cleaned of fences, numbering and quotes, then audited: a number
  that does not appear in what you typed is flagged inline — *"Uses 40 — you did not give
  that number"* — and never inserted for you. First person, over-long lines and
  "Responsible for" are flagged the same way.
- A missing model, a blocked origin or a timeout produces a message with the fix, never a
  silent substitute. The rule-based writer and the ATS score keep working untouched.
- The feature is opt-in in code too: `src/lib/ai.ts` is a client and nothing else, so the
  deterministic path is still what runs when the card is switched off.

On a 6 GB laptop GPU (RTX 4050 Laptop, 6141 MiB) `qwen3.5:4b` loaded and answered in ~16 s
cold; once resident a set of three bullets took 1.1–1.6 s and a full job ad 3.7–4.1 s. The
older `qwen2.5:7b` needs 4.7 GB, spills 18% to the CPU and answered the same bullet prompt in
1.9–6.3 s — slower and looser on format, which is why it is now the fallback rather than the
default.

---

## How the score works

| Category | Weight | What it measures |
|---|---|---|
| Structure & sections | 18 | Standard headings, experience/education/skills present, sensible order |
| Achievement quality | 30 | Action verbs, quantified bullets, bullet length, no duty phrasing or pronouns |
| Keyword tailoring | 26 | Weighted coverage of the pasted job ad (0 when no ad is given) |
| Contact details | 10 | Name, valid email, phone, location, at least one link |
| ATS-safe formatting | 8 | Font choice, type size, margins, page length, paper colour |
| Polish | 8 | Typos, clichés, missing dates, repeated verbs |

When no job description is supplied the keyword category is excluded and the score is
normalised over the remaining 74 points, so the number is never inflated by unmeasured
categories. A resume with nothing to evaluate is capped at 12.

The engine is deliberately honest about its limits: it approximates a parser, it cannot know
a particular vendor's ranking model, and it says so in the UI.

### Why these formatting choices

| Choice | Reason |
|---|---|
| Single column, no tables/text boxes | Multi-column reading order is the most common parse failure |
| Text-only contact line | Icons and image links drop out of extracted text |
| Standard heading names | Section detection is literal string matching |
| Tracking ≤ 0.05em on headings | Wider tracking makes Chrome emit glyph-by-glyph text |
| Built-in page margins via `@page` | Keeps margins on every page, not just the first |
| `color-scheme: light` in print | Prevents the dark UI theme painting a black page in PDF export |

---

## Project layout

```
src/
  types.ts                 resume, theme and ATS data model
  lib/
    pdfText.ts             PDF text extraction: lines, font sizes, column segments
    pdfImport.ts           PDF → resume heuristic parser (sections, entries, dates)
    write.ts               summary writer: facts, skill ranking, sentence assembly
    structure.ts           the four ATS-required sections: state, restore, ordering
    defaults.ts            templates, fonts, section presets, sample resume + sample job ad
    ats.ts                 scoring engine, page estimator, language resources
    keywords.ts            JD term extraction, stemming, phrase matching, skill lexicon
    coach.ts               bullet analysis and safe rewrite suggestions
    ideas.ts               role-aware example bullets and the three-step builder
    rewrite.ts             plain English → ATS bullets: verbs, terms, metric slots
    text.ts                plain-text export and parser simulation
    exports.ts             DOCX / TXT / JSON generation
    utils.ts               dates, formatting, download helpers
  store/useStore.ts        zustand store with localStorage persistence
  components/
    ResumeDocument.tsx     the single renderer used by preview *and* print
    TopBar.tsx, Rail.tsx
    ImportPdfModal.tsx     drag-and-drop PDF import with review step
    editor/SummaryWriter.tsx  the "write it for me" panel
    editor/StructureCheck.tsx the always-on ATS skeleton checklist
    editor/ContentPanel.tsx, editor/DesignPanel.tsx
    preview/PreviewPane.tsx
    ats/AtsPanel.tsx
scripts/
  selftest.ts              48 assertions over the scoring engine
  doctest.ts               builds a .docx and validates the archive
  importtest.ts            35 assertions over PDF import (5 real fixtures)
  writetest.ts             58 assertions over the summary writer
  structuretest.ts         30 assertions over the ATS skeleton
  ideastest.ts             112 assertions over the example library and builder
  rewritetest.ts           78 assertions over the plain-English rewriter
  fixtures/                generated PDFs: single column, two column, table, scan
```

`ResumeDocument` is rendered twice: once scaled for the preview and once into `#print-area`
for printing. There is no second layout path, which is why the PDF cannot drift from the screen.

---

## Verification

```
npm test           # all of the below
npm run selftest   # ATS engine: scoring direction, every check fires, keyword matching
npm run doctest    # builds a real .docx and checks the archive
npm run importtest # parses 5 real PDFs and asserts what came out
npm run writetest  # summary writer: facts, casing, no invention, ATS agreement
npm run structuretest # skeleton: state detection, restore, ordering, ATS agreement
npm run ideastest  # example bullets, tag filters, builder copy, metric guidance
npm run rewritetest # rewriter: verbs, terms, splitting, metric slots, no invention
npm run aitest      # local-model client: wire format, failure messages, prompt rules, parser
```

`writetest` is the one that keeps the writer honest: it checks that every number in a
generated summary already exists in the resume, that no option trips the ATS engine's own
checks, that the role title is never repeated, and that thin resumes (no metrics, no
experience, empty) degrade gracefully instead of producing filler.

`rewritetest` is the same idea for the rewriter: every bullet must open with an action verb,
carry no first-person pronoun, stay on one action per bullet, and contain no digit the input
did not contain. It pins the sentences the rules were designed around (the lab-PC example
above) and pins the conjugation table, so a verb the rules mishandle fails the build instead
of shipping as "Maintainance on lab pc".

`aitest` is the same discipline applied to the optional model, and needs neither a model nor
a network: `fetch` is injected, so it asserts the request body actually sent, that a missing
model 404 becomes "run `ollama pull …`", that a refused connection becomes an origin-flag hint,
that a 45-second model load becomes a timeout with a fix, and that the parser flags an invented
number while keeping one the user supplied (including `1,200` ≡ `1200`). A refusal like "I'm
sorry, I can't help" is a failed answer, not a bullet.

`importtest` runs the parser over PDFs generated from the HTML in `scripts/fixtures/`
(single column, two column, table-based), a PDF this app exported itself, and an
image-only "scan". It asserts the extracted name, email, phone, location, role count,
dates, company names and bullet counts — so a regression in the heuristics fails the
build rather than silently degrading imports.

The engine tests assert behaviour, not magic numbers: a weak resume must always score below a
strong one, an empty resume must not earn formatting credit, and every documented check must
actually trigger. They also cover edge cases — hidden sections, duplicate bullets, non-standard
headings, inflected keyword matches, and the bullet rewriter.

PDF output was additionally verified end to end by printing headless, extracting text with
`pdftotext`, and asserting that all six templates yield the name, email, every section heading
and every bullet on the correct page, with no glyph-spacing artefacts.

---

## Known limits

- Storage is per-browser. Clearing site data loses resumes — export a JSON backup.
- PDF export goes through the browser print dialog (Chrome/Edge recommended). Margins are
  built into the document, so set "Margins: None" and keep scale at 100%.
- The page estimate models Chrome's fragmentation; other engines paginate slightly differently.
- Keyword matching is lexical, not semantic: it will not infer that "led a team" satisfies
  "people management". Treat the coverage number as a checklist, not a verdict.
- PDF import is heuristic. Single-column PDFs are near-perfect; two-column and table
  layouts are merged into one column and may need reordering; scanned PDFs need OCR first;
  password-protected PDFs must be unlocked before importing.
- The summary writer is rule-based, not a language model. It composes sentences from your
  own facts, so it is fast, offline and incapable of fabricating an achievement — but it
  will not paraphrase like ChatGPT either. Treat its output as a strong first draft.
- The optional local model is a general 7B model, not a résumé writer: it occasionally
  ignores the 24-word cap or repeats a verb from the line above, and it is only as good as
  the sentence you give it. Its output is a draft like everything else here — which is why
  the invented-number guard and the ATS score apply to it in full. Speed depends entirely on
  your GPU: 3 s a set here, minutes on CPU.
