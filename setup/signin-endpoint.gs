/**
 * ORCID sign-in endpoint for "Suggesting Millennium-Problems for Psychology".
 *
 * This is a SEPARATE, small Apps Script project, attached to the PRIVATE
 * responses spreadsheet (Extensions > Apps Script from that spreadsheet).
 * It is deliberately not part of google-setup.gs: a public web address runs
 * with every permission of the project it lives in, and the main project
 * holds Drive, Forms and all-Sheets access. This one holds only:
 *   - spreadsheets.currentonly: the spreadsheet it is attached to, nothing else;
 *   - script.external_request, limited by its manifest to
 *     https://orcid.org/oauth/token.
 * (See setup/signin-endpoint.appsscript.json.)
 *
 * What it does, for each POST from the site's signin.html:
 *   1. Reads one ORCID authorization code from the request body.
 *   2. Trades it with ORCID for the signer's iD and name, using the client
 *      secret from this project's Script properties. ORCID's access token
 *      in the reply is never stored, logged or returned.
 *   3. Creates a random one-time sign-in code, valid for 2 hours, and writes
 *      only its SHA-256 fingerprint, the iD, ORCID's name and the times to
 *      the "Sign-ins" tab, as plain text. It only ever adds rows: the main
 *      script deletes expired entries (hourly and after each submission), so
 *      the two scripts never shift rows under each other.
 *   4. Returns { ok, orcid, name, code } so the site can pre-fill the form.
 *
 * It never reads or returns anything else from the spreadsheet. Nothing is
 * approved here: the main script only compares a submitted form row with
 * the Sign-ins tab and writes its advice into "Signed in with ORCID".
 *
 * Script properties (Project Settings > Script properties):
 *   ORCID_CLIENT_ID      from orcid.org > Developer tools
 *   ORCID_CLIENT_SECRET  from orcid.org > Developer tools (paste it yourself)
 *   ORCID_REDIRECT_URI   https://contofalskyr.github.io/psych-millennium-problems/signin.html
 *
 * After any change to this file: Deploy > Manage deployments > edit (pencil)
 * > Version: New version > Deploy. Otherwise the old code keeps running.
 */

const ORCID_TOKEN_URL = 'https://orcid.org/oauth/token';
const SIGNIN_TAB = 'Sign-ins';
// The same headers as in google-setup.gs. The main script fills in the last two when a response uses the code.
const SIGNIN_HEADERS = ['Code fingerprint', 'ORCID iD', 'Name from ORCID', 'Issued', 'Expires', 'Used in row', 'Used by response'];
const SIGNIN_TTL_MS = 2 * 60 * 60 * 1000; // a sign-in code works for 2 hours
const MAX_BODY = 2000;                     // characters; a real request is under 100
const MAX_SIGNINS_PER_HOUR = 300;          // all signers together; protects the daily quotas

// --------------------------------------------------------- web address ---

/** POST: the only thing this address does. Always answers JSON, never details of a failure. */
function doPost(e) {
  let result;
  try {
    result = handleSignin_(e && e.postData ? e.postData.contents : '');
  } catch (err) {
    console.error('Sign-in failed: ' + (err && err.name)); // no message: it could echo input
    result = { ok: false, error: 'failed' };
  }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

/** GET: a fixed sentence, so a visitor who opens the address sees what it is. */
function doGet() {
  return ContentService.createTextOutput('This address only completes ORCID sign-ins started on the Millennium-Problems site.');
}

function handleSignin_(body) {
  const code = parseSigninRequest_(body);
  if (!code) return { ok: false, error: 'bad-request' };
  if (!underHourlyLimit_()) return { ok: false, error: 'busy' };

  const p = PropertiesService.getScriptProperties();
  const clientId = p.getProperty('ORCID_CLIENT_ID');
  const secret = p.getProperty('ORCID_CLIENT_SECRET');
  const redirect = p.getProperty('ORCID_REDIRECT_URI');
  if (!clientId || !secret || !redirect) return { ok: false, error: 'not-configured' };

  // Reach the Sign-ins tab BEFORE spending the signer's ORCID code, so a
  // permission or setup problem never uses one up. It also makes the go-live
  // test meaningful: a made-up code answered "orcid-refused" (not
  // "not-configured") proves this project can reach its spreadsheet.
  let tab = null;
  try {
    tab = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SIGNIN_TAB);
  } catch (err) {
    console.error('Sign-ins tab not reachable: ' + (err && err.name));
  }
  if (!tab) return { ok: false, error: 'not-configured' };

  const res = UrlFetchApp.fetch(ORCID_TOKEN_URL, {
    method: 'post',
    headers: { Accept: 'application/json' },
    payload: { client_id: clientId, client_secret: secret, grant_type: 'authorization_code', code: code, redirect_uri: redirect },
    muteHttpExceptions: true,
    followRedirects: false,
  });
  if (res.getResponseCode() !== 200) return { ok: false, error: 'orcid-refused' };
  let json;
  try { json = JSON.parse(res.getContentText()); } catch (err) { return { ok: false, error: 'orcid-refused' }; }
  const facts = tokenResponseFacts_(json); // takes only the iD and name; the token is dropped here
  json = null;
  if (!facts) return { ok: false, error: 'orcid-refused' };

  const signinCode = newSigninCode_();
  const now = Date.now();
  storeSignin_(tab, {
    fingerprint: signinFingerprint_(signinCode), orcid: facts.orcid, name: facts.name,
    issued: new Date(now).toISOString(), expires: new Date(now + SIGNIN_TTL_MS).toISOString(),
  });
  return { ok: true, orcid: facts.orcid, name: facts.name, code: signinCode };
}

// ------------------------------------------------------- pure helpers ---
// (Tested in tests/endpoint.test.mjs.)

/** The request body is JSON {"code": "..."}; anything else is refused. */
function parseSigninRequest_(body) {
  const text = String(body == null ? '' : body);
  if (text.length === 0 || text.length > MAX_BODY) return '';
  let data;
  try { data = JSON.parse(text); } catch (err) { return ''; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return '';
  const code = typeof data.code === 'string' ? data.code.trim() : '';
  return /^[A-Za-z0-9_-]{4,128}$/.test(code) ? code : '';
}

/**
 * ORCID's token reply -> { orcid, name } or null. Everything else in the
 * reply, including access_token and refresh_token, is ignored.
 */
function tokenResponseFacts_(json) {
  if (!json || typeof json !== 'object' || typeof json.orcid !== 'string') return null;
  const id = json.orcid.trim();
  if (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(id) || !orcidChecksumOk_(id)) return null;
  const name = typeof json.name === 'string' ? json.name.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
  return { orcid: id, name: name };
}

/** ISO 7064 MOD 11-2, as ORCID uses (same as in google-setup.gs). */
function orcidChecksumOk_(id) {
  const digits = String(id).replace(/-/g, '');
  if (!/^\d{15}[\dX]$/.test(digits)) return false;
  let total = 0;
  for (let i = 0; i < 15; i++) total = (total + Number(digits[i])) * 2;
  const r = (12 - (total % 11)) % 11;
  return digits[15] === (r === 10 ? 'X' : String(r));
}

/** 32 lower-case hex characters from Google's random UUIDs (122 random bits). */
function newSigninCode_() {
  return Utilities.getUuid().replace(/-/g, '').toLowerCase();
}

/** The stored form of a sign-in code: SHA-256, hex. The same function is in google-setup.gs. */
function signinFingerprint_(code) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(code), Utilities.Charset.UTF_8);
  return bytes.map((b) => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
}

/** A leading apostrophe makes Sheets store the value as text (same as asText_ in google-setup.gs). */
function asText_(v) {
  const s = v === null || v === undefined ? '' : String(v);
  return s === '' ? '' : "'" + s;
}

// ------------------------------------------------------------- storage ---

/** Adds one entry to the Sign-ins tab (created by the main script's addSignIn()). */
function storeSignin_(tab, entry) {
  tab.appendRow([entry.fingerprint, entry.orcid, entry.name, entry.issued, entry.expires, '', ''].map(asText_));
}

/** A shared counter for the current hour, so a flood can't use up the day's quotas. */
function underHourlyLimit_() {
  const cache = CacheService.getScriptCache();
  const key = 'signins-' + Math.floor(Date.now() / 3600000);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const n = Number(cache.get(key) || 0);
    if (n >= MAX_SIGNINS_PER_HOUR) return false;
    cache.put(key, String(n + 1), 3700);
    return true;
  } finally {
    lock.releaseLock();
  }
}
