# Changes

## Version 2.2: ten documents, projector support, accuracy measurement
| Change | Why |
|---|---|
| Up to **10 documents** (was 5), letters **A–J**, each with its own colour (order checked for colour-blind separation) | Larger comparisons. With ten hues colour alone isn't enough, so the letter is always shown too. |
| **Closest pair** score on the report and in the saved-reports list | With many documents the average hides a single copied pair (10 documents: average 18%, closest pair 77.5% in testing). |
| **Word-sequence similarity** (Jaccard of 3-word sequences) | The only measure that notices word order. |
| **Evaluate page** with precision, recall, F1, accuracy, confusion matrix and ROC/AUC | Turns "how accurate is it?" into a measured answer. Includes 20 sample pairs and CSV upload. On the samples, all three measures score between 0.83 and 0.90 area under ROC; with 20 pairs the differences are not meaningful. |
| **PDF and Word (.docx)** upload, read on the server | Students submit files, not pasted text. |
| **Display panel**: text size 87.5–200%, Projector preset, `+`/`-`/`0` shortcuts | All sizes are now in `rem`, so text, controls and charts scale together. Layouts wrap instead of squeezing. |
| **Edit page text** in the browser, plus live reload of `index.html`, CSS and JS from `src/main/resources` | Text changes show on refresh without a rebuild or restart. |

Tests: 27 JUnit tests (PDF/Word reading checked against the real PDFBox 2.0 library), 15 Node tests, about 90 scripted browser checks including 150% text on a 1366×768 screen, phone and tablet widths, and an accessibility scan of every page.

## Version 2.0: redesign

### Problems found in the original frontend
| Area | Problem | Fix |
|---|---|---|
| Structure | One long page; `app.js` was 20 minified lines that built HTML from strings. | Split into ES modules (`lib/`, `ui/`, `views/`), with a `<template>` for document cards and a hash router with four views. |
| Analysis | The report showed only documents 1 and 2. The backend computed every pairwise score, then discarded them. | The backend returns `pairwiseSimilarities`. The UI adds a pair matrix and lets you pick any pair. |
| Interpretation | Raw cosine is dominated by stop words, so unrelated English texts can score around 50% (the unrelated sample text does). Nothing warned about this. | Content-word similarity (backend), both scores on one scale, and an insight that flags the gap. |
| Evidence | The report showed no evidence of *where* the texts overlap. | Overlap viewer with highlighted shared passages, linked across texts. |
| Validation | Live counts split on spaces, but the server counts only `[a-z0-9]` runs. Hindi text showed "120 words", then failed with "no searchable words". | The browser tokenizer mirrors the server exactly (checked against the Java tokenizer on 2,000 random Unicode strings), with an inline explanation. |
| History | Saved reports were summary rows only. You couldn't open, search, filter or delete them. | Reports dashboard with a trend chart, search, band filter, sort, open and delete. |
| Performance | `ComparisonService` rebuilt every other document's bigram map for each bigram of document 1, which is quadratic in length. | Each document's bigram set is now built once. Output is identical (regression-checked on 300 random inputs against the original class). |
| Storage | `readAll()` could return an immutable list, so `save()` would throw. A crash mid-write could corrupt `reports.json`. | Always returns a mutable list. Writes go to a temp file, then an atomic move. |
| Accessibility | No focus styles, no labels on name inputs, no landmarks or skip link, and tables lacked sort semantics. | Visible focus, labelled controls, ARIA tabs/radios/menu, `aria-sort`, `<dialog>`, reduced-motion and forced-colours support. axe-core reports 0 violations on every view in both themes. |
| Responsiveness | One breakpoint; on phones the nav was hidden with no replacement. | Breakpoints at 960 / 720 / 420 px, a bottom tab bar and a sticky Analyze button on phones. |

### Design system
- **Ink and paper:** a quiet navy interface (`--ink #16233b` on `--paper #f3f5f8`). Documents are set in a serif (Source Serif 4) so *your text* reads differently from *the interface* (Schibsted Grotesk).
- **Highlighter yellow is reserved for overlap.** If something is yellow, it is shared text. This is the product's single signature element.
- **Document identity:** A–E keep one colour everywhere (badge, bars, charts). The colours are validated for colour-blind separation, and the letter always accompanies the colour.
- Light and dark themes are both designed (not inverted), with the system setting as the default.

### Backend changes (additive; existing endpoints behave the same)
- `PairSimilarity` model; `ComparisonReport.contentSimilarity` and `.pairwiseSimilarities`.
- `StopWords` utility (fixed list, documented as a heuristic).
- `GET /api/reports/{id}`, `DELETE /api/reports/{id}`, `GET /api/stopwords`.
- JUnit 5 tests for the service (TC01–TC07 and more) and the storage.

### How this was tested
- Java: all sources compiled with `--release 8`. 18 JUnit tests pass. Legacy report fields are identical to the original service on 300 random inputs.
- Frontend: 11 Node unit tests for the pure modules. 52 scripted browser checks in headless Chrome cover validation, file import, undo, samples, draft restore, analysis, matrix, overlap viewer, frequency explorer, exports, clipboard, shortcuts, theme, legacy reports, not-found and server-down states, search/filter/sort and delete. Screenshots were reviewed at 1360, 820 and 390 px in both themes.
- Not run here: `mvn spring-boot:run` with real Spring and Thymeleaf, because the build sandbox couldn't reach Maven Central. Run `mvn test` and `mvn spring-boot:run` once on your machine.

### Ideas for a next phase
These would make TextLens stand out. Each one is a design question worth justifying in a project report, not just a feature to add.
1. **Exclude template text.** Let a teacher paste the assignment prompt or a reference list so shared boilerplate is ignored. This is the most common source of false positives in real classroom use.
2. **Stemming and TF-IDF weighting.** Make "absorbs" match "absorbed", and let rare shared words count more than common ones. Compare the results against the current cosine score on the same inputs.
3. **Fingerprinting for long documents.** Winnowing (Schleimer, Wilkerson and Aiken, SIGMOD 2003) selects k-gram hashes so large texts can be compared quickly. It is the idea behind MOSS.
4. **Class mode.** Upload a folder of submissions, compute the full pair matrix, and cluster near-duplicates, rather than a five-document limit.
5. **Review workflow.** Add a status per report (unreviewed, cleared, follow up) with notes, so the tool supports a decision process instead of producing a number.
6. **Evaluate the thresholds.** The bands are conventions. Measure precision and recall on a labelled corpus (for example, the PAN text-reuse corpora) before treating any cut-off as meaningful.
