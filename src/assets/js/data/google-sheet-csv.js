// Phase 1 source: the "Public" tab of the Google Sheet, published as CSV.
// The browser fetches it straight from Google, without cookies, so the
// request is not tied to the visitor's Google account (see the Privacy page).

import { parseCsv } from '../csv.js';
import { rowsToRecords } from '../signatures.js';

export async function loadFromGoogleSheetCsv(url, fetchImpl = fetch) {
  const res = await fetchImpl(url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-cache',
  });
  if (!res.ok) throw new Error(`Google answered ${res.status} for the signatures CSV`);
  const text = await res.text();
  if (/^\s*</.test(text)) {
    throw new Error('Got a web page instead of CSV. Is the Public tab published as "Comma-separated values (.csv)"?');
  }
  return rowsToRecords(parseCsv(text));
}
