/** Thin client for the Spring Boot REST API. Every call resolves with data or throws an ApiError with a readable message. */

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const TIMEOUT_MS = 30000;

async function request(path, { method = 'GET', body } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response;
  try {
    response = await fetch(path, {
      method,
      headers: body === undefined ? { Accept: 'application/json' } : { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw new ApiError('The server took too long to respond. Try again.');
    throw new ApiError('Could not reach the server. Check that the application is running, then try again.');
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 204) return null;
  let data = null;
  const text = await response.text();
  if (text) {
    try { data = JSON.parse(text); } catch (e) { data = null; }
  }
  if (!response.ok) {
    const message = (data && (data.error || data.message)) || `The server returned an error (${response.status}).`;
    throw new ApiError(message, response.status);
  }
  return data;
}

export const compareDocuments = (documents) => request('/api/compare', { method: 'POST', body: documents });
export const listReports = () => request('/api/reports').then((list) => (Array.isArray(list) ? list : []));
export const getReport = (id) => request(`/api/reports/${encodeURIComponent(id)}`);
export const deleteReport = (id) => request(`/api/reports/${encodeURIComponent(id)}`, { method: 'DELETE' });

/** Sends a PDF or Word file to the server and resolves with { name, content }. */
export async function extractFile(file) {
  const form = new FormData();
  form.append('file', file);
  let response;
  try {
    response = await fetch('/api/extract', { method: 'POST', body: form });
  } catch (error) {
    throw new ApiError(`${file.name}: could not reach the server to read the file.`);
  }
  let data = null;
  try { data = await response.json(); } catch (e) { data = null; }
  if (!response.ok) {
    const tooBig = response.status === 413 || (data && /size/i.test(String(data.message || '')));
    throw new ApiError(`${file.name}: ${tooBig ? 'the file is larger than 10 MB.' : (data && data.error) || 'the file could not be read.'}`, response.status);
  }
  return data;
}

export const evaluatePairs = (pairs) => request('/api/evaluate', { method: 'POST', body: pairs });

let stopWordsPromise = null;
/** The server's stop-word list, fetched once. Resolves to an empty Set if the endpoint is unavailable. */
export function getStopWords() {
  if (!stopWordsPromise) {
    stopWordsPromise = request('/api/stopwords')
      .then((list) => new Set(Array.isArray(list) ? list : []))
      .catch(() => { stopWordsPromise = null; return new Set(); });
  }
  return stopWordsPromise;
}
