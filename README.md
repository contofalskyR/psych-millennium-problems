# Suggesting Millennium-Problems for Psychology: the website

A two-page companion to the Substack article.

- **The proposal** (`index.html`): title, summary, the three requirements, the eleven problems, and a "Sign or suggest a problem" button.
- **The response** (`response.html`): how many have signed, a word map of which problems signatories back or suggest, the same information as a ranked list, and a searchable list of signatories.

Live address: **https://contofalskyr.github.io/psych-millennium-problems/**

The site is plain HTML, CSS and JavaScript with no build step. It has no trackers, no ads, no cookies, and loads nothing from other sites except the two public lists from your Google Sheet.

**How it fits together.** Signers fill in a Google Form. Their answers land in a private Google Sheet, where you tick boxes to approve them. Two extra tabs in that sheet copy only the approved rows and only the public columns. You publish just those two tabs as files that anyone can read, and the website reads them.

```
Google Form ──► private Sheet (you approve) ──► 2 public tabs (CSV) ──► website
```

Until the form link and both CSV links are filled in, the site shows "Signatures open soon," hides the Sign button, and shows your eleven problems at zero. You can therefore publish the site before the form is ready.

---

## The one file you edit: `content/site.json`

All the text (summary, requirements, problems, privacy note) and the settings live in `content/site.json`.

**To edit it on GitHub:**
1. Open the file on github.com.
2. Click the pencil icon.
3. Change the text between the quotes.
4. Click **Commit changes**.

The site updates about a minute later.

Rules:
- Change only text between quotes, and keep every comma, colon and bracket.
- To use quotation marks inside text, use curly quotes “ ”.
- Problem titles cannot contain commas. The form joins ticked options with commas, so a comma in a title would split it in two when counting.

If you make a typing mistake, nothing breaks. GitHub refuses to publish, emails you a "Run failed" message saying what's wrong, and the old version stays up.

**Settings** (at the top of the file):

| Setting | What to put there |
|---|---|
| `ARTICLE_URL` | Your Substack link. "Read the article" stays hidden while this is empty. |
| `FORM_URL` | The Google Form's share link (Part 1, step 6). |
| `SIGNATURES_CSV_URL` | The published CSV link of the **Public signatures** tab (Part 4). |
| `SUGGESTIONS_CSV_URL` | The published CSV link of the **Public suggestions** tab (Part 4). |
| `REMOVAL_EMAIL` | Shown in the privacy note for removal requests. |

---

## Part 1. Create the Google Form

1. Go to **forms.google.com** and click **Blank form**.
2. **Title:** `Sign: Millennium-Problems for Psychology`.
   **Description:**
   > Sign the proposal for Millennium-style problems in psychology, say which problems you back, and suggest your own. It takes about three minutes and you will need your ORCID iD. After a short review, your name, affiliation, field and ORCID iD are shown publicly, along with the problems you back or suggest. Your career stage and email are never shown.
3. Add the questions below **in exactly this order**. The Sheet formulas in Part 3 depend on the order.

   For each question, click **+**, choose the type, and type the text. "Help text" goes in the *Description* line: click the **⋮** at the bottom right of the question and choose **Description**. "Required" is the switch at the bottom right.

| # | Question text | Type | Required | Details |
|---|---|---|---|---|
| 1 | `Name` | Short answer | Yes | Help text: `As you would like it to appear publicly.` |
| 2 | `Affiliation` | Short answer | Yes | Help text: `University or organization.` |
| 3 | `Field` | Dropdown | Yes | Options, one per line: `Cognitive`, `Clinical`, `Developmental`, `Social`, `Personality`, `Behavioral & Cognitive Neuroscience`, `Behavioral Genetics`, `Quantitative & Methods`, `Health`, `Educational`, `Industrial-Organizational`, `Linguistics`, `Philosophy of Mind`, `Computer Science / AI`, `Other` |
| 4 | `Career stage` | Dropdown | Yes | Help text: `Not shown publicly.` Options: `Undergraduate`, `Graduate student`, `Postdoc`, `Early-career faculty`, `Mid-career or senior faculty`, `Researcher outside academia`, `Clinician`, `Emeritus`, `Other` |
| 5 | `ORCID iD` | Short answer | Yes | Help text: `Find yours at orcid.org. Format: 0000-0000-0000-0000.` Then see the **ORCID check** below. |
| 6 | `Consent` | Checkboxes | Yes | One option, exactly: `Show my name, affiliation, field and ORCID iD publicly as a signatory, along with the problems I back or suggest.` |
| 7 | `Which of these problems would you back?` | Checkboxes | No | The eleven options below, typed **exactly** as they appear on the site. Don't add "Other". |
| – | *Section:* click the **Add section** icon (two stacked rectangles) on the right-hand toolbar. Title: `Suggest a problem (optional)`. Description: `Leave this blank if you only want to sign.` | | | |
| 8 | `Short name for your problem` | Short answer | No | Help text: `Two to five words. This is what appears on the word map.` Then see the **word-count check** below. |
| 9 | `Description` | Paragraph | No | Help text: `What is the problem, in a few sentences?` |
| 10 | `What would count as solving it?` | Paragraph | No | |
| 11 | `Email (optional)` | Short answer | No | Help text: `So I can contact you about this initiative or confirm a removal request. Never shown publicly.` **⋮ → Response validation → Text → Email.** |

   **Question 7, the eleven options**, copied exactly from the site:
   ```
   Consciousness
   Symbol Grounding
   Conceptual Origins & Modification
   Language Acquisition
   Intelligence
   Memory Storage
   Mental Disorders
   Neuropsychological Disorders
   Psychological Heritability
   Person vs. Situation
   Morality
   ```
   If you ever rename a problem in `content/site.json`, rename the option in the form too. Old responses keep the old name and will stop counting toward it unless the new name differs only in capitals or punctuation.

   **ORCID check (question 5):**
   1. Click **⋮ → Response validation**.
   2. Choose **Regular expression → Matches**.
   3. Paste this:
      ```
      ^\s*(https?://(www\.)?orcid\.org/)?\d{4}-\d{4}-\d{4}-\d{3}[\dXx]\s*$
      ```
   4. Error text: `Please enter your ORCID iD with dashes, like 0000-0002-1825-0097.`

   This catches typos early, and the dashes stop Google Sheets from turning the iD into a number. The website checks the iD again, including its check digit.

   **Word-count check (question 8):**
   1. Click **⋮ → Response validation**.
   2. Choose **Regular expression → Matches**.
   3. Paste this:
      ```
      ^\s*\S+(\s+\S+){1,4}\s*$
      ```
   4. Error text: `Please use two to five words.`

4. Click the **Settings** tab and check these:
   - **Responses → Collect email addresses:** *Do not collect*. Signers give their email in question 11 only if they choose to.
   - **Responses → Limit to 1 response:** *off*. Turning it on would force signers to log into Google. Duplicates are handled by the site: each ORCID iD counts once, and the latest entry wins.
   - **Presentation → Confirmation message:** `Thank you. Your signature will appear on the site after a short review.`
5. Click the **Responses** tab, then **Link to Sheets → Create a new spreadsheet**. This creates the private Sheet.
6. Click **Send**, then the link icon (🔗), tick **Shorten URL**, and copy the link. Paste it into `FORM_URL` in `content/site.json`. Do this after Part 4, so everything opens at once.

## Part 2. Add the approval boxes and the Map label column

Open the Sheet from Part 1. Its first tab is called **Form Responses 1**. Columns A to L hold the form answers, in this order:

> A Timestamp · B Name · C Affiliation · D Field · E Career stage · F ORCID iD · G Consent · H Which of these problems would you back? · I Short name for your problem · J Description · K What would count as solving it? · L Email (optional)

Add three columns of your own to the right:

1. Type these headers in row 1:
   - **M1:** `Signature approved`
   - **N1:** `Suggestion approved`
   - **O1:** `Map label`
2. Click the column letter **M**, then go to **Insert → Checkbox**. Do the same for column **N**.
   - Click cell M1 and press Delete, so the header stays text. Do the same for N1.
   - If a new response ever arrives without a box, select the column again and choose **Insert → Checkbox**.
3. Leave column **O** empty for now.

**How you use them:**
- **Tick M** to approve a signature. Only ticked rows appear on the site.
- **Tick N** to approve a row's suggestion as well. A suggestion appears only if **both** M and N are ticked.
- **Map label (O)** controls what a suggestion is called on the word map.
  - While O is empty, the map uses the signer's own short name (column I).
  - To make near-duplicate suggestions count together, type the same label in O for each of them. For example, "Episodic future thinking" and "Mental time travel" could both become `Mental Time Travel`.
  - Capitals, spacing and punctuation don't matter: "mental time-travel" and "Mental Time Travel" already count together.
  - To fold a suggestion into one of your eleven, type that problem's exact name, for example `Consciousness`.
- When several suggestions share one label, the map shows the description and "what would count as solving it" from the **earliest** approved one.

> **Why column O starts empty.** Google Sheets can't prefill a column that you can also freely edit without a script, and a script brings Google's "unverified app" warnings. An empty O means "use the signer's short name", which has the same effect.

Don't add questions to the form later without checking here first: Google inserts new question columns, which can shift your three columns to the right.

## Part 3. Create the two public tabs

These tabs hold formulas that copy only approved rows and only public columns. Career stage, email, consent and timestamps never reach them.

1. Click **+** at the bottom left to add a tab. Double-click its name and call it `Public signatures`.
2. Click cell **A1** and paste this formula, then press Enter:
   ```
   =QUERY('Form Responses 1'!A1:O, "select B, C, D, F, H where M = true label B 'Name', C 'Affiliation', D 'Field', F 'ORCID iD', H 'Problems backed'", 1)
   ```
3. Add another tab called `Public suggestions`. In **A1** paste:
   ```
   =ARRAYFORMULA(QUERY({'Form Responses 1'!F1:F, IF('Form Responses 1'!O1:O="", 'Form Responses 1'!I1:I, 'Form Responses 1'!O1:O), 'Form Responses 1'!J1:J, 'Form Responses 1'!K1:K, 'Form Responses 1'!M1:M, 'Form Responses 1'!N1:N}, "select Col1, Col2, Col3, Col4 where Col5 = true and Col6 = true and Col2 is not null and Col2 <> '' label Col1 'ORCID iD', Col2 'Map label', Col3 'Description', Col4 'What would count as solving it'", 1))
   ```
4. Check the result. Each tab should show one header row and nothing else until you tick a box. If you see **#N/A**, there's no data yet, which is fine.
   - Test it: submit the form once yourself, tick M and N on your row, and watch your row appear in both tabs.
   - Then untick the boxes, or delete the row, as you prefer.

**If a formula shows "Formula parse error":** your Sheet may use a European number format. Go to **File → Settings → Locale**, choose **Canada** or **United States**, and click **Save settings**.

Don't rename these tabs or the **Form Responses 1** tab. The formulas and the site rely on these names and on the header names the formulas create.

## Part 4. Publish the two public tabs (and only those)

1. In the Sheet, go to **File → Share → Publish to web**.
2. In the first dropdown, choose **Public signatures**. **Not** "Entire document": that would publish the private responses.
3. In the second dropdown, choose **Comma-separated values (.csv)**.
4. Click **Publish**, then **OK**. Copy the link and paste it into `SIGNATURES_CSV_URL` in `content/site.json`.
5. Repeat for **Public suggestions** and paste its link into `SUGGESTIONS_CSV_URL`. The two links must be different.
6. Open **Published content and settings** at the bottom of the same window and check that **Automatically republish when changes are made** is ticked.

The Sheet's own **Share** button should stay **Restricted**. Publishing two tabs doesn't share the spreadsheet.

Google refreshes published tabs within about five minutes, so a newly ticked or unticked row takes up to five minutes to show on the site.

Now put `FORM_URL`, `SIGNATURES_CSV_URL` and `SUGGESTIONS_CSV_URL` into `content/site.json` and commit. The Sign button appears and the response page starts showing signatures.

## Part 5. GitHub Pages

Your repository is already set up to publish with GitHub Actions. To check:

1. On github.com, open the repository.
2. Go to **Settings → Pages**.
3. Under **Build and deployment → Source**, it should say **GitHub Actions**. If it says something else, choose **GitHub Actions** from the dropdown.

Every change to the `main` branch then runs the tests and publishes. To watch a run, open the **Actions** tab. A green tick means it published; a red cross means a test failed and the live site was left as it was. Click the run to see the message.

**Merging a pull request.** When changes arrive as a pull request:
1. Open the **Pull requests** tab and click the pull request.
2. Click **Merge pull request**, then **Confirm merge**.

That publishes the changes.

---

## Day to day

- **Approving:** open the Sheet and tick **Signature approved**, and **Suggestion approved** if there's a suggestion you want on the map. Before approving, it's worth clicking through to orcid.org to check that the name matches.
- **Removal requests:**
  1. Untick **Signature approved**. The signature leaves the site within about five minutes.
  2. Delete the row in **Form Responses 1**.
  3. In the Form, open **Responses → Individual**, find the response and click the bin icon. The Form keeps its own copy separate from the Sheet.
  4. Reply to confirm.
- **Corrections:** a signer can simply submit again with the same ORCID iD. Approve the new row; the site shows the latest approved row and still counts them once.
- **Rows with an invalid ORCID iD** are left off the site even if approved. The form's check makes these rare.

## Changing the title or subtitle

The title and subtitle appear in `content/site.json` **and** in the `<head>` and heading of `index.html` and `response.html`. Link previews on social media read those files directly. Change all three; if they don't match, the tests stop publishing and tell you where.

The preview image (`assets/img/og-image.png`) has the title written into it. To remake it, run `python3 scripts/make_og_image.py`. This needs Pillow (`pip install pillow`) and macOS's Georgia font.

## Adding a custom domain later

1. In **Settings → Pages → Custom domain**, enter the domain and follow GitHub's DNS instructions.
2. In `index.html` and `response.html`, replace every `https://contofalskyr.github.io/psych-millennium-problems/` with the new address.

## Previewing on your own computer (optional)

The pages load `content/site.json`, so double-clicking `index.html` won't work. Instead:
1. In Terminal, run `cd ~/psych-millennium-problems` and then `python3 -m http.server 8000`.
2. Open http://localhost:8000.
3. Press Ctrl-C in Terminal to stop it.

To run the tests: `npm test`. This needs Node.js 20 or newer.

---

## For developers

```
index.html, response.html   the two pages (static head + preview tags)
content/site.json           all text and settings
assets/js/orcid.js          ORCID iD format + ISO 7064 MOD 11-2 checksum
assets/js/csv.js            RFC 4180 CSV reader
assets/js/tally.js          dedupe by iD, word-map counts, sizes, list filters (pure)
assets/js/common.js         loads site.json, Sign button / article link / privacy note
assets/js/proposal.js       page 1
assets/js/response.js       page 2
assets/css/site.css         mobile-first, WCAG AA colours (ratios in comments)
tests/                      node --test: orcid, tally (counting), content checks
.github/workflows/deploy.yml  test, then publish the files unchanged
```

**Counting rules** (`assets/js/tally.js`, tested in `tests/tally.test.mjs`):
- A signature counts once per valid ORCID iD, and the latest row wins.
- A map entry's count is the number of distinct iDs that backed it or suggested it.
- A suggestion counts only if its iD is on the signatory list.
- Labels match ignoring case, accents, spacing and punctuation.
- The article's problems always appear, even at zero.
- An entry's font size grows with the square root of its count, so its area follows the count.

A Content-Security-Policy allows scripts, styles and images only from this site, and network requests only to Google's CSV hosts. All text from the Sheet is inserted as text, never as HTML.

See `UPGRADE.md` for moving to real ORCID sign-in.
