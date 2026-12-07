// Phase 2 source: the site's own API (not built yet; see UPGRADE.md).
//
// Contract the Phase 2 server must meet:
//   GET /api/signatures  ->  { "signatures": [ { name, affiliation, field,
//     orcid, verification, verified, nomination: { title, description,
//     solvedWhen } | null }, ... ] }
// in signing order, approved signatures only, public fields only.

import { makeRecord } from '../signatures.js';

export async function loadFromApi(url, fetchImpl = fetch) {
  const res = await fetchImpl(url, {
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
  });
  if (!res.ok) throw new Error(`Signature API answered ${res.status}`);
  const body = await res.json();
  const list = Array.isArray(body) ? body : body?.signatures;
  if (!Array.isArray(list)) throw new Error('Signature API returned no "signatures" list');
  return list.map((item, i) => makeRecord(item ?? {}, i));
}
