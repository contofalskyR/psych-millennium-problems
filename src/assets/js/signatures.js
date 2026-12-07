// Turns raw data into the list of signatures the pages show.
//
// Every data source (the Google Sheet CSV now, a database API in Phase 2)
// produces records of this one shape, so the pages never care where the data
// came from:
//
//   {
//     name:         'Ada Lovelace',
//     affiliation:  'University of London',
//     field:        'Cognitive science',
//     orcid:        '0000-0002-1825-0097' | null   (null = missing or invalid),
//     verification: 'self-reported' | 'orcid-authenticated',
//     verified:     false,   (Phase 2 only: the ORCID record shows an
//                             employment, education entry or work)
//     nomination:   null | { title, description, solvedWhen },
//     order:        0, 1, 2 ...  (position in the source; later = more recent)
//   }

import { validateOrcid } from './orcid.js';

// Column names accepted in the public tab (any capitalisation or punctuation).
const COLUMNS = {
  name: ['name', 'full name'],
  affiliation: ['affiliation'],
  field: ['field'],
  orcid: ['orcid id', 'orcid'],
  nominationTitle: ['nomination title', 'problem title'],
  nominationDescription: ['nomination description', 'problem description'],
  nominationSolvedWhen: ['nomination solved when', 'what would count as solving it'],
};

const simplify = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const clean = (s) => String(s ?? '').trim();

/** Rows from the public CSV (first row = headers) -> records, in sheet order. */
export function rowsToRecords(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const headers = rows[0].map(simplify);
  const col = {};
  for (const [key, names] of Object.entries(COLUMNS)) {
    col[key] = headers.findIndex((h) => names.includes(h));
  }
  for (const required of ['name', 'orcid']) {
    if (col[required] === -1) {
      throw new Error(`The public tab has no "${COLUMNS[required][0]}" column. Check its first row.`);
    }
  }
  const get = (row, key) => (col[key] === -1 ? '' : clean(row[col[key]]));

  const records = [];
  rows.slice(1).forEach((row) => {
    const name = get(row, 'name');
    if (!name) return; // blank or half-empty rows
    records.push(makeRecord({
      name,
      affiliation: get(row, 'affiliation'),
      field: get(row, 'field'),
      orcid: get(row, 'orcid'),
      nomination: {
        title: get(row, 'nominationTitle'),
        description: get(row, 'nominationDescription'),
        solvedWhen: get(row, 'nominationSolvedWhen'),
      },
    }, records.length));
  });
  return records;
}

/** Build one record of the shared shape from loosely-typed input. */
export function makeRecord(input, order) {
  const nom = input.nomination || {};
  const title = clean(nom.title);
  const verification = input.verification === 'orcid-authenticated' ? 'orcid-authenticated' : 'self-reported';
  return {
    name: clean(input.name),
    affiliation: clean(input.affiliation),
    field: clean(input.field),
    orcid: validateOrcid(input.orcid).id, // null when missing or invalid
    verification,
    verified: verification === 'orcid-authenticated' && input.verified === true,
    nomination: title
      ? { title, description: clean(nom.description), solvedWhen: clean(nom.solvedWhen) }
      : null,
    order,
  };
}

/**
 * One signature per ORCID iD: when an iD appears more than once, keep only the
 * most recent entry (the one latest in the source). Entries without a valid iD
 * cannot be matched to each other, so each is kept. Result stays in source order.
 */
export function dedupeByOrcid(records) {
  const latest = new Map();
  for (const r of records) {
    if (!r.orcid) continue;
    const prev = latest.get(r.orcid);
    if (!prev || r.order > prev.order) latest.set(r.orcid, r);
  }
  return records.filter((r) => !r.orcid || latest.get(r.orcid) === r);
}

/** Everything a page needs, from records in source order. */
export function prepare(records) {
  const signatures = dedupeByOrcid(records);
  return {
    signatures,
    count: signatures.length,
    nominations: signatures.filter((s) => s.nomination),
  };
}

/** Lower-case, accent-free text for searching ("Müller" matches "muller"). */
export function searchKey(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Filter for the Signatories page. */
export function filterSignatures(signatures, { query = '', field = '' } = {}) {
  const words = searchKey(query).split(/\s+/).filter(Boolean);
  return signatures.filter((s) => {
    if (field && s.field !== field) return false;
    if (words.length === 0) return true;
    const hay = searchKey(`${s.name} ${s.affiliation} ${s.field} ${s.orcid ?? ''}`);
    return words.every((w) => hay.includes(w));
  });
}

/** [{ field, count }] for the field filter, most common first. */
export function fieldCounts(signatures) {
  const counts = new Map();
  for (const s of signatures) {
    if (s.field) counts.set(s.field, (counts.get(s.field) || 0) + 1);
  }
  return [...counts].map(([field, count]) => ({ field, count }))
    .sort((a, b) => b.count - a.count || a.field.localeCompare(b.field));
}
