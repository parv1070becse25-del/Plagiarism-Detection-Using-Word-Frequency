# Phase 1 Project Report

## Project title
**Plagiarism Detection Using Word Frequency**

## Abstract
This project is an educational text-analysis utility that accepts two or more text documents and compares their normalized word frequencies. It identifies words common to all submitted documents, shows frequency differences between the first two documents, detects shared consecutive two-word phrases, and calculates a similarity percentage using cosine similarity. It presents the analysis through a browser-based interface and stores reports in a local JSON file. The result is an indicator of lexical similarity, not a definitive plagiarism verdict.

## Problem statement
Manually comparing multiple documents to identify repeated vocabulary and word usage is time-consuming. The proposed system automates basic text normalization, tokenization, frequency counting and comparison to provide a transparent summary.

## Objectives
1. Accept two or more text documents.
2. Normalize and tokenize document content.
3. Generate word-frequency tables.
4. Identify common words and shared two-word phrases.
5. Calculate a clearly defined similarity score.
6. Display and locally save comparison reports.

## Modules
- **Document input module:** accepts document names and text from the website.
- **Normalization module:** converts text to lowercase and replaces punctuation with spaces.
- **Tokenization module:** splits normalized content into word tokens.
- **Frequency module:** counts each token using a HashMap and sorts the results.
- **Common-word module:** intersects the documents' vocabulary sets using HashSet.
- **Phrase module:** detects consecutive two-word phrases shared by all documents.
- **Similarity module:** calculates pairwise cosine similarity and averages the scores.
- **Report and storage module:** displays analysis and saves report JSON to disk.

## Technology stack
| Layer | Technology |
|---|---|
| Language | Java 8 |
| Backend | Spring Boot 2.7.18, Spring MVC |
| Frontend | HTML5, CSS3, JavaScript |
| View | Thymeleaf |
| Build | Maven |
| Storage | JSON file using Jackson |
| Database | Not used |

## OOP and DSA concepts
- Encapsulation through model classes and private fields.
- Separation of responsibilities through controller, service, model and storage layers.
- HashMap for word-to-frequency mapping.
- HashSet for vocabulary intersection and unique terms.
- ArrayList for tokens and report collections.
- TreeSet for unique sorted shared phrases.
- Collections.sort and Comparator for frequency sorting.
- String processing, regular expressions and tokenization.

## System workflow
1. User enters two to five documents in the frontend.
2. JavaScript sends the document list as JSON to `POST /api/compare`.
3. Spring MVC controller receives the request and calls the comparison service.
4. The service normalizes each document and creates tokens.
5. Frequency maps and sorted frequency lists are generated.
6. Common vocabulary and shared bigrams are calculated.
7. Pairwise cosine similarities are calculated and averaged.
8. The report is returned to the browser and persisted to `data/reports.json`.
9. The saved report list is retrieved through `GET /api/reports`.

## Formula
For frequency vectors A and B:

`Cosine Similarity = (Σ Ai × Bi) / (√Σ Ai² × √Σ Bi²)`

`Similarity (%) = Cosine Similarity × 100`

For n documents, calculate cosine similarity for each unique pair and take the arithmetic mean. The score ranges from 0% to 100% for non-negative frequency vectors.

## Functional test cases
| Test | Input / action | Expected result |
|---|---|---|
| TC01 | Submit fewer than two documents | Validation error |
| TC02 | Submit an empty document | Validation error |
| TC03 | Submit two identical documents | Similarity is 100% |
| TC04 | Submit documents with no shared vocabulary | Similarity is 0% |
| TC05 | Submit documents with common vocabulary | Common words are listed |
| TC06 | Repeat a word several times | Frequency count reflects repetitions |
| TC07 | Include uppercase and punctuation | Normalized words are compared consistently |
| TC08 | Refresh saved reports | Previously saved report summaries appear |
| TC09 | Add a sixth document | Website prevents adding beyond five |

## Scope and limitations
The Phase 1 version compares pasted text and does not upload DOCX/PDF files. Shared phrases are consecutive bigrams found in every document. It does not use semantic embeddings, internet sources, machine learning, or an external plagiarism database. The similarity score must not be interpreted as proof of plagiarism.

## Future enhancements
- Upload TXT, DOCX and PDF files.
- Add configurable phrase length and stop-word filtering.
- Export reports to PDF.
- Add charts and document-pair drill-down.
- Add user accounts and database-backed storage if permitted in a later phase.
