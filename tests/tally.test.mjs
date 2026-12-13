// Tests for the counting behind the word map and the signatory list.
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCsv } from '../assets/js/csv.js';
import { orcidChecksum } from '../assets/js/orcid.js';
import {
  isOpen, labelKey, parseBacked, parseSignatures, parseSuggestions, buildMap,
  entrySize, centreOut, familyNameKey, sortSignatories, filterSignatories, fieldsOf,
} from '../assets/js/tally.js';

// A fixed copy of the eleven problems, so these tests keep passing if you
// later reword or add problems in content/site.json.
const PROBLEMS = ['Consciousness', 'Symbol Grounding', 'Conceptual Origins & Modification',
  'Language Acquisition', 'Intelligence', 'Memory Storage', 'Mental Disorders',
  'Neuropsychological Disorders', 'Psychological Heritability', 'Person vs. Situation', 'Morality',
].map((title, i) => ({ title, blurb: `Blurb ${i + 1}`, origin: '' }));
const content = JSON.parse(readFileSync(new URL('../content/site.json', import.meta.url), 'utf8'));

/** A valid ORCID iD built from a small number, e.g. id(1) = 0000-0000-0000-0019. */
function id(n) {
  const base = String(n).padStart(15, '0');
  const full = base + orcidChecksum(base);
  return full.match(/.{4}/g).join('-');
}
const A = id(1); const B = id(2); const C = id(3); const D = id(4);

const SIG_HEAD = ['Name', 'Affiliation', 'Field', 'ORCID iD', 'Problems backed'];
const SUG_HEAD = ['ORCID iD', 'Map label', 'Description', 'What would count as solving it'];
const countOf = (map, label) => map.find((e) => labelKey(e.label) === labelKey(label))?.count;

// ------------------------------------------------------------- settings ---

test('the site is open only when the form and both CSV links are set', () => {
  const full = { FORM_URL: 'https://forms.gle/x', SIGNATURES_CSV_URL: 'https://a', SUGGESTIONS_CSV_URL: 'https://b' };
  assert.equal(isOpen(full), true);
  for (const key of Object.keys(full)) {
    assert.equal(isOpen({ ...full, [key]: '' }), false, key);
    assert.equal(isOpen({ ...full, [key]: '   ' }), false, key);
  }
  assert.equal(isOpen(undefined), false);
});

test('with the links not yet filled in: closed, eleven problems at zero', () => {
  const empty = { ...content.settings, FORM_URL: '', SIGNATURES_CSV_URL: '', SUGGESTIONS_CSV_URL: '' };
  assert.equal(isOpen(empty), false);
  const map = buildMap(content.problems, [], []);
  assert.equal(map.length, content.problems.length);
  assert.ok(map.every((e) => e.count === 0 && e.kind === 'proposed'));
});

// --------------------------------------------------------------- labels ---

test('labels match ignoring case, spacing, accents and punctuation', () => {
  assert.equal(labelKey('Person vs. Situation'), labelKey('  person VS situation '));
  assert.equal(labelKey('Conceptual Origins & Modification'), labelKey('conceptual origins and modification'));
  assert.equal(labelKey('Mémoire'), labelKey('memoire'));
  assert.notEqual(labelKey('Memory Storage'), labelKey('Memory Retrieval'));
});

test('reads the checklist cell Google Forms writes', () => {
  const keys = parseBacked('Consciousness, Person vs. Situation, Conceptual Origins & Modification', PROBLEMS);
  assert.deepEqual(keys.sort(), ['conceptual origins and modification', 'consciousness', 'person vs situation']);
  assert.deepEqual(parseBacked('', PROBLEMS), []);
  assert.deepEqual(parseBacked('Not a problem on the list', PROBLEMS), []);
});

// ----------------------------------------------------------- signatures ---

test('each ORCID iD counts once and the latest row wins', () => {
  const rows = [SIG_HEAD,
    ['Ada Old', 'Old U', 'Cognitive', A, 'Consciousness'],
    ['Ben', 'U2', 'Social', B, 'Morality'],
    ['Ada New', 'New U', 'Clinical', `https://orcid.org/${A}`, 'Intelligence'],
  ];
  const { signatories } = parseSignatures(rows, PROBLEMS);
  assert.equal(signatories.length, 2);
  const ada = signatories.find((s) => s.orcid === A);
  assert.equal(ada.name, 'Ada New');
  assert.equal(ada.affiliation, 'New U');
  assert.deepEqual(ada.backed, ['intelligence']);
  const map = buildMap(PROBLEMS, signatories, []);
  assert.equal(countOf(map, 'Consciousness'), 0, 'the replaced row no longer counts');
  assert.equal(countOf(map, 'Intelligence'), 1);
});

test('rows with a missing or invalid ORCID iD are left out', () => {
  const rows = [SIG_HEAD,
    ['Good', '', '', A, ''],
    ['Bad checksum', '', '', '0000-0002-1825-0098', 'Consciousness'],
    ['No iD', '', '', '', 'Consciousness'],
    ['', '', '', '', ''],
  ];
  const { signatories, rejected } = parseSignatures(rows, PROBLEMS);
  assert.deepEqual(signatories.map((s) => s.name), ['Good']);
  assert.equal(rejected, 2);
});

test('an empty public tab gives no signatories', () => {
  assert.deepEqual(parseSignatures([SIG_HEAD], PROBLEMS).signatories, []);
  assert.deepEqual(parseSignatures([], PROBLEMS).signatories, []);
  assert.deepEqual(parseSuggestions([SUG_HEAD]), []);
});

test('a public tab without the expected columns is reported clearly', () => {
  assert.throws(() => parseSignatures([['Who', 'Where']], PROBLEMS), /"Public signatures" tab has no "name" column/);
  assert.throws(() => parseSuggestions([['ORCID iD', 'Title']]), /"Public suggestions" tab has no "map label" column/);
});

// ------------------------------------------------------------ the map ---

function scenario() {
  const sigRows = [SIG_HEAD,
    ['A', '', 'Cognitive', A, 'Consciousness, Memory Storage'],
    ['B', '', 'Social', B, 'Consciousness'],
    ['C', '', 'Clinical', C, ''],
  ];
  const sugRows = [SUG_HEAD,
    [A, 'Consciousness', 'A suggests the article problem', ''], // backed AND suggested: once
    [B, 'Mental Time Travel', 'First text', 'First finish line'],
    [C, 'mental time-travel', 'Second text', 'Second finish line'], // same label after matching
    [C, 'Mental Time Travel', 'Duplicate from C', ''], // same person twice: once
    [D, 'Unsigned Problem', 'D never signed', ''], // signer not approved: ignored
    [A, '', 'No label', ''], // no label: ignored
  ];
  const { signatories } = parseSignatures(parseCsv(toCsv(sigRows)), PROBLEMS);
  const suggestions = parseSuggestions(parseCsv(toCsv(sugRows)));
  return buildMap(PROBLEMS, signatories, suggestions);
}
const toCsv = (rows) => rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');

test('someone who backed and suggested the same problem counts once', () => {
  assert.equal(countOf(scenario(), 'Consciousness'), 2);
});

test('near-duplicate suggestions with one map label count together, each person once', () => {
  const map = scenario();
  const mtt = map.find((e) => e.label === 'Mental Time Travel');
  assert.equal(mtt.count, 2);
  assert.equal(mtt.kind, 'suggested');
  assert.equal(map.filter((e) => labelKey(e.label) === 'mental time travel').length, 1);
});

test('the earliest approved suggestion supplies the description', () => {
  const mtt = scenario().find((e) => e.label === 'Mental Time Travel');
  assert.equal(mtt.description, 'First text');
  assert.equal(mtt.finishLine, 'First finish line');
});

test('a suggestion matching an article problem keeps the article text and colour', () => {
  const c = scenario().find((e) => e.label === 'Consciousness');
  assert.equal(c.kind, 'proposed');
  assert.equal(c.description, PROBLEMS[0].blurb);
  assert.equal(c.finishLine, '', 'no finish line is added to the article problems');
});

test('suggestions from people not on the signatory list are ignored', () => {
  assert.equal(scenario().find((e) => e.label === 'Unsigned Problem'), undefined);
});

test('all eleven article problems stay on the map, ranked by count then name', () => {
  const map = scenario();
  assert.equal(map.filter((e) => e.kind === 'proposed').length, 11);
  for (let i = 1; i < map.length; i++) {
    const [a, b] = [map[i - 1], map[i]];
    assert.ok(a.count > b.count || (a.count === b.count && a.label.localeCompare(b.label, 'en') <= 0), `${a.label} before ${b.label}`);
  }
  assert.deepEqual(map.slice(0, 2).map((e) => e.label).sort(), ['Consciousness', 'Mental Time Travel']);
  assert.equal(countOf(map, 'Memory Storage'), 1);
});

test('entry size grows with the count, within bounds', () => {
  assert.equal(entrySize(0, 10), 1);
  assert.equal(entrySize(0, 0), 1);
  assert.equal(entrySize(10, 10), 2.6);
  assert.equal(entrySize(99, 10), 2.6);
  let last = 0;
  for (let n = 0; n <= 10; n++) {
    const s = entrySize(n, 10);
    assert.ok(s >= last, `size(${n})`);
    last = s;
  }
  // Area, not height, follows the count: a quarter of the count is half the extra size.
  assert.equal(entrySize(25, 100), 1.8);
});

test('the map puts the largest entry in the middle', () => {
  assert.deepEqual(centreOut(['a', 'b', 'c', 'd', 'e']), ['d', 'b', 'a', 'c', 'e']);
  assert.deepEqual(centreOut([]), []);
});

// --------------------------------------------------------- the list ---

test('signatories sort by family name', () => {
  assert.equal(familyNameKey('Mary Smith Jr.').split(' ')[0], 'smith');
  const sorted = sortSignatories([{ name: 'Zoe Adams' }, { name: 'Al Brown' }, { name: 'Bea Abbott' }]);
  assert.deepEqual(sorted.map((s) => s.name), ['Bea Abbott', 'Zoe Adams', 'Al Brown']);
});

test('search and field filter', () => {
  const list = [
    { name: 'Ada Lovelace', affiliation: 'McGill University', field: 'Cognitive' },
    { name: 'Ben Ng', affiliation: 'Université de Montréal', field: 'Social' },
  ];
  assert.equal(filterSignatories(list, 'mcgill', '').length, 1);
  assert.equal(filterSignatories(list, 'universite de montreal', '').length, 1);
  assert.equal(filterSignatories(list, '', 'Social')[0].name, 'Ben Ng');
  assert.equal(filterSignatories(list, 'ada', 'Social').length, 0);
  assert.equal(filterSignatories(list, '', '').length, 2);
  assert.deepEqual(fieldsOf([...list, { field: '' }, { field: 'Cognitive' }]), ['Cognitive', 'Social']);
});
