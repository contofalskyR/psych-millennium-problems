// ORCID iD checks. Pure functions: used by the browser and by the tests.
//
// An ORCID iD is 16 characters: 15 digits plus a check character (0-9 or X),
// written in four groups: 0000-0002-1825-0097. The check character is computed
// with ISO 7064 MOD 11-2, as documented at
// https://support.orcid.org/hc/en-us/articles/360006897674
//
// Passing this check means the iD is well-formed. It does NOT prove the iD
// belongs to the person who typed it; that is why Phase 1 signatures are
// labelled "self-reported ORCID iD".

const URL_PREFIX = /^(?:https?:\/\/)?(?:www\.)?orcid\.org\//i;
// Spaces and every kind of dash people paste (hyphen, en dash, em dash, minus).
const SEPARATORS = /[\s\-‐-―−]/g;

/** Check character for the first 15 digits of an iD. */
export function orcidChecksum(base15) {
  let total = 0;
  for (const ch of base15) total = (total + Number(ch)) * 2;
  const result = (12 - (total % 11)) % 11;
  return result === 10 ? 'X' : String(result);
}

/**
 * Validate whatever the signer typed.
 * Returns { valid: true, id: '0000-0002-1825-0097' }
 *      or { valid: false, id: null, reason: 'empty' | 'format' | 'checksum' }.
 */
export function validateOrcid(input) {
  if (typeof input !== 'string' || input.trim() === '') {
    return { valid: false, id: null, reason: 'empty' };
  }
  const compact = input.trim().replace(URL_PREFIX, '').replace(/\/$/, '')
    .replace(SEPARATORS, '').toUpperCase();
  if (!/^\d{15}[\dX]$/.test(compact)) {
    return { valid: false, id: null, reason: 'format' };
  }
  if (orcidChecksum(compact.slice(0, 15)) !== compact[15]) {
    return { valid: false, id: null, reason: 'checksum' };
  }
  const id = compact.match(/.{4}/g).join('-');
  return { valid: true, id };
}

/** https://orcid.org/<iD>, or null if the iD is not valid. */
export function orcidUrl(id) {
  const r = validateOrcid(id);
  return r.valid ? `https://orcid.org/${r.id}` : null;
}
