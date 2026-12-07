#!/usr/bin/env node
// Builds the site into dist/ from content/site.json and src/.
//
//   node build.mjs             normal build (GitHub runs this on every change)
//   node build.mjs --preview   same, plus sample signatures, for checking locally
//
// Page text comes from content/site.json and is written into the HTML here, so
// pages load fast, work without JavaScript and show the right preview when
// shared. Only the signature data is loaded live in the browser.

import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------- helpers ---

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Text with blank-line breaks -> escaped <p> elements. */
function paras(text, cls = '') {
  const attr = cls ? ` class="${cls}"` : '';
  return String(text ?? '').split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean)
    .map((t) => `<p${attr}>${esc(t)}</p>`).join('\n');
}

export function slug(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// ------------------------------------------------------- content checking ---

export function loadContent(path = join(ROOT, 'content', 'site.json')) {
  const raw = readFileSync(path, 'utf8');
  try {
    return JSON.parse(raw);
  } catch (e) {
    throw new Error(`content/site.json has a typing mistake: ${e.message}\n`
      + 'Usually a missing comma or quote just before that spot.');
  }
}

/** Returns { errors, warnings }. Errors stop the build; warnings are printed. */
export function checkContent(c) {
  const errors = [];
  const warnings = [];
  const need = (value, where) => {
    if (typeof value !== 'string' || value.trim() === '') errors.push(`Missing text: ${where}`);
  };
  const s = c?.settings ?? {};
  for (const k of ['title', 'shortTitle', 'subtitle', 'author', 'description', 'signButton']) need(c?.site?.[k], `site.${k}`);
  if (!Array.isArray(c?.home?.summary) || c.home.summary.length === 0) errors.push('home.summary must be a list of paragraphs');
  (c?.home?.requirements ?? []).forEach((r, i) => { need(r?.name, `requirement ${i + 1} name`); need(r?.text, `requirement ${i + 1} text`); });
  if (!Array.isArray(c?.problems) || c.problems.length === 0) errors.push('problems must be a list');
  (c?.problems ?? []).forEach((p, i) => { need(p?.title, `problem ${i + 1} title`); need(p?.text, `problem ${i + 1} text`); });
  for (const page of ['signatories', 'nominations', 'privacy']) need(c?.[page]?.heading, `${page}.heading`);

  for (const k of ['ARTICLE_URL', 'FORM_URL', 'SIGNATURES_CSV_URL', 'SITE_URL']) {
    if (s[k] && !/^https:\/\/[^\s"<>]+$/.test(s[k])) errors.push(`settings.${k} must be a full https:// link`);
  }
  if (s.REMOVAL_EMAIL && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(s.REMOVAL_EMAIL)) {
    errors.push('settings.REMOVAL_EMAIL does not look like an email address');
  }
  if (!['google-sheet-csv', 'api'].includes(s.DATA_SOURCE ?? 'google-sheet-csv')) {
    errors.push('settings.DATA_SOURCE must be "google-sheet-csv" or "api"');
  }
  if (!s.FORM_URL) warnings.push('FORM_URL is empty: the Sign button says "Signing opens soon".');
  if (!s.SIGNATURES_CSV_URL) warnings.push('SIGNATURES_CSV_URL is empty: no signatures are shown.');
  if (!s.REMOVAL_EMAIL) warnings.push('REMOVAL_EMAIL is empty: the Privacy page has no removal address.');
  if (!s.ARTICLE_URL) warnings.push('ARTICLE_URL is empty: the "Read the article" link is hidden.');
  return { errors, warnings };
}

// -------------------------------------------------------------- templates ---

const PAGES = [
  { file: 'index.html', nav: 'Home' },
  { file: 'signatories.html', nav: 'Signatories' },
  { file: 'nominations.html', nav: 'Nominations' },
  { file: 'privacy.html', nav: 'Privacy' },
];

function layout(ctx, { file, title, description, main, script }) {
  const { c, siteUrl, preview, config } = ctx;
  const abs = (p) => (siteUrl ? `${siteUrl}/${p}` : p);
  const pageUrl = file === 'index.html' ? (siteUrl ? `${siteUrl}/` : '') : abs(file);
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self' https://docs.google.com https://*.googleusercontent.com",
    "base-uri 'self'",
    "form-action 'none'",
    "object-src 'none'",
  ].join('; ');
  const nav = PAGES.map((p) => `<li><a href="${p.file}"${p.file === file ? ' aria-current="page"' : ''}>${esc(p.nav)}</a></li>`).join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="author" content="${esc(c.site.author)}">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="color-scheme" content="light dark">
${pageUrl ? `<link rel="canonical" href="${esc(pageUrl)}">\n` : ''}<meta property="og:type" content="${file === 'index.html' ? 'website' : 'article'}">
<meta property="og:site_name" content="${esc(c.site.shortTitle)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${pageUrl ? `<meta property="og:url" content="${esc(pageUrl)}">\n` : ''}<meta property="og:image" content="${esc(abs('assets/img/og-image.png'))}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(`${c.site.title}: ${c.site.subtitle}`)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(abs('assets/img/og-image.png'))}">
<link rel="icon" href="assets/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="assets/css/site.css">
<script type="application/json" id="site-config">${JSON.stringify(config).replace(/</g, '\\u003c')}</script>
${script ? `<script type="module" src="assets/js/pages/${script}"></script>\n` : ''}</head>
<body>
<a class="skip-link" href="#main">Skip to main content</a>
${preview ? '<p class="preview-banner">Preview with made-up sample signatures. Not live data.</p>\n' : ''}<header class="site-header">
  <div class="wrap">
    <a class="site-name" href="index.html">${esc(c.site.shortTitle)}</a>
    <nav aria-label="Main"><ul>${nav}</ul></nav>
  </div>
</header>
<main id="main" class="wrap" tabindex="-1">
${main}
</main>
<footer class="site-footer">
  <div class="wrap">
    <p>${esc(c.site.footer)} <a href="privacy.html">Privacy</a>.</p>
  </div>
</footer>
</body>
</html>
`;
}

function signButton(c) {
  const url = c.settings.FORM_URL;
  if (!url) return '<p class="button button-disabled">Signing opens soon</p>';
  return `<p><a class="button" href="${esc(url)}" rel="noopener">${esc(c.site.signButton)}</a></p>`;
}

function homeMain(c) {
  const h = c.home;
  const article = c.settings.ARTICLE_URL
    ? `<p class="article-link"><a href="${esc(c.settings.ARTICLE_URL)}" rel="noopener">Read the article</a></p>`
    : '';
  const requirements = h.requirements.map((r) => `
  <li class="requirement">
    <h3>${esc(r.name)}</h3>
    ${paras(r.text)}
    ${r.example ? `<p class="example"><span class="label">Example.</span> ${esc(r.example)}</p>` : ''}
  </li>`).join('');
  const problems = c.problems.map((p) => `
  <li class="problem" id="${slug(p.title)}">
    <h3>${esc(p.title)}</h3>
    ${paras(p.text)}
    ${p.note ? paras(p.note, 'note') : ''}
    ${p.source ? `<p class="source">${esc(p.source)}</p>` : ''}
  </li>`).join('');

  return `<header class="page-intro">
  <h1>${esc(c.site.title)}</h1>
  <p class="subtitle">${esc(c.site.subtitle)}</p>
  <p class="byline">By ${esc(c.site.author)}</p>
  ${article}
</header>

<section class="sign-panel" aria-labelledby="sign-heading">
  <h2 id="sign-heading" class="visually-hidden">Sign</h2>
  <p class="count" role="status" data-signature-count>Loading signatures…</p>
  ${signButton(c)}
  <p class="small">${esc(c.site.signNote)} <a href="privacy.html">What is collected</a></p>
  <p class="small"><a href="signatories.html">See who has signed</a></p>
</section>

<section aria-labelledby="summary-heading">
  <h2 id="summary-heading">${esc(h.summaryHeading)}</h2>
  ${h.summary.map((t) => paras(t)).join('\n')}
</section>

<section aria-labelledby="requirements-heading">
  <h2 id="requirements-heading">${esc(h.requirementsHeading)}</h2>
  ${paras(h.requirementsIntro)}
  <ol class="requirements">${requirements}
  </ol>
  ${paras(h.requirementsCaveat, 'caveat')}
</section>

<section aria-labelledby="problems-heading">
  <h2 id="problems-heading">${esc(h.problemsHeading)}</h2>
  ${paras(h.problemsIntro)}
  <ol class="problems">${problems}
  </ol>
</section>

<section aria-labelledby="nominate-heading" class="sign-panel sign-panel-end">
  <h2 id="nominate-heading">${esc(h.nominateHeading)}</h2>
  ${paras(h.nominateText)}
  ${signButton(c)}
  <p class="small"><a href="nominations.html">Read the nominations</a></p>
</section>`;
}

function signatoriesMain(c) {
  const p = c.signatories;
  return `<h1>${esc(p.heading)}</h1>
${paras(p.intro)}
${signButton(c)}
<form id="filters" class="filters" role="search" hidden>
  <div class="filter">
    <label for="search">${esc(p.searchLabel)}</label>
    <input id="search" type="search" autocomplete="off" spellcheck="false">
  </div>
  <div class="filter">
    <label for="field">${esc(p.fieldLabel)}</label>
    <select id="field"><option value="">${esc(p.allFields)}</option></select>
  </div>
</form>
<p id="status" class="status" role="status">Loading signatures…</p>
<ul id="signatory-list" class="signatory-list"></ul>
<noscript><p>The list needs JavaScript to load.</p></noscript>`;
}

function nominationsMain(c) {
  const p = c.nominations;
  return `<h1>${esc(p.heading)}</h1>
${paras(p.intro)}
<p id="status" class="status" role="status">Loading nominations…</p>
<ol id="nomination-list" class="nomination-list"></ol>
<p>Want to propose one? Nominate a problem when you sign.</p>
${signButton(c)}
<noscript><p>The list needs JavaScript to load.</p></noscript>`;
}

function privacyMain(c) {
  const p = c.privacy;
  const email = c.settings.REMOVAL_EMAIL;
  const emailHtml = email
    ? `<a href="mailto:${esc(email)}">${esc(email)}</a>`
    : '<strong>(email address to be added)</strong>';
  const sections = p.sections.map((s) => `
<section aria-labelledby="${slug(s.heading)}">
  <h2 id="${slug(s.heading)}">${esc(s.heading)}</h2>
  ${paras(s.text).replaceAll('{{REMOVAL_EMAIL}}', emailHtml)}
</section>`).join('');
  return `<h1>${esc(p.heading)}</h1>
<p class="small">Last updated ${esc(p.updated)}</p>
${sections}`;
}

// ------------------------------------------------------------------ build ---

export function build({ out = join(ROOT, 'dist'), preview = false, siteUrl, content } = {}) {
  const c = content ?? loadContent();
  const { errors, warnings } = checkContent(c);
  if (errors.length) throw new Error(`content/site.json needs fixing:\n- ${errors.join('\n- ')}`);

  const url = (siteUrl ?? (process.env.SITE_URL || c.settings.SITE_URL || '')).replace(/\/+$/, '');
  const config = {
    DATA_SOURCE: c.settings.DATA_SOURCE || 'google-sheet-csv',
    SIGNATURES_CSV_URL: preview ? 'sample-signatures.csv' : c.settings.SIGNATURES_CSV_URL,
  };
  const ctx = { c, siteUrl: url, preview, config };
  const short = c.site.shortTitle;

  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(join(ROOT, 'src', 'assets'), join(out, 'assets'), { recursive: true });
  if (preview) cpSync(join(ROOT, 'tests', 'fixtures', 'sample-signatures.csv'), join(out, 'sample-signatures.csv'));

  const pages = {
    'index.html': layout(ctx, { file: 'index.html', title: c.site.title, description: c.site.description, main: homeMain(c), script: 'home.js' }),
    'signatories.html': layout(ctx, { file: 'signatories.html', title: `${c.signatories.heading} · ${short}`, description: `Who has signed: ${c.site.description}`, main: signatoriesMain(c), script: 'signatories.js' }),
    'nominations.html': layout(ctx, { file: 'nominations.html', title: `${c.nominations.heading} · ${short}`, description: `Problems nominated by signatories. ${c.site.description}`, main: nominationsMain(c), script: 'nominations.js' }),
    'privacy.html': layout(ctx, { file: 'privacy.html', title: `${c.privacy.heading} · ${short}`, description: 'What the signing form collects, what is public, and how to have a signature removed.', main: privacyMain(c) }),
  };
  for (const [name, html] of Object.entries(pages)) writeFileSync(join(out, name), html);
  return { out, warnings, siteUrl: url };
}

// Run from the command line.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { out, warnings, siteUrl } = build({ preview: process.argv.includes('--preview') });
    for (const w of warnings) console.log(`note: ${w}`);
    console.log(`Built ${out}${siteUrl ? ` for ${siteUrl}` : ''}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
