/**
 * One-time Google setup for "Suggesting Millennium-Problems for Psychology".
 *
 * Paste this whole file at https://script.new, choose setUp, click Run, and
 * approve. It creates, in a Drive folder called
 * "Millennium-Problems for Psychology":
 *
 *   1. The Google Form, with every question and the ORCID check.
 *   2. A PRIVATE spreadsheet receiving the responses, with the
 *      "Signature approved" and "Suggestion approved" tick boxes and the
 *      "Map label" column (prefilled with the signer's short name).
 *   3. A separate PUBLIC spreadsheet holding only approved rows and public
 *      columns. Only this one is viewable by link; the website reads it.
 *
 * It then prints the three links the website needs. Running it again does
 * not create anything new; it just prints the links again.
 *
 * The private responses are never public: nothing in the private
 * spreadsheet is shared or published. This script copies approved rows,
 * public columns only, into the public spreadsheet whenever you tick or
 * untick a box (and once an hour as a safety net).
 *
 * Keep this script project: its triggers do the copying. Deleting it stops
 * updates to the public list.
 */

const TITLE = 'Millennium-Problems for Psychology';

const PROBLEMS = [
  'Consciousness', 'Symbol Grounding', 'Conceptual Origins & Modification',
  'Language Acquisition', 'Intelligence', 'Memory Storage', 'Mental Disorders',
  'Neuropsychological Disorders', 'Psychological Heritability',
  'Person vs. Situation', 'Morality',
];
const FIELDS = [
  'Cognitive', 'Clinical', 'Developmental', 'Social', 'Personality',
  'Behavioral & Cognitive Neuroscience', 'Behavioral Genetics',
  'Quantitative & Methods', 'Health', 'Educational', 'Industrial-Organizational',
  'Linguistics', 'Philosophy of Mind', 'Computer Science / AI', 'Other',
];
const STAGES = [
  'Undergraduate', 'Graduate student', 'Postdoc', 'Early-career faculty',
  'Mid-career or senior faculty', 'Researcher outside academia', 'Clinician',
  'Emeritus', 'Other',
];
const CONSENT = 'Show my name, affiliation, field and ORCID iD publicly as a signatory, along with the problems I back or suggest.';

// Question titles. These become the response sheet's column headers.
const Q = {
  name: 'Name',
  affiliation: 'Affiliation',
  field: 'Field',
  stage: 'Career stage',
  orcid: 'ORCID iD',
  consent: 'Consent',
  backed: 'Which of these problems would you back?',
  shortName: 'Short name for your problem',
  description: 'Description',
  finishLine: 'What would count as solving it?',
  email: 'Email (optional)',
};
const COL_SIG = 'Signature approved';
const COL_SUG = 'Suggestion approved';
const COL_LABEL = 'Map label';

// Wording that can be refreshed later with refreshWording().
const CONFIRMATION = 'Thank you for signing. Your name will appear on the site after a short review, usually within a day.';
const ORCID_HELP = 'Your ORCID iD is the 16-digit number shown under your name when you sign in at https://orcid.org. '
  + 'No iD yet? Creating one is free and takes about two minutes: https://orcid.org/register. '
  + 'Format: 0000-0000-0000-0000.';
const SHORT_NAME_HELP = 'Two to five words. This is what appears on the bubble board.';
const NOTE_SIG = 'Tick to show this signature on the site.';
const NOTE_SUG = 'Tick to also show this row\'s suggestion on the bubble board (needs Signature approved too).';
const NOTE_LABEL = 'What the suggestion is called on the bubble board. Starts as the signer\'s short name. '
  + 'Give near-duplicate suggestions the same label so they count together, or type one of the eleven problem names to add it to that problem.';

const ORCID_PATTERN = '^\\s*(https?://(www\\.)?orcid\\.org/)?\\d{4}-\\d{4}-\\d{4}-\\d{3}[\\dXx]\\s*$';
const WORDS_PATTERN = '^\\s*\\S+(\\s+\\S+){1,4}\\s*$';

// ------------------------------------------------------------- setUp ---

function setUp() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('PUBLIC_ID')) {
    console.log('Setup already done. Here are the links again.');
    printLinks_();
    return;
  }

  const folder = DriveApp.createFolder(TITLE);

  // 1. The form.
  const form = FormApp.create('Sign: ' + TITLE);
  form.setTitle('Sign: Suggesting Millennium-Problems for Psychology');
  form.setDescription(
    'Sign the proposal for Millennium-style problems in psychology, say which problems you back, '
    + 'and suggest your own. It takes about three minutes and you will need your ORCID iD.\n\n'
    + 'After a short review, your name, affiliation, field and ORCID iD are shown publicly, along with '
    + 'the problems you back or suggest. Your career stage and email are never shown.');
  tryIt_(() => form.setCollectEmail(false));
  tryIt_(() => form.setLimitOneResponsePerUser(false));
  tryIt_(() => form.setRequireLogin(false));
  form.setAllowResponseEdits(false);
  form.setShowLinkToRespondAgain(false);
  form.setConfirmationMessage(CONFIRMATION);

  form.addTextItem().setTitle(Q.name).setHelpText('As you would like it to appear publicly.').setRequired(true);
  form.addTextItem().setTitle(Q.affiliation).setHelpText('University or organization.').setRequired(true);
  form.addListItem().setTitle(Q.field).setChoiceValues(FIELDS).setRequired(true);
  form.addListItem().setTitle(Q.stage).setHelpText('Not shown publicly.').setChoiceValues(STAGES).setRequired(true);
  form.addTextItem().setTitle(Q.orcid)
    .setHelpText(ORCID_HELP)
    .setRequired(true)
    .setValidation(FormApp.createTextValidation()
      .setHelpText('Please enter your ORCID iD with dashes, like 0000-0002-1825-0097.')
      .requireTextMatchesPattern(ORCID_PATTERN).build());
  form.addCheckboxItem().setTitle(Q.consent).setChoiceValues([CONSENT]).setRequired(true);
  form.addCheckboxItem().setTitle(Q.backed).setChoiceValues(PROBLEMS).setRequired(false);
  form.addSectionHeaderItem().setTitle('Suggest a problem (optional)')
    .setHelpText('Leave this part blank if you only want to sign.');
  form.addTextItem().setTitle(Q.shortName)
    .setHelpText(SHORT_NAME_HELP)
    .setValidation(FormApp.createTextValidation()
      .setHelpText('Please use two to five words.')
      .requireTextMatchesPattern(WORDS_PATTERN).build());
  form.addParagraphTextItem().setTitle(Q.description).setHelpText('What is the problem, in a few sentences?');
  form.addParagraphTextItem().setTitle(Q.finishLine);
  form.addTextItem().setTitle(Q.email)
    .setHelpText('So I can contact you about this initiative or confirm a removal request. Never shown publicly.')
    .setValidation(FormApp.createTextValidation()
      .setHelpText('Please enter a valid email address.')
      .requireTextIsEmail().build());

  // 2. The private responses spreadsheet.
  const priv = SpreadsheetApp.create(TITLE + ': responses (PRIVATE)');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, priv.getId());
  const responses = waitForResponseSheet_(priv.getId());
  const privSs = SpreadsheetApp.openById(priv.getId());
  privSs.getSheets().forEach((s) => {
    if (s.getSheetId() !== responses.getSheetId() && s.getLastRow() === 0) privSs.deleteSheet(s);
  });

  const formCols = responses.getLastColumn();
  if (responses.getMaxColumns() < formCols + 3) {
    responses.insertColumnsAfter(responses.getMaxColumns(), formCols + 3 - responses.getMaxColumns());
  }
  const extra = responses.getRange(1, formCols + 1, 1, 3);
  extra.setValues([[COL_SIG, COL_SUG, COL_LABEL]]).setBackground('#fff3c4').setFontColor('#1c1c1c');
  responses.getRange(1, formCols + 1).setNote(NOTE_SIG);
  responses.getRange(1, formCols + 2).setNote(NOTE_SUG);
  responses.getRange(1, formCols + 3).setNote(NOTE_LABEL);
  responses.getRange(1, 1, 1, formCols + 3).setFontWeight('bold').setWrap(true);
  responses.setFrozenRows(1);
  // Tick boxes for the two approval columns. Validation only (no values), so
  // new form responses still land directly below the last one.
  responses.getRange(2, formCols + 1, responses.getMaxRows() - 1, 2)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());

  // 3. The public spreadsheet.
  const pub = SpreadsheetApp.create(TITLE + ': public data (shown on the website)');
  const sigTab = pub.getSheets()[0].setName('Public signatures');
  const sugTab = pub.insertSheet('Public suggestions');
  DriveApp.getFileById(pub.getId()).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  [form.getId(), priv.getId(), pub.getId()].forEach((id) => DriveApp.getFileById(id).moveTo(folder));

  props.setProperties({
    FORM_ID: form.getId(),
    PRIVATE_ID: priv.getId(),
    RESPONSES_SHEET_ID: String(responses.getSheetId()),
    PUBLIC_ID: pub.getId(),
    PUBLIC_SIG_GID: String(sigTab.getSheetId()),
    PUBLIC_SUG_GID: String(sugTab.getSheetId()),
  });

  // 4. Keep the public copy up to date.
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('onResponsesChange').forSpreadsheet(priv.getId()).onChange().create();
  ScriptApp.newTrigger('onNewResponse').forSpreadsheet(priv.getId()).onFormSubmit().create();
  ScriptApp.newTrigger('syncPublic').timeBased().everyHours(1).create();

  // New forms must be published before they accept responses.
  tryIt_(() => form.setPublished(true));
  form.setAcceptingResponses(true);

  syncPublic();
  printLinks_();
}

/**
 * Re-applies the wording above to the live form (confirmation message,
 * ORCID and short-name help) and the private sheet's header notes.
 * Safe to run any time; changes nothing else.
 */
function refreshWording() {
  const p = PropertiesService.getScriptProperties();
  const form = FormApp.openById(p.getProperty('FORM_ID'));
  let changed = 0;
  form.setConfirmationMessage(CONFIRMATION); changed++;
  form.getItems().forEach((item) => {
    if (item.getTitle() === Q.shortName) { item.setHelpText(SHORT_NAME_HELP); changed++; }
    if (item.getTitle() === Q.orcid) { item.setHelpText(ORCID_HELP); changed++; }
  });
  const sheet = responsesSheet_();
  const head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map((h) => String(h).trim());
  [[COL_SIG, NOTE_SIG], [COL_SUG, NOTE_SUG], [COL_LABEL, NOTE_LABEL]].forEach(([title, note]) => {
    const i = head.indexOf(title);
    if (i >= 0) { sheet.getRange(1, i + 1).setNote(note); changed++; }
  });
  console.log('Updated ' + changed + ' places (expected 6: confirmation message, two help texts, three sheet notes).');
  console.log('Form editor: ' + form.getEditUrl());
}

// ---------------------------------------------------------- triggers ---

/** Runs on every edit of the private spreadsheet (ticks, Map labels, deleted rows). */
function onResponsesChange() {
  syncPublic();
}

/** Runs when a response arrives: prefill Map label, add the tick boxes. */
function onNewResponse(e) {
  const sheet = responsesSheet_();
  const row = e && e.range ? e.range.getRow() : sheet.getLastRow();
  const c = columns_(sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]);
  sheet.getRange(row, c.sig + 1, 1, 2)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
  const shortName = String(sheet.getRange(row, c.shortName + 1).getValue()).trim();
  const label = sheet.getRange(row, c.label + 1);
  if (shortName && String(label.getValue()).trim() === '') label.setValue(asText_(shortName));
}

/** Copies approved rows, public columns only, into the public spreadsheet. */
function syncPublic() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    const props = PropertiesService.getScriptProperties();
    const values = responsesSheet_().getDataRange().getValues();
    const c = columns_(values[0]);

    const sigs = [['Name', 'Affiliation', 'Field', 'ORCID iD', 'Problems backed']];
    const sugs = [['ORCID iD', 'Map label', 'Description', 'What would count as solving it']];
    values.slice(1).forEach((row) => {
      if (row[c.sig] !== true) return;
      sigs.push([row[c.name], row[c.affiliation], row[c.field], row[c.orcid], row[c.backed]]);
      const label = String(row[c.label]).trim() || String(row[c.shortName]).trim();
      if (row[c.sug] === true && label) {
        sugs.push([row[c.orcid], label, row[c.description], row[c.finishLine]]);
      }
    });

    const pub = SpreadsheetApp.openById(props.getProperty('PUBLIC_ID'));
    writeTab_(sheetById_(pub, props.getProperty('PUBLIC_SIG_GID')), sigs);
    writeTab_(sheetById_(pub, props.getProperty('PUBLIC_SUG_GID')), sugs);
  } finally {
    lock.releaseLock();
  }
}

// ----------------------------------------------------------- helpers ---

function printLinks_() {
  const p = PropertiesService.getScriptProperties();
  const form = FormApp.openById(p.getProperty('FORM_ID'));
  let formUrl = form.getPublishedUrl();
  tryIt_(() => { formUrl = form.shortenFormUrl(formUrl); });
  const csv = (gid) => 'https://docs.google.com/spreadsheets/d/' + p.getProperty('PUBLIC_ID') + '/export?format=csv&gid=' + gid;
  console.log([
    '',
    '===== Paste these three lines back to Claude =====',
    'FORM_URL: ' + formUrl,
    'SIGNATURES_CSV_URL: ' + csv(p.getProperty('PUBLIC_SIG_GID')),
    'SUGGESTIONS_CSV_URL: ' + csv(p.getProperty('PUBLIC_SUG_GID')),
    '',
    '===== For you only (bookmark these) =====',
    'Approve signatures here (PRIVATE): ' + SpreadsheetApp.openById(p.getProperty('PRIVATE_ID')).getUrl(),
    'Edit the form: ' + form.getEditUrl(),
  ].join('\n'));
}

function responsesSheet_() {
  const p = PropertiesService.getScriptProperties();
  return sheetById_(SpreadsheetApp.openById(p.getProperty('PRIVATE_ID')), p.getProperty('RESPONSES_SHEET_ID'));
}

function sheetById_(ss, id) {
  const sheet = ss.getSheets().find((s) => String(s.getSheetId()) === String(id));
  if (!sheet) throw new Error('A tab this script relies on was deleted from "' + ss.getName() + '".');
  return sheet;
}

/** Column positions by header text, so the order can change safely. */
function columns_(headerRow) {
  const head = headerRow.map((h) => String(h).trim());
  const find = (title) => {
    const i = head.indexOf(title);
    if (i < 0) throw new Error('The responses sheet has no "' + title + '" column. Was a header or question renamed?');
    return i;
  };
  return {
    name: find(Q.name), affiliation: find(Q.affiliation), field: find(Q.field), orcid: find(Q.orcid),
    backed: find(Q.backed), shortName: find(Q.shortName), description: find(Q.description),
    finishLine: find(Q.finishLine), sig: find(COL_SIG), sug: find(COL_SUG), label: find(COL_LABEL),
  };
}

/** Writes rows as plain text: no formulas, dates or numbers are ever interpreted. */
function writeTab_(sheet, rows) {
  sheet.clearContents();
  sheet.getRange(1, 1, rows.length, rows[0].length).setValues(rows.map((r) => r.map(asText_)));
}

/** A leading apostrophe makes Sheets store the value as text (it is not part of the value). */
function asText_(v) {
  const s = v === null || v === undefined ? '' : String(v);
  return s === '' ? '' : "'" + s;
}

function waitForResponseSheet_(spreadsheetId) {
  for (let i = 0; i < 20; i++) {
    SpreadsheetApp.flush();
    const sheet = SpreadsheetApp.openById(spreadsheetId).getSheets().find((s) => s.getFormUrl());
    if (sheet && sheet.getLastColumn() >= 12) return sheet;
    Utilities.sleep(1500);
  }
  throw new Error('The form\'s response sheet did not appear. Run setUp again in a minute.');
}

function tryIt_(fn) {
  try { fn(); } catch (err) { console.log('(skipped: ' + err.message + ')'); }
}
