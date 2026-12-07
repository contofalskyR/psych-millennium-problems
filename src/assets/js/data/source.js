// The one place the pages get signatures from.
//
// Which source is used is set by DATA_SOURCE in content/site.json:
//   "google-sheet-csv"  Phase 1: the published "Public" tab of the Google Sheet.
//   "api"              Phase 2: the site's own database (see UPGRADE.md).
// Both return records of the shape described in ../signatures.js, so nothing
// else changes when the source is swapped.

import { loadFromGoogleSheetCsv } from './google-sheet-csv.js';
import { loadFromApi } from './api.js';
import { prepare } from '../signatures.js';

export function readConfig() {
  const el = document.getElementById('site-config');
  return el ? JSON.parse(el.textContent) : {};
}

let pending = null;

/**
 * Resolves to { status: 'ok', signatures, count, nominations }
 *          or { status: 'not-configured', signatures: [], count: 0, nominations: [] }.
 * Rejects if the source cannot be read.
 */
export function loadSignatures(config = readConfig()) {
  pending ??= (async () => {
    const source = config.DATA_SOURCE || 'google-sheet-csv';
    let records;
    if (source === 'google-sheet-csv') {
      if (!config.SIGNATURES_CSV_URL) return { status: 'not-configured', ...prepare([]) };
      records = await loadFromGoogleSheetCsv(config.SIGNATURES_CSV_URL);
    } else if (source === 'api') {
      records = await loadFromApi(config.API_URL || 'api/signatures');
    } else {
      throw new Error(`Unknown DATA_SOURCE "${source}" in content/site.json`);
    }
    return { status: 'ok', ...prepare(records) };
  })();
  return pending;
}
