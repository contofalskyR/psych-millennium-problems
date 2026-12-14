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
// - People can suggest a problem without signing ("Signs" = No). They are
//   listed separately, never counted as signatories, and their "problems
//   backed" answers are ignored. A blank "Signs" (rows from before the
//   question existed) counts as signing.
// - Anyone with an approved "Yes" row is a signatory, whatever their other
//   rows say. Their details and backed problems come from their latest
//   "Yes" row; a "No" row from them only adds its suggestion.
// - A suggestion counts only if its author is on the public list (as a
//   signatory or as someone who suggested without signing).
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
  answer: ['signatory answer'],
  affiliation: ['affiliation'],
  field: ['field'],
  orcid: ['orcid id', 'orcid'],
  backed: ['problems backed', 'which of these problems would you back'],
  signs: ['signs', 'do you sign this proposal'],
  verified: ['verified'],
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
  return (row, key) => {
    if (idx[key] === -1) return '';
    const value = row[idx[key]];
    return key === 'answer' ? String(value ?? '').trim() : clean(value);
  };
}

/**
 * The "Problems backed" cell holds the ticked options joined by ", ".
 * Returns the keys of the problems it names, in the order of `problems`.
 */
export function parseBacked(cell, problems) {
  const pieces = new Set(String(cell ?? '').split(',').map(labelKey).filter(Boolean));
  return problems.map((p) => labelKey(p.title)).filter((k) => pieces.has(k));
}

/** "No", "No, I only want to suggest a problem" -> false; "Yes…" or blank -> true. */
export function parseSigns(cell) {
  return !/^no\b/.test(labelKey(cell));
}

/**
 * Rows of the "Public signatures" tab (first row = headers) -> people.
 * Returns { signatories, nonSigners, rejected }: signatories answered Yes
 * (or nothing); nonSigners only suggested a problem; rejected counts rows
 * dropped for a missing or invalid ORCID iD. Each iD appears once, in one
 * of the two lists: a signatory from their latest Yes row (even if a No
 * row came later), otherwise from their latest No row.
 */
export function parseSignatures(rows, problems) {
  if (!Array.isArray(rows) || rows.length === 0) return { signatories: [], nonSigners: [], rejected: 0 };
  const get = columnIndex(rows[0], SIGNATURE_COLUMNS, ['name', 'orcid'], 'Public signatures');
  const byOrcid = new Map();
  let rejected = 0;
  for (const row of rows.slice(1)) {
    const name = get(row, 'name');
    const rawOrcid = get(row, 'orcid');
    if (!name && !rawOrcid) continue; // blank row
    const check = validateOrcid(rawOrcid);
    if (!check.valid || !name) { rejected++; continue; }
    // Someone who signed in any row stays a signatory: a later "No" row
    // (adding a suggestion) never removes that. Among the rows that signed,
    // the latest wins and moves to the end, so the list stays in order of
    // each person's latest signature. "No" rows only describe people who
    // never signed.
    const signs = parseSigns(get(row, 'signs'));
    if (!signs && byOrcid.get(check.id)?.signs) continue;
    byOrcid.delete(check.id);
    byOrcid.set(check.id, {
      name,
      // No answers from suggestion-only or legacy rows. The private script gates publication.
      answer: labelKey(get(row, 'signs')) === 'yes' ? get(row, 'answer') : '',
      affiliation: get(row, 'affiliation'),
      field: get(row, 'field'),
      orcid: check.id,
      signs,
      // Yes only when this row came through ORCID sign-in (decided by the private sheet's script).
      verified: labelKey(get(row, 'verified')) === 'yes',
      backed: signs ? parseBacked(get(row, 'backed'), problems) : [], // non-signers back nothing
    });
  }
  const people = [...byOrcid.values()];
  return { signatories: people.filter((p) => p.signs), nonSigners: people.filter((p) => !p.signs), rejected };
}

/**
 * What one person did, for the list: whether they signed, the problems they
 * back and the suggestions they made that are on the board, as board
 * entries ({ key, label }) in board order. `entries` is buildMap() output.
 */
export function activityOf(person, suggestions, entries) {
  const byKey = new Map(entries.map((e) => [e.key, e]));
  const pick = (keys) => [...new Set(keys)].filter((k) => byKey.has(k))
    .map((k) => ({ key: k, label: byKey.get(k).label }));
  return {
    signed: person.signs !== false,
    backs: person.signs === false ? [] : pick(person.backed || []),
    suggested: pick(suggestions.filter((g) => g.orcid === person.orcid).map((g) => g.key)),
  };
}

/** A problem's address on the response page: "#problem=nativism-vs-empiricism". */
export const problemHash = (key) => `#problem=${String(key).replace(/ /g, '-')}`;
export const keyFromHash = (hash) => {
  const m = String(hash || '').match(/^#problem=([a-z0-9-]+)$/);
  return m ? m[1].replace(/-/g, ' ') : null;
};

// ------------------------------------------------- front-page strip ---

export const STRIP_MIN = 5; // fewer approved signatures than this: no strip
export const STRIP_NAMES = 12;

/**
 * The front page's "Signed by N academics" strip, from parseSignatures()
 * output (same counting as the response page), or null to hide it.
 * Most recent first: the public tab keeps the private sheet's order, which
 * is the order responses arrived.
 */
export function signedStrip(signatories, { min = STRIP_MIN, names = STRIP_NAMES } = {}) {
  if (!Array.isArray(signatories) || signatories.length < min) return null;
  return { count: signatories.length, recent: signatories.slice(-names).reverse() };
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
export function buildMap(problems, signatories, suggestions, votes = [], nonSigners = []) {
  const entries = new Map();
  for (const p of problems) {
    const key = labelKey(p.title);
    entries.set(key, {
      key, label: p.title, kind: 'proposed', description: p.blurb || '',
      origin: p.origin || '', finishLine: '', supporters: new Set(),
    });
  }
  const listed = new Set([...signatories, ...nonSigners].map((s) => s.orcid));
  for (const s of signatories) {
    for (const key of s.backed) entries.get(key)?.supporters.add(s.orcid);
  }
  for (const g of suggestions) {
    if (!listed.has(g.orcid)) continue;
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
