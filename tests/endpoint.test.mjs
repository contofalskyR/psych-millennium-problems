// Tests for the public ORCID sign-in endpoint (setup/signin-endpoint.gs).
// Google's services are replaced by small stand-ins, so every request the
// endpoint makes and everything it stores or returns can be inspected.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import vm from 'node:vm';

const source = readFileSync(new URL('../setup/signin-endpoint.gs', import.meta.url), 'utf8');
const mainSource = readFileSync(new URL('../setup/google-setup.gs', import.meta.url), 'utf8');
const SECRET = 'secret-0f6c1a2b-3c4d-4e5f-8a9b-0c1d2e3f4a5b';
const CLIENT = 'APP-ABCDEFGHIJKLMNOP';
const REDIRECT = 'https://contofalskyr.github.io/psych-millennium-problems/signin.html';
const CARBERRY = '0000-0002-1825-0097';

const sha256 = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
const utilities = {
  getUuid: () => randomUUID(),
  DigestAlgorithm: { SHA_256: 'SHA_256' },
  Charset: { UTF_8: 'UTF_8' },
  // Apps Script returns signed bytes (-128..127).
  computeDigest: (alg, text) => [...createHash('sha256').update(String(text), 'utf8').digest()].map((b) => (b > 127 ? b - 256 : b)),
};

/** A fresh endpoint with stand-in services. `reply` is what "ORCID" answers. */
function endpoint({ props = { ORCID_CLIENT_ID: CLIENT, ORCID_CLIENT_SECRET: SECRET, ORCID_REDIRECT_URI: REDIRECT },
  reply = { status: 200, body: { access_token: 'TOKEN-abc', refresh_token: 'REFRESH-def', token_type: 'bearer',
    expires_in: 631138518, scope: '/authenticate', name: 'Josiah Carberry', orcid: CARBERRY } },
  tab = true, appendFails = false } = {}) {
  const fetches = [];
  const stored = [];
  const logs = [];
  const cache = new Map();
  const signinTab = { appendRow: (row) => { if (appendFails) throw new Error('Josiah Q70Y3A'); stored.push(row); } };
  const ctx = vm.createContext({
    Utilities: utilities,
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null }) },
    UrlFetchApp: {
      fetch: (url, opts) => {
        fetches.push({ url, opts });
        const r = typeof reply === 'function' ? reply(url, opts) : reply;
        return { getResponseCode: () => r.status, getContentText: () => (typeof r.body === 'string' ? r.body : JSON.stringify(r.body)) };
      },
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => {
        if (tab === 'denied') throw new Error('You do not have permission to call SpreadsheetApp.getActiveSpreadsheet');
        return { getSheetByName: (n) => (tab && n === 'Sign-ins' ? signinTab : null) };
      },
    },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }) },
    ContentService: {
      MimeType: { JSON: 'JSON' },
      createTextOutput: (text) => ({ text, mime: 'TEXT', setMimeType(m) { this.mime = m; return this; } }),
    },
    console: { log: (...a) => logs.push(a.join(' ')), error: (...a) => logs.push(a.join(' ')), info: () => {} },
  });
  vm.runInContext(source, ctx);
  const post = (body) => {
    const out = ctx.doPost(body === undefined ? {} : { postData: { contents: body } });
    return { mime: out.mime, json: JSON.parse(out.text), raw: out.text };
  };
  return { ctx, post, fetches, stored, logs, cache };
}

test('refuses anything that is not {"code": "…"} without contacting ORCID', () => {
  const e = endpoint();
  for (const body of [undefined, '', 'code=abc', '[]', 'null', '{"code":""}', '{"code":"a b"}', '{"code":"<script>"}',
    '{"code":123}', `{"code":"${'x'.repeat(129)}"}`, `{"code":"abc","pad":"${'x'.repeat(2000)}"}`]) {
    assert.deepEqual(e.post(body).json, { ok: false, error: 'bad-request' }, String(body).slice(0, 40));
  }
  assert.equal(e.fetches.length, 0);
  assert.equal(e.stored.length, 0);
});

test('a made-up code that ORCID refuses: no sign-in code, nothing stored', () => {
  const e = endpoint({ reply: { status: 400, body: { error: 'invalid_grant', error_description: 'Invalid authorization code: Q70Y3A' } } });
  const r = e.post('{"code":"Q70Y3A"}');
  assert.deepEqual(r.json, { ok: false, error: 'orcid-refused' });
  assert.equal(r.mime, 'JSON');
  assert.equal(e.stored.length, 0);
  assert.ok(!r.raw.includes('Q70Y3A'), 'ORCID\'s error text is not passed on');
});

test('the exchange: one POST to ORCID\'s token address, secret and redirect from the script, never from the request', () => {
  const e = endpoint();
  e.post(JSON.stringify({ code: 'Q70Y3A', client_secret: 'evil', redirect_uri: 'https://evil.example/' }));
  assert.equal(e.fetches.length, 1);
  const { url, opts } = e.fetches[0];
  assert.equal(url, 'https://orcid.org/oauth/token');
  assert.equal(opts.method, 'post');
  assert.equal(opts.followRedirects, false);
  assert.equal(opts.headers.Accept, 'application/json');
  assert.deepEqual({ ...opts.payload }, {
    client_id: CLIENT, client_secret: SECRET, grant_type: 'authorization_code', code: 'Q70Y3A', redirect_uri: REDIRECT,
  });
});

test('success: returns iD, ORCID\'s name and a one-time code; stores only the code\'s fingerprint; drops the token', () => {
  const e = endpoint();
  const before = Date.now();
  const r = e.post('{"code":"Q70Y3A"}');
  assert.equal(r.json.ok, true);
  assert.equal(r.json.orcid, CARBERRY);
  assert.equal(r.json.name, 'Josiah Carberry');
  assert.match(r.json.code, /^[0-9a-f]{32}$/);
  assert.deepEqual(Object.keys(r.json).sort(), ['code', 'name', 'ok', 'orcid'], 'nothing else is returned');

  assert.equal(e.stored.length, 1);
  const [fingerprint, orcid, name, issued, expires, used] = e.stored[0];
  assert.equal(fingerprint, `'${sha256(r.json.code)}`, 'only the fingerprint, as plain text');
  assert.equal(orcid, `'${CARBERRY}`);
  assert.equal(name, "'Josiah Carberry");
  assert.equal(used, '');
  assert.equal(e.stored[0].length, 7, 'Used in row and Used by response are left for the main script');
  assert.equal(e.stored[0][6], '');
  const ttl = Date.parse(expires.slice(1)) - Date.parse(issued.slice(1));
  assert.equal(ttl, 2 * 60 * 60 * 1000, 'valid for two hours');
  assert.ok(Date.parse(issued.slice(1)) >= before - 1000);

  const everything = JSON.stringify([r.json, e.stored, e.logs]);
  for (const secret of ['TOKEN-abc', 'REFRESH-def', SECRET, 'Q70Y3A', r.json.code]) {
    if (secret === r.json.code) assert.ok(!JSON.stringify(e.stored).includes(secret), 'code itself never stored');
    else assert.ok(!everything.includes(secret), `${secret} must not be returned, stored or logged`);
  }
});

test('every outside value is stored as plain text, so a name can never become a formula', () => {
  const e = endpoint({ reply: { status: 200, body: { orcid: CARBERRY, name: '=IMPORTXML("https://evil.example","//a")' } } });
  const r = e.post('{"code":"Q70Y3A"}');
  assert.equal(r.json.ok, true);
  for (const cell of e.stored[0].filter(Boolean)) assert.ok(cell.startsWith("'"), cell);
});

test('ORCID replies without a valid iD are refused; a missing name is allowed (the form then asks for it)', () => {
  for (const body of [{ name: 'X' }, { orcid: '0000-0002-1825-0098', name: 'X' }, { orcid: 'https://orcid.org/0000-0002-1825-0097' },
    'not json', { orcid: ['0000-0002-1825-0097'] }]) {
    const e = endpoint({ reply: { status: 200, body } });
    assert.deepEqual(e.post('{"code":"Q70Y3A"}').json, { ok: false, error: 'orcid-refused' }, JSON.stringify(body));
    assert.equal(e.stored.length, 0);
  }
  const e = endpoint({ reply: { status: 200, body: { orcid: CARBERRY, name: null } } });
  const r = e.post('{"code":"Q70Y3A"}').json;
  assert.equal(r.ok, true);
  assert.equal(r.name, '');
});

test('not configured: refuses without contacting ORCID', () => {
  const e = endpoint({ props: { ORCID_CLIENT_ID: CLIENT, ORCID_REDIRECT_URI: REDIRECT } });
  assert.deepEqual(e.post('{"code":"Q70Y3A"}').json, { ok: false, error: 'not-configured' });
  assert.equal(e.fetches.length, 0);
});

test('a flood is cut off after 300 sign-ins in an hour', () => {
  const e = endpoint();
  for (let i = 0; i < 300; i++) assert.equal(e.post('{"code":"Q70Y3A"}').json.ok, true);
  assert.deepEqual(e.post('{"code":"Q70Y3A"}').json, { ok: false, error: 'busy' });
  assert.equal(e.fetches.length, 300);
});

test('no reachable Sign-ins tab: "not-configured" before ORCID is contacted, so no real code is spent', () => {
  for (const tab of [false, 'denied']) {
    const e = endpoint({ tab });
    assert.deepEqual(e.post('{"code":"Q70Y3A"}').json, { ok: false, error: 'not-configured' }, String(tab));
    assert.equal(e.fetches.length, 0, 'ORCID not contacted');
    assert.ok(!e.logs.join(' ').includes('permission to call'), 'only the error type is logged');
  }
  // So at go-live, a made-up code answered "orcid-refused" proves the tab was reached first.
  const ok = endpoint({ reply: { status: 400, body: { error: 'invalid_grant' } } });
  assert.deepEqual(ok.post('{"code":"Q70Y3A"}').json, { ok: false, error: 'orcid-refused' });
  assert.equal(ok.fetches.length, 1);
});

test('an unexpected failure answers "failed" and logs nothing that came from the request or ORCID', () => {
  const e = endpoint({ appendFails: true }); // writing the entry fails
  const r = e.post('{"code":"Q70Y3A"}');
  assert.deepEqual(r.json, { ok: false, error: 'failed' });
  const logged = e.logs.join('\n');
  for (const s of ['Q70Y3A', SECRET, 'TOKEN-abc', 'Josiah']) assert.ok(!logged.includes(s), s);
});

test('a GET only shows a fixed sentence', () => {
  const e = endpoint();
  const out = e.ctx.doGet({ parameter: { code: 'Q70Y3A' } });
  assert.equal(out.text, 'This address only completes ORCID sign-ins started on the Millennium-Problems site.');
  assert.equal(e.fetches.length, 0);
});

test('the endpoint\'s only outside request is ORCID\'s token address, and it reads nothing from the spreadsheet', () => {
  const fetches = source.match(/UrlFetchApp\.\w+\(/g);
  assert.deepEqual(fetches, ['UrlFetchApp.fetch(']);
  assert.match(source, /UrlFetchApp\.fetch\(ORCID_TOKEN_URL,/);
  for (const reader of ['getValues', 'getValue(', 'getDataRange', 'openById', 'DriveApp', 'FormApp', 'GmailApp', 'MailApp']) {
    assert.ok(!source.includes(reader), `${reader} must not appear`);
  }
});

test('manifest: two narrow permissions, ORCID\'s token address only, anyone may call, runs as the owner', () => {
  const m = JSON.parse(readFileSync(new URL('../setup/signin-endpoint.appsscript.json', import.meta.url), 'utf8'));
  assert.deepEqual(m.oauthScopes, [
    'https://www.googleapis.com/auth/spreadsheets.currentonly',
    'https://www.googleapis.com/auth/script.external_request',
  ]);
  assert.deepEqual(m.urlFetchWhitelist, ['https://orcid.org/oauth/token']);
  assert.deepEqual(m.webapp, { executeAs: 'USER_DEPLOYING', access: 'ANYONE_ANONYMOUS' });
  assert.equal(m.runtimeVersion, 'V8');
});

test('the endpoint and the main script fingerprint a code the same way', () => {
  const a = endpoint();
  const b = vm.createContext({ Utilities: utilities });
  vm.runInContext(mainSource, b);
  for (const code of ['0123456789abcdef0123456789abcdef', randomUUID().replace(/-/g, '')]) {
    assert.equal(a.ctx.signinFingerprint_(code), b.signinFingerprint_(code));
    assert.equal(a.ctx.signinFingerprint_(code), sha256(code));
  }
});

test('no client secret anywhere in the repository\'s published files or settings', () => {
  const files = ['index.html', 'response.html', 'signin.html', 'content/site.json', 'assets/js/signin.js',
    'assets/js/signin-page.js', 'assets/js/common.js', 'setup/signin-endpoint.gs', 'setup/google-setup.gs'];
  for (const f of files) {
    const text = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    // ORCID client secrets are UUIDs.
    assert.ok(!/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(text), `${f} contains something shaped like a secret`);
    assert.ok(!/client_secret\s*[:=]\s*['"][^'"]+['"]/.test(text), `${f} sets a client_secret`);
  }
  const settings = JSON.parse(readFileSync(new URL('../content/site.json', import.meta.url), 'utf8')).settings;
  assert.ok(!Object.keys(settings).some((k) => /secret/i.test(k)));
});
