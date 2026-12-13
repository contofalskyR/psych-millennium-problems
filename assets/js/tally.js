// Turns the two public CSV tabs into what the response page shows: the
// signatory list and the counts behind the bubble board. Pure functions, used by
// the browser and by the tests (tests/tally.test.mjs).
//
// Counting rules
// - A signature counts only if its ORCID iD passes the format and checksum
//   check. (The Sheet's formula already keeps only approved rows.)
// - Each iD counts once. If someone signed twice, their latest row is used.
// - An entry's count is the number of distinct iDs that backed it or
//   suggested it. Someone who did both counts once.
// - A suggestion counts only if its signer is on the signatory list.
// - Labels match ignoring case, spacing, accents and punctuation, so a
//   suggestion labelled "consciousness" adds to the article's Consciousness.
// - The article's problems are always counted, even at zero.

import { validateOrcid } from './orcid.js';

/** Settings are "open" only when the form and both CSV links are filled in. */
export function isOpen(settings) {
  const s = settings || {};
  return [s.FORM_URL, s.SIGNATURES_CSV_URL, s.SUGGESTIONS_CSV_URL]
    .every((v) => typeof v === 'string' && v.trim() !== '');
}

/** "Person vs. Situation" and "person  vs situation" give the same key. */
export function labelKey(s) {
  return String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
}

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

// Header names accepted in each public tab (compared with labelKey).
const SIGNATURE_COLUMNS = {
  name: ['name'],
  affiliation: ['affiliation'],
  field: ['field'],
  orcid: ['orcid id', 'orcid'],
  backed: ['problems backed', 'which of these problems would you back'],
};
const SUGGESTION_COLUMNS = {
  orcid: ['orcid id', 'orcid'],
  label: ['map label'],
  description: ['description'],
  finishLine: ['what would count as solving it'],
};

function columnIndex(headerRow, spec, required, tabName) {
  const headers = (headerRow || []).map(labelKey);
  const idx = {};
  for (const [key, names] of Object.entries(spec)) {
    idx[key] = headers.findIndex((h) => names.includes(h));
  }
  for (const key of required) {
    if (idx[key] === -1) {
      throw new Error(`The "${tabName}" tab has no "${spec[key][0]}" column. Check its first row.`);
    }
  }
  return (row, key) => (idx[key] === -1 ? '' : clean(row[idx[key]]));
}

/**
 * The "Problems backed" cell holds the ticked options joined by ", ".
 * Returns the keys of the problems it names, in the order of `problems`.
 */
export function parseBacked(cell, problems) {
  const pieces = new Set(String(cell ?? '').split(',').map(labelKey).filter(Boolean));
  return problems.map((p) => labelKey(p.title)).filter((k) => pieces.has(k));
}

/**
 * Rows of the "Public signatures" tab (first row = headers) -> signatories.
 * Returns { signatories, rejected } where rejected counts rows dropped for a
 * missing or invalid ORCID iD.
 */
export function parseSignatures(rows, problems) {
  if (!Array.isArray(rows) || rows.length === 0) return { signatories: [], rejected: 0 };
  const get = columnIndex(rows[0], SIGNATURE_COLUMNS, ['name', 'orcid'], 'Public signatures');
  const byOrcid = new Map();
  let rejected = 0;
  for (const row of rows.slice(1)) {
    const name = get(row, 'name');
    const rawOrcid = get(row, 'orcid');
    if (!name && !rawOrcid) continue; // blank row
    const check = validateOrcid(rawOrcid);
    if (!check.valid || !name) { rejected++; continue; }
    // Later rows replace earlier ones: the latest entry wins.
    byOrcid.set(check.id, {
      name,
      affiliation: get(row, 'affiliation'),
      field: get(row, 'field'),
      orcid: check.id,
      backed: parseBacked(get(row, 'backed'), problems),
    });
  }
  return { signatories: [...byOrcid.values()], rejected };
}

/** Rows of the "Public suggestions" tab -> suggestions, in sheet order. */
export function parseSuggestions(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const get = columnIndex(rows[0], SUGGESTION_COLUMNS, ['orcid', 'label'], 'Public suggestions');
  const out = [];
  for (const row of rows.slice(1)) {
    const label = get(row, 'label');
    const check = validateOrcid(get(row, 'orcid'));
    if (!label || !labelKey(label) || !check.valid) continue;
    out.push({
      orcid: check.id,
      label,
      key: labelKey(label),
      description: get(row, 'description'),
      finishLine: get(row, 'finishLine'),
    });
  }
  return out;
}

/**
 * The board's entries, ranked: most supporters first, then by name.
 * Each: { key, label, kind: 'proposed'|'suggested', count, description,
 *         origin, finishLine }.
 *
 * `votes` ({ orcid, key } pairs) are the "Back this" votes of signed-in
 * people once ORCID sign-in exists; the static site passes none. A vote,
 * a form tick and a suggestion from the same iD count once together.
 */
export function buildMap(problems, signatories, suggestions, votes = []) {
  const entries = new Map();
  for (const p of problems) {
    const key = labelKey(p.title);
    entries.set(key, {
      key, label: p.title, kind: 'proposed', description: p.blurb || '',
      origin: p.origin || '', finishLine: '', supporters: new Set(),
    });
  }
  const signed = new Set(signatories.map((s) => s.orcid));
  for (const s of signatories) {
    for (const key of s.backed) entries.get(key)?.supporters.add(s.orcid);
  }
  for (const g of suggestions) {
    if (!signed.has(g.orcid)) continue;
    let e = entries.get(g.key);
    if (!e) {
      // The earliest approved suggestion with this label supplies its text.
      e = { key: g.key, label: g.label, kind: 'suggested', description: '',
        origin: '', finishLine: '', supporters: new Set() };
      entries.set(g.key, e);
    }
    if (e.kind === 'suggested') {
      if (!e.description && g.description) e.description = g.description;
      if (!e.finishLine && g.finishLine) e.finishLine = g.finishLine;
    }
    e.supporters.add(g.orcid);
  }
  for (const v of votes) {
    const id = validateOrcid(v?.orcid).id;
    if (id) entries.get(v.key)?.supporters.add(id);
  }
  return [...entries.values()]
    .map((e) => ({ ...e, supporters: [...e.supporters], count: e.supporters.size }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'en'));
}

// ------------------------------------------------------ details panel ---
// Everything below uses only public data: the two published tabs.

/** The signatories who backed or suggested an entry, by family name. */
export function backersOf(entry, signatories) {
  const ids = new Set(entry.supporters || []);
  return sortSignatories(signatories.filter((s) => ids.has(s.orcid)));
}

/** People per field, most first (ties by name). An empty field is "". */
export function fieldBreakdown(people) {
  const counts = new Map();
  for (const p of people) {
    const f = String(p.field ?? '').trim();
    counts.set(f, (counts.get(f) || 0) + 1);
  }
  return [...counts].map(([field, count]) => ({ field, count }))
    .sort((a, b) => b.count - a.count || (a.field === '') - (b.field === '') || a.field.localeCompare(b.field, 'en'));
}

/** "12 cognitive, 5 social, 3 clinical" (first `max` fields, then the rest summed). */
export function formatBreakdown(breakdown, max = 5) {
  const name = (f) => (f === '' ? 'field not given'
    : f.split(/(\s+)/).map((w) => (/^[A-Z]{2,}$/.test(w) ? w : w.toLowerCase())).join(''));
  const shown = breakdown.slice(0, max).map((b) => `${b.count.toLocaleString('en')} ${name(b.field)}`);
  const rest = breakdown.slice(max);
  if (rest.length) {
    const n = rest.reduce((a, b) => a + b.count, 0);
    shown.push(`${n.toLocaleString('en')} in ${rest.length} other field${rest.length === 1 ? '' : 's'}`);
  }
  return shown.join(', ');
}

/**
 * Every approved suggestion filed under an entry's label (after merging),
 * oldest first, with its suggester's public name. Suggestions whose signer
 * is not on the signatory list are left out, as in the counts.
 */
export function suggestionsFor(key, suggestions, signatories) {
  const byId = new Map(signatories.map((s) => [s.orcid, s]));
  return suggestions.filter((g) => g.key === key && byId.has(g.orcid)).map((g) => ({
    name: byId.get(g.orcid).name, orcid: g.orcid, label: g.label,
    description: g.description, finishLine: g.finishLine,
  }));
}

/** The board shows the `n` most-backed entries (ties broken by name, as ranked). */
export const BOARD_LIMIT = 20;
export function topEntries(ranked, n = BOARD_LIMIT) {
  return ranked.slice(0, Math.max(0, n));
}

/**
 * "Back this" / undo: one vote per ORCID iD per problem. Returns a new list;
 * voting again on the same problem removes the vote. Invalid iDs change nothing.
 */
export function toggleVote(votes, orcid, key) {
  const id = validateOrcid(orcid).id;
  if (!id || !key) return votes;
  const has = votes.some((v) => v.orcid === id && v.key === key);
  return has ? votes.filter((v) => !(v.orcid === id && v.key === key)) : [...votes, { orcid: id, key }];
}

export function hasVoted(votes, orcid, key) {
  const id = validateOrcid(orcid).id;
  return Boolean(id) && votes.some((v) => v.orcid === id && v.key === key);
}

// -------------------------------------------------------- signatory list ---

const SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'phd', 'md']);

/** Sort key: family name (last word, skipping "Jr.", "PhD" etc.), then full name. */
export function familyNameKey(name) {
  const words = String(name ?? '').split(/[\s,]+/).filter(Boolean);
  while (words.length > 1 && SUFFIXES.has(labelKey(words[words.length - 1]).replace(/ /g, ''))) words.pop();
  return `${labelKey(words[words.length - 1] ?? '')} ${labelKey(name)}`;
}

export function sortSignatories(list) {
  return [...list].sort((a, b) => familyNameKey(a.name).localeCompare(familyNameKey(b.name), 'en'));
}

/** Search text matches name, affiliation or field; field must match exactly if given. */
export function filterSignatories(list, query, field) {
  const q = labelKey(query);
  return list.filter((s) => (!field || s.field === field)
    && (!q || labelKey(`${s.name} ${s.affiliation} ${s.field}`).includes(q)));
}

export function fieldsOf(list) {
  return [...new Set(list.map((s) => s.field).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en'));
}
