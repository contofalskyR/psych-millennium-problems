// Tests for the brigading checks in setup/google-setup.gs. The script's pure
// functions are loaded as they are (no Google services needed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../setup/google-setup.gs', import.meta.url), 'utf8');
const gs = vm.createContext({});
vm.runInContext(`${source}\nthis.MARK = MARK; this.ORCID_API_FOR_TEST = ORCID_API;`, gs);
const { orcidId_, orcidChecksumOk_, normName_, recordFacts_, nameMatch_, showsText_, lookupCells_, checkColumn_, MARK } = gs;

const CARBERRY = '0000-0002-1825-0097'; // ORCID's public example record
const record = ({ given = 'Josiah', family = 'Carberry', credit, others = [], emp = 2, edu = 0, works = 6 } = {}) => ({
  person: {
    name: {
      'given-names': given ? { value: given } : null,
      'family-name': family ? { value: family } : null,
      'credit-name': credit ? { value: credit } : null,
    },
    'other-names': { 'other-name': others.map((content) => ({ content })) },
  },
  'activities-summary': {
    employments: { 'affiliation-group': Array(emp).fill({}) },
    educations: { 'affiliation-group': Array(edu).fill({}) },
    works: { group: Array(works).fill({}) },
  },
});
const plain = (x) => JSON.parse(JSON.stringify(x)); // results come from another realm

test('iD: bare or as a link, checksum checked', () => {
  assert.equal(orcidId_(CARBERRY), CARBERRY);
  assert.equal(orcidId_(` https://orcid.org/${CARBERRY} `), CARBERRY);
  assert.equal(orcidId_('0000000218250097'), CARBERRY);
  assert.equal(orcidId_('not an id'), '');
  assert.ok(orcidChecksumOk_(CARBERRY));
  assert.ok(orcidChecksumOk_('0000-0002-1694-233X'));
  assert.ok(!orcidChecksumOk_('0000-0002-1825-0098'), 'one digit off fails');
});

test('names: case, accents and punctuation ignored, any script kept', () => {
  assert.equal(normName_('  José  Ñúñez-García '), 'jose nunez garcia');
  assert.equal(normName_('O’Brien'), 'o brien');
  assert.equal(normName_('王小明'), '王小明');
  assert.equal(normName_('Müller'), 'muller');
});

test('name match: Yes, Partly or No', () => {
  const facts = recordFacts_(record({ given: 'José', family: 'Núñez', others: ['Pepe Nunez'] }));
  assert.equal(nameMatch_('jose nunez', facts), 'Yes', 'case and accents');
  assert.equal(nameMatch_('Núñez, José', facts), 'Yes', 'family name first');
  assert.equal(nameMatch_('Pepe Nunez', facts), 'Yes', 'one of the record\'s other names');
  assert.equal(nameMatch_('José A. Núñez', facts), 'Partly', 'extra middle initial');
  assert.equal(nameMatch_('J. Núñez', facts), 'Partly', 'initial only');
  assert.equal(nameMatch_('Maria Núñez', facts), 'No');
  assert.equal(nameMatch_('José Smith', facts), 'No');
  assert.equal(nameMatch_('', facts), 'No');
  const credit = recordFacts_(record({ given: 'Josiah', family: 'Carberry', credit: 'Josiah S. Carberry' }));
  assert.equal(nameMatch_('Josiah S Carberry', credit), 'Yes', 'published name');
});

test('what the record shows', () => {
  assert.equal(showsText_(recordFacts_(record())), 'Yes: 2 employments, 6 works');
  assert.equal(showsText_(recordFacts_(record({ emp: 0, edu: 1, works: 1 }))), 'Yes: 1 education entry, 1 work');
  assert.equal(showsText_(recordFacts_(record({ emp: 0, edu: 2, works: 0 }))), 'Yes: 2 education entries');
  assert.equal(showsText_(recordFacts_(record({ emp: 0, edu: 0, works: 0 }))), 'No');
  assert.equal(showsText_(recordFacts_({})), 'No', 'an empty answer');
});

test('lookup results become the three cells', () => {
  assert.deepEqual(plain(lookupCells_(200, record(), 'Josiah Carberry')), ['Josiah Carberry', 'Yes', 'Yes: 2 employments, 6 works']);
  assert.deepEqual(plain(lookupCells_(404, null, 'x')), [MARK.missing, '', '']);
  assert.deepEqual(plain(lookupCells_(409, null, 'x')), [MARK.locked, '', '']);
  assert.deepEqual(plain(lookupCells_(503, null, 'x')), [MARK.error, '', '']);
  assert.deepEqual(plain(lookupCells_(200, record({ given: '', family: '' }), 'x')), [MARK.hidden, 'No', 'Yes: 2 employments, 6 works']);
});

test('Check says OK only when all four conditions hold, and otherwise why', () => {
  const ok = { orcid: CARBERRY, approved: false, orcidName: 'Josiah Carberry', match: 'Yes', shows: 'Yes: 6 works' };
  const rows = [
    ok,
    { ...ok, orcid: '0000-0002-1825-0098', orcidName: MARK.badId, match: '', shows: '' },
    { ...ok, orcid: '0000-0001-5109-3700', match: 'No' },
    { ...ok, orcid: '0000-0001-5109-3700', match: 'Partly' },
    { ...ok, orcid: '0000-0001-5109-3700', shows: 'No' },
    { ...ok, orcid: '0000-0001-5109-3700', orcidName: MARK.missing, match: '', shows: '' },
    { ...ok, orcid: '0000-0001-5109-3700', orcidName: '', match: '', shows: '' },
    { ...ok, orcid: '0000-0001-5109-3700', orcidName: MARK.error, match: '', shows: '' },
    { ...ok, orcid: '0000-0001-5109-3700', match: 'No', shows: 'No' },
    { orcid: '', approved: false, orcidName: '', match: '', shows: '' },
  ];
  assert.deepEqual(plain(checkColumn_(rows)), [
    'OK',
    'iD fails its checksum (typo or made up)',
    'name does not match ORCID',
    'name only partly matches ORCID',
    'ORCID record shows no affiliation or work',
    'no ORCID record with this iD',
    'waiting for the ORCID lookup',
    'ORCID not reached yet (retries hourly)',
    'name does not match ORCID; ORCID record shows no affiliation or work',
    '',
  ]);
});

test('Check flags an iD already approved in another row (a resubmission or a duplicate)', () => {
  const row = (approved) => ({ orcid: CARBERRY, approved, orcidName: 'Josiah Carberry', match: 'Yes', shows: 'Yes: 6 works' });
  assert.deepEqual(plain(checkColumn_([row(true), row(false)])), ['OK', 'iD already approved in row 2']);
  assert.deepEqual(plain(checkColumn_([row(false), row(false)])), ['OK', 'OK'], 'nothing approved yet');
  assert.deepEqual(plain(checkColumn_([row(true), row(true), row(false)])),
    ['iD already approved in row 3', 'iD already approved in row 2', 'iD already approved in row 2, 3']);
  const link = { ...row(false), orcid: `https://orcid.org/${CARBERRY}` };
  assert.deepEqual(plain(checkColumn_([row(true), link])), ['OK', 'iD already approved in row 2'], 'same iD typed as a link');
});

test('nothing is ever approved automatically', () => {
  // No code writes values into the two approval columns (only tick-box validation).
  const writes = source.split('\n').filter((l) => /c\.(sig|sug)\b/.test(l) && /\.setValues?\(/.test(l));
  assert.deepEqual(writes, []);
  assert.ok(!/setValue\(\s*true\s*\)/.test(source) && !/\[\s*true\s*\]/.test(source));
});

test('the script may only contact ORCID: manifest limit and every fetch', () => {
  const manifest = JSON.parse(readFileSync(new URL('../setup/appsscript.json', import.meta.url), 'utf8'));
  assert.deepEqual(manifest.urlFetchWhitelist, ['https://pub.orcid.org/']);
  assert.equal(manifest.runtimeVersion, 'V8');
  assert.equal(gs.ORCID_API_FOR_TEST, 'https://pub.orcid.org/v3.0/');
  // Every fetch goes to ORCID_API, except the deliberate example.com probe in checkFetchLimit.
  const fetches = source.match(/UrlFetchApp\.fetch(All)?\([^)]*/g);
  for (const f of fetches) assert.ok(/ORCID_API|batch\.map|example\.com/.test(f), f);
  const urls = source.match(/url:\s*[^,]+/g) || [];
  for (const u of urls) assert.ok(u.includes('ORCID_API'), u);
});
