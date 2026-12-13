// Checks content/site.json and the two pages before anything is published.
// If one of these fails, GitHub does not publish and emails you; the message
// says what to fix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

let content;
test('content/site.json is valid JSON', () => {
  const raw = read('content/site.json');
  try {
    content = JSON.parse(raw);
  } catch (e) {
    assert.fail(`content/site.json has a typing mistake: ${e.message}. Usually a missing comma or quote just before that spot.`);
  }
});

const filled = (v) => typeof v === 'string' && v.trim() !== '';

test('every required piece of text is filled in', () => {
  const s = content.site;
  for (const k of ['title', 'subtitle', 'author', 'description', 'signButton', 'signNote', 'closedMessage', 'articleLink']) {
    assert.ok(filled(s[k]), `site.${k} is empty`);
  }
  assert.ok(content.proposal.summary.length > 0, 'proposal.summary is empty');
  assert.ok(content.proposal.requirements.length > 0, 'proposal.requirements is empty');
  content.proposal.requirements.forEach((r, i) => assert.ok(filled(r.name) && filled(r.text), `requirement ${i + 1}`));
  assert.ok(content.privacy.paragraphs.some((p) => p.includes('{{REMOVAL_EMAIL}}')), 'the privacy note must mention {{REMOVAL_EMAIL}}');
});

test('problems: titles filled, unique and without commas', () => {
  const seen = new Set();
  for (const [i, p] of content.problems.entries()) {
    assert.ok(filled(p.title), `problem ${i + 1} has no title`);
    assert.ok(filled(p.blurb), `"${p.title}" has no blurb`);
    // Google Forms joins ticked options with commas, so a comma in a title
    // would split it in two when counting.
    assert.ok(!p.title.includes(','), `"${p.title}": problem titles cannot contain commas`);
    const key = p.title.toLowerCase();
    assert.ok(!seen.has(key), `"${p.title}" appears twice`);
    seen.add(key);
  }
});

test('settings look like the right kind of link', () => {
  const s = content.settings;
  const check = (key, pattern, hint) => {
    if (filled(s[key])) assert.match(s[key].trim(), pattern, `${key}: ${hint}`);
  };
  check('ARTICLE_URL', /^https:\/\/\S+$/, 'must start with https://');
  check('FORM_URL', /^https:\/\/(docs\.google\.com\/forms\/|forms\.gle\/)\S+$/, 'use the Google Form share link (https://forms.gle/… or https://docs.google.com/forms/…)');
  for (const key of ['SIGNATURES_CSV_URL', 'SUGGESTIONS_CSV_URL']) {
    check(key, /^https:\/\/docs\.google\.com\/spreadsheets\/d\/(e\/\S+output=csv|[\w-]+\/export\?format=csv&gid=\d+$)/,
      'use the CSV link printed by the setup script (…/export?format=csv&gid=…) or a "Publish to web" CSV link');
  }
  if (filled(s.SIGNATURES_CSV_URL) && filled(s.SUGGESTIONS_CSV_URL)) {
    assert.notEqual(s.SIGNATURES_CSV_URL.trim(), s.SUGGESTIONS_CSV_URL.trim(), 'the two CSV links are the same; each public tab has its own link');
  }
  check('REMOVAL_EMAIL', /^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'not an email address');
});

test('page titles and preview tags match content/site.json', () => {
  const { title, subtitle, author } = content.site;
  const home = read('index.html');
  const response = read('response.html');
  const hint = '. If you changed the title or subtitle in content/site.json, change it in index.html and response.html too (see README, "Changing the title").';
  assert.ok(home.includes(`<title>${title}</title>`), `index.html <title> differs from site.title${hint}`);
  assert.ok(home.includes(`<h1>${title}</h1>`), `index.html heading differs from site.title${hint}`);
  assert.ok(home.includes(`<p class="subtitle">${subtitle}</p>`), `index.html subtitle differs from site.subtitle${hint}`);
  assert.ok(home.includes(`<meta property="og:title" content="${title}">`), `index.html og:title differs${hint}`);
  assert.ok(home.includes(`By ${author}`), `index.html byline differs from site.author${hint}`);
  assert.ok(response.includes(`<title>The response · ${title}</title>`), `response.html <title> differs${hint}`);
});

test('no outside scripts, styles, fonts or trackers', () => {
  const files = ['index.html', 'response.html', 'assets/css/site.css',
    ...readdirSync(new URL('../assets/js/', import.meta.url)).map((f) => `assets/js/${f}`)];
  for (const f of files) {
    const text = read(f);
    assert.doesNotMatch(text, /<script[^>]+src=["']?https?:/i, `${f} loads a script from another site`);
    assert.doesNotMatch(text, /<link[^>]+href=["']?https?:[^>]*stylesheet|rel=["']?stylesheet[^>]+href=["']?https?:/i, `${f} loads a stylesheet from another site`);
    assert.doesNotMatch(text, /@import|url\(\s*["']?https?:/i, `${f} loads a resource from another site`);
    assert.doesNotMatch(text, /google-analytics|googletagmanager|gtag\(|plausible|matomo|facebook\.net|hotjar|doubleclick/i, `${f} mentions a tracker`);
  }
});

// ------------------------------------------------------ link previews ---
// What X, iMessage and Slack read when a page is shared.

test('both pages have complete link previews that will not be cut off', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const BASE = 'https://contofalskyr.github.io/psych-millennium-problems/';
  const meta = (html, attr, name) => html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)">`))?.[1];
  const images = new Set();
  for (const page of ['index.html', 'response.html']) {
    const html = readFileSync(new URL(`../${page}`, import.meta.url), 'utf8');
    const og = (n) => meta(html, 'property', `og:${n}`);
    const tw = (n) => meta(html, 'name', `twitter:${n}`);
    for (const n of ['title', 'description', 'image', 'image:alt', 'url', 'site_name']) assert.ok(og(n), `${page}: og:${n} missing`);
    assert.equal(tw('card'), 'summary_large_image', `${page}: twitter:card`);
    assert.equal(tw('title'), og('title'), `${page}: twitter:title differs from og:title`);
    assert.equal(tw('description'), og('description'), `${page}: twitter:description differs`);
    assert.equal(tw('image'), og('image'), `${page}: twitter:image differs`);
    assert.ok(tw('image:alt'), `${page}: twitter:image:alt missing`);
    assert.ok(og('title').length <= 55, `${page}: og:title is ${og('title').length} characters; X and iMessage cut titles over about 55`);
    assert.ok(og('description').length <= 200, `${page}: og:description over 200 characters`);
    assert.ok(og('url').startsWith(BASE) && og('image').startsWith(BASE), `${page}: preview links must be absolute`);
    const file = new URL(`../${og('image').slice(BASE.length)}`, import.meta.url);
    assert.ok(existsSync(file), `${page}: ${og('image')} is not in the repository`);
    const png = readFileSync(file);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630], `${page}: share image must be 1200 x 630`);
    assert.ok(png.length < 1_000_000, `${page}: share image over 1 MB`);
    images.add(og('image'));
    for (const icon of ['assets/img/apple-touch-icon.png', 'assets/img/icon-32.png']) {
      assert.ok(html.includes(`href="${icon}"`), `${page}: ${icon} not linked`);
      assert.ok(existsSync(new URL(`../${icon}`, import.meta.url)), `${icon} missing`);
    }
  }
  assert.equal(images.size, 2, 'each page has its own share image');
});
