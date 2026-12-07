// Both data sources must give the pages the same record shape, so Phase 2 can
// swap one for the other without touching the pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadFromGoogleSheetCsv } from '../src/assets/js/data/google-sheet-csv.js';
import { loadFromApi } from '../src/assets/js/data/api.js';

const fakeFetch = (body, { ok = true, status = 200 } = {}) => async (url, opts) => {
  fakeFetch.lastOpts = opts;
  return { ok, status, text: async () => body, json: async () => JSON.parse(body) };
};

test('Google Sheet source: reads CSV, sends no cookies', async () => {
  const csv = 'Name,Affiliation,Field,ORCID iD\nAda,U,Neuroscience,0000-0002-1825-0097\n';
  const [r] = await loadFromGoogleSheetCsv('https://x', fakeFetch(csv));
  assert.equal(r.name, 'Ada');
  assert.equal(r.verification, 'self-reported');
  assert.equal(fakeFetch.lastOpts.credentials, 'omit');
});

test('Google Sheet source: a web page instead of CSV gives a clear error', async () => {
  await assert.rejects(loadFromGoogleSheetCsv('https://x', fakeFetch('<!DOCTYPE html><html>')), /published as/);
  await assert.rejects(loadFromGoogleSheetCsv('https://x', fakeFetch('', { ok: false, status: 404 })), /404/);
});

test('API source (Phase 2): same shape, authenticated label kept', async () => {
  const body = JSON.stringify({ signatures: [
    { name: 'Ada', affiliation: 'U', field: 'Neuroscience', orcid: '0000-0002-1825-0097', verification: 'orcid-authenticated', verified: true, nomination: null },
  ] });
  const [r] = await loadFromApi('/api/signatures', fakeFetch(body));
  const [s] = await loadFromGoogleSheetCsv('https://x', fakeFetch('Name,Affiliation,Field,ORCID iD\nAda,U,Neuroscience,0000-0002-1825-0097\n'));
  assert.deepEqual(Object.keys(r).sort(), Object.keys(s).sort());
  assert.equal(r.verification, 'orcid-authenticated');
  assert.equal(r.verified, true);
});

test('API source: malformed answer is rejected', async () => {
  await assert.rejects(loadFromApi('/api/signatures', fakeFetch('{"nope":1}')), /signatures/);
});
