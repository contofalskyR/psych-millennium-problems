// Tests for the brigading checks in setup/google-setup.gs. The script's pure
// functions are loaded as they are (no Google services needed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../setup/google-setup.gs', import.meta.url), 'utf8');
const gs = vm.createContext({});
vm.runInContext(`${source}\nthis.MARK = MARK; this.ORCID_API_FOR_TEST = ORCID_API; this.Q = Q; this.SIGN_YES = SIGN_YES; this.SIGN_NO = SIGN_NO; this.COL_SIGNED_IN = COL_SIGNED_IN; this.SIGNIN_CODE_PATTERN = SIGNIN_CODE_PATTERN;`, gs);
const { orcidId_, orcidChecksumOk_, normName_, recordFacts_, nameMatch_, showsText_, lookupCells_, checkColumn_, MARK,
  signs_, publicRows_, Q, SIGN_YES, SIGN_NO, signinStatus_, signinNameMatch_, signinEntries_, responseKey_, recordAgeDays_ } = gs;

const CARBERRY = '0000-0002-1825-0097'; // ORCID's public example record
// Carberry's public record was created on 2012-11-12 (history.submission-date).
const CREATED = Date.parse('2012-11-12T12:31:16Z');
const record = ({ given = 'Josiah', family = 'Carberry', credit, others = [], emp = 2, edu = 0, works = 6, created = CREATED } = {}) => ({
  history: created === null ? null : { 'creation-method': 'WEBSITE', 'submission-date': { value: created } },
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

const AT = Date.parse('2026-12-14T10:00:00Z'); // when the response arrived
const DAY = 86400000;
test('what the record shows, with its age counted to the response', () => {
  const OLD = '; record created 2012-11-12, 14 years before this response';
  assert.equal(showsText_(recordFacts_(record()), AT), 'Yes: 2 employments, 6 works' + OLD);
  assert.equal(showsText_(recordFacts_(record({ emp: 0, edu: 1, works: 1 })), AT), 'Yes: 1 education entry, 1 work' + OLD);
  assert.equal(showsText_(recordFacts_(record({ emp: 0, edu: 2, works: 0 })), AT), 'Yes: 2 education entries' + OLD);
  assert.equal(showsText_(recordFacts_(record({ emp: 0, edu: 0, works: 0 })), AT), 'No' + OLD);
  assert.equal(showsText_(recordFacts_(record({ created: AT - 3 * DAY - 5000 })), AT),
    'Yes: 2 employments, 6 works; record created 2026-12-11, 3 days before this response');
  assert.equal(showsText_(recordFacts_(record({ created: AT - DAY })), AT).split('; ')[1], 'record created 2026-12-13, 1 day before this response');
  assert.equal(showsText_(recordFacts_(record({ created: null })), AT), 'Yes: 2 employments, 6 works; record creation date not public');
  assert.equal(showsText_(recordFacts_({}), AT), 'No; record creation date not public', 'an empty answer');
  for (const bad of [{ value: 'x' }, { value: -5 }, null, { value: null }]) {
    assert.equal(recordFacts_({ history: { 'submission-date': bad } }).created, null, JSON.stringify(bad));
  }
});

test('record age is read back from "ORCID shows" and counted to the response', () => {
  const shows = 'Yes: 6 works; record created 2026-12-11, 3 days before this response';
  assert.equal(recordAgeDays_(shows, AT), 3);
  assert.equal(recordAgeDays_(shows, new Date(AT + 60 * DAY)), 63, 'from the response time, not today');
  assert.equal(recordAgeDays_('Yes: 6 works', AT), null, 'filled in before ages were shown');
  assert.equal(recordAgeDays_('Yes: 6 works; record creation date not public', AT), null);
  assert.equal(recordAgeDays_(shows, null), null, 'no timestamp');
});

test('lookup results become the three cells', () => {
  const SHOWS = 'Yes: 2 employments, 6 works; record created 2012-11-12, 14 years before this response';
  assert.deepEqual(plain(lookupCells_(200, record(), 'Josiah Carberry', AT)), ['Josiah Carberry', 'Yes', SHOWS]);
  assert.deepEqual(plain(lookupCells_(404, null, 'x')), [MARK.missing, '', '']);
  assert.deepEqual(plain(lookupCells_(409, null, 'x')), [MARK.locked, '', '']);
  assert.deepEqual(plain(lookupCells_(503, null, 'x')), [MARK.error, '', '']);
  assert.deepEqual(plain(lookupCells_(200, record({ given: '', family: '' }), 'x', AT)), [MARK.hidden, 'No', SHOWS]);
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
  const row = (approved, backed = 2) => ({ orcid: CARBERRY, approved, orcidName: 'Josiah Carberry', match: 'Yes', shows: 'Yes: 6 works', backed });
  assert.deepEqual(plain(checkColumn_([row(true, 11), row(false, 2)])),
    ['OK', 'replaces row 2 (row 2 backs 11 problems, this row backs 2 problems)']);
  assert.deepEqual(plain(checkColumn_([row(false), row(false)])), ['OK', 'OK'], 'nothing approved yet');
  assert.deepEqual(plain(checkColumn_([row(true, 3), row(true, 1), row(false, 0)])), [
    'is replaced by row 3, which is newer (row 3 backs 1 problem, this row backs 3 problems)',
    'replaces row 2 (row 2 backs 3 problems, this row backs 1 problem)',
    'replaces row 2 (row 2 backs 3 problems, this row backs 0 problems); replaces row 3 (row 3 backs 1 problem, this row backs 0 problems)',
  ]);
  const link = { ...row(false), orcid: `https://orcid.org/${CARBERRY}` };
  assert.deepEqual(plain(checkColumn_([row(true, 2), link])),
    ['OK', 'replaces row 2 (row 2 backs 2 problems, this row backs 2 problems)'], 'same iD typed as a link');
});

test('Check explains a second entry that answers No: the signature stays', () => {
  const base = { orcid: CARBERRY, orcidName: 'Josiah Carberry', match: 'Yes', shows: 'Yes: 6 works' };
  const yes = (approved, backed = 2) => ({ ...base, approved, signs: true, suggests: false, backed });
  const no = (approved) => ({ ...base, approved, signs: false, suggests: true, backed: 3 });
  assert.deepEqual(plain(checkColumn_([yes(true), no(false)])),
    ['OK', 'already signed in row 2: approving this adds the suggestion and keeps the signature']);
  assert.deepEqual(plain(checkColumn_([no(true), yes(false)])),
    ['OK', 'already suggested without signing in row 2: approving this makes them a signatory and keeps that suggestion']);
  assert.deepEqual(plain(checkColumn_([no(true), no(false)])),
    ['OK', 'iD already approved in row 2 (another suggestion without signing)']);
  assert.deepEqual(plain(checkColumn_([yes(false), no(false)])), ['OK', 'OK'], 'an unticked signature is not "already signed"');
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
  // Requests built for fetchAll ({ url: … }); prefillDetails_ only splits a form address.
  const urls = (source.match(/url:\s*[^,]+/g) || []).filter((u) => !u.startsWith('url: url.split'));
  for (const u of urls) assert.ok(u.includes('ORCID_API'), u);
});

// ------------------------------------------- suggesting without signing ---

// A private sheet as the form fills it, with the private columns that must never leave it.
const HEAD = ['Timestamp', Q.name, Q.affiliation, Q.field, Q.stage, Q.orcid, Q.signs, Q.consent, Q.backed,
  Q.shortName, Q.description, Q.finishLine, Q.email, 'Signature approved', 'Suggestion approved', 'Map label',
  'ORCID name', 'Name matches', 'ORCID shows', 'Check'];
const response = ({ name, orcid, signs = SIGN_YES, backed = 'Consciousness', short = '', sig = false, sug = false }) => [
  '2026-12-13', name, 'Uni', 'Social', 'PhD student', orcid, signs, 'yes', backed,
  short, short ? 'Why it matters' : '', short ? 'A finish line' : '', `${name}@example.com`, sig, sug, short,
  name, 'Yes', 'Yes: 1 work', 'OK'];

test('signing answer: only an explicit No means not signing', () => {
  assert.equal(signs_(SIGN_YES), true);
  assert.equal(signs_(SIGN_NO), false);
  assert.equal(signs_(''), true, 'answered before the question existed');
  assert.equal(signs_(undefined), true);
  assert.equal(signs_('Not sure'), true, 'only the word No counts as No');
});

test('public tabs: who is published, and with which columns', () => {
  const { sigs, sugs } = plain(publicRows_([HEAD,
    response({ name: 'Signed only', orcid: '0000-0002-1825-0097', sig: true }),
    response({ name: 'Signed and suggested', orcid: '0000-0001-5109-3700', short: 'Memory Limits', sig: true, sug: true }),
    response({ name: 'Suggested only', orcid: '0000-0002-1694-233X', signs: SIGN_NO, backed: 'Morality, Consciousness', short: 'Dream Function', sug: true }),
    response({ name: 'No, not approved', orcid: '0000-0003-1415-9269', signs: SIGN_NO, short: 'Pending Idea' }),
    response({ name: 'No, ticked the wrong box', orcid: '0000-0002-9079-593X', signs: SIGN_NO, short: 'Wrong Box', sig: true }),
    response({ name: 'No, nothing suggested', orcid: '0000-0001-2345-6789', signs: SIGN_NO, sug: true }),
    response({ name: 'Yes, suggestion only ticked', orcid: '0000-0002-7183-4567', short: 'Half Ticked', sug: true }),
  ]));
  assert.deepEqual(sigs, [
    ['Name', 'Affiliation', 'Field', 'ORCID iD', 'Problems backed', 'Signs', 'Verified'],
    ['Signed only', 'Uni', 'Social', '0000-0002-1825-0097', 'Consciousness', 'Yes', 'No'],
    ['Signed and suggested', 'Uni', 'Social', '0000-0001-5109-3700', 'Consciousness', 'Yes', 'No'],
    ['Suggested only', 'Uni', 'Social', '0000-0002-1694-233X', '', 'No', 'No'],
  ], 'a non-signer\'s "problems backed" answer is never published');
  assert.deepEqual(sugs, [
    ['ORCID iD', 'Map label', 'Description', 'What would count as solving it'],
    ['0000-0001-5109-3700', 'Memory Limits', 'Why it matters', 'A finish line'],
    ['0000-0002-1694-233X', 'Dream Function', 'Why it matters', 'A finish line'],
  ]);
  const published = JSON.stringify([sigs, sugs]);
  for (const secret of ['example.com', 'PhD student', '2026-12-13', 'Pending Idea', 'Wrong Box', 'Half Ticked', 'OK', 'Yes: 1 work']) {
    assert.ok(!published.includes(secret), `${secret} must stay private`);
  }
});

test('public tabs: a sheet from before the question existed counts everyone as signing', () => {
  const head = HEAD.filter((h) => h !== Q.signs);
  const row = response({ name: 'Early', orcid: '0000-0002-1825-0097', sig: true }).filter((_, i) => HEAD[i] !== Q.signs);
  assert.deepEqual(plain(publicRows_([head, row])).sigs[1], ['Early', 'Uni', 'Social', '0000-0002-1825-0097', 'Consciousness', 'Yes', 'No']);
});

test('check column: someone who neither signs nor suggests is flagged', () => {
  const ok = { orcid: '0000-0002-1825-0097', approved: false, orcidName: 'Josiah Carberry', match: 'Yes', shows: 'Yes: 1 work' };
  assert.deepEqual(plain(checkColumn_([
    { ...ok, signs: false, suggests: false },
    { ...ok, orcid: '0000-0001-5109-3700', signs: false, suggests: true },
  ])), ['does not sign and suggests no problem: nothing to show', 'OK']);
});

test('a later No row is published as its own row: the site, not the sync, keeps the signature', () => {
  const { sigs, sugs } = plain(publicRows_([HEAD,
    response({ name: 'Josiah Carberry', orcid: CARBERRY, backed: 'Consciousness, Morality', sig: true }),
    response({ name: 'Josiah Carberry', orcid: CARBERRY, signs: SIGN_NO, backed: 'Intelligence', short: 'Dream Function', sug: true }),
  ]));
  assert.deepEqual(sigs.slice(1).map((r) => [r[4], r[5]]), [['Consciousness, Morality', 'Yes'], ['', 'No']]);
  assert.deepEqual(sugs.slice(1).map((r) => r[1]), ['Dream Function']);
});

test('signed, then No, with the signed row unticked: only the No row is published, without backing', () => {
  const { sigs } = plain(publicRows_([HEAD,
    response({ name: 'Josiah Carberry', orcid: CARBERRY, backed: 'Consciousness, Morality', sig: false }),
    response({ name: 'Josiah Carberry', orcid: CARBERRY, signs: SIGN_NO, backed: 'Intelligence', short: 'Dream Function', sug: true }),
  ]));
  assert.deepEqual(sigs.slice(1), [['Josiah Carberry', 'Uni', 'Social', CARBERRY, '', 'No', 'No']]);
});

// ---------------------------------------------------- ORCID sign-in ---

const T0 = Date.parse('2026-12-14T10:00:00Z');
const KEY_A = `2026-12-14T10:10:00.000Z ${CARBERRY}`; // the response that used the code
const KEY_B = `2026-12-14T10:40:00.000Z ${CARBERRY}`; // a later response with the same code
const entry = (over = {}) => ({ fingerprint: 'f1', orcid: CARBERRY, name: 'Josiah Carberry', expires: T0 + 7200000, usedRow: 0, usedBy: '', sheetRow: 2, ...over });
const submitted = (over = {}) => ({ fingerprint: 'f1', orcid: CARBERRY, name: 'Josiah Carberry', submittedAt: T0 + 600000, row: 5, responseKey: KEY_A, ...over });
const status = (row, entries = [entry()]) => signinStatus_(row, entries).status;

test('Signed in with ORCID: Yes only for a known, unexpired, unused code, the same iD and a matching name', () => {
  assert.equal(status(submitted()), 'Yes');
  assert.equal(status(submitted({ name: 'J. Carberry' })), 'Yes', 'Partly counts');
  assert.equal(status(submitted({ name: 'carberry josiah' })), 'Yes');
  assert.equal(status(submitted({ orcid: `https://orcid.org/${CARBERRY}` })), 'Yes', 'same iD written as a link');
  assert.equal(status(submitted(), [entry({ usedRow: 5, usedBy: KEY_A })]), 'Yes', 'the response that used it, checked again');
  assert.equal(status(submitted({ row: 4 }), [entry({ usedRow: 5, usedBy: KEY_A })]), 'Yes', 'the same response after a row above was deleted');
});

test('Signed in with ORCID: says why when it is not Yes', () => {
  assert.equal(status(submitted({ fingerprint: '' })), 'No: iD typed, not signed in');
  assert.equal(status(submitted({ fingerprint: 'made-up' })), 'No: sign-in code unknown or expired');
  assert.equal(status(submitted(), []), 'No: sign-in code unknown or expired', 'entry already deleted');
  assert.equal(status(submitted({ submittedAt: T0 + 7200001 })), 'No: sign-in code expired');
  assert.equal(status(submitted({ responseKey: KEY_B }), [entry({ usedRow: 3, usedBy: KEY_A })]),
    'No: sign-in code already used by another response (in row 3 when it was checked)');
  assert.equal(status(submitted({ orcid: '0000-0001-5109-3700' })), 'No: iD changed after sign-in');
  assert.equal(status(submitted({ name: 'Someone Else' })), 'No: name typed differs from the name ORCID returned (Josiah Carberry)');
  assert.equal(status(submitted(), [entry({ name: '' })]), 'No: ORCID did not share a name at sign-in');
  assert.equal(status(submitted(), [entry({ expires: NaN })]), 'No: sign-in code expired', 'unreadable expiry is not trusted');
});

test('a code can\'t be used twice, even by a later response that lands on the same row number', () => {
  // Response A (row 5) used the code and was verified. A row above it is
  // deleted, so A moves to row 4, and the next response, B, lands on row 5.
  const e = entry({ usedRow: 5, usedBy: KEY_A });
  assert.equal(status(submitted({ row: 5, responseKey: KEY_B, submittedAt: T0 + 2400000 }), [e]),
    'No: sign-in code already used by another response (in row 5 when it was checked)');
  // A different iD at the same time is a different response too.
  assert.notEqual(responseKey_(new Date(T0), CARBERRY), responseKey_(new Date(T0), '0000-0001-5109-3700'));
  // The key is the same however the iD was written.
  assert.equal(responseKey_(new Date(T0), `https://orcid.org/${CARBERRY}`), responseKey_(new Date(T0), CARBERRY));
  assert.equal(responseKey_(new Date(T0), CARBERRY), `2026-12-14T10:00:00.000Z ${CARBERRY}`);
  // The first use is recorded: the result carries the key to store.
  assert.equal(signinStatus_(submitted(), [entry()]).responseKey, KEY_A);
});

test('the name check uses the existing name test against ORCID\'s single name string', () => {
  assert.equal(signinNameMatch_('Josiah Carberry', 'Josiah Carberry'), 'Yes');
  assert.equal(signinNameMatch_('JOSIAH CÁRBERRY', 'Josiah Carberry'), 'Yes', 'case and accents ignored');
  assert.equal(signinNameMatch_('J Carberry', 'Josiah Carberry'), 'Partly');
  assert.equal(signinNameMatch_('Josiah Smith', 'Josiah Carberry'), 'No');
  assert.equal(signinNameMatch_('', 'Josiah Carberry'), 'No');
});

test('Sign-ins tab rows are read back as entries (plain text as the endpoint writes it)', () => {
  const [e] = signinEntries_([
    ['Code fingerprint', 'ORCID iD', 'Name from ORCID', 'Issued', 'Expires', 'Used in row', 'Used by response'],
    ['abc', CARBERRY, 'Josiah Carberry', '2026-12-14T10:00:00.000Z', '2026-12-14T12:00:00.000Z', '', ''],
  ]);
  assert.deepEqual(plain(e), { fingerprint: 'abc', orcid: CARBERRY, name: 'Josiah Carberry', expires: T0 + 7200000, usedRow: 0, usedBy: '', sheetRow: 2 });
  assert.equal(signinEntries_([[], ['abc', CARBERRY, 'J', '', '', '7', KEY_A]])[0].usedBy, KEY_A);
});

test('the sign-in code question only accepts what the endpoint issues', () => {
  const re = new RegExp(gs.SIGNIN_CODE_PATTERN);
  assert.ok(re.test('0123456789abcdef0123456789abcdef'));
  for (const bad of ['', '0123456789ABCDEF0123456789ABCDEF', '0123', 'x'.repeat(32)]) assert.ok(!re.test(bad), bad);
});

test('public tab: Verified is Yes only when "Signed in with ORCID" says Yes, and the code never leaves', () => {
  const head = [...HEAD, Q.signinCode, gs.COL_SIGNED_IN];
  const row = (name, orcid, code, signedIn) => [...response({ name, orcid, sig: true }), code, signedIn];
  const { sigs } = plain(publicRows_([head,
    row('Signed in', CARBERRY, '0123456789abcdef0123456789abcdef', 'Yes'),
    row('Typed', '0000-0001-5109-3700', '', 'No: iD typed, not signed in'),
    row('Changed', '0000-0002-1694-233X', 'fedcba9876543210fedcba9876543210', 'No: iD changed after sign-in'),
  ]));
  assert.deepEqual(sigs.map((r) => r[6]), ['Verified', 'Yes', 'No', 'No']);
  const published = JSON.stringify(sigs);
  for (const secret of ['0123456789abcdef', 'fedcba9876543210', 'not signed in', 'changed after']) {
    assert.ok(!published.includes(secret), secret);
  }
});

test('Check warns when a typed row would add to or replace a verified signature', () => {
  const base = { orcid: CARBERRY, orcidName: 'Josiah Carberry', match: 'Yes', shows: 'Yes: 6 works', backed: 2 };
  const yes = (approved, verified) => ({ ...base, approved, signs: true, suggests: false, verified });
  const no = (approved, verified) => ({ ...base, approved, signs: false, suggests: true, verified });
  assert.deepEqual(plain(checkColumn_([yes(true, true), no(false, false)])), ['OK',
    'already signed in row 2: approving this adds the suggestion and keeps the signature; '
    + 'this suggestion did not come through ORCID sign-in, but the signature in row 2 did']);
  assert.deepEqual(plain(checkColumn_([yes(true, true), no(false, true)])), ['OK',
    'already signed in row 2: approving this adds the suggestion and keeps the signature'], 'signed in both times: no warning');
  assert.deepEqual(plain(checkColumn_([yes(true, true), yes(false, false)])), ['OK',
    'replaces row 2 (row 2 backs 2 problems, this row backs 2 problems); '
    + 'row 2 was verified by ORCID sign-in and this row was not: approving it shows them as self-reported']);
  assert.deepEqual(plain(checkColumn_([yes(true, false), yes(false, false)])), ['OK',
    'replaces row 2 (row 2 backs 2 problems, this row backs 2 problems)'], 'neither verified: no extra warning');
});

test('a typed row with nothing else wrong still says OK: it can be approved as self-reported', () => {
  const r = { orcid: CARBERRY, approved: false, orcidName: 'Josiah Carberry', match: 'Yes', shows: 'Yes: 6 works', signs: true, verified: false };
  assert.deepEqual(plain(checkColumn_([r])), ['OK']);
});

test('Check flags ORCID records created under 30 days before the response (advice only)', () => {
  const ok = { orcid: CARBERRY, approved: false, orcidName: 'Josiah Carberry', match: 'Yes', signs: true, submittedAt: new Date(AT) };
  const shows = (days) => `Yes: 6 works; record created ${new Date(AT - days * DAY).toISOString().slice(0, 10)}, x days before this response`;
  const check = (over) => plain(checkColumn_([{ ...ok, ...over }]))[0];
  assert.equal(check({ shows: shows(0) }), 'ORCID record created only 0 days before this response');
  assert.equal(check({ shows: shows(1) }), 'ORCID record created only 1 day before this response');
  assert.equal(check({ shows: shows(29) }), 'ORCID record created only 29 days before this response');
  assert.equal(check({ shows: shows(30) }), 'OK');
  assert.equal(check({ shows: 'Yes: 6 works; record creation date not public' }), 'OK', 'unknown age is not flagged');
  assert.equal(check({ shows: 'Yes: 6 works' }), 'OK', 'looked up before ages were shown');
  assert.equal(check({ shows: shows(3).replace('Yes: 6 works', 'No') }),
    'ORCID record shows no affiliation or work; ORCID record created only 3 days before this response');
  // Signing in proves ownership of the iD, not that the record is old: still flagged.
  assert.equal(check({ shows: shows(3), verified: true }), 'ORCID record created only 3 days before this response');
});

test('response editing is switched back off by the hourly check', () => {
  assert.match(source, /function checkPending\(\) \{\n  tryIt_\(\(\) => keepResponseEditsOff_\(/);
  const calls = [];
  const form = (on) => ({ canEditResponse: () => on, setAllowResponseEdits: (v) => calls.push(v) });
  const ctx = vm.createContext({ console: { warn: () => {} } });
  vm.runInContext(source, ctx);
  ctx.keepResponseEditsOff_(form(false));
  assert.deepEqual(calls, [], 'already off: nothing to do');
  ctx.keepResponseEditsOff_(form(true));
  assert.deepEqual(calls, [false]);
});
