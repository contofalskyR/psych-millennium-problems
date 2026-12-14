// Tests for the site's half of ORCID sign-in (assets/js/signin.js, signin.html).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import {
  signinReady, newState, authorizeUrl, readCallback, stateOk, readReply, prefillUrl, STATE_MAX_AGE_MS,
} from '../assets/js/signin.js';
import { parseSignatures } from '../assets/js/tally.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const content = JSON.parse(read('content/site.json'));
const READY = {
  ...content.settings,
  ORCID_CLIENT_ID: 'APP-ABCDEFGHIJKLMNOP',
  ORCID_SIGNIN_URL: 'https://script.google.com/macros/s/AKfycbExample_123-abc/exec',
  FORM_PREFILL: { url: 'https://docs.google.com/forms/d/e/1FAIpQLSexample/viewform', name: 'entry.129160239', orcid: 'entry.1178693979', code: 'entry.555' },
};
const CARBERRY = '0000-0002-1825-0097';

test('the published sign-in settings are complete and point only at ORCID, the endpoint and the form', () => {
  const st = content.settings;
  assert.equal(signinReady(st), true);
  assert.equal(st.ORCID_REDIRECT_URI, 'https://contofalskyr.github.io/psych-millennium-problems/signin.html');
  assert.match(st.ORCID_SIGNIN_URL, /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/);
  // Pre-fill goes to the same form the plain Sign button opens, with the name, iD and code questions.
  assert.equal(st.FORM_PREFILL.url, 'https://docs.google.com/forms/d/e/1FAIpQLSeHpKlCqAc3rTYU9X8e_PGPqK8K9cTWVMtjJol9Wd18JOvOqg/viewform');
  assert.deepEqual([st.FORM_PREFILL.name, st.FORM_PREFILL.orcid], ['entry.129160239', 'entry.1178693979']);
  assert.notEqual(st.FORM_PREFILL.code, st.FORM_PREFILL.name);
  // Emptying ORCID_SIGNIN_URL switches sign-in off again.
  assert.equal(signinReady({ ...st, ORCID_SIGNIN_URL: '' }), false);
});

test('sign-in needs every setting, each well-formed', () => {
  const broken = [
    { ORCID_CLIENT_ID: '' }, { ORCID_CLIENT_ID: 'APP-short' }, { ORCID_SIGNIN_URL: 'https://evil.example/exec' },
    { ORCID_SIGNIN_URL: 'http://script.google.com/macros/s/x/exec' }, { ORCID_REDIRECT_URI: 'http://x' },
    { FORM_PREFILL: { ...READY.FORM_PREFILL, url: 'https://evil.example/viewform' } },
    { FORM_PREFILL: { ...READY.FORM_PREFILL, code: '' } }, { FORM_PREFILL: undefined },
  ];
  for (const b of broken) assert.equal(signinReady({ ...READY, ...b }), false, JSON.stringify(b));
});

test('state: 32 random hex characters, different every time', () => {
  const fill = (b) => webcrypto.getRandomValues(b);
  const a = newState(fill);
  assert.match(a, /^[0-9a-f]{32}$/);
  assert.notEqual(newState(fill), a);
});

test('the ORCID address asks only for /authenticate, with the code flow and our state', () => {
  const u = new URL(authorizeUrl({ clientId: READY.ORCID_CLIENT_ID, redirectUri: READY.ORCID_REDIRECT_URI, state: 'ab'.repeat(16) }));
  assert.equal(u.origin + u.pathname, 'https://orcid.org/oauth/authorize');
  assert.deepEqual(Object.fromEntries(u.searchParams), {
    client_id: 'APP-ABCDEFGHIJKLMNOP', response_type: 'code', scope: '/authenticate',
    redirect_uri: READY.ORCID_REDIRECT_URI, state: 'ab'.repeat(16),
  });
});

test('reading what ORCID sent back', () => {
  assert.deepEqual(readCallback('?code=Q70Y3A&state=abc'), { code: 'Q70Y3A', state: 'abc', error: '' });
  assert.deepEqual(readCallback('?error=access_denied&error_description=User+denied&state=abc'), { code: '', state: 'abc', error: 'access_denied' });
  assert.deepEqual(readCallback(''), { code: '', state: '', error: '' });
});

test('state check: must be the one saved in this tab, unchanged and recent', () => {
  const s = '0123456789abcdef0123456789abcdef';
  const saved = (over = {}) => JSON.stringify({ state: s, t: 1000, ...over });
  assert.equal(stateOk(saved(), s, 1000 + 60000), true);
  assert.equal(stateOk(saved(), s.replace('0', '1'), 2000), false, 'tampered');
  assert.equal(stateOk(null, s, 2000), false, 'not started in this tab');
  assert.equal(stateOk('not json', s, 2000), false);
  assert.equal(stateOk(saved(), '', 2000), false);
  assert.equal(stateOk(saved({ state: 'short' }), 'short', 2000), false);
  assert.equal(stateOk(saved(), s.toUpperCase(), 2000), false);
  assert.equal(stateOk(saved(), s, 1000 + STATE_MAX_AGE_MS), false, 'too old');
  assert.equal(stateOk(saved({ t: 5000 }), s, 1000), false, 'from the future');
});

test('the endpoint\'s reply is used only if it is well-formed', () => {
  const good = { ok: true, orcid: CARBERRY, name: 'Josiah Carberry', code: 'f'.repeat(32) };
  assert.deepEqual(readReply(good), { orcid: CARBERRY, name: 'Josiah Carberry', code: 'f'.repeat(32) });
  for (const bad of [null, { ...good, ok: false }, { ...good, orcid: '0000-0002-1825-0098' }, { ...good, orcid: `https://orcid.org/${CARBERRY}` },
    { ...good, code: 'F'.repeat(32) }, { ...good, code: 'f'.repeat(31) }, { ok: false, error: 'busy' }]) {
    assert.equal(readReply(bad), null, JSON.stringify(bad));
  }
  assert.equal(readReply({ ...good, name: null }).name, '');
});

test('the form opens pre-filled with name, iD and sign-in code, safely encoded', () => {
  const u = new URL(prefillUrl(READY.FORM_PREFILL, { name: 'Zoë O\'Brien & Co', orcid: CARBERRY, code: 'f'.repeat(32) }));
  assert.equal(u.origin + u.pathname, READY.FORM_PREFILL.url);
  assert.equal(u.searchParams.get('usp'), 'pp_url');
  assert.equal(u.searchParams.get('entry.129160239'), 'Zoë O\'Brien & Co');
  assert.equal(u.searchParams.get('entry.1178693979'), CARBERRY);
  assert.equal(u.searchParams.get('entry.555'), 'f'.repeat(32));
});

test('signin.html: narrow CSP, no referrer, not indexed', () => {
  const html = read('signin.html');
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, /connect-src 'self' https:\/\/script\.google\.com https:\/\/script\.googleusercontent\.com;/);
  assert.match(csp, /script-src 'self';/);
  assert.match(csp, /form-action 'none'/);
  assert.ok(!/unsafe/.test(csp));
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.ok(!/<script(?![^>]*src=)/.test(html), 'no inline script');
});

test('the public list marks people verified only when their shown row says Verified = Yes', () => {
  const head = ['Name', 'Affiliation', 'Field', 'ORCID iD', 'Problems backed', 'Signs', 'Verified'];
  const { signatories } = parseSignatures([head,
    ['Josiah Carberry', 'U', 'Social', CARBERRY, '', 'Yes', 'Yes'],
    ['Typed Person', 'U', 'Social', '0000-0001-5109-3700', '', 'Yes', 'No'],
  ], content.problems);
  assert.deepEqual(signatories.map((s) => s.verified), [true, false]);
  // A later typed row replaces the verified one's details, and its status.
  const later = parseSignatures([head,
    ['Josiah Carberry', 'U', 'Social', CARBERRY, '', 'Yes', 'Yes'],
    ['Josiah Carberry', 'U', 'Social', CARBERRY, '', 'Yes', 'No'],
  ], content.problems).signatories;
  assert.deepEqual(later.map((s) => s.verified), [false]);
  // Older public tabs without the column: nobody is verified.
  assert.equal(parseSignatures([head.slice(0, 6), ['A B', 'U', 'Social', CARBERRY, '', 'Yes']], content.problems).signatories[0].verified, false);
});

test('privacy note says what sign-in collects and how long it is kept, once sign-in is offered', async () => {
  globalThis.document ??= undefined;
  const { withSignin } = await import('../assets/js/common.js');
  assert.equal(withSignin(content.privacy, false).join(' ').includes('sign in with ORCID'), false, 'not shown while off');
  const shown = withSignin(content.privacy, true);
  assert.match(shown[2], /^If you sign in with ORCID/);
  const text = shown.join(' ');
  assert.match(text, /If you sign in with ORCID/);
  assert.match(text, /ORCID iD and the name on your ORCID record/);
  assert.match(text, /two hours/);
  assert.match(text, /deleted/);
  assert.match(text, /No ORCID password or access token/);
});
