# Resume Forge

An ATS-first résumé and CV builder that runs entirely in the browser. It aims at a
specific problem: most "pretty" resume builders export documents that an Applicant
Tracking System mangles — text inside canopies, two-column grids, icon-only contact
details, letter-spaced headings that extract as `P R O F E S S I O N A L`. Resume Forge
renders only real, single-column text and then scores the result the way a parser reads it.

```
npm install
npm run dev        # http://127.0.0.1:5178
npm run build      # typecheck + production build into dist/
```

No account, no server, no upload. Resumes live in `localStorage` and exports are
generated locally.

---

## What it does

**Editor**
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
    defaults.ts            templates, fonts, section presets, sample resume + sample job ad
    ats.ts                 scoring engine, page estimator, language resources
    keywords.ts            JD term extraction, stemming, phrase matching, skill lexicon
    coach.ts               bullet analysis and safe rewrite suggestions
    text.ts                plain-text export and parser simulation
    exports.ts             DOCX / TXT / JSON generation
    utils.ts               dates, formatting, download helpers
  store/useStore.ts        zustand store with localStorage persistence
  components/
    ResumeDocument.tsx     the single renderer used by preview *and* print
    TopBar.tsx, Rail.tsx
    editor/ContentPanel.tsx, editor/DesignPanel.tsx
    preview/PreviewPane.tsx
    ats/AtsPanel.tsx
scripts/
  selftest.ts              46 assertions over the scoring engine
  doctest.ts               builds a .docx and validates the archive
```

`ResumeDocument` is rendered twice: once scaled for the preview and once into `#print-area`
for printing. There is no second layout path, which is why the PDF cannot drift from the screen.

---

## Verification

```
npm run selftest   # ATS engine: scoring direction, every check fires, keyword matching
npm run doctest    # builds a real .docx and checks the archive
```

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
