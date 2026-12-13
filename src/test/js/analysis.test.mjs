// Unit tests for the pure frontend modules. Run with:  node --test src/test/js
import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenize, tokenizeWithOffsets, cosine, frequencies, findSharedPassages, segment } from '../../main/resources/static/js/lib/text.js';
import { normalizeReport, bandFor, pairRows, sortRows, filterRows, buildInsights, termMatrixCsv, filterReports, historyStats,
  confusion, metricsFrom, rocCurve, auc, bestThreshold, parseCsv, pairsFromCsv } from '../../main/resources/static/js/lib/analysis.js';

test('tokenize matches the server rules', () => {
  assert.deepEqual(tokenize("Hello, WORLD! It's fine."), ['hello', 'world', 'it', 's', 'fine']);
  assert.deepEqual(tokenize('café — naïve 42x'), ['caf', 'na', 've', '42x']);
  assert.deepEqual(tokenize('नमस्ते दुनिया'), []);
  assert.deepEqual(tokenize(''), []);
});

test('tokenizeWithOffsets points back into the original text', () => {
  const text = 'The Water-Cycle';
  const tokens = tokenizeWithOffsets(text);
  assert.deepEqual(tokens.map((t) => t.word), ['the', 'water', 'cycle']);
  assert.equal(text.slice(tokens[1].start, tokens[1].end), 'Water');
});

test('cosine equals 1 for identical maps and 0 for disjoint maps', () => {
  const a = frequencies(tokenize('a b b c'));
  assert.equal(cosine(a, a).toFixed(6), '1.000000');
  assert.equal(cosine(a, frequencies(tokenize('x y'))), 0);
});

test('prototype-named words do not corrupt counts', () => {
  const report = normalizeReport({ documents: [
    { name: 'A', totalWords: 2, uniqueWords: 2, frequencies: { constructor: 1, valueof: 1 } },
    { name: 'B', totalWords: 1, uniqueWords: 1, frequencies: { tostring: 1 } },
  ], overallSimilarity: 0 });
  const rows = pairRows(report.documents[0], report.documents[1]);
  assert.ok(rows.every((r) => Number.isInteger(r.left) && Number.isInteger(r.right)));
  assert.equal(report.pairwiseSimilarities[0].similarity, 0);
  assert.equal(report.pairwiseSimilarities[0].sharedWordCount, 0);
});

test('shared passages respect the minimum length and link across texts', () => {
  const left = 'Glaciers store about two thirds of the planet fresh water every year.';
  const right = 'Ice holds two thirds of the planet fresh water and more.';
  const result = findSharedPassages(left, right, 4);
  assert.equal(result.left.runs.length, 1);
  assert.equal(result.left.runs[0].text, 'two thirds of the planet fresh water');
  assert.equal(result.left.runs[0].words, 7);
  assert.equal(result.left.runs[0].link, result.right.runs[0].id);
  assert.equal(result.longest, 7);
  assert.equal(findSharedPassages(left, right, 8).left.runs.length, 0);
  const parts = segment(left, result.left.runs);
  assert.equal(parts.map((p) => p.text).join(''), left);
  assert.equal(result.matches[0].text, 'two thirds of the planet fresh water');
});

test('longest match counts only word-for-word sequences, not merged highlights', () => {
  // In the right text the two matches are adjacent and merge into one 8-word highlight,
  // but no 8-word sequence appears in both texts.
  const result = findSharedPassages('a b c d x e f g h', 'a b c d e f g h', 4);
  assert.equal(result.right.runs.length, 1);
  assert.equal(result.right.runs[0].words, 8);
  assert.equal(result.left.runs.length, 2);
  assert.equal(result.longest, 4);
  assert.deepEqual(result.matches.map((m) => [m.words, m.leftRun, m.rightRun]), [[4, 'l0', 'r0'], [4, 'l1', 'r0']]);
});

test('legacy reports get pairwise scores computed from stored counts', () => {
  const legacy = {
    reportId: 'OLD1', overallSimilarity: 50,
    documents: [
      { name: 'A', totalWords: 3, uniqueWords: 3, frequencies: { the: 1, glacier: 1, melts: 1 } },
      { name: 'B', totalWords: 3, uniqueWords: 3, frequencies: { the: 1, glacier: 1, grows: 1 } },
      { name: 'C', totalWords: 2, uniqueWords: 2, frequencies: { the: 1, sea: 1 } },
    ],
  };
  const r = normalizeReport(legacy, new Set(['the']));
  assert.equal(r.legacy, true);
  assert.equal(r.pairwiseSimilarities.length, 3);
  assert.equal(r.pairwiseSimilarities[0].similarity, 66.67);
  assert.equal(r.pairwiseSimilarities[0].contentSimilarity, 50);
  assert.equal(normalizeReport(legacy).contentSimilarity, null);
});

test('bands, sorting and filtering', () => {
  assert.equal(bandFor(80).id, 'high');
  assert.equal(bandFor(50).id, 'moderate');
  assert.equal(bandFor(10).id, 'low');
  const rows = [{ word: 'b', left: 1, right: 3, difference: 2 }, { word: 'a', left: 2, right: 0, difference: 2 }, { word: 'the', left: 5, right: 5, difference: 0 }];
  assert.deepEqual(sortRows(rows).map((r) => r.word), ['a', 'b', 'the']);
  assert.deepEqual(sortRows(rows, 'right', 'desc').map((r) => r.word), ['the', 'b', 'a']);
  assert.deepEqual(filterRows(rows, { scope: 'left' }).map((r) => r.word), ['a']);
  assert.deepEqual(filterRows(rows, { scope: 'both', stopWords: new Set(['the']) }).map((r) => r.word), ['b']);
});

test('insights flag stop-word inflation and the closest pair', () => {
  const report = normalizeReport({
    reportId: 'X', overallSimilarity: 70, contentSimilarity: 20, commonWords: [], sharedPhrases: ['of the', 'sea level'],
    documents: [0, 1, 2].map((i) => ({ name: `D${i}`, totalWords: 100, uniqueWords: 50, frequencies: { the: 5 } })),
    pairwiseSimilarities: [
      { firstIndex: 0, secondIndex: 1, similarity: 90, contentSimilarity: 40, sharedWordCount: 10 },
      { firstIndex: 0, secondIndex: 2, similarity: 60, contentSimilarity: 10, sharedWordCount: 5 },
      { firstIndex: 1, secondIndex: 2, similarity: 60, contentSimilarity: 10, sharedWordCount: 5 },
    ],
  });
  const insights = buildInsights(report, { stopWords: new Set(['of', 'the']) });
  const titles = insights.map((i) => i.title);
  assert.ok(titles.includes('Common function words lift the headline score'));
  assert.ok(titles.includes('Closest pair: A and B'));
  assert.ok(insights.find((i) => i.title.startsWith('2 two-word')).detail.startsWith('Including “sea level”'));
});

test('CSV export escapes names and lists every word', () => {
  const report = normalizeReport({ overallSimilarity: 0, documents: [
    { name: 'Essay, "draft"', totalWords: 2, uniqueWords: 1, frequencies: { sea: 2 } },
    { name: 'B', totalWords: 1, uniqueWords: 1, frequencies: { ice: 1 } },
  ] });
  const lines = termMatrixCsv(report).split('\r\n');
  assert.equal(lines[0], 'word,"A: Essay, ""draft""",B: B,total');
  assert.equal(lines[1], 'sea,2,0,2');
  assert.equal(lines.length, 3);
});

test('history search, filters and stats', () => {
  const reports = [
    { reportId: 'AAA', createdAt: '2026-12-01 10:00:00', overallSimilarity: 80, documents: [{ name: 'Essay one' }], commonWords: ['glacier'] },
    { reportId: 'BBB', createdAt: '2026-12-10 10:00:00', overallSimilarity: 20, documents: [{ name: 'Lab notes' }], commonWords: [] },
  ];
  assert.deepEqual(filterReports(reports, { query: 'essay' }).map((r) => r.reportId), ['AAA']);
  assert.deepEqual(filterReports(reports, { query: 'glacier' }).map((r) => r.reportId), ['AAA']);
  assert.deepEqual(filterReports(reports, { band: 'low' }).map((r) => r.reportId), ['BBB']);
  assert.deepEqual(filterReports(reports, { sort: 'oldest' }).map((r) => r.reportId), ['AAA', 'BBB']);
  const stats = historyStats(reports, new Date('2026-12-12T00:00:00').getTime());
  assert.equal(stats.average, 50);
  assert.equal(stats.highest.reportId, 'AAA');
  assert.equal(stats.lastWeek, 1);
});


test('confusion matrix and metrics at a threshold', () => {
  const rows = [
    { label: 1, s: 90 }, { label: 1, s: 80 }, { label: 1, s: 40 },
    { label: 0, s: 85 }, { label: 0, s: 30 }, { label: 0, s: 20 },
  ];
  const c = confusion(rows, 's', 75);
  assert.deepEqual(c, { tp: 2, fp: 1, tn: 2, fn: 1 });
  const m = metricsFrom(c);
  assert.equal(m.accuracy, 4 / 6);
  assert.equal(m.precision, 2 / 3);
  assert.equal(m.recall, 2 / 3);
  assert.ok(Math.abs(m.f1 - 2 / 3) < 1e-12);
  assert.equal(metricsFrom(confusion(rows, 's', 101)).precision, null); // nothing flagged
});

test('ROC area is 1 for perfect separation, 0.5 for ties, and matches pairwise ranking', () => {
  const perfect = [{ label: 1, s: 90 }, { label: 1, s: 80 }, { label: 0, s: 20 }, { label: 0, s: 10 }];
  assert.equal(auc(rocCurve(perfect, 's')), 1);
  const tied = [{ label: 1, s: 50 }, { label: 0, s: 50 }];
  assert.equal(auc(rocCurve(tied, 's')), 0.5);
  // 3 positives x 3 negatives: positive outranks negative in 7 of 9 pairs -> AUC 7/9
  const rows = [{ label: 1, s: 90 }, { label: 1, s: 80 }, { label: 1, s: 40 }, { label: 0, s: 85 }, { label: 0, s: 30 }, { label: 0, s: 20 }];
  assert.ok(Math.abs(auc(rocCurve(rows, 's')) - 7 / 9) < 1e-12);
  assert.deepEqual(rocCurve([{ label: 1, s: 1 }], 's'), []); // needs both classes
});

test('best threshold maximises F1', () => {
  const rows = [{ label: 1, s: 90 }, { label: 1, s: 80 }, { label: 1, s: 40 }, { label: 0, s: 85 }, { label: 0, s: 30 }, { label: 0, s: 20 }];
  const best = bestThreshold(rows, 's');
  assert.equal(best.threshold, 40);
  assert.ok(Math.abs(best.f1 - 0.8571428571) < 1e-9);
});

test('CSV parsing handles quotes, commas, line breaks and headers', () => {
  assert.deepEqual(parseCsv('a,"b, c","say ""hi"""\r\n"line\nbreak",2,3\n'), [['a', 'b, c', 'say "hi"'], ['line\nbreak', '2', '3']]);
  const pairs = pairsFromCsv('﻿label,first,second\ncopied,"A b",B c\n0,x,y\n');
  assert.deepEqual(pairs, [{ first: 'A b', second: 'B c', label: 1 }, { first: 'x', second: 'y', label: 0 }]);
  assert.deepEqual(pairsFromCsv('one,two,1'), [{ first: 'one', second: 'two', label: 1 }]); // no header
  assert.throws(() => pairsFromCsv('first,second,label\na,b,maybe'), /Row 2/);
});
