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

test('each link goes to the network\'s own share page, with the text and address encoded', () => {
  const text = content.share.proposalText;
  const links = shareLinks({ url: HOME, text, subject: content.share.emailSubject });
  assert.deepEqual(links.map((l) => l.label), ['Bluesky', 'X', 'LinkedIn', 'Email']);
  const [bsky, x, li, mail] = links.map((l) => new URL(l.href));
  assert.equal(bsky.origin + bsky.pathname, 'https://bsky.app/intent/compose');
  assert.equal(bsky.searchParams.get('text'), `${text} ${HOME}`);
  assert.equal(x.origin + x.pathname, 'https://x.com/intent/post');
  assert.equal(x.searchParams.get('text'), text);
  assert.equal(x.searchParams.get('url'), HOME);
  assert.equal(li.origin + li.pathname, 'https://www.linkedin.com/sharing/share-offsite/');
  assert.equal(li.searchParams.get('url'), HOME);
  assert.equal(mail.protocol, 'mailto:');
  assert.equal(mail.searchParams.get('subject'), 'Suggesting Millennium-Problems for Psychology');
  assert.equal(mail.searchParams.get('body'), `${text} ${HOME}`);
  // The apostrophe, question mark and colon can't break out of the address.
  for (const l of links) assert.ok(!/[\s'"<>]/.test(l.href), l.href);
});

test('the response page shares its own address and text', () => {
  const [bsky] = shareLinks({ url: RESPONSE, text: content.share.responseText, subject: 's' });
  assert.equal(new URL(bsky.href).searchParams.get('text'), `Who has signed, and which problems they back: ${RESPONSE}`);
  assert.match(read('response.html'), /<link rel="canonical" href="https:\/\/contofalskyr\.github\.io\/psych-millennium-problems\/response\.html">/);
});

test('the device share sheet is offered only on touch screens whose browser has one', () => {
  const mm = (coarse) => () => ({ matches: coarse });
  assert.equal(offerDeviceShare({ share() {} }, mm(true)), true);
  assert.equal(offerDeviceShare({ share() {} }, mm(false)), false, 'laptop');
  assert.equal(offerDeviceShare({}, mm(true)), false, 'phone browser without a share sheet');
});

test('both pages have a share row at the top and at the bottom, and still load nothing from outside', () => {
  for (const [page, kind] of [['index.html', 'proposal'], ['response.html', 'response']]) {
    const html = read(page);
    assert.equal(html.split(`data-share="${kind}"`).length - 1, 2, page);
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
