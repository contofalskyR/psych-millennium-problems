// Tests for the counting behind the bubble board and the signatory list.
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCsv } from '../assets/js/csv.js';
import { orcidChecksum } from '../assets/js/orcid.js';
import {
  isOpen, labelKey, parseBacked, parseSignatures, parseSuggestions, buildMap,
  topEntries, toggleVote, hasVoted, BOARD_LIMIT, backersOf, fieldBreakdown, formatBreakdown, suggestionsFor,
  familyNameKey, sortSignatories, filterSignatories, fieldsOf, signedStrip, STRIP_MIN, STRIP_NAMES,
  parseSigns, activityOf, problemHash, keyFromHash,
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

// ------------------------------------------------------ top-20 cut ---

/** n suggested problems from n different signers, with counts n-1, n-2, … 0. */
function manyProblems(n) {
  const signatories = []; const suggestions = [];
  for (let i = 0; i < n; i++) {
    signatories.push({ name: `S${i}`, affiliation: '', field: '', orcid: id(100 + i), backed: [] });
  }
  for (let p = 0; p < n; p++) {
    // Problem p is suggested by signers 0 … (n-1-p): counts fall as p rises.
    for (let s = 0; s < n - p; s++) {
      suggestions.push({ orcid: id(100 + s), label: `Problem ${String(p).padStart(2, '0')}`, key: labelKey(`Problem ${String(p).padStart(2, '0')}`), description: '', finishLine: '' });
    }
  }
  return buildMap(PROBLEMS, signatories, suggestions);
}

test('the board shows the 20 most-backed problems', () => {
  const ranked = manyProblems(60);
  assert.equal(ranked.length, 71, '60 suggested + 11 from the article');
  const board = topEntries(ranked);
  assert.equal(BOARD_LIMIT, 20);
  assert.equal(board.length, 20);
  const cutoff = board[board.length - 1].count;
  assert.ok(ranked.slice(20).every((e) => e.count <= cutoff), 'nothing left out has a higher count');
  assert.deepEqual(board.map((e) => e.label).slice(0, 3), ['Problem 00', 'Problem 01', 'Problem 02']);
});

test('ties at the cut are broken by name, so the board is stable', () => {
  const tied = buildMap(PROBLEMS, [], []); // eleven problems, all at zero
  assert.deepEqual(topEntries(tied, 3).map((e) => e.label), ['Conceptual Origins & Modification', 'Consciousness', 'Intelligence']);
});

test('fewer than 20 problems: the board shows them all; the ranked list is never cut', () => {
  const few = buildMap(PROBLEMS, [], []);
  assert.equal(topEntries(few).length, 11);
  const ranked = manyProblems(30);
  assert.equal(ranked.length, 41, 'the ranked list keeps every problem');
  assert.equal(topEntries(ranked, 0).length, 0);
});

// --------------------------------------------------- one vote per iD ---

test('"Back this": one vote per ORCID iD per problem, and it can be undone', () => {
  let votes = [];
  votes = toggleVote(votes, A, 'morality');
  assert.equal(hasVoted(votes, A, 'morality'), true);
  assert.equal(countOf(buildMap(PROBLEMS, [], [], votes), 'Morality'), 1);

  // The same person voting again undoes the vote.
  votes = toggleVote(votes, A, 'morality');
  assert.equal(hasVoted(votes, A, 'morality'), false);
  assert.equal(countOf(buildMap(PROBLEMS, [], [], votes), 'Morality'), 0);

  // The same iD written differently is still the same person.
  votes = toggleVote(votes, A, 'morality');
  votes = toggleVote(votes, `https://orcid.org/${A}`, 'morality');
  assert.equal(votes.length, 0);
});

test('duplicate votes from one iD count once; different iDs each count', () => {
  const votes = [{ orcid: A, key: 'morality' }, { orcid: A, key: 'morality' }, { orcid: B, key: 'morality' }];
  assert.equal(countOf(buildMap(PROBLEMS, [], [], votes), 'Morality'), 2);
});

test('a vote, a form tick and a suggestion from the same iD count once', () => {
  const signatories = [{ name: 'A', affiliation: '', field: '', orcid: A, backed: ['morality'] }];
  const suggestions = [{ orcid: A, label: 'Morality', key: 'morality', description: '', finishLine: '' }];
  const votes = [{ orcid: A, key: 'morality' }];
  assert.equal(countOf(buildMap(PROBLEMS, signatories, suggestions, votes), 'Morality'), 1);
});

test('votes with an invalid iD or an unknown problem change nothing', () => {
  assert.deepEqual(toggleVote([], '0000-0002-1825-0098', 'morality'), []);
  assert.deepEqual(toggleVote([], A, ''), []);
  const map = buildMap(PROBLEMS, [], [], [{ orcid: A, key: 'no such problem' }, { orcid: 'junk', key: 'morality' }]);
  assert.ok(map.every((e) => e.count === 0));
});

test('a vote moves a problem up the ranking straight away', () => {
  const before = buildMap(PROBLEMS, [], []);
  assert.notEqual(before[0].label, 'Symbol Grounding');
  const after = buildMap(PROBLEMS, [], [], toggleVote([], A, 'symbol grounding'));
  assert.equal(after[0].label, 'Symbol Grounding');
});

// ------------------------------------------------------ details panel ---

const person = (name, field, n) => ({ name, affiliation: '', field, orcid: id(n), backed: [] });

test('field breakdown: one line, most common field first', () => {
  const people = [
    ...Array.from({ length: 12 }, (_, i) => person(`C${i}`, 'Cognitive', 200 + i)),
    ...Array.from({ length: 5 }, (_, i) => person(`S${i}`, 'Social', 300 + i)),
    ...Array.from({ length: 3 }, (_, i) => person(`K${i}`, 'Clinical', 400 + i)),
  ];
  assert.deepEqual(fieldBreakdown(people), [
    { field: 'Cognitive', count: 12 }, { field: 'Social', count: 5 }, { field: 'Clinical', count: 3 }]);
  assert.equal(formatBreakdown(fieldBreakdown(people)), '12 cognitive, 5 social, 3 clinical');
});

test('field breakdown: ties by name, missing field last, acronyms kept, long tails summed', () => {
  const people = [person('a', 'Social', 1), person('b', 'Clinical', 2), person('c', '', 3),
    person('d', 'Computer Science / AI', 4), person('e', 'Computer Science / AI', 5)];
  assert.equal(formatBreakdown(fieldBreakdown(people)),
    '2 computer science / AI, 1 clinical, 1 social, 1 field not given');
  const many = ['A1', 'B1', 'C1', 'D1', 'E1', 'F1', 'G1'].map((f, i) => person(`p${i}`, `Field ${f}`, 500 + i));
  assert.equal(formatBreakdown(fieldBreakdown(many), 5),
    '1 field a1, 1 field b1, 1 field c1, 1 field d1, 1 field e1, 2 in 2 other fields');
  assert.equal(formatBreakdown([]), '');
});

test('backers: everyone counted for an entry, by family name, nobody else', () => {
  const signatories = [
    { name: 'Zoe Adams', affiliation: '', field: 'Social', orcid: A, backed: ['morality'] },
    { name: 'Al Brown', affiliation: '', field: 'Cognitive', orcid: B, backed: ['morality'] },
    { name: 'Cy Cole', affiliation: '', field: 'Clinical', orcid: C, backed: ['intelligence'] },
  ];
  const map = buildMap(PROBLEMS, signatories, []);
  const morality = map.find((e) => e.label === 'Morality');
  const backers = backersOf(morality, signatories);
  assert.deepEqual(backers.map((b) => b.name), ['Zoe Adams', 'Al Brown']);
  assert.equal(backers.length, morality.count);
  assert.equal(formatBreakdown(fieldBreakdown(backers)), '1 cognitive, 1 social');
});

test('every suggestion under a merged label is shown, oldest first, with its suggester', () => {
  const sigRows = [SIG_HEAD, ['Ada A', '', 'Cognitive', A, ''], ['Ben B', '', 'Social', B, ''], ['Cy C', '', 'Clinical', C, '']];
  const sugRows = [SUG_HEAD,
    [A, 'Mental Time Travel', 'First text', 'First finish line'],
    [B, 'mental time-travel', 'Second text', ''],
    [C, 'MENTAL TIME TRAVEL', 'Third text', 'Third finish line'],
    [D, 'Mental Time Travel', 'Not a signatory', ''],
    [A, 'Something Else', 'Other label', ''],
  ];
  const { signatories } = parseSignatures(sigRows, PROBLEMS);
  const suggestions = parseSuggestions(sugRows);
  const entry = buildMap(PROBLEMS, signatories, suggestions).find((e) => e.key === 'mental time travel');
  const listed = suggestionsFor(entry.key, suggestions, signatories);
  assert.deepEqual(listed.map((g) => [g.name, g.description, g.finishLine]), [
    ['Ada A', 'First text', 'First finish line'],
    ['Ben B', 'Second text', ''],
    ['Cy C', 'Third text', 'Third finish line'],
  ]);
  assert.equal(entry.count, 3, 'the board counts the same three people');
});

test('suggestions merged into one of the eleven are listed under it', () => {
  const signatories = [{ name: 'Ada A', affiliation: '', field: 'Cognitive', orcid: A, backed: [] }];
  const suggestions = parseSuggestions([SUG_HEAD, [A, 'consciousness', 'Why feel at all?', 'A test']]);
  const listed = suggestionsFor('consciousness', suggestions, signatories);
  assert.deepEqual(listed.map((g) => g.description), ['Why feel at all?']);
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

// ------------------------------------------------- front-page strip ---

const signers = (n) => [SIG_HEAD, ...Array.from({ length: n }, (_, i) => [`Person ${i + 1}`, `Uni ${i + 1}`, 'Cognitive', id(1000 + i), ''])];

test('front-page strip: hidden below 5 approved signatures, shown from 5', () => {
  assert.equal(STRIP_MIN, 5);
  for (const n of [0, 1, 4]) assert.equal(signedStrip(parseSignatures(signers(n), PROBLEMS).signatories), null, `${n} signatures`);
  const five = signedStrip(parseSignatures(signers(5), PROBLEMS).signatories);
  assert.equal(five.count, 5);
  assert.deepEqual(five.recent.map((s) => s.name), ['Person 5', 'Person 4', 'Person 3', 'Person 2', 'Person 1']);
  assert.equal(signedStrip(undefined), null);
});

test('front-page strip: the twelve most recent, newest first, and the full count', () => {
  assert.equal(STRIP_NAMES, 12);
  const strip = signedStrip(parseSignatures(signers(150), PROBLEMS).signatories);
  assert.equal(strip.count, 150);
  assert.equal(strip.recent.length, 12);
  assert.equal(strip.recent[0].name, 'Person 150');
  assert.equal(strip.recent[11].name, 'Person 139');
  assert.equal(strip.recent[0].affiliation, 'Uni 150');
});

test('front-page strip counts like the response page: one per iD, invalid iDs left out', () => {
  const rows = [...signers(5),
    ['Person 2 (corrected)', 'New Uni', 'Social', id(1001), ''], // same iD as Person 2: replaces it
    ['No iD', 'X', 'Social', '1234', ''], // invalid: left out
  ];
  const { signatories } = parseSignatures(rows, PROBLEMS);
  const strip = signedStrip(signatories);
  assert.equal(strip.count, signatories.length);
  assert.equal(strip.count, 5);
  assert.equal(strip.recent[0].name, 'Person 2 (corrected)', 'a resubmission counts as their latest entry');
  assert.ok(!strip.recent.some((s) => s.name === 'Person 2' || s.name === 'No iD'));
});

// ---------------------------------------------- suggesting without signing ---

const SIGNS_HEAD = [...SIG_HEAD, 'Signs'];
const SIGNS_NO = 'No';
const threeKinds = () => {
  const { signatories, nonSigners } = parseSignatures([SIGNS_HEAD,
    ['Signed Only', 'U1', 'Social', A, 'Consciousness, Morality', 'Yes'],
    ['Signed Suggested', 'U2', 'Clinical', B, 'Consciousness', 'Yes'],
    ['Suggested Only', 'U3', 'Cognitive', C, 'Morality, Consciousness', SIGNS_NO], // backed answer ignored
  ], PROBLEMS);
  const suggestions = parseSuggestions([SUG_HEAD,
    [B, 'Memory Limits', 'b', 'b'],
    [C, 'Dream Function', 'c', 'c'],
    [C, 'consciousness', 'c2', 'c2'], // merges into the article's Consciousness
  ]);
  return { signatories, nonSigners, suggestions };
};

test('signing answer in the public tab: No, or blank/Yes', () => {
  assert.equal(parseSigns('No'), false);
  assert.equal(parseSigns('No, I only want to suggest a problem'), false);
  assert.equal(parseSigns('Yes'), true);
  assert.equal(parseSigns(''), true);
  assert.equal(parseSigns(undefined), true);
});

test('people who only suggest are listed apart and never counted as signatories', () => {
  const { signatories, nonSigners } = threeKinds();
  assert.deepEqual(signatories.map((s) => s.name), ['Signed Only', 'Signed Suggested']);
  assert.deepEqual(nonSigners.map((s) => s.name), ['Suggested Only']);
  assert.deepEqual(nonSigners[0].backed, [], 'their "problems backed" answer is ignored');
  assert.equal(signedStrip([...signatories, ...signatories, ...signatories]).count, 6, 'the strip counts signatories only');
});

test('a non-signer\'s suggestion still appears on the board, but their backing does not count', () => {
  const { signatories, nonSigners, suggestions } = threeKinds();
  const map = buildMap(PROBLEMS, signatories, suggestions, [], nonSigners);
  assert.equal(countOf(map, 'Dream Function'), 1);
  assert.equal(countOf(map, 'Memory Limits'), 1);
  assert.equal(countOf(map, 'Morality'), 1, 'only Signed Only: the non-signer\'s Morality tick is ignored');
  assert.equal(countOf(map, 'Consciousness'), 3, 'two signers backed it, the non-signer suggested it');
  // Without the non-signer list, their suggestions are left out (as before).
  assert.equal(countOf(buildMap(PROBLEMS, signatories, suggestions), 'Dream Function'), undefined);
});

test('what each person did: Signed, Backs, Suggested', () => {
  const { signatories, nonSigners, suggestions } = threeKinds();
  const map = buildMap(PROBLEMS, signatories, suggestions, [], nonSigners);
  const labels = (xs) => xs.map((x) => x.label);
  const [only, both] = signatories;
  const a = activityOf(only, suggestions, map);
  assert.equal(a.signed, true);
  assert.deepEqual(labels(a.backs), ['Consciousness', 'Morality']);
  assert.deepEqual(a.suggested, []);
  const b = activityOf(both, suggestions, map);
  assert.deepEqual([b.signed, labels(b.backs), labels(b.suggested)], [true, ['Consciousness'], ['Memory Limits']]);
  const c = activityOf(nonSigners[0], suggestions, map);
  assert.deepEqual([c.signed, labels(c.backs), labels(c.suggested)], [false, [], ['Dream Function', 'Consciousness']]);
});

test('problem links: each problem has an address that opens its details', () => {
  for (const p of PROBLEMS) {
    const key = labelKey(p.title);
    assert.equal(keyFromHash(problemHash(key)), key, p.title);
  }
  assert.equal(keyFromHash('#signatories'), null);
  assert.equal(keyFromHash('#problem=<script>'), null);
});

// ------------------------------- a signatory who later only suggests ---

const P = id(77);
const signedRow = (backed, name = 'Josiah Carberry') => [name, 'Uni', 'Social', P, backed, 'Yes'];
const noRow = (backed = 'Intelligence') => ['Josiah Carberry', 'Uni', 'Social', P, backed, 'No'];
const two = parseSuggestions([SUG_HEAD, [P, 'Dream Function', 'd', 'd'], [P, 'Placebo Response', 'p', 'p']]);
const one = parseSuggestions([SUG_HEAD, [P, 'Dream Function', 'd', 'd']]);

test('signed, then a No row with a suggestion: still a signatory, backing kept, suggestion added', () => {
  const { signatories, nonSigners } = parseSignatures([SIGNS_HEAD, signedRow('Consciousness, Morality'), noRow()], PROBLEMS);
  assert.deepEqual(signatories.map((s) => s.name), ['Josiah Carberry']);
  assert.deepEqual(nonSigners, []);
  const map = buildMap(PROBLEMS, signatories, one, [], nonSigners);
  assert.equal(countOf(map, 'Consciousness'), 1);
  assert.equal(countOf(map, 'Morality'), 1);
  assert.equal(countOf(map, 'Intelligence'), 0, 'the No row\'s ticks are ignored');
  assert.equal(countOf(map, 'Dream Function'), 1);
  const did = activityOf(signatories[0], one, map);
  assert.deepEqual([did.signed, did.backs.map((x) => x.label), did.suggested.map((x) => x.label)],
    [true, ['Consciousness', 'Morality'], ['Dream Function']]);
});

test('No first, then signed: a signatory with the signed row\'s backing and the earlier suggestion', () => {
  const { signatories, nonSigners } = parseSignatures([SIGNS_HEAD, noRow('Morality'), signedRow('Consciousness, Intelligence')], PROBLEMS);
  assert.equal(signatories.length, 1);
  assert.deepEqual(nonSigners, []);
  const map = buildMap(PROBLEMS, signatories, one, [], nonSigners);
  assert.deepEqual(activityOf(signatories[0], one, map).backs.map((x) => x.label), ['Consciousness', 'Intelligence']);
  assert.equal(countOf(map, 'Morality'), 0);
  assert.equal(countOf(map, 'Dream Function'), 1);
});

test('signed, No, signed again, No again: details from the latest signed row, both suggestions shown', () => {
  const rows = [SIGNS_HEAD, signedRow('Morality', 'J. Carberry'), noRow(), signedRow('Consciousness, Intelligence'), noRow()];
  const { signatories, nonSigners } = parseSignatures(rows, PROBLEMS);
  assert.deepEqual([signatories.length, nonSigners.length, signatories[0].name], [1, 0, 'Josiah Carberry']);
  const map = buildMap(PROBLEMS, signatories, two, [], nonSigners);
  const did = activityOf(signatories[0], two, map);
  assert.deepEqual(did.backs.map((x) => x.label), ['Consciousness', 'Intelligence']);
  assert.deepEqual(did.suggested.map((x) => x.label).sort(), ['Dream Function', 'Placebo Response']);
  assert.equal(countOf(map, 'Morality'), 0, 'replaced by the later signed row');
});

test('signed, then No, with the signed row unticked: not a signatory', () => {
  // The unticked row never reaches the public tab, so only the No row is there.
  const { signatories, nonSigners } = parseSignatures([SIGNS_HEAD, noRow()], PROBLEMS);
  assert.deepEqual(signatories, []);
  assert.deepEqual(nonSigners.map((s) => s.name), ['Josiah Carberry']);
  assert.deepEqual(nonSigners[0].backed, []);
});
