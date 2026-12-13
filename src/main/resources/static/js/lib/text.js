/**
 * Pure text functions. No DOM access, so they can be unit-tested in Node.
 *
 * Tokenization mirrors ComparisonService.tokenize() on the server: lowercase, then every
 * character other than a–z and 0–9 separates words. Live word counts therefore match the
 * numbers in the report exactly.
 */

const WORD = /[a-z0-9]+/g;

/** Same tokens the server counts. */
export function tokenize(text) {
  return String(text || '').toLowerCase().match(WORD) || [];
}

/**
 * Tokens with their character offsets in the original text, for highlighting.
 * Lowercases character by character and keeps a map back to the original index, because a
 * few characters change length or become ASCII when lowercased (for example "İ" and the
 * Kelvin sign), and those must tokenize exactly as they do on the server.
 */
export function tokenizeWithOffsets(text) {
  const source = String(text || '');
  let lowered = '';
  const origin = []; // origin[k] = index in `source` of the character that produced lowered[k]
  const width = [];  // width[k] = length of that original character
  let index = 0;
  for (const ch of source) {
    const lower = ch.toLowerCase();
    for (let k = 0; k < lower.length; k++) { origin.push(index); width.push(ch.length); }
    lowered += lower;
    index += ch.length;
  }
  const tokens = [];
  WORD.lastIndex = 0;
  let match;
  while ((match = WORD.exec(lowered)) !== null) {
    const last = match.index + match[0].length - 1;
    tokens.push({ word: match[0], start: origin[match.index], end: origin[last] + width[last] });
  }
  return tokens;
}

/** Word counts as a plain object. */
export function frequencies(tokens) {
  const map = Object.create(null);
  for (const token of tokens) map[token] = (map[token] || 0) + 1;
  return map;
}

/** Cosine similarity (0–1) of two word → count maps. Same formula as the server. */
export function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (const word in a) {
    const x = a[word];
    na += x * x;
    if (b[word]) dot += x * b[word];
  }
  for (const word in b) nb += b[word] * b[word];
  return na === 0 || nb === 0 ? 0 : dot / (Math.sqrt(na) * Math.sqrt(nb));
}

/** Copy of a frequency map without the given words. */
export function withoutWords(freq, words) {
  const out = Object.create(null);
  for (const word in freq) if (!words.has(word)) out[word] = freq[word];
  return out;
}

function ngramIndex(tokens, n) {
  const index = new Map();
  for (let i = 0; i + n <= tokens.length; i++) {
    let key = tokens[i].word;
    for (let k = 1; k < n; k++) key += ' ' + tokens[i + k].word;
    const list = index.get(key);
    if (list) list.push(i); else index.set(key, [i]);
  }
  return index;
}

function markShared(tokens, n, own, other) {
  const marked = new Uint8Array(tokens.length);
  for (const [key, starts] of own) {
    if (!other.has(key)) continue;
    for (const start of starts) marked.fill(1, start, start + n);
  }
  return marked;
}

function toRuns(tokens, marked, text, side) {
  const runs = [];
  const runOfToken = new Int32Array(tokens.length).fill(-1);
  let i = 0;
  while (i < tokens.length) {
    if (!marked[i]) { i++; continue; }
    let j = i;
    while (j + 1 < tokens.length && marked[j + 1]) j++;
    const run = {
      id: `${side}${runs.length}`,
      tokenStart: i,
      tokenEnd: j,
      words: j - i + 1,
      start: tokens[i].start,
      end: tokens[j].end,
      text: text.slice(tokens[i].start, tokens[j].end),
      link: null,
    };
    runOfToken.fill(runs.length, i, j + 1);
    runs.push(run);
    i = j + 1;
  }
  return { runs, runOfToken };
}

function linkRuns(from, tokens, n, otherIndex, otherRunOfToken, otherRuns) {
  for (const run of from) {
    let key = tokens[run.tokenStart].word;
    for (let k = 1; k < n; k++) key += ' ' + tokens[run.tokenStart + k].word;
    const starts = otherIndex.get(key);
    if (starts && starts.length) {
      const target = otherRunOfToken[starts[0]];
      if (target >= 0) run.link = otherRuns[target].id;
    }
  }
}

/**
 * Maximal verbatim matches: the same sequence of words, contiguous in both texts.
 * Highlighted runs can merge neighbouring matches that come from different places in
 * the other text, so "longest match" is measured here instead. Each left position keeps
 * its longest match; occurrences per n-gram are capped so repetitive text stays fast.
 */
function verbatimMatches(left, right, n, leftIndex, rightIndex, limit = 20) {
  const bestByStart = new Map();
  for (const [key, leftStarts] of leftIndex) {
    const rightStarts = rightIndex.get(key);
    if (!rightStarts) continue;
    for (const i of leftStarts) {
      for (const j of rightStarts.slice(0, 50)) {
        if (i > 0 && j > 0 && left[i - 1].word === right[j - 1].word) continue; // not a maximal start
        let k = n;
        while (i + k < left.length && j + k < right.length && left[i + k].word === right[j + k].word) k++;
        const current = bestByStart.get(i);
        if (!current || k > current.words) bestByStart.set(i, { words: k, leftToken: i, rightToken: j });
      }
    }
  }
  return Array.from(bestByStart.values()).sort((a, b) => b.words - a.words || a.leftToken - b.leftToken).slice(0, limit);
}

/**
 * Finds every run of at least `minWords` consecutive words that appears in both texts.
 * Each text gets a list of highlighted runs; each run links to where its opening words
 * occur in the other text. Adjacent matches merge into one highlighted run, while
 * `matches` lists verbatim matches, longest first.
 */
export function findSharedPassages(leftText, rightText, minWords = 4) {
  const n = Math.max(2, Math.floor(minWords) || 2);
  const left = tokenizeWithOffsets(leftText);
  const right = tokenizeWithOffsets(rightText);
  const leftIndex = ngramIndex(left, n);
  const rightIndex = ngramIndex(right, n);
  const leftMarked = markShared(left, n, leftIndex, rightIndex);
  const rightMarked = markShared(right, n, rightIndex, leftIndex);
  const L = toRuns(left, leftMarked, String(leftText || ''), 'l');
  const R = toRuns(right, rightMarked, String(rightText || ''), 'r');
  linkRuns(L.runs, left, n, rightIndex, R.runOfToken, R.runs);
  linkRuns(R.runs, right, n, leftIndex, L.runOfToken, L.runs);

  const side = (tokens, marked, runs) => {
    const matched = marked.reduce((sum, v) => sum + v, 0);
    return { tokens: tokens.length, matched, coverage: tokens.length ? (matched / tokens.length) * 100 : 0, runs };
  };
  const leftSource = String(leftText || '');
  const matches = verbatimMatches(left, right, n, leftIndex, rightIndex).map((m) => ({
    ...m,
    text: leftSource.slice(left[m.leftToken].start, left[m.leftToken + m.words - 1].end),
    leftRun: L.runs[L.runOfToken[m.leftToken]].id,
    rightRun: R.runs[R.runOfToken[m.rightToken]].id,
  }));
  return {
    minWords: n,
    left: side(left, leftMarked, L.runs),
    right: side(right, rightMarked, R.runs),
    matches,
    longest: matches.length ? matches[0].words : 0,
  };
}

/** Splits text into plain and highlighted segments for rendering. */
export function segment(text, runs) {
  const parts = [];
  let cursor = 0;
  for (const run of runs) {
    if (run.start > cursor) parts.push({ text: text.slice(cursor, run.start), run: null });
    parts.push({ text: text.slice(run.start, run.end), run });
    cursor = run.end;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), run: null });
  return parts;
}

/** Rough reading time at 220 words per minute. */
export function readingMinutes(wordCount) {
  return wordCount === 0 ? 0 : Math.max(1, Math.round(wordCount / 220));
}

/** Plain text from an HTML file's content. */
export function htmlToText(html) {
  if (typeof DOMParser === 'undefined') return String(html).replace(/<[^>]+>/g, ' ');
  const doc = new DOMParser().parseFromString(String(html), 'text/html');
  doc.querySelectorAll('script, style, noscript').forEach((el) => el.remove());
  return (doc.body ? doc.body.innerText || doc.body.textContent : '').replace(/\n{3,}/g, '\n\n').trim();
}
