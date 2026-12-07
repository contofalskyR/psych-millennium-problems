// Tests for reading the public CSV and preparing the signature list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCsv } from '../src/assets/js/csv.js';
import {
  rowsToRecords, makeRecord, dedupeByOrcid, prepare, filterSignatures, fieldCounts,
} from '../src/assets/js/signatures.js';

const HEADER = 'Name,Affiliation,Field,ORCID iD,Nomination title,Nomination description,Nomination solved when';

test('CSV: quotes, commas and line breaks inside cells, CRLF, byte-order mark', () => {
  const text = '﻿a,b\r\n"x, y","he said ""hi"""\r\n"two\nlines",z\r\n';
  assert.deepEqual(parseCsv(text), [['a', 'b'], ['x, y', 'he said "hi"'], ['two\nlines', 'z']]);
});

test('CSV: no trailing newline, empty cells', () => {
  assert.deepEqual(parseCsv('a,,c\n,,'), [['a', '', 'c'], ['', '', '']]);
});

test('records: columns found by name, not position', () => {
  const rows = parseCsv('ORCID iD,name,FIELD\n0000-0002-1825-0097,Ada,Cognitive science\n');
  const [r] = rowsToRecords(rows);
  assert.equal(r.name, 'Ada');
  assert.equal(r.field, 'Cognitive science');
  assert.equal(r.orcid, '0000-0002-1825-0097');
  assert.equal(r.affiliation, '');
  assert.equal(r.verification, 'self-reported');
  assert.equal(r.verified, false);
});

test('records: missing Name column gives a clear error', () => {
  assert.throws(() => rowsToRecords(parseCsv('Affiliation,ORCID iD\nX,Y\n')), /"name" column/);
});

test('records: blank rows (what an empty public tab looks like) are skipped', () => {
  const rows = parseCsv(`${HEADER}\n,,,,,,\n`);
  assert.deepEqual(rowsToRecords(rows), []);
});

test('records: an invalid iD is kept as null, never shown as a link', () => {
  const [r] = rowsToRecords(parseCsv(`${HEADER}\nBo,U,Field,1234-5678,,,\n`));
  assert.equal(r.orcid, null);
});

test('records: nomination only when it has a title', () => {
  const rows = parseCsv(`${HEADER}\nA,U,F,0000-0002-1825-0097,,stray text,\nB,U,F,0000-0001-5109-3700,Title,Desc,Criteria\n`);
  const [a, b] = rowsToRecords(rows);
  assert.equal(a.nomination, null);
  assert.deepEqual(b.nomination, { title: 'Title', description: 'Desc', solvedWhen: 'Criteria' });
});

test('dedupe: same iD twice -> only the most recent entry, counted once', () => {
  const rows = parseCsv([
    HEADER,
    'Ada Old,Old Uni,F,0000-0002-1825-0097,Old problem,,',
    'Bo,U,F,0000-0001-5109-3700,,,',
    'Ada New,New Uni,F,https://orcid.org/0000-0002-1825-0097,,,', // same iD, different spelling
  ].join('\n'));
  const { signatures, count, nominations } = prepare(rowsToRecords(rows));
  assert.equal(count, 2);
  assert.deepEqual(signatures.map((s) => s.name), ['Bo', 'Ada New']);
  // "Show only the most recent entry": the older entry's nomination goes too.
  assert.equal(nominations.length, 0);
});

test('dedupe: entries without a valid iD are each kept', () => {
  const recs = [makeRecord({ name: 'X', orcid: 'bad' }, 0), makeRecord({ name: 'X', orcid: '' }, 1)];
  assert.equal(dedupeByOrcid(recs).length, 2);
});

test('the sample data used for previews loads cleanly', () => {
  const text = readFileSync(new URL('./fixtures/sample-signatures.csv', import.meta.url), 'utf8');
  const { count, nominations, signatures } = prepare(rowsToRecords(parseCsv(text)));
  assert.ok(count > 5);
  assert.ok(nominations.length >= 1);
  assert.ok(signatures.some((s) => s.orcid === null), 'sample includes one bad iD');
});

test('Phase 2 records keep their own label', () => {
  const r = makeRecord({ name: 'A', orcid: '0000-0002-1825-0097', verification: 'orcid-authenticated', verified: true }, 0);
  assert.equal(r.verification, 'orcid-authenticated');
  assert.equal(r.verified, true);
  const s = makeRecord({ name: 'A', orcid: '0000-0002-1825-0097', verified: true }, 0);
  assert.equal(s.verified, false, 'self-reported can never be marked verified');
});

test('search ignores case and accents; field filter is exact', () => {
  const sigs = [
    makeRecord({ name: 'Jürgen Müller', affiliation: 'ETH Zürich', field: 'Neuroscience' }, 0),
    makeRecord({ name: 'Ana Ruiz', affiliation: 'UNAM', field: 'Social psychology' }, 1),
  ];
  assert.equal(filterSignatures(sigs, { query: 'muller zurich' }).length, 1);
  assert.equal(filterSignatures(sigs, { field: 'Neuroscience' })[0].name, 'Jürgen Müller');
  assert.equal(filterSignatures(sigs, { query: 'ana', field: 'Neuroscience' }).length, 0);
  assert.deepEqual(fieldCounts([...sigs, sigs[1]]).map((f) => f.field), ['Social psychology', 'Neuroscience']);
});
