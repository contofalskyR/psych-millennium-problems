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
 *   4. Brigading checks: for each response, the script looks the ORCID iD up
 *      on ORCID's public record and fills in "ORCID name", "Name matches",
 *      "ORCID shows" and "Check". Rows that are not OK are shaded red.
 *      Nothing is ever approved automatically: only you tick the boxes.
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
 *
 * Already using this form? Run addSignatoryQuestion once to add the
 * optional answer, its sharing choice and the private review checkbox.
 *
 * Already set up before the checks existed? Choose addChecks and click Run
 * once (Google asks you to allow connecting to ORCID).
 *
 * The script may only contact ORCID's public API: copy setup/appsscript.json
 * into the project's appsscript.json (Project Settings > Show
 * "appsscript.json" manifest file in editor). checkFetchLimit confirms it.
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
const CONSENT = 'Show my name, affiliation, field and ORCID iD publicly: as a signatory with the problems I back or suggest '
  + 'if I sign, or with my suggestion only if I do not sign.';
const SIGN_YES = 'Yes, list me as a signatory';
const SIGN_NO = 'No, I only want to suggest a problem';
const SIGNS_HELP = 'Already signed and only adding a suggestion? Choose No. Your signature stays.';
const ANSWER_MAX = 1000; // characters; the form refuses longer answers
const ANSWER_HELP = 'Optional for signatories. Name one problem from the list or your own field. '
  + 'In one to three sentences, describe the evidence that would convince you. Up to 1,000 characters. '
  + 'Your answer stays private unless you check the box below and I approve it.';
const ANSWER_TOO_LONG = 'Please keep your answer to 1,000 characters or fewer.';
const ANSWER_OPT_IN = 'I agree to have this answer published under my name on the response page '
  + 'and in the public spreadsheet after review.';
const COL_ANSWER = 'Answer approved';
const NOTE_ANSWER = 'Tick only after reviewing the answer. It appears only for an approved signature '
  + 'with explicit permission to share this answer. Untick to remove the answer and keep the signature.';
const FORM_DESCRIPTION = 'Sign the proposal for Millennium-style problems in psychology, say which problems you back, '
  + 'and suggest your own, or suggest a problem without signing. It takes about three minutes and you will need your ORCID iD.\n\n'
  + 'After a short review, your name, affiliation, field and ORCID iD are shown publicly: as a signatory with the problems '
  + 'you back or suggest, or, if you do not sign, with your suggestion only. People who do not sign are not counted as '
  + 'signatories. Your career stage and email are never shown.';
const BACKED_HELP = 'Skip this if you are only suggesting a problem: it is ignored unless you sign.';
const SUGGEST_TITLE = 'Suggest a problem';
const SUGGEST_HELP = 'Optional if you sign. If you are not signing, this is the part that counts.';
const SIGNIN_CODE_HELP = 'Filled in automatically when you sign in with ORCID. Leave it blank if you typed your iD.';
const SIGNIN_CODE_PATTERN = '^\\s*[0-9a-f]{32}\\s*$';

// Question titles. These become the response sheet's column headers.
const Q = {
  name: 'Name',
  affiliation: 'Affiliation',
  field: 'Field',
  stage: 'Career stage',
  orcid: 'ORCID iD',
  signinCode: 'ORCID sign-in code',
  signs: 'Do you sign this proposal?',
  consent: 'Consent',
  backed: 'Which of these problems would you back?',
  answer: 'What would another researcher have to demonstrate for you to concede that a fundamental problem in your area of expertise had been solved?',
  shareAnswer: 'Share my answer publicly (optional)',
  shortName: 'Short name for your problem',
  description: 'Description',
  finishLine: 'What would count as solving it?',
  email: 'Email (optional)',
};
const COL_SIG = 'Signature approved';
const COL_SUG = 'Suggestion approved';
const COL_LABEL = 'Map label';
const COL_ORCID_NAME = 'ORCID name';
const COL_MATCH = 'Name matches';
const COL_SHOWS = 'ORCID shows';
const COL_CHECK = 'Check';
const CHECK_COLUMNS = [COL_ORCID_NAME, COL_MATCH, COL_SHOWS, COL_CHECK];
const COL_SIGNED_IN = 'Signed in with ORCID';
const NOTE_SIGNED_IN = 'Yes only if this response came through ORCID sign-in: its sign-in code is genuine, unexpired and '
  + 'not used before, the iD was not changed, and the name typed matches the name ORCID returned (Yes or Partly). '
  + 'Otherwise it says why. Advice only: a "No" row can still be approved, and shows on the site as self-reported.';
const SIGNIN_TAB = 'Sign-ins'; // written by the separate sign-in endpoint (setup/signin-endpoint.gs)
// "Used in row" is a note for you; rows shift when one above is deleted. "Used by response" (the form
// Timestamp and iD) is what decides whether a code was already used.
const SIGNIN_HEADERS = ['Code fingerprint', 'ORCID iD', 'Name from ORCID', 'Issued', 'Expires', 'Used in row', 'Used by response'];
const RECORD_NEW_DAYS = 30; // Check flags ORCID records created fewer days than this before the response
const CHECK_NOTES = [
  'Filled in by the script from the public ORCID record of the iD typed in the form.',
  'Yes, Partly or No: the name typed in the form against the ORCID record, ignoring case, accents and punctuation.',
  'Whether the public ORCID record lists any employment, education or work, and when the record was created, counted '
    + 'to this response. Brand-new or empty records are a common sign of fake sign-ups.',
  'OK only if the iD passes its checksum, the name matches, the record shows an affiliation or a work, the record was '
    + 'not created in the 30 days before the response, and the iD is not already approved in another row. Otherwise it says why, and the row is shaded red. For a second entry from the same '
    + 'person it says what approving it would do: keep the signature and add the suggestion, or replace an earlier signature. '
    + 'This is advice only: nothing is ever approved automatically.',
];
const MARK = {
  badId: '(not looked up: iD fails its checksum)',
  missing: '(no ORCID record with this iD)',
  locked: '(ORCID record locked or deactivated)',
  error: '(ORCID not reached yet: retries hourly)',
  hidden: '(name not public on ORCID)',
};
const ORCID_API = 'https://pub.orcid.org/v3.0/';
const LOOKUPS_PER_RUN = 300;

// Wording that can be refreshed later with refreshWording().
const SITE_URL = 'https://contofalskyr.github.io/psych-millennium-problems/';
const CONFIRMATION = 'Thank you for taking part. Your name will appear on the site after a short review, usually within a day.\n'
  + 'Know someone who should see this? Share it: ' + SITE_URL;
const ORCID_HELP = 'Your ORCID iD is the 16-digit number shown under your name when you sign in at https://orcid.org. '
  + 'No iD yet? Creating one is free and takes about two minutes: https://orcid.org/register. '
  + 'Format: 0000-0000-0000-0000.';
const PAUSE_TAB = 'Pause';
const PAUSED_MESSAGE = 'Signing is paused for a short while. Please try again later.';
const SHORT_NAME_HELP = 'Two to five words. This is what appears on the bubble board.';
const NOTE_SIG = 'Tick to show this signature on the site. Has no effect on rows that answered No to signing.';
const NOTE_SUG = 'Tick to show this row\'s suggestion on the bubble board. If they signed, it needs Signature approved too. '
  + 'If they answered No to signing, tick only this box: it adds the suggestion to their signature if they signed in another '
  + 'row, and otherwise lists them under "Suggested a problem without signing".';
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
  form.setDescription(FORM_DESCRIPTION);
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
  addSigninCodeItem_(form);
  form.addMultipleChoiceItem().setTitle(Q.signs).setHelpText(SIGNS_HELP).setChoiceValues([SIGN_YES, SIGN_NO]).setRequired(true);
  form.addCheckboxItem().setTitle(Q.consent).setChoiceValues([CONSENT]).setRequired(true);
  form.addCheckboxItem().setTitle(Q.backed).setHelpText(BACKED_HELP).setChoiceValues(PROBLEMS).setRequired(false);
  ensureSignatoryItems_(form);
  form.addSectionHeaderItem().setTitle(SUGGEST_TITLE).setHelpText(SUGGEST_HELP);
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
  addCheckColumns_(responses);
  ensureAnswerReview_(responses);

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
  ScriptApp.newTrigger('checkPending').timeBased().everyHours(1).create();
  form.setCustomClosedFormMessage(PAUSED_MESSAGE);

  // New forms must be published before they accept responses.
  tryIt_(() => form.setPublished(true));
  form.setAcceptingResponses(true);
  addPauseControl_(privSs, form);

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
  form.setDescription(FORM_DESCRIPTION); changed++;
  form.getItems().forEach((item) => {
    const title = item.getTitle();
    if (title === Q.shortName) { item.setHelpText(SHORT_NAME_HELP); changed++; }
    if (title === Q.orcid) { item.setHelpText(ORCID_HELP); changed++; }
    if (title === Q.consent) { item.asCheckboxItem().setChoiceValues([CONSENT]); changed++; }
    if (title === Q.backed) { item.setHelpText(BACKED_HELP); changed++; }
    if (title === Q.signs) { item.setHelpText(SIGNS_HELP); changed++; }
    if (title === Q.signinCode) { item.setHelpText(SIGNIN_CODE_HELP); changed++; }
    if (item.getType() === FormApp.ItemType.SECTION_HEADER && title.indexOf('Suggest a problem') === 0) {
      item.setTitle(SUGGEST_TITLE).setHelpText(SUGGEST_HELP); changed++;
    }
  });
  const sheet = responsesSheet_();
  const head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map((h) => String(h).trim());
  [[COL_SIG, NOTE_SIG], [COL_SUG, NOTE_SUG], [COL_LABEL, NOTE_LABEL], [COL_CHECK, CHECK_NOTES[CHECK_COLUMNS.indexOf(COL_CHECK)]],
    [COL_SHOWS, CHECK_NOTES[CHECK_COLUMNS.indexOf(COL_SHOWS)]], [COL_SIGNED_IN, NOTE_SIGNED_IN]].forEach(([title, note]) => {
    const i = head.indexOf(title);
    if (i >= 0) { sheet.getRange(1, i + 1).setNote(note); changed++; }
  });
  console.log('Updated ' + changed + ' places (expected 12, or 15 after addSignIn: confirmation message, description, consent, four help texts, '
    + 'the suggestion heading, four sheet notes).');
  console.log('Form editor: ' + form.getEditUrl());
}

/**
 * Run once on a form made before people could suggest without signing:
 * adds the required "Do you sign this proposal?" question just above
 * Consent, updates the wording that mentions signing, and republishes
 * the public tabs with their new "Signs" column. Safe to run again.
 */
function addSignQuestion() {
  const p = PropertiesService.getScriptProperties();
  const form = FormApp.openById(p.getProperty('FORM_ID'));
  const items = form.getItems();
  let q = items.find((item) => item.getTitle() === Q.signs);
  if (!q) {
    q = form.addMultipleChoiceItem().setTitle(Q.signs).setChoiceValues([SIGN_YES, SIGN_NO]).setRequired(true);
    const consent = form.getItems().find((item) => item.getTitle() === Q.consent);
    if (consent) form.moveItem(q.getIndex(), consent.getIndex());
    console.log('Added the question "' + Q.signs + '".');
  } else {
    q.asMultipleChoiceItem().setChoiceValues([SIGN_YES, SIGN_NO]).setRequired(true);
    q.setHelpText(SIGNS_HELP);
    console.log('The question was already there; its answers are up to date.');
  }
  refreshWording();
  // The responses sheet gets its new column a moment after the question is added.
  for (let i = 0; i < 10 && responsesSheet_().getRange(1, 1, 1, responsesSheet_().getLastColumn())
    .getValues()[0].map((h) => String(h).trim()).indexOf(Q.signs) < 0; i++) Utilities.sleep(1000);
  syncPublic();
  refreshChecks();
  console.log('Done. Earlier responses, which never saw the question, count as signing.');
}

// ---------------------------------------------------- ORCID sign-in ---
//
// The site's "Sign in with ORCID" sends people through ORCID and a separate,
// small endpoint (setup/signin-endpoint.gs), which writes a fingerprint of a
// one-time sign-in code to the "Sign-ins" tab and pre-fills the form with
// the name, iD and code. Here each submitted row is compared with that tab,
// once, and the result goes in "Signed in with ORCID". Advice only.

/**
 * Run once when switching ORCID sign-in on (not before the code review is
 * done): adds the "ORCID sign-in code" question under ORCID iD, the "Signed
 * in with ORCID" column and the Sign-ins tab, marks earlier rows as typed,
 * and prints the pre-fill details the site needs. Safe to run again.
 */
function addSignIn() {
  const p = PropertiesService.getScriptProperties();
  const form = FormApp.openById(p.getProperty('FORM_ID'));
  if (!form.getItems().some((item) => item.getTitle() === Q.signinCode)) {
    const item = addSigninCodeItem_(form);
    const orcidItem = form.getItems().find((x) => x.getTitle() === Q.orcid);
    if (orcidItem) form.moveItem(item.getIndex(), orcidItem.getIndex() + 1);
    console.log('Added the question "' + Q.signinCode + '".');
  }
  const ss = SpreadsheetApp.openById(p.getProperty('PRIVATE_ID'));
  const signins = ss.getSheetByName(SIGNIN_TAB) || ss.insertSheet(SIGNIN_TAB);
  signins.getRange(1, 1, 1, SIGNIN_HEADERS.length).setValues([SIGNIN_HEADERS]).setFontWeight('bold');
  signins.setFrozenRows(1);
  keepResponseEditsOff_(form);
  const sheet = responsesSheet_();
  let head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map((h) => String(h).trim());
  for (let i = 0; i < 10 && head.indexOf(Q.signinCode) < 0; i++) {
    Utilities.sleep(1000);
    head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map((h) => String(h).trim());
  }
  if (head.indexOf(COL_SIGNED_IN) < 0) {
    const col = sheet.getLastColumn() + 1;
    sheet.getRange(1, col).setValue(COL_SIGNED_IN).setNote(NOTE_SIGNED_IN)
      .setBackground('#e3ebf6').setFontColor('#1c1c1c').setFontWeight('bold').setWrap(true);
  }
  const values = sheet.getDataRange().getValues();
  const c = columns_(values[0]);
  const unmarked = [];
  values.slice(1).forEach((row, i) => {
    if (String(row[c.orcid]).trim() && String(row[c.signedIn]).trim() === '') unmarked.push(i + 2);
  });
  markSignins_(sheet, c, unmarked);
  // Look every record up again, so "ORCID shows" gains each record's creation date.
  if (c.check >= 0) {
    const all = [];
    values.slice(1).forEach((row, i) => { if (String(row[c.orcid]).trim()) all.push(i + 2); });
    lookUpRows_(sheet, c, all.slice(0, LOOKUPS_PER_RUN));
  }
  refreshWording(); // the updated notes on "ORCID shows" and "Check"
  syncPublic();
  refreshChecks();
  console.log('Pre-fill details for content/site.json (FORM_PREFILL): ' + JSON.stringify(prefillDetails_(form)));
}

function addSigninCodeItem_(form) {
  return form.addTextItem().setTitle(Q.signinCode).setHelpText(SIGNIN_CODE_HELP).setRequired(false)
    .setValidation(FormApp.createTextValidation()
      .setHelpText('This code is filled in by ORCID sign-in. Clear it if you typed your iD yourself.')
      .requireTextMatchesPattern(SIGNIN_CODE_PATTERN).build());
}

/** The form's pre-fill address and the entry numbers of Name, ORCID iD and the sign-in code. */
function prefillDetails_(form) {
  const items = form.getItems();
  const find = (title) => items.find((x) => x.getTitle() === title).asTextItem();
  const r = form.createResponse()
    .withItemResponse(find(Q.name).createResponse('NAME'))
    .withItemResponse(find(Q.orcid).createResponse('0000-0002-1825-0097'))
    .withItemResponse(find(Q.signinCode).createResponse('0123456789abcdef0123456789abcdef'));
  const url = r.toPrefilledUrl();
  const entry = (value) => (url.match(new RegExp('entry\\.(\\d+)=' + value)) || [])[1] || '';
  return {
    url: url.split('?')[0],
    name: 'entry.' + entry('NAME'),
    orcid: 'entry.' + entry('0000-0002-1825-0097'),
    code: 'entry.' + entry('0123456789abcdef0123456789abcdef'),
  };
}

/** Compares the given rows with the Sign-ins tab and writes "Signed in with ORCID". Each code works once. */
function markSignins_(sheet, c, rowNumbers) {
  if (c.signedIn < 0 || !rowNumbers.length) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return; // checkPending fills in anything left blank
  try {
    const tab = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('PRIVATE_ID'))
      .getSheetByName(SIGNIN_TAB);
    const entryValues = tab ? tab.getDataRange().getValues() : [SIGNIN_HEADERS];
    const entries = signinEntries_(entryValues);
    const width = sheet.getLastColumn();
    rowNumbers.forEach((n) => {
      const row = sheet.getRange(n, 1, 1, width).getValues()[0];
      const code = c.signinCode < 0 ? '' : String(row[c.signinCode]).trim().toLowerCase();
      const stamped = c.timestamp >= 0 && row[c.timestamp] instanceof Date && !isNaN(row[c.timestamp].getTime());
      const submitted = stamped ? row[c.timestamp].getTime() : Date.now();
      const result = signinStatus_({
        fingerprint: code ? signinFingerprint_(code) : '',
        orcid: row[c.orcid], name: row[c.name], submittedAt: submitted, row: n,
        // Without a form Timestamp the response can't be recognised again, so give it a key nothing else matches.
        responseKey: stamped ? responseKey_(row[c.timestamp], row[c.orcid]) : 'unstamped row ' + n + ' at ' + new Date().toISOString(),
      }, entries);
      sheet.getRange(n, c.signedIn + 1).setValue(asText_(result.status));
      if (result.entry && !result.entry.usedBy && tab) {
        result.entry.usedBy = result.responseKey; // used up, whatever the outcome
        tab.getRange(result.entry.sheetRow, 6, 1, 2).setValues([[asText_(String(n)), asText_(result.responseKey)]]);
      }
    });
  } finally {
    lock.releaseLock();
  }
}

/**
 * "Signed in with ORCID" is decided once, when a response arrives. If signers
 * could edit their response afterwards, they could change the iD or name
 * under a Yes. setUp switched editing off; this switches it off again,
 * every hour, should it ever be turned on in the form's settings.
 */
function keepResponseEditsOff_(form) {
  if (form.canEditResponse()) {
    form.setAllowResponseEdits(false);
    console.warn('Response editing was on in the form; switched it off (see SIGNIN.md).');
  }
}

/** Deletes Sign-ins entries that have expired. Runs hourly and after each submission. */
function pruneSignins_() {
  const p = PropertiesService.getScriptProperties();
  const tab = SpreadsheetApp.openById(p.getProperty('PRIVATE_ID')).getSheetByName(SIGNIN_TAB);
  if (!tab) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    const values = tab.getDataRange().getValues();
    const now = Date.now();
    const expired = signinEntries_(values).filter((e) => !(e.expires > now)).map((e) => e.sheetRow);
    expired.reverse().forEach((r) => tab.deleteRow(r));
  } finally {
    lock.releaseLock();
  }
}

/** Sign-ins tab values (header first) -> entries. */
function signinEntries_(values) {
  return values.slice(1).map((row, i) => ({
    fingerprint: String(row[0]).trim(),
    orcid: String(row[1]).trim(),
    name: String(row[2]).trim(),
    expires: Date.parse(String(row[4] instanceof Date ? row[4].toISOString() : row[4])),
    usedRow: Number(String(row[5]).trim()) || 0, // a note only
    usedBy: String(row[6] == null ? '' : row[6]).trim(),
    sheetRow: i + 2,
  }));
}

/**
 * One submitted row against the Sign-ins entries -> { status, entry }.
 * row: { fingerprint ('' if no code), orcid, name, submittedAt (ms), row, responseKey }.
 * "Yes" needs a known, unexpired code not used by any other response, the
 * same iD, and a name that matches ORCID's (Yes or Partly). Otherwise the
 * status says why. A code is tied to the response that first used it by
 * that response's form Timestamp and iD, never by its row number, which
 * changes when a row above it is deleted.
 */
function signinStatus_(row, entries) {
  const out = (status, entry) => ({ status: status, entry: entry, responseKey: row.responseKey });
  if (!row.fingerprint) return out('No: iD typed, not signed in', null);
  const entry = entries.find((e) => e.fingerprint === row.fingerprint);
  if (!entry) return out('No: sign-in code unknown or expired', null);
  if (!(entry.expires >= row.submittedAt)) return out('No: sign-in code expired', entry);
  if (entry.usedBy && entry.usedBy !== row.responseKey) {
    return out('No: sign-in code already used by another response'
      + (entry.usedRow ? ' (in row ' + entry.usedRow + ' when it was checked)' : ''), entry);
  }
  if (orcidId_(row.orcid) !== entry.orcid) return out('No: iD changed after sign-in', entry);
  if (!entry.name) return out('No: ORCID did not share a name at sign-in', entry);
  if (signinNameMatch_(row.name, entry.name) === 'No') {
    return out('No: name typed differs from the name ORCID returned (' + entry.name + ')', entry);
  }
  return out('Yes', entry);
}

/** What identifies one form response for good: its Timestamp (to the millisecond) and its iD. */
function responseKey_(timestamp, orcid) {
  const id = orcidId_(orcid) || String(orcid == null ? '' : orcid).trim();
  return new Date(timestamp).toISOString() + ' ' + id;
}

/** The name typed against the single name string ORCID returns at sign-in, by the existing test. */
function signinNameMatch_(typed, orcidName) {
  const parts = String(orcidName == null ? '' : orcidName).trim().split(/\s+/);
  return nameMatch_(typed, {
    given: parts[0] || '', family: parts.slice(1).join(' '), credit: String(orcidName || ''), others: [],
  });
}

/** The stored form of a sign-in code: SHA-256, hex. The same function is in signin-endpoint.gs. */
function signinFingerprint_(code) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(code), Utilities.Charset.UTF_8);
  return bytes.map((b) => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
}

// ------------------------------------------------- signatory answers ---

/** Upgrade the form already linked to this project. Safe to rerun after an interrupted setup. */
function addSignatoryQuestion() {
  const props = PropertiesService.getScriptProperties();
  const form = FormApp.openById(props.getProperty('FORM_ID'));
  const sheet = responsesSheet_();
  if (form.getDestinationId() !== sheet.getParent().getId()) {
    throw new Error('The form is not linked to the configured private response spreadsheet.');
  }
  ensureSignatoryItems_(form);
  ensureAnswerReview_(sheet);
  syncPublic();
  console.log('The optional question and sharing choice are ready. Review answers in the private sheet.');
}

/** The question belongs to signers, before the separate suggestion section. */
function ensureSignatoryItems_(form) {
  const items = form.getItems();
  const find = (title) => {
    const matches = items.filter((item) => item.getTitle() === title);
    if (matches.length > 1) throw new Error('Duplicate form question: ' + title);
    return matches[0];
  };
  const backed = find(Q.backed);
  if (!backed || !find(Q.signs)) throw new Error('Check the signing question and problem checklist first.');
  const paragraph = find(Q.answer);
  const permission = find(Q.shareAnswer);
  const answer = paragraph ? paragraph.asParagraphTextItem() : form.addParagraphTextItem().setTitle(Q.answer);
  answer.setHelpText(ANSWER_HELP).setRequired(false).setValidation(FormApp.createParagraphTextValidation()
    .requireTextLengthLessThanOrEqualTo(ANSWER_MAX).setHelpText(ANSWER_TOO_LONG).build());
  const share = permission ? permission.asCheckboxItem() : form.addCheckboxItem().setTitle(Q.shareAnswer);
  share.setChoiceValues([ANSWER_OPT_IN]).setRequired(false);
  const after = (item, anchor) => {
    const from = item.getIndex();
    const to = anchor.getIndex() + (from < anchor.getIndex() ? 0 : 1);
    if (from !== to) form.moveItem(from, to);
  };
  after(answer, backed);
  after(share, answer);
}

/** Wait for Forms to create its own columns. Validation never ticks a box or resets a review. */
function ensureAnswerReview_(sheet) {
  for (let i = 0; i < 15; i++) {
    const head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map((h) => String(h).trim());
    if ([Q.answer, Q.shareAnswer, COL_ANSWER, Q.signs, COL_SIG].some((t) => head.indexOf(t) !== head.lastIndexOf(t))) {
      throw new Error('Duplicate response or review column. Check the headers before running this again.');
    }
    const c = columns_(head);
    if (c.answer >= 0 && c.shareAnswer >= 0 && c.signs >= 0) {
      const col = c.answerApproved >= 0 ? c.answerApproved + 1 : head.length + 1;
      if (col > sheet.getMaxColumns()) sheet.insertColumnAfter(sheet.getMaxColumns());
      sheet.getRange(1, col).setValue(COL_ANSWER).setNote(NOTE_ANSWER)
        .setBackground('#fff3c4').setFontColor('#1c1c1c').setFontWeight('bold').setWrap(true);
      sheet.getRange(2, col, sheet.getMaxRows() - 1, 1)
        .setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
      return;
    }
    Utilities.sleep(1000);
  }
  throw new Error('Check the new response headers, then run addSignatoryQuestion again. Answers remain private.');
}

// ------------------------------------------------- brigading checks ---
//
// Advice for the person approving, never a decision: no code in this file
// writes approvals into any review column.

/**
 * Run once on a sheet set up before the checks existed: adds the four
 * columns and the red shading, then looks up every row. Google will ask
 * you to allow the script to connect to an external service (ORCID).
 */
function addChecks() {
  const sheet = responsesSheet_();
  addCheckColumns_(sheet);
  if (!ScriptApp.getProjectTriggers().some((t) => t.getHandlerFunction() === 'checkPending')) {
    ScriptApp.newTrigger('checkPending').timeBased().everyHours(1).create();
  }
  const p = PropertiesService.getScriptProperties();
  const form = FormApp.openById(p.getProperty('FORM_ID'));
  tryIt_(() => form.setCustomClosedFormMessage(PAUSED_MESSAGE));
  addPauseControl_(SpreadsheetApp.openById(p.getProperty('PRIVATE_ID')), form);
  checkPending();
  console.log('Checks added. Rows that are not OK are shaded red. To pause the form, untick B1 in the "Pause" tab.');
}

/**
 * Confirms the script can reach ORCID's public API and nothing else. The
 * limit is the "urlFetchWhitelist" in the project's appsscript.json (see
 * setup/appsscript.json).
 */
function checkFetchLimit() {
  const orcid = UrlFetchApp.fetch(ORCID_API + '0000-0002-1825-0097/record',
    { headers: { Accept: 'application/json' }, muteHttpExceptions: true }).getResponseCode();
  let other;
  try {
    UrlFetchApp.fetch('https://example.com/', { muteHttpExceptions: true });
    other = 'REACHABLE: the limit is NOT active';
  } catch (err) {
    other = 'blocked, as intended (' + err.message + ')';
  }
  console.log('ORCID: HTTP ' + orcid + (orcid === 200 ? ' (works)' : ' (problem)') + '. example.com: ' + other);
}

/** Hourly: looks up rows not looked up yet, or where ORCID could not be reached. */
function checkPending() {
  tryIt_(() => keepResponseEditsOff_(FormApp.openById(PropertiesService.getScriptProperties().getProperty('FORM_ID'))));
  const sheet = responsesSheet_();
  const values = sheet.getDataRange().getValues();
  const c = columns_(values[0]);
  if (c.check < 0) return;
  const rows = [];
  values.slice(1).forEach((row, i) => {
    const id = String(row[c.orcid]).trim();
    const got = String(row[c.orcidName]).trim();
    if (id && (got === '' || got === MARK.error)) rows.push(i + 2);
  });
  lookUpRows_(sheet, c, rows.slice(0, LOOKUPS_PER_RUN));
  if (c.signedIn >= 0) {
    const unmarked = [];
    values.slice(1).forEach((row, i) => {
      if (String(row[c.orcid]).trim() && String(row[c.signedIn]).trim() === '') unmarked.push(i + 2);
    });
    markSignins_(sheet, c, unmarked);
  }
  pruneSignins_();
  refreshChecks();
}

/** Recomputes the Check column for every row from the columns beside it. */
function refreshChecks() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    const sheet = responsesSheet_();
    const values = sheet.getDataRange().getValues();
    const c = columns_(values[0]);
    if (c.check < 0 || values.length < 2) return;
    const checks = checkColumn_(values.slice(1).map((row) => {
      const signs = signs_(c.signs < 0 ? '' : row[c.signs]);
      return {
        orcid: row[c.orcid], approved: signs ? row[c.sig] === true : row[c.sug] === true,
        orcidName: row[c.orcidName], match: row[c.match], shows: row[c.shows],
        signs, suggests: String(row[c.shortName]).trim() !== '',
        backed: String(row[c.backed]).split(',').filter((x) => x.trim() !== '').length,
        verified: c.signedIn >= 0 && String(row[c.signedIn]).trim() === 'Yes',
        submittedAt: c.timestamp >= 0 ? row[c.timestamp] : null,
      };
    }));
    sheet.getRange(2, c.check + 1, checks.length, 1).setValues(checks.map((v) => [v]));
  } finally {
    lock.releaseLock();
  }
}

function addCheckColumns_(sheet) {
  let head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map((h) => String(h).trim());
  const missing = CHECK_COLUMNS.filter((t) => head.indexOf(t) < 0);
  if (missing.length) {
    const last = sheet.getLastColumn();
    if (sheet.getMaxColumns() < last + missing.length) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), last + missing.length - sheet.getMaxColumns());
    }
    sheet.getRange(1, last + 1, 1, missing.length).setValues([missing]);
    head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map((h) => String(h).trim());
  }
  CHECK_COLUMNS.forEach((title, k) => {
    const cell = sheet.getRange(1, head.indexOf(title) + 1);
    cell.setNote(CHECK_NOTES[k]).setBackground('#e3ebf6').setFontColor('#1c1c1c').setFontWeight('bold').setWrap(true);
  });
  // Shade every row whose Check is filled in and not OK.
  const checkCol = columnLetter_(head.indexOf(COL_CHECK) + 1);
  const whole = sheet.getRange(2, 1, sheet.getMaxRows() - 1, sheet.getMaxColumns());
  const formula = '=AND($' + checkCol + '2<>"", $' + checkCol + '2<>"OK")';
  const rules = sheet.getConditionalFormatRules().filter((r) => {
    const f = r.getBooleanCondition() && r.getBooleanCondition().getCriteriaValues()[0];
    return f !== formula;
  });
  rules.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(formula)
    .setBackground('#fbe3e1').setRanges([whole]).build());
  sheet.setConditionalFormatRules(rules);
}

/** Looks the given sheet rows up on ORCID and fills in the three columns. */
function lookUpRows_(sheet, c, rowNumbers) {
  if (!rowNumbers.length) return;
  const width = sheet.getLastColumn();
  const rows = rowNumbers.map((n) => sheet.getRange(n, 1, 1, width).getValues()[0]);
  const todo = [];
  rows.forEach((row, k) => {
    const id = orcidId_(row[c.orcid]);
    if (!id || !orcidChecksumOk_(id)) write_(sheet, c, rowNumbers[k], [MARK.badId, '', '']);
    else todo.push({ k, id });
  });
  for (let i = 0; i < todo.length; i += 20) {
    const batch = todo.slice(i, i + 20);
    let responses;
    try {
      responses = UrlFetchApp.fetchAll(batch.map((t) => ({
        url: ORCID_API + t.id + '/record', headers: { Accept: 'application/json' }, muteHttpExceptions: true,
      })));
    } catch (err) {
      batch.forEach((t) => write_(sheet, c, rowNumbers[t.k], [MARK.error, '', '']));
      continue;
    }
    batch.forEach((t, j) => {
      const code = responses[j].getResponseCode();
      let json = null;
      if (code === 200) { try { json = JSON.parse(responses[j].getContentText()); } catch (e) { json = null; } }
      const typed = rows[t.k][c.name];
      const stamp = c.timestamp >= 0 && rows[t.k][c.timestamp] instanceof Date ? rows[t.k][c.timestamp].getTime() : Date.now();
      write_(sheet, c, rowNumbers[t.k], lookupCells_(code, json, typed, stamp));
    });
  }
}

function write_(sheet, c, rowNumber, cells) {
  sheet.getRange(rowNumber, c.orcidName + 1).setValue(asText_(cells[0]));
  sheet.getRange(rowNumber, c.match + 1).setValue(cells[1]);
  sheet.getRange(rowNumber, c.shows + 1).setValue(cells[2]);
}

function columnLetter_(n) {
  let s = '';
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

// ---- Pure functions (no Google services; tested in tests/checks.test.mjs) ----

/** "0000-0002-1825-0097" from a bare iD or an orcid.org link, else ''. */
function orcidId_(raw) {
  const m = String(raw == null ? '' : raw).trim().match(/^(?:https?:\/\/(?:www\.)?orcid\.org\/)?(\d{4})-?(\d{4})-?(\d{4})-?(\d{3}[\dXx])\/?$/);
  return m ? [m[1], m[2], m[3], m[4].toUpperCase()].join('-') : '';
}

/** ISO 7064 MOD 11-2, as ORCID uses. */
function orcidChecksumOk_(id) {
  const digits = String(id).replace(/-/g, '');
  if (!/^\d{15}[\dX]$/.test(digits)) return false;
  let total = 0;
  for (let i = 0; i < 15; i++) total = (total + Number(digits[i])) * 2;
  const r = (12 - (total % 11)) % 11;
  return digits[15] === (r === 10 ? 'X' : String(r));
}

/** Lower case, no accents or punctuation, single spaces. Works for any script. */
function normName_(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** The public facts the checks need, from an ORCID v3.0 /record response. */
function recordFacts_(json) {
  const person = (json && json.person) || {};
  const nm = person.name || {};
  const val = (x) => (x && x.value ? String(x.value).trim() : '');
  const given = val(nm['given-names']);
  const family = val(nm['family-name']);
  const credit = val(nm['credit-name']);
  const others = ((person['other-names'] || {})['other-name'] || []).map((o) => String(o.content || '').trim()).filter(Boolean);
  const acts = (json && json['activities-summary']) || {};
  const count = (section, key) => (((acts[section] || {})[key]) || []).length;
  return {
    given, family, credit, others,
    display: credit || [given, family].filter(Boolean).join(' '),
    employments: count('employments', 'affiliation-group'),
    educations: count('educations', 'affiliation-group'),
    works: count('works', 'group'),
    // When the record was created (ms), from its public history; null if not shown.
    created: recordCreated_(json),
  };
}

function recordCreated_(json) {
  const h = (json && json.history) || {};
  const v = h['submission-date'] && Number(h['submission-date'].value);
  return v && isFinite(v) && v > 0 ? v : null;
}

/** 'Yes', 'Partly' or 'No': the typed name against the record. */
function nameMatch_(typed, facts) {
  const t = normName_(typed);
  if (!t) return 'No';
  const full = normName_(facts.given + ' ' + facts.family);
  const variants = [full, normName_(facts.family + ' ' + facts.given), normName_(facts.credit)]
    .concat(facts.others.map(normName_)).filter(Boolean);
  if (variants.indexOf(t) >= 0) return 'Yes';
  const sorted = (x) => x.split(' ').sort().join(' ');
  if (full && sorted(t) === sorted(full)) return 'Yes';
  const tokens = t.split(' ');
  const fam = normName_(facts.family).split(' ').filter(Boolean);
  const firstGiven = normName_(facts.given).split(' ')[0] || '';
  const hasFamily = fam.length > 0 && fam.every((f) => tokens.indexOf(f) >= 0);
  const hasGiven = firstGiven && (tokens.indexOf(firstGiven) >= 0 || tokens.indexOf(firstGiven[0]) >= 0);
  return hasFamily && hasGiven ? 'Partly' : 'No';
}

/**
 * "Yes: 2 employments, 6 works; record created 2012-11-12, 14 years before
 * this response" or "No; record created …". The age is counted to the
 * response, so it does not change as time passes.
 */
function showsText_(facts, submittedAt) {
  const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
  const parts = [];
  if (facts.employments) parts.push(plural(facts.employments, 'employment'));
  if (facts.educations) parts.push(plural(facts.educations, 'education entry').replace('entrys', 'entries'));
  if (facts.works) parts.push(plural(facts.works, 'work'));
  const shows = parts.length ? 'Yes: ' + parts.join(', ') : 'No';
  if (!facts.created) return shows + '; record creation date not public';
  const days = ageDays_(facts.created, submittedAt);
  const age = days < 365 ? plural(days, 'day') : plural(Math.floor(days / 365.25), 'year');
  return shows + '; record created ' + new Date(facts.created).toISOString().slice(0, 10) + ', ' + age + ' before this response';
}

function ageDays_(created, at) {
  return Math.max(0, Math.floor((Number(at) - Number(created)) / 86400000));
}

/** Days from record creation to the response, read back from "ORCID shows"; null if unknown. */
function recordAgeDays_(showsText, submittedAt) {
  const m = String(showsText == null ? '' : showsText).match(/record created (\d{4}-\d{2}-\d{2})/);
  const t = submittedAt && typeof submittedAt.getTime === 'function' ? submittedAt.getTime()
    : (typeof submittedAt === 'number' ? submittedAt : NaN); // a blank cell is not "now" or 1970
  if (!m || !isFinite(t)) return null;
  return ageDays_(Date.parse(m[1] + 'T00:00:00Z'), t);
}

/** The three cells [ORCID name, Name matches, ORCID shows] for one lookup. */
function lookupCells_(httpCode, json, typedName, submittedAt) {
  if (httpCode === 404 || httpCode === 410) return [MARK.missing, '', ''];
  if (httpCode === 409) return [MARK.locked, '', ''];
  if (httpCode !== 200 || !json) return [MARK.error, '', ''];
  const facts = recordFacts_(json);
  if (!facts.given && !facts.family && !facts.credit) return [MARK.hidden, 'No', showsText_(facts, submittedAt)];
  return [facts.display, nameMatch_(typedName, facts), showsText_(facts, submittedAt)];
}

/**
 * The Check column for all rows: "OK" or the reasons it is not.
 * rows: [{ orcid, approved, orcidName, match, shows, signs, suggests, backed, verified, submittedAt }] in
 * sheet order. `approved` means Signature approved on a row that signs and
 * Suggestion approved on a row that doesn't; `signs` is false only for an
 * explicit No; `backed` is the number of problems the row ticks.
 */
function checkColumn_(rows) {
  const approvedAt = {};
  rows.forEach((r, i) => {
    const id = orcidId_(r.orcid);
    if (r.approved && id) {
      (approvedAt[id] = approvedAt[id] || []).push({ n: i + 2, signs: r.signs !== false, backed: Number(r.backed) || 0, verified: r.verified === true });
    }
  });
  const problems = (k) => k + (k === 1 ? ' problem' : ' problems');
  const rowList = (xs) => xs.map((o) => o.n).join(', ');
  return rows.map((r, i) => {
    const raw = String(r.orcid == null ? '' : r.orcid).trim();
    if (!raw) return '';
    const id = orcidId_(raw);
    const name = String(r.orcidName == null ? '' : r.orcidName).trim();
    const why = [];
    if (!id || !orcidChecksumOk_(id)) {
      why.push('iD fails its checksum (typo or made up)');
    } else if (name === '') {
      why.push('waiting for the ORCID lookup');
    } else if (name === MARK.error) {
      why.push('ORCID not reached yet (retries hourly)');
    } else if (name === MARK.missing) {
      why.push('no ORCID record with this iD');
    } else if (name === MARK.locked) {
      why.push('ORCID record is locked or deactivated');
    } else {
      if (name === MARK.hidden) why.push('ORCID record does not show a name');
      else if (r.match === 'Partly') why.push('name only partly matches ORCID');
      else if (r.match !== 'Yes') why.push('name does not match ORCID');
      if (!String(r.shows).startsWith('Yes')) why.push('ORCID record shows no affiliation or work');
      const age = recordAgeDays_(r.shows, r.submittedAt);
      if (age !== null && age < RECORD_NEW_DAYS) {
        why.push('ORCID record created only ' + age + (age === 1 ? ' day' : ' days') + ' before this response');
      }
    }
    if (r.signs === false && !r.suggests) why.push('does not sign and suggests no problem: nothing to show');
    // Another approved row with the same iD: say what approving this one does.
    const others = (approvedAt[id] || []).filter((o) => o.n !== i + 2);
    const signed = others.filter((o) => o.signs);
    const suggested = others.filter((o) => !o.signs);
    if (r.signs === false) {
      if (signed.length) {
        why.push('already signed in row ' + rowList(signed) + ': approving this adds the suggestion and keeps the signature');
        const verifiedSig = signed.filter((o) => o.verified);
        if (!r.verified && verifiedSig.length) {
          why.push('this suggestion did not come through ORCID sign-in, but the signature in row ' + rowList(verifiedSig) + ' did');
        }
      } else if (suggested.length) {
        why.push('iD already approved in row ' + rowList(suggested) + ' (another suggestion without signing)');
      }
    } else {
      signed.forEach((o) => {
        const backs = ' (row ' + o.n + ' backs ' + problems(o.backed) + ', this row backs ' + problems(Number(r.backed) || 0) + ')';
        why.push(o.n < i + 2 ? 'replaces row ' + o.n + backs : 'is replaced by row ' + o.n + ', which is newer' + backs);
        if (o.n < i + 2 && o.verified && !r.verified) {
          why.push('row ' + o.n + ' was verified by ORCID sign-in and this row was not: approving it shows them as self-reported');
        }
      });
      if (suggested.length) {
        why.push('already suggested without signing in row ' + rowList(suggested)
          + ': approving this makes them a signatory and keeps that suggestion');
      }
    }
    return why.length ? why.join('; ') : 'OK';
  });
}

// ------------------------------------------------------------ pause ---
// A tick box in the private spreadsheet's "Pause" tab: untick it and the
// form stops accepting responses within seconds; tick it to reopen.

function addPauseControl_(ss, form) {
  let tab = ss.getSheetByName(PAUSE_TAB);
  if (!tab) tab = ss.insertSheet(PAUSE_TAB);
  const open = form.isAcceptingResponses();
  tab.getRange('A1').setValue('Form accepting signatures').setFontWeight('bold');
  tab.getRange('B1').setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build()).setValue(open);
  tab.getRange('A3').setValue('Untick the box in B1 to pause the form, for example if it gets flooded. Tick it again to reopen. '
    + 'It takes a few seconds. Signatures already in are untouched. While paused, anyone opening the form sees: "'
    + PAUSED_MESSAGE + '"').setWrap(true);
  tab.setColumnWidth(1, 260);
  tab.setColumnWidth(3, 420);
  pauseStatus_(tab, open);
  PropertiesService.getScriptProperties().setProperty('PAUSE_SEEN', String(open));
}

/** Applies a change of the tick box to the form; otherwise shows the form's real state. */
function syncPause_() {
  const p = PropertiesService.getScriptProperties();
  const tab = SpreadsheetApp.openById(p.getProperty('PRIVATE_ID')).getSheetByName(PAUSE_TAB);
  if (!tab) return;
  const box = tab.getRange('B1').getValue() === true;
  const form = FormApp.openById(p.getProperty('FORM_ID'));
  if (String(box) !== p.getProperty('PAUSE_SEEN')) {
    form.setAcceptingResponses(box);
    p.setProperty('PAUSE_SEEN', String(box));
    pauseStatus_(tab, box);
    return;
  }
  const open = form.isAcceptingResponses(); // changed in the form itself?
  if (open !== box) {
    tab.getRange('B1').setValue(open);
    p.setProperty('PAUSE_SEEN', String(open));
  }
  pauseStatus_(tab, open);
}

function pauseStatus_(tab, open) {
  tab.getRange('C1').setValue(open ? 'Open: people can sign.' : 'PAUSED: the form is not accepting signatures.')
    .setFontWeight('bold').setFontColor(open ? '#1e6b34' : '#a3261c');
}

// ---------------------------------------------------------- triggers ---

/** Runs on every edit of the private spreadsheet (ticks, Map labels, deleted rows). */
function onResponsesChange() {
  tryIt_(syncPause_);
  syncPublic();
  refreshChecks(); // ticking a row can change another row's "already approved"
}

/** Runs when a response arrives: prefill Map label, add the tick boxes. */
function onNewResponse(e) {
  const sheet = responsesSheet_();
  const row = e && e.range ? e.range.getRow() : sheet.getLastRow();
  const c = columns_(sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]);
  const checkbox = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  for (const col of [c.sig, c.sug, c.answerApproved]) {
    if (col >= 0) sheet.getRange(row, col + 1).setDataValidation(checkbox);
  }
  const shortName = String(sheet.getRange(row, c.shortName + 1).getValue()).trim();
  const label = sheet.getRange(row, c.label + 1);
  if (shortName && String(label.getValue()).trim() === '') label.setValue(asText_(shortName));
  if (c.signedIn >= 0) {
    markSignins_(sheet, c, [row]);
    pruneSignins_();
  }
  if (c.check >= 0) {
    lookUpRows_(sheet, c, [row]);
    refreshChecks();
  }
}

/** Copies approved rows, public columns only, into the public spreadsheet. */
function syncPublic() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    const props = PropertiesService.getScriptProperties();
    const { sigs, sugs } = publicRows_(responsesSheet_().getDataRange().getValues());
    const pub = SpreadsheetApp.openById(props.getProperty('PUBLIC_ID'));
    writeTab_(sheetById_(pub, props.getProperty('PUBLIC_SIG_GID')), sigs);
    writeTab_(sheetById_(pub, props.getProperty('PUBLIC_SUG_GID')), sugs);
  } finally {
    lock.releaseLock();
  }
}

/** "No, I only want to suggest a problem" -> false. Yes, or blank (answered before the question existed) -> true. */
function signs_(answer) {
  return !/^\s*no\b/i.test(String(answer == null ? '' : answer));
}

/**
 * The private sheet's values (header row first) -> the two public tabs.
 * Only these columns ever leave the private sheet. Signers need "Signature
 * approved" (their suggestion also needs "Suggestion approved"). People
 * who answered No to signing need only "Suggestion approved" and a
 * suggestion; they are published with Signs = No and no problems backed.
 */
function publicRows_(values) {
  // Keep the latest approved signature for each iD, as the response page does.
  // An older answer must not linger in the public CSV after a replacement.
  const latest = new Map();
  const c = columns_(values[0]);
  const sigs = [['Name', 'Affiliation', 'Field', 'ORCID iD', 'Problems backed', 'Signs', 'Verified']];
  const sugs = [['ORCID iD', 'Map label', 'Description', 'What would count as solving it']];
  values.slice(1).forEach((row) => {
    const signs = signs_(c.signs < 0 ? '' : row[c.signs]);
    const label = String(row[c.label]).trim() || String(row[c.shortName]).trim();
    const suggestion = row[c.sug] === true && label !== '';
    const verified = c.signedIn >= 0 && String(row[c.signedIn]).trim() === 'Yes' ? 'Yes' : 'No';
    const person = (backed, yesNo) => [row[c.name], row[c.affiliation], row[c.field], row[c.orcid], backed, yesNo, verified];
    if (signs) {
      if (row[c.sig] !== true) return;
      sigs.push(person(row[c.backed], 'Yes'));
      const id = orcidId_(row[c.orcid]);
      if (c.canPublishAnswers && orcidChecksumOk_(id)) latest.set(id, { row, output: sigs[sigs.length - 1] });
    } else {
      if (!suggestion) return;
      sigs.push(person('', 'No')); // their "problems backed" answer is never published
    }
    if (suggestion) sugs.push([row[c.orcid], label, row[c.description], row[c.finishLine]]);
  });
  // Export only the text, never the sharing choice or either review checkbox.
  // Unlike legacy signatures, sharing always requires an explicit Yes on this row.
  if (c.canPublishAnswers) {
    const col = sigs[0].length;
    sigs.forEach((out, i) => out.push(i === 0 ? 'Signatory answer' : ''));
    latest.forEach(({ row, output }) => {
      if (row[c.signs] === SIGN_YES && row[c.shareAnswer] === ANSWER_OPT_IN && row[c.answerApproved] === true) {
        output[col] = String(row[c.answer] ?? '').trim();
      }
    });
  }
  return { sigs, sugs };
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
  // A missing or ambiguous header can never grant permission to publish.
  const unique = (title) => {
    const i = head.indexOf(title);
    return i === head.lastIndexOf(title) ? i : -1;
  };
  const find = (title) => {
    const i = head.indexOf(title);
    if (i < 0) throw new Error('The responses sheet has no "' + title + '" column. Was a header or question renamed?');
    return i;
  };
  return {
    canPublishAnswers: [Q.signs, COL_SIG, Q.answer, Q.shareAnswer, COL_ANSWER].every((key) => unique(key) >= 0),
    answer: unique(Q.answer), shareAnswer: unique(Q.shareAnswer), answerApproved: unique(COL_ANSWER),
    name: find(Q.name), affiliation: find(Q.affiliation), field: find(Q.field), orcid: find(Q.orcid),
    backed: find(Q.backed), shortName: find(Q.shortName), description: find(Q.description),
    finishLine: find(Q.finishLine), sig: find(COL_SIG), sug: find(COL_SUG), label: find(COL_LABEL),
    // Optional: added by addSignQuestion() (blank before it existed).
    signs: head.indexOf(Q.signs),
    // Optional: added by addSignIn().
    timestamp: head.indexOf('Timestamp'), signinCode: head.indexOf(Q.signinCode), signedIn: head.indexOf(COL_SIGNED_IN),
    // Optional: added by addChecks().
    orcidName: head.indexOf(COL_ORCID_NAME), match: head.indexOf(COL_MATCH),
    shows: head.indexOf(COL_SHOWS), check: head.indexOf(COL_CHECK),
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
    if (sheet && sheet.getLastColumn() > 0) {
      const head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      if ([Q.answer, Q.shareAnswer, Q.email].every((title) => head.includes(title))) return sheet;
    }
    Utilities.sleep(1500);
  }
  throw new Error('The form\'s response sheet did not appear. Run setUp again in a minute.');
}

function tryIt_(fn) {
  try { fn(); } catch (err) { console.log('(skipped: ' + err.message + ')'); }
}
