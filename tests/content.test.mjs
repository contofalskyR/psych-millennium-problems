// Checks on content/site.json, so a wording edit can't silently break the site
// or drift from what the article says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadContent, checkContent } from '../build.mjs';

const c = loadContent();

test('the content file passes the build checks', () => {
  assert.deepEqual(checkContent(c).errors, []);
});

test('the eleven problems, in the article’s order', () => {
  assert.deepEqual(c.problems.map((p) => p.title), [
    'Consciousness', 'Symbol Grounding', 'Conceptual Origins & Modification',
    'Language Acquisition', 'Intelligence', 'Memory Storage', 'Mental Disorders',
    'Neuropsychological Disorders', 'Psychological Heritability',
    'Person vs. Situation', 'Morality',
  ]);
});

test('problems carry no finish lines or solutions', () => {
  for (const p of c.problems) {
    assert.deepEqual(Object.keys(p).sort(), ['note', 'source', 'text', 'title'], p.title);
  }
});

test('sentences being revised are left out', () => {
  const all = JSON.stringify(c.problems);
  assert.ok(!/H\.\s*M\./.test(all), 'Patient H.M. sentence');
  assert.ok(!/Together, they predict well/i.test(all), '"Together, they predict well" sentence');
});

test('three requirements', () => {
  assert.deepEqual(c.home.requirements.map((r) => r.name), ['Consensus', 'Solution', 'Defining the solution']);
});

test('all settings are present', () => {
  for (const k of ['ARTICLE_URL', 'FORM_URL', 'SIGNATURES_CSV_URL', 'REMOVAL_EMAIL', 'SITE_URL', 'DATA_SOURCE']) {
    assert.ok(k in c.settings, k);
  }
});
