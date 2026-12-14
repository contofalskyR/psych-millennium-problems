// The Share row (assets/js/share.js, both pages) and the form's thank-you message.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { shareLinks, offerDeviceShare } from '../assets/js/share.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const content = JSON.parse(read('content/site.json'));
const HOME = 'https://contofalskyr.github.io/psych-millennium-problems/';
const RESPONSE = `${HOME}response.html`;

test('pre-filled texts are the ones asked for', () => {
  assert.equal(content.share.proposalText,
    "What are psychology's Millennium Problems? A proposed list of eleven, open for signatures and suggestions:");
  assert.equal(content.share.responseText, 'Who has signed, and which problems they back:');
});

const TITLE = 'Suggesting Millennium-Problems for Psychology';
const links = (url = HOME, text = content.share.proposalText, title = TITLE) =>
  shareLinks({ url, text, title, subject: content.share.emailSubject });
const q = (href) => new URL(href).searchParams;

test('the options come in the order asked for (Copy link is the button before them)', () => {
  assert.deepEqual(links().map((l) => l.label), ['Email', 'Facebook', 'WhatsApp', 'Bluesky', 'X', 'LinkedIn', 'Threads', 'Reddit']);
  assert.match(read('assets/js/common.js'), /items\.push\(copy\);\n    for \(const l of shareLinks/, 'Copy link first, then the links');
});

test('each link goes to the network\'s own share page with the right parts', () => {
  const text = content.share.proposalText;
  const both = `${text} ${HOME}`;
  const by = Object.fromEntries(links().map((l) => [l.key, l.href]));
  const host = (h) => { const u = new URL(h); return u.protocol === 'mailto:' ? 'mailto:' : u.origin + u.pathname; };
  assert.deepEqual(Object.fromEntries(Object.entries(by).map(([k, h]) => [k, host(h)])), {
    email: 'mailto:', facebook: 'https://www.facebook.com/sharer/sharer.php', whatsapp: 'https://wa.me/',
    bluesky: 'https://bsky.app/intent/compose', x: 'https://x.com/intent/post',
    linkedin: 'https://www.linkedin.com/sharing/share-offsite/', threads: 'https://www.threads.com/intent/post',
    reddit: 'https://www.reddit.com/submit',
  });
  // Text and address together where the network takes text.
  assert.deepEqual(Object.fromEntries(q(by.email)), { subject: 'Suggesting Millennium-Problems for Psychology', body: both });
  for (const k of ['whatsapp', 'bluesky', 'threads']) assert.deepEqual(Object.fromEntries(q(by[k])), { text: both }, k);
  assert.deepEqual(Object.fromEntries(q(by.x)), { text, url: HOME });
  // Only the address where that is all the network takes.
  assert.deepEqual(Object.fromEntries(q(by.facebook)), { u: HOME });
  assert.deepEqual(Object.fromEntries(q(by.linkedin)), { url: HOME });
  // Reddit: the page title as the post title.
  assert.deepEqual(Object.fromEntries(q(by.reddit)), { url: HOME, title: TITLE });
  // The apostrophe, question mark and colon can't break out of the address.
  for (const l of links()) assert.ok(!/[\s'"<>()]/.test(l.href), l.href);
});

test('the response page shares its own address, text and title', () => {
  const title = 'The response · Suggesting Millennium-Problems for Psychology';
  const by = Object.fromEntries(links(RESPONSE, content.share.responseText, title).map((l) => [l.key, l.href]));
  assert.equal(q(by.bluesky).get('text'), `Who has signed, and which problems they back: ${RESPONSE}`);
  assert.equal(q(by.facebook).get('u'), RESPONSE);
  assert.equal(q(by.reddit).get('title'), title);
  assert.match(read('response.html'), /<link rel="canonical" href="https:\/\/contofalskyr\.github\.io\/psych-millennium-problems\/response\.html">/);
  assert.match(read('response.html'), new RegExp(`<title>${title}</title>`));
  assert.match(read('index.html'), new RegExp(`<title>${TITLE}</title>`));
});

test('the device share sheet is offered only on touch screens whose browser has one', () => {
  const mm = (coarse) => () => ({ matches: coarse });
  assert.equal(offerDeviceShare({ share() {} }, mm(true)), true);
  assert.equal(offerDeviceShare({ share() {} }, mm(false)), false, 'laptop');
  assert.equal(offerDeviceShare({}, mm(true)), false, 'phone browser without a share sheet');
});

test('both pages have a Share button beside the Sign button and one at the bottom, and still load nothing from outside', () => {
  for (const [page, kind] of [['index.html', 'proposal'], ['response.html', 'response']]) {
    const html = read(page);
    assert.equal(html.split(`data-share="${kind}"`).length - 1, 2, page);
    // The first sits in the same row as the Sign button.
    assert.match(html, new RegExp(`<a class="button" data-sign hidden>[^<]*</a>\\s*<div class="share" data-share="${kind}" hidden></div>`), page);
    // Same security headers: no new hosts, no inline or outside scripts, no frames.
    assert.match(html, /connect-src 'self' https:\/\/docs\.google\.com https:\/\/\*\.googleusercontent\.com;/);
    assert.ok(!/<script(?![^>]*src="assets\/)/.test(html), `${page}: only the site's own scripts`);
    assert.ok(!/<iframe|bsky\.app|x\.com|linkedin\.com|platform\.twitter/.test(html), `${page}: no widgets`);
  }
});

test('the form\'s thank-you message gains a second line with the site\'s address', () => {
  const gs = vm.createContext({});
  vm.runInContext(`${read('setup/google-setup.gs')}\nthis.CONFIRMATION = CONFIRMATION;`, gs);
  const [first, second, ...rest] = gs.CONFIRMATION.split('\n');
  assert.equal(first, 'Thank you for taking part. Your name will appear on the site after a short review, usually within a day.');
  assert.equal(second, `Know someone who should see this? Share it: ${HOME}`);
  assert.equal(rest.length, 0);
});
