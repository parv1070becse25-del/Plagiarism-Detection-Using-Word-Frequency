# TextLens: Plagiarism Detection Using Word Frequency

An educational text comparison web application built with Java 8, Spring Boot 2.7.18, Spring MVC, Thymeleaf, HTML, CSS and JavaScript. It compares two to ten documents by word frequency, shows where they overlap, measures its own accuracy on labelled pairs, and keeps a searchable history of reports.

## Requirements
- JDK 8 (or a newer JDK for running; source and Maven target are Java 8 compatible)
- Maven 3.6+
- A modern browser (Chrome, Edge, Firefox or Safari from 2023 onwards). The frontend uses ES modules and has no build step.

## Run the project
1. Extract the ZIP file.
2. Open the project folder in IntelliJ IDEA / Eclipse / VS Code.
3. Confirm Maven is using a JDK 8 installation.
4. Run `mvn spring-boot:run` in the project folder, or run `PlagiarismApplication.java` from the IDE.
5. Open `http://localhost:8080` in your browser.

The first Maven run needs internet access to download dependencies. Fonts load from Google Fonts. Offline, the page falls back to system fonts.

## Presenting on a projector
- Click **Aa** in the top bar and choose **Projector** (150%), or press `+` / `-` (and `0` for normal). Everything scales together: text, buttons, charts. The size is remembered in that browser.
- Use the browser's own zoom (`Ctrl`/`Cmd` + `+`) as well if you need even more.

## Changing the website's text
- **In the code:** all page text is in `src/main/resources/templates/index.html` (messages that appear while you use the app are in the files under `static/js`). While the app runs from the project folder, a saved edit shows on the next browser refresh with no restart: `LiveEditConfig.java` and `spring.web.resources.static-locations` read templates, CSS and JS straight from `src/main/resources`.
- **On the page, without code:** click **Aa → Edit page text**, then click any heading or paragraph with a dashed outline and type. Edits are saved in that browser only; **Undo all text edits** restores the original. If you later change the same text in `index.html`, your code change wins.

### If the page looks unstyled
- **Opened `index.html` as a file?** It's a server template. Start the app and open `http://localhost:8080` instead.
- **Big black icons at `localhost:8080`?** The browser is reusing cached files from an older version. Press `Ctrl` + `Shift` + `R` (`Cmd` + `Shift` + `R` on a Mac). Asset links carry a version (`?v=2.2`), and `spring.web.resources.cache.cachecontrol.no-cache=true` makes browsers re-check files, so this should not recur. Bump the version in `index.html` when you change CSS or JS.

## Tests
- Java (JUnit 5, through `spring-boot-starter-test`): `mvn test`
  - `ComparisonServiceTest` covers test cases TC01–TC07 from `PHASE1_REPORT.md`, plus pairwise and content-word similarity.
  - `JsonReportStorageTest` covers save, find, delete and loading reports saved by the earlier version.
  - `TextExtractionServiceTest` reads generated PDF and Word files and checks the error messages.
- Frontend logic (Node 18 or newer, no packages needed): `node --test "src/test/js/*.test.mjs"`

## Features

### Comparison (original Phase 1 behaviour, unchanged)
- Compare 2–10 documents in one request (Phase 1 allowed 5).
- Lowercase normalization and punctuation removal; tokenization; word frequencies with `HashMap`.
- Common words across all documents (`HashSet`), shared two-word phrases (bigrams) present in every document.
- Pairwise cosine similarity averaged across every document pair.
- Reports saved in `data/reports.json` (no SQL database or JDBC).

### Added in this version
| Feature | What it does |
|---|---|
| **Overlap viewer** | Shows two documents side by side with every shared run of N or more words highlighted. Click a highlight to jump to the matching passage in the other text. A slider sets the minimum match length (2–12 words). It also lists the longest word-for-word matches and the share of each text that overlaps. |
| **Content-word similarity** | Repeats the cosine calculation with common stop words removed. Raw similarity is inflated by words like "the" and "of"; both scores are shown on one scale. |
| **Pair matrix** | Shows a score for every document pair (the backend now returns `pairwiseSimilarities`) as a colour-scaled matrix. Click any cell to open that pair. Up to 45 pairs with 10 documents. |
| **Closest pair** | The report and the saved-reports list show the highest pair score, because an average over many documents can hide one copied pair. |
| **Word-sequence similarity** | A third measure: Jaccard similarity of 3-word sequences. Unlike word counts, it notices word order. |
| **Evaluate page** | Measures accuracy on labelled pairs (sample set or your CSV): precision, recall, F1, accuracy, confusion matrix, ROC curves and area under the curve for all three measures, with a live threshold slider and the best F1 threshold. |
| **PDF and Word upload** | `.pdf` (Apache PDFBox) and `.docx` files are read on the server; `.txt`, `.md`, `.csv` and `.html` are read in the browser. |
| **Projector support** | A Display panel with text size from 87.5% to 200% and a one-click Projector preset, plus in-page text editing. |
| **Insights panel** | Generates plain-language observations: closest pair, outlier document, stop-word inflation, shared phrases, very short or unequal-length texts. |
| **Word-frequency explorer** | Compares any two documents (not just the first two), with search, sorting, an "in both / only left / only right" filter, a stop-word toggle and back-to-back bars. |
| **Document statistics** | Shows totals, unique words, lexical variety and top-10 word charts for each document. |
| **Reports dashboard** | Shows summary tiles, a similarity trend chart, search (name, ID or shared word), band filter, sorting, and options to open or delete a report. Each report has its own URL (`#/report/<id>`). |
| **Import files** | Drag and drop or pick files onto the workspace or onto one card. Unsupported formats (.doc, .odt) get a clear message. |
| **Draft autosave and samples** | Restores work in progress after a refresh. Three sample documents show high, moderate and low overlap. |
| **Export** | Report JSON, a CSV word-count matrix for all documents, print or save as PDF (print stylesheet), and a summary copied to the clipboard. |
| **Interface** | Light and dark themes (following the system setting by default), responsive layout with a bottom tab bar on phones, keyboard shortcuts (press `?`), toasts with undo, skeleton loaders, empty and error states, and accessible tabs and dialogs. |

### Keyboard shortcuts
| Keys | Action |
|---|---|
| `Ctrl` / `⌘` + `Enter` | Analyze documents |
| `N` | Add a document |
| `C` / `R` / `E` | Go to Compare / Reports / Evaluate |
| `+` / `-` / `0` | Bigger / smaller / normal text |
| `/` | Search reports |
| `1`–`4` | Switch report tab |
| `D` | Toggle light / dark theme |
| `?` | Show shortcuts |

## Similarity formula
For two documents represented as word-frequency vectors A and B:

`cosine(A,B) = sum(Ai * Bi) / (sqrt(sum(Ai^2)) * sqrt(sum(Bi^2)))`

`similarity percentage = cosine(A,B) * 100`

For more than two documents, the overall score is the arithmetic mean of all unique pairwise cosine similarity scores. Values are rounded to two decimal places. Content-word similarity applies the same formula after removing the stop words in `StopWords.java`.

Word-sequence similarity = |shared 3-word sequences| ÷ |all distinct 3-word sequences| × 100 (Jaccard).

Display bands (High ≥ 75%, Moderate ≥ 50%, Low < 50%) are presentation conventions for this project, not validated plagiarism thresholds. They are defined in `static/js/lib/analysis.js`. Use the Evaluate page with your own labelled pairs to choose thresholds from data.

## API
| Method | Path | Description |
|---|---|---|
| `POST` | `/api/compare` | JSON array of `{ "name": "Document A", "content": "..." }`. At least two documents. Returns the report (unchanged fields, plus `contentSimilarity` and `pairwiseSimilarities`). |
| `GET` | `/api/reports` | All saved reports, newest first. |
| `GET` | `/api/reports/{id}` | One saved report, or 404. *(new)* |
| `DELETE` | `/api/reports/{id}` | Deletes a saved report: 204, or 404 if missing. *(new)* |
| `GET` | `/api/stopwords` | The stop-word list used for content-word similarity. *(new)* |
| `POST` | `/api/evaluate` | JSON array of `{ "first": "...", "second": "...", "label": 1 }`. Returns all three scores per pair. Nothing is saved. *(new)* |
| `POST` | `/api/extract` | Multipart upload (`file`, up to 10 MB) of a `.pdf` or `.docx`. Returns `{ "name", "content" }`. Nothing is saved. *(new)* |

Reports saved by the earlier version still load. The new fields are `null` for them, and the frontend recalculates pair scores from the stored word counts (word-sequence scores need the original text, so they show as —).

## Architecture
Browser (HTML/CSS/ES modules) → Spring MVC controller → ComparisonService → model classes → JsonReportStorage → `data/reports.json`.

```
src/main/resources/
  templates/index.html        single page: app bar, four views, dialogs, <template> for document cards
  static/css/style.css        design tokens (light/dark), components, views, responsive rules
  static/css/print.css        print / save-as-PDF layout for reports
  static/js/app.js            entry point: hash router, keyboard shortcuts, view wiring
  static/js/state.js          shared state + tiny publish/subscribe
  static/js/lib/              no-DOM logic: api, text (tokenizer, passage matching), analysis, storage, DOM helpers
  static/js/ui/               charts (SVG, no libraries), tabs/menus, toasts/dialogs/tooltip, theme
  static/js/views/            workspace (Compare), report, history (Reports)
```

No frontend dependencies or build tools are used. Charts are hand-drawn SVG.

## Scope and limitations
- Scanned PDFs (images of text) have no text to read; old `.doc` files must be saved as `.docx` or PDF first.
- With ten documents, colours alone can't tell documents apart; every document always shows its letter (A–J).
- Shared phrases in the report are two-word phrases present in every document. The overlap viewer finds longer shared runs between any two documents in your browser.
- The overlap viewer needs the original text. Reports store word counts only, so this browser keeps the text of your 10 most recent comparisons. You can clear it from the Method or Reports page.
- Only English letters a–z and digits are counted. Text in other scripts has no searchable words.
- Similarity is lexical and frequency-based. It is not semantic analysis and cannot determine whether plagiarism occurred.
- JSON file storage is intended for a local academic demonstration, not concurrent production workloads.
