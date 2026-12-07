// Builds the site into a temporary folder and checks the pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, loadContent, checkContent } from '../build.mjs';

const base = loadContent();
const withSettings = (s) => ({ ...base, settings: { ...base.settings, ...s } });
const tmp = () => mkdtempSync(join(tmpdir(), 'pmp-build-'));
const read = (dir, f) => readFileSync(join(dir, f), 'utf8');

test('builds all four pages and the assets', () => {
  const out = tmp();
  build({ out, content: base, siteUrl: '' });
  for (const f of ['index.html', 'signatories.html', 'nominations.html', 'privacy.html',
    'assets/css/site.css', 'assets/js/orcid.js', 'assets/img/og-image.png', 'assets/img/favicon.svg']) {
    assert.ok(existsSync(join(out, f)), f);
  }
});

test('"Read the article" is hidden until ARTICLE_URL is set', () => {
  let out = tmp();
  build({ out, content: withSettings({ ARTICLE_URL: '' }), siteUrl: '' });
  assert.ok(!read(out, 'index.html').includes('Read the article'));

  out = tmp();
  build({ out, content: withSettings({ ARTICLE_URL: 'https://example.substack.com/p/x' }), siteUrl: '' });
  assert.ok(read(out, 'index.html').includes('href="https://example.substack.com/p/x"'));
});

test('Sign button: placeholder until FORM_URL is set, then a link', () => {
  let out = tmp();
  build({ out, content: withSettings({ FORM_URL: '' }), siteUrl: '' });
  assert.ok(read(out, 'index.html').includes('Signing opens soon'));

  out = tmp();
  build({ out, content: withSettings({ FORM_URL: 'https://forms.gle/abc' }), siteUrl: '' });
  assert.ok(read(out, 'index.html').includes('<a class="button" href="https://forms.gle/abc"'));
});

test('home page has the title, all eleven problems and the requirements', () => {
  const out = tmp();
  build({ out, content: base, siteUrl: '' });
  const html = read(out, 'index.html');
  assert.ok(html.includes(base.site.title));
  assert.equal((html.match(/<li class="problem"/g) || []).length, 11);
  assert.equal((html.match(/<li class="requirement"/g) || []).length, 3);
  assert.ok(html.includes('Conceptual Origins &amp; Modification'), 'ampersand is escaped');
});

test('social preview tags use full links when the site address is known', () => {
  const out = tmp();
  build({ out, content: base, siteUrl: 'https://someone.github.io/psych-millennium-problems/' });
  const html = read(out, 'signatories.html');
  assert.ok(html.includes('<meta property="og:image" content="https://someone.github.io/psych-millennium-problems/assets/img/og-image.png">'));
  assert.ok(html.includes('<meta property="og:url" content="https://someone.github.io/psych-millennium-problems/signatories.html">'));
  assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
});

test('no trackers: no scripts or styles from other servers', () => {
  const out = tmp();
  build({ out, content: base, siteUrl: '' });
  for (const f of ['index.html', 'signatories.html', 'nominations.html', 'privacy.html']) {
    const html = read(out, f);
    assert.ok(!/<script[^>]+src="https?:/i.test(html), f);
    assert.ok(!/<link[^>]+href="https?:[^"]+"[^>]*rel="stylesheet"/i.test(html), f);
    assert.ok(html.includes("script-src 'self'"), `${f} has a content security policy`);
  }
});

test('the removal email appears on the Privacy page once set', () => {
  let out = tmp();
  build({ out, content: withSettings({ REMOVAL_EMAIL: '' }), siteUrl: '' });
  assert.ok(read(out, 'privacy.html').includes('(email address to be added)'));

  out = tmp();
  build({ out, content: withSettings({ REMOVAL_EMAIL: 'someone@example.org' }), siteUrl: '' });
  const html = read(out, 'privacy.html');
  assert.ok(html.includes('<a href="mailto:someone@example.org">someone@example.org</a>'));
  assert.ok(!html.includes('{{REMOVAL_EMAIL}}'));
});

test('text from the content file is escaped, never treated as HTML', () => {
  const out = tmp();
  const evil = { ...base, site: { ...base.site, subtitle: '<script>alert(1)</script>' } };
  build({ out, content: evil, siteUrl: '' });
  const html = read(out, 'index.html');
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
});

test('bad settings stop the build with a readable message', () => {
  assert.match(checkContent(withSettings({ FORM_URL: 'javascript:alert(1)' })).errors.join(), /FORM_URL/);
  assert.match(checkContent(withSettings({ REMOVAL_EMAIL: 'not an email' })).errors.join(), /REMOVAL_EMAIL/);
  assert.throws(() => build({ out: tmp(), content: withSettings({ FORM_URL: 'http://insecure' }) }), /needs fixing/);
});

test('preview build uses sample data; real build never does', () => {
  let out = tmp();
  build({ out, content: base, siteUrl: '', preview: true });
  assert.ok(existsSync(join(out, 'sample-signatures.csv')));
  assert.ok(read(out, 'index.html').includes('preview-banner'));

  out = tmp();
  build({ out, content: base, siteUrl: '' });
  assert.ok(!existsSync(join(out, 'sample-signatures.csv')));
  assert.ok(!read(out, 'index.html').includes('preview-banner'));
});
