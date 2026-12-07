# Millennium-Problems for Psychology: website

The public page for the article *Suggesting Millennium-Problems for Psychology*
by Robert Contofalsky: the problem list, a running signature count, the
signatories, nominated problems, and a privacy page.

- **Signing** happens in a Google Form.
- **Approving** a signature means ticking a box in the form's Google Sheet.
- **The site** reads the approved rows from a published tab of that sheet.
- **Wording** lives in one file, `content/site.json`. Edit it on github.com and
  the site updates itself in about a minute.

Setup takes about 30 minutes, in five parts. Do them in order.

---

## Part 1. Put the site on GitHub

**Option A (easiest): let Claude do it.**

1. In Claude Code, type `! gh auth login` and press Enter.
2. Choose **GitHub.com**, then **HTTPS**, then **Login with a web browser**.
3. Copy the code it shows, press Enter, paste the code in the browser page, click **Authorize**.
4. Tell Claude: "push it". Claude creates the repository, uploads the site and turns on GitHub Pages.

**Option B: by hand, with GitHub Desktop.**

1. Install GitHub Desktop from desktop.github.com and sign in.
2. Click **File → Add Local Repository…**, choose the `psych-millennium-problems` folder, click **Add Repository**.
3. Click **Publish repository**. Untick **Keep this code private** (free GitHub Pages needs a public repository). Click **Publish Repository**.
4. On github.com, open the repository, click **Settings → Pages**.
5. Under **Build and deployment → Source**, choose **GitHub Actions**.
6. Click the **Actions** tab, click **Publish site** on the left, click **Run workflow → Run workflow**.
7. When the run shows a green tick (about a minute), go back to **Settings → Pages**. Your address is shown at the top: `https://YOUR-USERNAME.github.io/psych-millennium-problems/`

The site is now live, showing "Signing opens soon".

---

## Part 2. Create the Google Form

1. Go to forms.google.com and click **Blank form**.
2. Click the title and type: `Sign: Millennium-Problems for Psychology`
3. Click the description and type: `Add your name to the proposed list of Millennium-style problems for psychology. Signatures are published after review. The website's Privacy page explains what is collected and how to have your signature removed.`
4. Add the questions below **in exactly this order**. For each one: type the question, pick its type from the menu on the right, set **Required** at the bottom right, and add a description with **⋮ → Description** where one is given.

| # | Question | Type | Required | Description / options |
|---|----------|------|----------|-----------------------|
| 1 | Full name | Short answer | Yes | As you would like it to appear publicly. |
| 2 | Affiliation | Short answer | Yes | University, institute or company. Write "Independent" if none. |
| 3 | Field | Dropdown | Yes | Paste the field list below into Option 1 (it splits into one option per line). |
| 4 | Career stage | Dropdown | Yes | Not shown publicly. Paste the career-stage list below into Option 1. |
| 5 | ORCID iD | Short answer | Yes | Like 0000-0002-1825-0097. Find yours at orcid.org, or register there in two minutes. Then add the check described under the table. |
| 6 | Consent | Checkboxes | Yes | One option, exactly: `Show my name, affiliation, field and ORCID iD publicly as a signatory.` |
| 7 | Email address (optional) | Short answer | No | So I can contact you about this initiative or confirm a removal request. Never shown publicly. Then **⋮ → Response validation → Text → Email**. |
| – | *Click the **Tt** icon (Add title and description)* | | | Title: `Nominate a problem (optional)`. Description: `If you think a problem is missing, propose it here. If I approve it, its title, description and what would count as solving it are published on the Nominations page with your name and affiliation.` |
| 8 | Problem title | Short answer | No | |
| 9 | Problem description | Paragraph | No | |
| 10 | What would count as solving it? | Paragraph | No | |
| 11 | Comment (optional) | Paragraph | No | Read only by the organizer. Never published. |

**The ORCID iD check (question 5).** Click **⋮ → Response validation**, then
choose **Regular expression** and **Matches**, paste this pattern, and paste the
error text:

```
^\s*((https?://)?(www\.)?orcid\.org/)?\d{4}-\d{4}-\d{4}-\d{3}[0-9Xx]\s*$
```

Error text: `Enter your 16-character ORCID iD with dashes, like 0000-0002-1825-0097.`

The dashes are required on purpose: Google Sheets would turn 16 bare digits
into a number and drop the leading zeros.

**Field list (question 3):**

```
Cognitive psychology
Cognitive science
Neuroscience
Neuropsychology
Perception and psychophysics
Developmental psychology
Social psychology
Personality psychology
Clinical psychology
Psychiatry
Health psychology
Educational psychology
Industrial-organizational psychology
Behavioral genetics
Language and psycholinguistics
Quantitative and mathematical psychology
Philosophy of mind
Computer science and AI
Other
```

**Career-stage list (question 4):**

```
Undergraduate student
Graduate student
Postdoctoral researcher
Faculty: assistant professor or lecturer
Faculty: associate or full professor
Emeritus faculty
Researcher outside academia
Clinician or practitioner
Other
```

5. Click the **Settings** tab. Under **Responses**, set **Collect email addresses** to **Do not collect**. Leave sign-in requirements off.
6. Click **Send**, click the **link** icon, tick **Shorten URL**, click **Copy**. Keep this link: it is your `FORM_URL`.

---

## Part 3. Set up the approval boxes and the public tab

1. In the form, click the **Responses** tab, then **Link to Sheets → Create a new spreadsheet → Create**. The sheet opens. Its tab is called `Form Responses 1`.
2. Click cell **M1** and type `Approve signature`. Click **N1** and type `Approve nomination`.
3. Click the **Name box** (top left, above column A; it shows a cell name like A1), type `M2:N1000`, press Enter.
4. Click **Insert → Checkbox**. Columns M and N now hold empty boxes.
5. Click **+** at the bottom left to add a tab. Double-click its name and rename it `Public`.
6. In the Public tab, click cell **A1** and paste:

```
={"Name","Affiliation","Field","ORCID iD","Nomination title","Nomination description","Nomination solved when"}
```

7. Click cell **A2** and paste:

```
=IFERROR(ARRAYFORMULA(FILTER({'Form Responses 1'!B2:B,'Form Responses 1'!C2:C,'Form Responses 1'!D2:D,'Form Responses 1'!F2:F,IF('Form Responses 1'!N2:N=TRUE,'Form Responses 1'!I2:I,""),IF('Form Responses 1'!N2:N=TRUE,'Form Responses 1'!J2:J,""),IF('Form Responses 1'!N2:N=TRUE,'Form Responses 1'!K2:K,"")},'Form Responses 1'!M2:M=TRUE,'Form Responses 1'!G2:G<>"")),"")
```

The Public tab now copies only rows whose **Approve signature** box is ticked,
and only the public columns. Career stage, email, comment and timestamp never
reach it. A nomination appears only if **Approve nomination** is also ticked.

If Google says the formula has an error, your spreadsheet may use a European
locale: replace every `,` with `;` and, inside `{ }`, use `\` between columns.

---

## Part 4. Publish the public tab

1. In the sheet, click **File → Share → Publish to web**.
2. In the first menu, choose **Public** (**not** "Entire document", which would publish emails).
3. In the second menu, choose **Comma-separated values (.csv)**.
4. Open **Published content and settings** and check that only **Public** is listed and **Automatically republish when changes are made** is ticked.
5. Click **Publish**, then **OK**. Copy the link. It is your `SIGNATURES_CSV_URL`.
6. Close the dialog. Leave the sheet's own sharing setting as **Restricted**.

---

## Part 5. Put the links into the site

1. On github.com, open the repository, click the `content` folder, click `site.json`.
2. Click the **pencil** icon (Edit this file).
3. Near the top, paste each link between the empty quotes:
   - `"FORM_URL": ""` → the form link from Part 2
   - `"SIGNATURES_CSV_URL": ""` → the CSV link from Part 4
   - `"REMOVAL_EMAIL": ""` → the address people should write to
   - `"ARTICLE_URL": ""` → the Substack link, once the article is out
4. Click **Commit changes…**, then **Commit changes**.
5. Wait about a minute. The **Actions** tab shows a green tick when the site is updated.
6. Open the site, click **Sign**, and sign yourself as a test.
7. In the sheet, tick **Approve signature** on your row. Within about five minutes, the count on the home page goes to 1.

---

## Day to day

- **Approve a signature:** tick **Approve signature** on its row.
- **Approve a nomination:** tick **Approve nomination** as well.
- **Remove a signature:** untick **Approve signature**, then delete the row (right-click the row number → Delete row). Reply to the person to confirm.
- **Someone signs twice with the same ORCID iD:** the site shows only their most recent approved entry and counts them once. A nomination on an older entry disappears with that entry.
- **Change wording:** edit `content/site.json` on github.com as in Part 5. If you make a typing mistake (a missing comma or quote), nothing breaks: GitHub refuses to publish, emails you, and the old version stays up. The **Actions** tab shows a red cross and a message saying what is wrong.
- **Changes show up:** wording in about a minute; signatures in up to five minutes (Google refreshes the published tab on its own schedule).
- **Don't** reorder or add form questions, or sort the `Form Responses 1` tab. The Public formula relies on the column order, and "most recent" relies on the row order. Use **Data → Create a filter view** to look at responses in another order.
- **Before approving,** glance at the ORCID iD. The site checks each iD's format and check digit and shows "No valid ORCID iD given" for bad ones, but it cannot tell whether an iD belongs to the person who typed it.

## Changing the title

The title also appears in the picture shown when the site is shared. After
changing `title` or `subtitle` in `content/site.json`, ask Claude to run
`python3 scripts/make_og_image.py` and push the new picture.

## Adding a custom domain later

Settings → Pages → Custom domain. Then put the full address (for example
`https://example.org`) in `"SITE_URL"` in `content/site.json`.

---

## For developers

No dependencies. Needs Node 20 or newer.

```
npm test          # ORCID check, CSV reading, dedupe, content and build checks
npm run preview   # builds with made-up sample signatures, serves at http://localhost:4173
npm run build     # the real build, into dist/
```

| Path | What it is |
|------|------------|
| `content/site.json` | All wording and settings |
| `build.mjs` | Writes the four pages into `dist/` from the content file |
| `src/assets/js/orcid.js` | ORCID format and checksum check (ISO 7064 MOD 11-2) |
| `src/assets/js/csv.js` | CSV reader |
| `src/assets/js/signatures.js` | Record shape, dedupe by ORCID iD, search and filter |
| `src/assets/js/data/` | Swappable data sources: Google Sheet CSV now, API in Phase 2 |
| `src/assets/js/pages/` | One small script per page |
| `tests/` | `node --test` suites and the sample CSV |
| `.github/workflows/deploy.yml` | Tests, builds and publishes on every push to `main` |
| `UPGRADE.md` | Phase 2 plan: ORCID sign-in on Vercel |
