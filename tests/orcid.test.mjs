// Tests for the ORCID iD check (format + ISO 7064 MOD 11-2 checksum).
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateOrcid, orcidChecksum, orcidUrl } from '../src/assets/js/orcid.js';

// Real, publicly documented iDs. 0000-0002-1825-0097 is ORCID's own example
// (Josiah Carberry); the X one shows that "X" stands for a check value of 10.
const VALID = ['0000-0002-1825-0097', '0000-0001-5109-3700', '0000-0002-1694-233X'];

test('accepts known valid iDs', () => {
  for (const id of VALID) {
    const r = validateOrcid(id);
    assert.equal(r.valid, true, id);
    assert.equal(r.id, id);
  }
});

test('computes the check character, including X for 10', () => {
  assert.equal(orcidChecksum('000000021825009'), '7');
  assert.equal(orcidChecksum('000000015109370'), '0');
  assert.equal(orcidChecksum('000000021694233'), 'X');
});

test('accepts the forms people actually type', () => {
  const forms = [
    'https://orcid.org/0000-0002-1825-0097',
    'http://orcid.org/0000-0002-1825-0097',
    'orcid.org/0000-0002-1825-0097',
    'https://www.orcid.org/0000-0002-1825-0097/',
    '  0000-0002-1825-0097  ',
    '0000000218250097',
    '0000 0002 1825 0097',
    '0000–0002–1825–0097', // en dashes pasted from a word processor
  ];
  for (const f of forms) {
    const r = validateOrcid(f);
    assert.equal(r.valid, true, JSON.stringify(f));
    assert.equal(r.id, '0000-0002-1825-0097');
  }
  assert.equal(validateOrcid('0000-0002-1694-233x').id, '0000-0002-1694-233X');
});

test('rejects a wrong check digit', () => {
  const r = validateOrcid('0000-0002-1825-0098');
  assert.equal(r.valid, false);
  assert.equal(r.reason, 'checksum');
  assert.equal(r.id, null);
});

test('rejects X anywhere but the last place', () => {
  assert.equal(validateOrcid('0000-000X-1825-0097').valid, false);
});

test('rejects wrong lengths and junk', () => {
  for (const bad of ['', '   ', '0000-0002-1825-009', '0000-0002-1825-00977', 'abcd-efgh-ijkl-mnop',
    'https://example.com/0000-0002-1825-0097', 'orcid', '0000-0002-1825-0097-0000']) {
    const r = validateOrcid(bad);
    assert.equal(r.valid, false, JSON.stringify(bad));
    assert.equal(r.reason, bad.trim() === '' ? 'empty' : 'format', JSON.stringify(bad));
  }
});

test('handles non-string input without throwing', () => {
  for (const v of [null, undefined, 42, {}, []]) {
    assert.equal(validateOrcid(v).valid, false);
  }
});

test('a single changed digit is always caught', () => {
  // MOD 11-2 is designed to catch every single-digit error. Check all of them.
  const base = '0000-0002-1825-0097'.replace(/-/g, '');
  for (let i = 0; i < 15; i++) {
    for (let d = 0; d <= 9; d++) {
      if (String(d) === base[i]) continue;
      const mutated = base.slice(0, i) + d + base.slice(i + 1);
      assert.equal(validateOrcid(mutated).valid, false, mutated);
    }
  }
});

test('builds the orcid.org link only from a valid iD', () => {
  assert.equal(orcidUrl('0000-0002-1825-0097'), 'https://orcid.org/0000-0002-1825-0097');
  assert.equal(orcidUrl('javascript:alert(1)'), null);
  assert.equal(orcidUrl('0000-0002-1825-0098'), null);
});
