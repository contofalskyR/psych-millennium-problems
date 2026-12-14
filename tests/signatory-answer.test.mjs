// Exercise the private export and public reader together, with fictitious responses only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseSignatures, parseSuggestions, buildMap } from '../assets/js/tally.js';
import { parseCsv } from '../assets/js/csv.js';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const content = JSON.parse(read('content/site.json'));
const gs = vm.createContext({});
vm.runInContext(read('setup/google-setup.gs') +
  '\nthis.config = {Q, SIGN_YES, SIGN_NO, ANSWER_OPT_IN, COL_ANSWER, COL_SIG, COL_SUG, COL_LABEL};', gs);
const { Q, SIGN_YES, SIGN_NO, ANSWER_OPT_IN, COL_ANSWER, COL_SIG, COL_SUG, COL_LABEL } = gs.config;
const id = '0000-0002-1825-0097';
const answer = 'Memory storage.\nI would ask a model to predict which details we forget, and when.';
const row = {
  [Q.name]: 'Example Signer', [Q.field]: 'Cognitive', [Q.orcid]: id, [Q.affiliation]: 'Example University',
  [Q.signs]: SIGN_YES, [Q.backed]: 'Memory Storage', [Q.answer]: answer, [Q.shareAnswer]: ANSWER_OPT_IN,
  [Q.shortName]: '', [Q.description]: '', [Q.finishLine]: '', [Q.email]: 'private@example.org',
  [COL_SIG]: true, [COL_SUG]: false, [COL_LABEL]: '', [COL_ANSWER]: true,
};
const headers = Object.keys(row);
function exported(overrides, head = headers) {
  const rows = overrides.map((extra) => head.map((h) => ({ ...row, ...extra })[h]));
  return JSON.parse(JSON.stringify(gs.publicRows_([head, ...rows])));
}
function readSig(sigs) {
  const csv = sigs.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\r\n');
  return parseSignatures(parseCsv(csv), content.problems);
}

test('answer needs an explicit signature, permission and both approvals on the same row', () => {
  for (const [key, values] of [
    [Q.shareAnswer, ['', 'Yes', 'No', true, 'unrecognized choice']], [Q.signs, ['', 'unknown', SIGN_NO]],
    [COL_ANSWER, [false, '', 'true', 1]], [COL_SIG, [false, '', 'true', 1]],
    [Q.orcid, ['', '0000-0002-1825-0098']],
  ]) {
    for (const value of values) {
      const data = exported([{ [key]: value }]);
      assert.ok(!JSON.stringify(data).includes('which details'), key + ' = ' + String(value));
    }
  }
  const data = exported([{ [Q.shareAnswer]: '' }, { [COL_ANSWER]: false }]);
  assert.ok(!JSON.stringify(data).includes('which details'));
  assert.equal(readSig(data.sigs).signatories.length, 1);
  assert.equal(readSig(data.sigs).signatories[0].answer, '');
});

test('a missing or ambiguous permissions column fails closed and old signatures still load', () => {
  for (const key of [Q.signs, Q.answer, Q.shareAnswer, COL_ANSWER, COL_SIG]) {
    for (const head of [[...headers, key], ...(key === COL_SIG ? [] : [headers.filter((h) => h !== key)])]) {
      const { sigs } = exported([{}], head);
      assert.ok(!JSON.stringify(sigs).includes('which details'));
      assert.equal(readSig(sigs).signatories[0].answer, '');
    }
  }
  const old = headers.filter((h) => ![Q.answer, Q.shareAnswer, COL_ANSWER].includes(h));
  assert.equal(exported([{}], old).sigs[0].includes('Signatory answer'), false);
});

test('opted-in text survives CSV, has no effect on problem counts and can be withdrawn independently', () => {
  const { sigs, sugs } = exported([{}], [...headers].reverse());
  const { signatories } = readSig(sigs);
  assert.equal(signatories[0].answer, answer);
  assert.equal(sigs[0].length, sigs[1].length);
  assert.equal(sigs[0].at(-1), 'Signatory answer');
  assert.equal(sugs.length, 1);
  assert.ok(!JSON.stringify(sigs).includes(ANSWER_OPT_IN));
  assert.ok(!JSON.stringify(sigs).includes('private@example.org'));
  const withdrawn = readSig(exported([{ [COL_ANSWER]: false }]).sigs).signatories;
  assert.equal(withdrawn.length, 1);
  assert.equal(withdrawn[0].answer, '');
  assert.deepEqual(buildMap(content.problems, signatories, []), buildMap(content.problems, withdrawn, []));
  assert.equal(readSig(exported([{ [Q.answer]: '  \n ' }]).sigs).signatories[0].answer, '');
});

test('suggestions stay independent, including from non-signers and returning signers', () => {
  const suggestion = { [Q.signs]: SIGN_NO, [Q.shortName]: 'Human Learning', [COL_SUG]: true,
    [Q.finishLine]: 'A different criterion', [Q.answer]: 'Do not publish' };
  const { sigs, sugs } = exported([suggestion]);
  assert.ok(!JSON.stringify([sigs, sugs]).includes('Do not publish'));
  assert.equal(readSig(sigs).nonSigners[0].answer, '');
  assert.equal(parseSuggestions(sugs)[0].finishLine, 'A different criterion');
  assert.equal(readSig(exported([{}, suggestion]).sigs).signatories[0].answer, answer);
  sigs[1][sigs[0].indexOf('Signatory answer')] = 'Unexpected';
  assert.equal(readSig(sigs).nonSigners[0].answer, '');
});

test('replacing a signature clears its old answer even from the public spreadsheet', () => {
  const next = { [Q.orcid]: 'https://orcid.org/' + id, [Q.answer]: 'Revised' };
  for (const edit of [{ [Q.shareAnswer]: '' }, { [Q.answer]: '' }, { [COL_ANSWER]: false }]) {
    const data = exported([{}, { ...next, ...edit }]);
    assert.ok(!JSON.stringify(data).includes('which details'));
    assert.equal(readSig(data.sigs).signatories[0].answer, '');
  }
  const updated = exported([{}, next]);
  assert.ok(!JSON.stringify(updated).includes('which details'));
  assert.equal(readSig(updated.sigs).signatories[0].answer, 'Revised');
  assert.equal(readSig(exported([{}, { ...next, [COL_SIG]: false }]).sigs).signatories[0].answer, answer);
});

test('installing twice puts one optional paragraph and unchecked permission before suggestions', () => {
  const items = [];
  function add(type, title) {
    const item = {
      type, title, getIndex() { return items.indexOf(this); }, getTitle() { return this.title; },
      setTitle(value) { this.title = value; return this; }, setHelpText(value) { this.help = value; return this; },
      setChoiceValues(value) { this.choices = [...value]; return this; },
      setRequired(value) { this.required = value; return this; },
      setValidation(value) { this.validation = value; return this; },
      asParagraphTextItem() { assert.equal(type, 'paragraph'); return this; },
      asCheckboxItem() { assert.equal(type, 'checkbox'); return this; },
    };
    items.push(item);
    return item;
  }
  const form = {
    getItems: () => [...items], addParagraphTextItem: () => add('paragraph'), addCheckboxItem: () => add('checkbox'),
    moveItem: (from, to) => items.splice(to, 0, items.splice(from, 1)[0]),
  };
  gs.FormApp = { createParagraphTextValidation: () => {
    const v = {};
    return { requireTextLengthLessThanOrEqualTo(n) { v.max = n; return this; },
      setHelpText(t) { v.error = t; return this; }, build: () => v };
  } };
  add('radio', Q.signs);
  add('checkbox', Q.backed);
  add('section', 'Suggest a problem');
  add('paragraph', Q.finishLine);
  gs.ensureSignatoryItems_(form);
  gs.ensureSignatoryItems_(form);
  assert.deepEqual(items.map((i) => i.title), [Q.signs, Q.backed, Q.answer, Q.shareAnswer, 'Suggest a problem', Q.finishLine]);
  assert.equal(items[2].required, false);
  assert.equal(items[3].required, false);
  assert.deepEqual(items[3].choices, [ANSWER_OPT_IN]);
  assert.match(items[2].help, /private/);
  // The answer is capped at 1,000 characters on the form, and the help text says so.
  assert.equal(items[2].validation.max, 1000);
  assert.match(items[2].help, /Up to 1,000 characters\./);
  assert.match(items[2].validation.error, /1,000 characters/);
  assert.match(ANSWER_OPT_IN, /public spreadsheet/);
  assert.ok(content.response.answerHeading);
});

test('the review column survives a rerun and slow form updates, without writing any approval values', () => {
  const head = headers.filter((key) => ![COL_ANSWER, Q.shareAnswer].includes(key));
  const validations = [];
  let max = head.length + 1;
  const sheet = {
    getMaxColumns: () => max, getLastColumn: () => head.length, getMaxRows: () => 101,
    insertColumnAfter(col) { assert.equal(col, max); max++; },
    getRange(r, c, height, width) {
      return {
        getValues: () => [[...head]],
        setValue(v) { assert.equal(r, 1); head[c - 1] = v; return this; },
        setNote() { return this; }, setBackground() { return this; }, setFontColor() { return this; },
        setFontWeight() { return this; }, setWrap() { return this; },
        setDataValidation(rule) { validations.push([r, c, height, width, rule]); },
      };
    },
  };
  gs.Utilities = { sleep() { head.push(Q.shareAnswer); } };
  gs.SpreadsheetApp = { newDataValidation: () => ({ requireCheckbox() { return this; }, build: () => 'checkbox' }) };
  gs.ensureAnswerReview_(sheet);
  gs.ensureAnswerReview_(sheet);
  assert.equal(head.filter((k) => k === COL_ANSWER).length, 1);
  assert.deepEqual(validations, [[2, max, 100, 1, 'checkbox'], [2, max, 100, 1, 'checkbox']]);
  head.push(COL_ANSWER);
  assert.throws(() => gs.ensureAnswerReview_(sheet), /Duplicate/);
});

test('the question and the site text read as agreed', () => {
  assert.equal(Q.answer, 'What would another researcher have to demonstrate for you to concede that a fundamental problem '
    + 'in your area of expertise had been solved?');
  assert.ok(Q.answer.length <= 500, 'fits a Google Forms question title');
  const privacy = content.privacy.paragraphs;
  assert.match(privacy[0], /^What is collected: /);
  assert.match(privacy[0], /describe what would convince you/);
  assert.match(content.proposal.signText, /You can also tell me what evidence/);
  // First person singular throughout: the site is one researcher's project.
  const all = JSON.stringify(content);
  assert.ok(!/\b(tell us|contact us|email us)\b/i.test(all), 'no "us" where "me" is meant');
});
