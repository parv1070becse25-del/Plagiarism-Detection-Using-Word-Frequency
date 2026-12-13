/**
 * Pure report helpers: bands, pair tables, insights, search and export.
 * No DOM access, so they can be unit-tested in Node.
 */
import { cosine, withoutWords } from './text.js';

/**
 * Display bands for the all-words score. These are presentation conventions for this
 * project, not validated plagiarism thresholds. Raw cosine similarity is inflated by
 * function words, so the cut-offs sit higher than they would for content words.
 */
export const BANDS = [
  { id: 'high', label: 'High lexical overlap', short: 'High', min: 75, icon: 'alert' },
  { id: 'moderate', label: 'Moderate lexical overlap', short: 'Moderate', min: 50, icon: 'info' },
  { id: 'low', label: 'Low lexical overlap', short: 'Low', min: 0, icon: 'check' },
];

export function bandFor(score) {
  return BANDS.find((band) => score >= band.min) || BANDS[BANDS.length - 1];
}

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
export const docLetter = (index) => LETTERS[index] || String(index + 1);

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Word → count map with no prototype. Real words such as "constructor" or "valueOf" would
 * otherwise resolve to Object.prototype members and corrupt lookups like map[word] || 0.
 */
function frequenciesOf(doc) {
  const map = Object.create(null);
  if (doc.frequencies) {
    for (const word of Object.keys(doc.frequencies)) map[word] = Number(doc.frequencies[word]) || 0;
  } else {
    for (const item of doc.sortedFrequencies || []) map[item.word] = item.frequency;
  }
  return map;
}

/**
 * Returns a copy of a report with every optional field filled in.
 * Reports saved before pairwise scores existed get them computed here from the stored word
 * counts (same cosine formula as the server); `legacy` marks that this happened.
 */
export function normalizeReport(report, stopWords = new Set()) {
  const documents = (report.documents || []).map((doc, index) => ({
    ...doc,
    index,
    name: doc.name || `Document ${index + 1}`,
    frequencies: frequenciesOf(doc),
    sortedFrequencies: doc.sortedFrequencies || [],
  }));
  const normalized = {
    ...report,
    documents,
    commonWords: report.commonWords || [],
    sharedPhrases: report.sharedPhrases || [],
    overallSimilarity: Number(report.overallSimilarity) || 0,
    legacy: false,
  };

  if (Array.isArray(report.pairwiseSimilarities) && report.pairwiseSimilarities.length) {
    normalized.pairwiseSimilarities = report.pairwiseSimilarities;
    normalized.contentSimilarity = report.contentSimilarity === null || report.contentSimilarity === undefined ? null : Number(report.contentSimilarity);
    return normalized;
  }

  const canFilter = stopWords.size > 0;
  const pairs = [];
  let contentTotal = 0;
  for (let i = 0; i < documents.length; i++) {
    for (let j = i + 1; j < documents.length; j++) {
      const a = documents[i].frequencies, b = documents[j].frequencies;
      const content = canFilter ? cosine(withoutWords(a, stopWords), withoutWords(b, stopWords)) : null;
      if (content !== null) contentTotal += content;
      pairs.push({
        firstIndex: i, secondIndex: j,
        firstName: documents[i].name, secondName: documents[j].name,
        similarity: round2(cosine(a, b) * 100),
        contentSimilarity: content === null ? null : round2(content * 100),
        sharedWordCount: Object.keys(a).filter((w) => w in b).length,
        phraseSimilarity: null, // needs word order, which older reports did not store
      });
    }
  }
  normalized.pairwiseSimilarities = pairs;
  normalized.contentSimilarity = canFilter && pairs.length ? round2((contentTotal / pairs.length) * 100) : null;
  normalized.legacy = true;
  return normalized;
}

export function findPair(report, i, j) {
  const [a, b] = i < j ? [i, j] : [j, i];
  return report.pairwiseSimilarities.find((p) => p.firstIndex === a && p.secondIndex === b) || null;
}

export function closestPair(report) {
  return report.pairwiseSimilarities.reduce((best, p) => (!best || p.similarity > best.similarity ? p : best), null);
}

/** Average similarity of each document to every other document. */
export function averageByDocument(report) {
  const n = report.documents.length;
  const sums = new Array(n).fill(0);
  for (const p of report.pairwiseSimilarities) {
    sums[p.firstIndex] += p.similarity;
    sums[p.secondIndex] += p.similarity;
  }
  return sums.map((sum) => (n > 1 ? round2(sum / (n - 1)) : 0));
}

/** Word-count rows for any two documents: union of their vocabularies. */
export function pairRows(left, right) {
  const words = new Set([...Object.keys(left.frequencies), ...Object.keys(right.frequencies)]);
  const rows = [];
  for (const word of words) {
    const l = left.frequencies[word] || 0;
    const r = right.frequencies[word] || 0;
    rows.push({ word, left: l, right: r, difference: Math.abs(l - r) });
  }
  return rows;
}

export function sortRows(rows, key = 'difference', direction = 'desc') {
  const sign = direction === 'asc' ? 1 : -1;
  return rows.slice().sort((a, b) => {
    if (key === 'word') return sign * a.word.localeCompare(b.word);
    const diff = a[key] - b[key];
    if (diff !== 0) return sign * diff;
    return a.word.localeCompare(b.word);
  });
}

export function filterRows(rows, { query = '', scope = 'all', stopWords = null } = {}) {
  const q = query.trim().toLowerCase();
  return rows.filter((row) => {
    if (q && !row.word.includes(q)) return false;
    if (stopWords && stopWords.has(row.word)) return false;
    if (scope === 'both') return row.left > 0 && row.right > 0;
    if (scope === 'left') return row.left > 0 && row.right === 0;
    if (scope === 'right') return row.right > 0 && row.left === 0;
    return true;
  });
}

export function topWords(doc, limit = 10, stopWords = null) {
  const list = doc.sortedFrequencies.length
    ? doc.sortedFrequencies
    : Object.entries(doc.frequencies).map(([word, frequency]) => ({ word, frequency })).sort((a, b) => b.frequency - a.frequency || a.word.localeCompare(b.word));
  return list.filter((item) => !stopWords || !stopWords.has(item.word)).slice(0, limit);
}

const fmt = (n) => `${Number(n).toFixed(1)}%`;
const label = (report, index) => `“${report.documents[index].name}” (${docLetter(index)})`;

/**
 * Plain-language observations about a report, strongest first.
 * Each item: { tone: 'strong' | 'notice' | 'info', icon, title, detail, action? }.
 */
export function buildInsights(report, { hasSources = false, stopWords = new Set() } = {}) {
  const items = [];
  const docs = report.documents;
  const raw = report.overallSimilarity;
  const content = report.contentSimilarity;

  if (raw >= 99.99) {
    items.push({ tone: 'strong', icon: 'alert', title: 'Word frequencies match exactly',
      detail: 'Every document uses the same words in the same proportions. Word order is not compared, so read the texts side by side before concluding anything.',
      action: hasSources ? { label: 'Open overlap viewer', type: 'overlap' } : null });
  }

  if (content !== null && content !== undefined) {
    if (raw - content >= 15) {
      items.push({ tone: 'notice', icon: 'info', title: 'Common function words lift the headline score',
        detail: `All words: ${fmt(raw)}. Content words only: ${fmt(content)}. Much of the shared vocabulary is words like “the” and “of”, so the texts share less subject matter than the headline suggests.` });
    } else if (content >= 50 && raw < 99.99) {
      items.push({ tone: 'strong', icon: 'alert', title: 'The overlap is in topic words, not just grammar',
        detail: `The score barely moves when stop words are removed (${fmt(raw)} to ${fmt(content)}), so the documents share specific vocabulary.` });
    }
  }

  if (docs.length >= 3) {
    const best = closestPair(report);
    if (best) {
      const contentPart = best.contentSimilarity === null || best.contentSimilarity === undefined ? '' : ` and ${fmt(best.contentSimilarity)} on content words`;
      items.push({ tone: best.similarity >= 75 ? 'strong' : 'info', icon: 'pair',
        title: `Closest pair: ${docLetter(best.firstIndex)} and ${docLetter(best.secondIndex)}`,
        detail: `${label(report, best.firstIndex)} and ${label(report, best.secondIndex)} score ${fmt(best.similarity)} on all words${contentPart}.`,
        action: { label: hasSources ? 'View shared passages' : 'Compare word counts', type: hasSources ? 'overlap' : 'frequency', pair: [best.firstIndex, best.secondIndex] } });
    }
    const averages = averageByDocument(report);
    let low = 0;
    averages.forEach((avg, i) => { if (avg < averages[low]) low = i; });
    if (raw - averages[low] >= 10) {
      items.push({ tone: 'info', icon: 'scale', title: `${docLetter(low)} stands apart`,
        detail: `${label(report, low)} averages ${fmt(averages[low])} against the others, below the report average of ${fmt(raw)}.` });
    }
  } else if (hasSources && raw < 99.99) {
    items.push({ tone: 'info', icon: 'compare', title: 'See where the texts overlap',
      detail: 'The overlap viewer highlights every run of shared words in both documents.',
      action: { label: 'Open overlap viewer', type: 'overlap', pair: [0, 1] } });
  }

  const phrases = report.sharedPhrases;
  if (phrases.length) {
    const meaningful = phrases.filter((p) => p.split(' ').some((w) => !stopWords.has(w)));
    const examples = (meaningful.length ? meaningful : phrases).slice(0, 3).map((p) => `“${p}”`);
    const list = examples.length > 1 ? `${examples.slice(0, -1).join(', ')} and ${examples[examples.length - 1]}` : examples[0];
    items.push({ tone: phrases.length >= 10 ? 'notice' : 'info', icon: 'compare',
      title: `${phrases.length} two-word ${phrases.length === 1 ? 'phrase appears' : 'phrases appear'} in every document`,
      detail: `Including ${list}.` });
  } else if (report.commonWords.length >= 10) {
    items.push({ tone: 'info', icon: 'info', title: 'No two-word phrase appears in every document',
      detail: 'The documents share single words but not word sequences, which often happens when texts cover the same topic in different words.' });
  }

  const short = docs.filter((d) => d.totalWords < 50);
  if (short.length) {
    const d = short[0];
    items.push({ tone: 'notice', icon: 'alert', title: `${docLetter(d.index)} is short (${d.totalWords} words)`,
      detail: 'Scores on very short texts swing widely with a single word. Treat them with caution.' });
  }

  if (docs.length >= 2) {
    const sorted = docs.slice().sort((a, b) => a.totalWords - b.totalWords);
    const min = sorted[0], max = sorted[sorted.length - 1];
    if (min.totalWords > 0 && max.totalWords / min.totalWords >= 3) {
      items.push({ tone: 'info', icon: 'scale', title: 'Document lengths differ a lot',
        detail: `From ${min.totalWords.toLocaleString()} words (${docLetter(min.index)}) to ${max.totalWords.toLocaleString()} (${docLetter(max.index)}). A short text copied into a long one can still score low, so check the overlap viewer.` });
    }
  }

  const order = { strong: 0, notice: 1, info: 2 };
  return items.sort((a, b) => order[a.tone] - order[b.tone]).slice(0, 5);
}

function csvCell(value) {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Term–document matrix: one row per word, one column per document, sorted by total count. */
export function termMatrixCsv(report) {
  const docs = report.documents;
  const totals = new Map();
  for (const doc of docs) for (const [word, count] of Object.entries(doc.frequencies)) totals.set(word, (totals.get(word) || 0) + count);
  const words = Array.from(totals.keys()).sort((a, b) => totals.get(b) - totals.get(a) || a.localeCompare(b));
  const header = ['word', ...docs.map((d, i) => `${docLetter(i)}: ${d.name}`), 'total'];
  const lines = [header.map(csvCell).join(',')];
  for (const word of words) lines.push([word, ...docs.map((d) => d.frequencies[word] || 0), totals.get(word)].map(csvCell).join(','));
  return lines.join('\r\n');
}

export function summaryText(report) {
  const lines = [
    `TextLens report ${report.reportId} (${report.createdAt})`,
    `Documents: ${report.documents.map((d, i) => `${docLetter(i)}. ${d.name} (${d.totalWords} words)`).join('; ')}`,
    `Average similarity, all words: ${fmt(report.overallSimilarity)} (${bandFor(report.overallSimilarity).label.toLowerCase()})`,
  ];
  if (report.contentSimilarity !== null && report.contentSimilarity !== undefined) lines.push(`Average similarity, content words: ${fmt(report.contentSimilarity)}`);
  if (report.documents.length > 2) {
    for (const p of report.pairwiseSimilarities) lines.push(`  ${docLetter(p.firstIndex)}–${docLetter(p.secondIndex)}: ${fmt(p.similarity)}`);
  }
  lines.push(`Words in every document: ${report.commonWords.length}. Two-word phrases in every document: ${report.sharedPhrases.length}.`);
  lines.push('Similarity measures shared vocabulary, not copying.');
  return lines.join('\n');
}

/* ---------- History ---------- */

export function parseCreatedAt(value) {
  if (!value) return 0;
  const time = new Date(String(value).replace(' ', 'T')).getTime();
  return Number.isNaN(time) ? 0 : time;
}

export function historyStats(reports, now = Date.now()) {
  if (!reports.length) return { count: 0, average: 0, highest: null, lastWeek: 0 };
  const total = reports.reduce((sum, r) => sum + (Number(r.overallSimilarity) || 0), 0);
  const highest = reports.reduce((best, r) => (!best || r.overallSimilarity > best.overallSimilarity ? r : best), null);
  const weekAgo = now - 7 * 24 * 3600 * 1000;
  return {
    count: reports.length,
    average: round2(total / reports.length),
    highest,
    lastWeek: reports.filter((r) => parseCreatedAt(r.createdAt) >= weekAgo).length,
  };
}

export function filterReports(reports, { query = '', band = 'all', sort = 'newest' } = {}) {
  const q = query.trim().toLowerCase();
  const list = reports.filter((r) => {
    if (band !== 'all' && bandFor(Number(r.overallSimilarity) || 0).id !== band) return false;
    if (!q) return true;
    if (String(r.reportId || '').toLowerCase().includes(q)) return true;
    if ((r.documents || []).some((d) => String(d.name || '').toLowerCase().includes(q))) return true;
    return (r.commonWords || []).some((w) => w === q);
  });
  const by = {
    newest: (a, b) => parseCreatedAt(b.createdAt) - parseCreatedAt(a.createdAt),
    oldest: (a, b) => parseCreatedAt(a.createdAt) - parseCreatedAt(b.createdAt),
    highest: (a, b) => b.overallSimilarity - a.overallSimilarity,
    lowest: (a, b) => a.overallSimilarity - b.overallSimilarity,
    docs: (a, b) => (b.documents || []).length - (a.documents || []).length || parseCreatedAt(b.createdAt) - parseCreatedAt(a.createdAt),
  }[sort] || (() => 0);
  return list.slice().sort(by);
}

/* ---------- Evaluation: accuracy metrics for labelled pairs ---------- */

/** The three similarity measures, in display order. Keys match the API fields. */
export const MEASURES = [
  { key: 'similarity', label: 'All words' },
  { key: 'contentSimilarity', label: 'Content words' },
  { key: 'phraseSimilarity', label: 'Word sequences' },
];

/** Counts outcomes when pairs scoring at least `threshold` are flagged as copied (label 1). */
export function confusion(rows, key, threshold) {
  const c = { tp: 0, fp: 0, tn: 0, fn: 0 };
  for (const row of rows) {
    const flagged = row[key] >= threshold;
    if (row.label === 1) flagged ? c.tp++ : c.fn++;
    else flagged ? c.fp++ : c.tn++;
  }
  return c;
}

/** Accuracy, precision, recall, F1 and false-positive rate (0–1). Null where the formula divides by zero. */
export function metricsFrom(c) {
  const ratio = (a, b) => (b === 0 ? null : a / b);
  const precision = ratio(c.tp, c.tp + c.fp);
  const recall = ratio(c.tp, c.tp + c.fn);
  return {
    ...c,
    accuracy: ratio(c.tp + c.tn, c.tp + c.tn + c.fp + c.fn),
    precision,
    recall,
    f1: precision === null || recall === null || precision + recall === 0 ? (c.tp === 0 && (c.fp > 0 || c.fn > 0) ? 0 : null) : (2 * precision * recall) / (precision + recall),
    falsePositiveRate: ratio(c.fp, c.fp + c.tn),
  };
}

/**
 * ROC curve: one point (false-positive rate, true-positive rate) per distinct score used as the
 * threshold, from the strictest (nothing flagged) to the loosest (everything flagged).
 */
export function rocCurve(rows, key) {
  const positives = rows.filter((r) => r.label === 1).length;
  const negatives = rows.length - positives;
  if (!positives || !negatives) return [];
  const thresholds = Array.from(new Set(rows.map((r) => r[key]))).sort((a, b) => b - a);
  const points = [{ fpr: 0, tpr: 0, threshold: Infinity }];
  for (const t of thresholds) {
    const c = confusion(rows, key, t);
    points.push({ fpr: c.fp / negatives, tpr: c.tp / positives, threshold: t });
  }
  return points;
}

/** Area under the ROC curve (trapezoid rule). 1 = perfect separation, 0.5 = no better than chance. */
export function auc(points) {
  let area = 0;
  for (let i = 1; i < points.length; i++) {
    area += (points[i].fpr - points[i - 1].fpr) * (points[i].tpr + points[i - 1].tpr) / 2;
  }
  return points.length ? area : null;
}

/** The threshold with the highest F1 (the strictest one if several tie). */
export function bestThreshold(rows, key) {
  let best = null;
  const thresholds = Array.from(new Set(rows.map((r) => r[key]))).sort((a, b) => b - a);
  for (const t of thresholds) {
    const m = metricsFrom(confusion(rows, key, t));
    if (m.f1 !== null && (!best || m.f1 > best.f1 + 1e-12)) best = { threshold: t, ...m };
  }
  return best;
}

/**
 * Minimal CSV reader (RFC 4180: quoted fields, doubled quotes, commas and line breaks inside quotes).
 * Returns an array of rows, each an array of strings.
 */
export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  const source = String(text).replace(/^﻿/, '');
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

const LABEL_WORDS = { 1: ['1', 'yes', 'true', 'copied', 'copy', 'plagiarised', 'plagiarized', 'plagiarism'], 0: ['0', 'no', 'false', 'original', 'not copied', 'independent', 'clean'] };

/**
 * Turns CSV text into labelled pairs. Uses columns named first/second/label (or text_a/text_b/label)
 * when there is a header row, otherwise the first three columns. Throws an Error naming the bad row.
 */
export function pairsFromCsv(text) {
  const rows = parseCsv(text);
  if (!rows.length) throw new Error('The CSV file is empty.');
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const find = (names) => header.findIndex((h) => names.includes(h));
  let cols = [find(['first', 'text_a', 'texta', 'source', 'original_text']), find(['second', 'text_b', 'textb', 'suspicious', 'candidate']), find(['label', 'copied', 'plagiarised', 'plagiarized', 'class'])];
  let body = rows.slice(1);
  if (cols.includes(-1)) { cols = [0, 1, 2]; body = rows; }
  const pairs = body.map((r, i) => {
    const raw = String(r[cols[2]] || '').trim().toLowerCase();
    const label = LABEL_WORDS[1].includes(raw) ? 1 : LABEL_WORDS[0].includes(raw) ? 0 : null;
    const line = i + (body === rows ? 1 : 2);
    if (label === null) throw new Error(`Row ${line}: the label must be 1 (copied) or 0 (not copied), not “${r[cols[2]] || ''}”.`);
    if (!String(r[cols[0]] || '').trim() || !String(r[cols[1]] || '').trim()) throw new Error(`Row ${line}: both texts are needed.`);
    return { first: r[cols[0]], second: r[cols[1]], label };
  });
  if (!pairs.length) throw new Error('The CSV file has a header but no pairs.');
  return pairs;
}

export const CSV_TEMPLATE = [
  'first,second,label',
  '"The cat sat on the mat.","The cat sat on the mat today.",1',
  '"Glaciers store fresh water.","Bees dance to share directions.",0',
].join('\r\n');
