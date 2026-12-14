# Suggesting Millennium-Problems for Psychology: the website

A two-page companion to the Substack article.

- **The proposal** (`index.html`): title, summary, the three requirements, the eleven problems, a "Sign or suggest a problem" button and a "See signatories" link. Once 5 signatures are approved, a strip under the button reads "Signed by N academics" with the 12 most recent names and affiliations (each linked to its ORCID iD) and a "See all N" link. It stays hidden below 5, and shows nothing if the public data can't be loaded.
- **The response** (`response.html`): how many have signed, a bubble board of which problems signatories back or suggest (the 20 most-backed, with a "Show all" switch; tapping a circle shows who backed it by field and by name, and every approved suggestion filed under it), the same information as a ranked list, and a searchable list of signatories. Each person's entry says what they did: "Signed", "Backs: …" and "Suggested: …"; each problem name opens that circle's details. People who suggested a problem without signing are listed after the signatories, under "Suggested a problem without signing", and are not counted. Jump links at the top lead to the board and to the list; `response.html#signatories` links straight to the list, and `response.html#problem=dream-function` opens a problem.

Live address: **https://contofalskyr.github.io/psych-millennium-problems/**

The site is plain HTML, CSS and JavaScript with no build step. It has no trackers, no ads, no cookies, and loads nothing from other sites except the two public lists from your Google Sheet.

**How it fits together.**
- Signers fill in a Google Form.
- Their answers land in a **private** spreadsheet, where you tick boxes to approve them.
- A small script copies only the approved rows, and only the public columns, into a separate **public** spreadsheet. The website reads that one.

```
Google Form ──► PRIVATE responses sheet (you tick) ──script──► PUBLIC data sheet ──► website
```

The private spreadsheet is never shared or published. Only the public one can be viewed by link, and it never holds career stage, email, consent or timestamps.

The Google side was set up by `setup/google-setup.gs`, run once on 13 December 2026. Everything is in your Google Drive folder **Millennium-Problems for Psychology**:

| File | What it is |
|---|---|
| **Sign: Millennium-Problems for Psychology** | the form (https://forms.gle/fCPdYjp21Vhi5Hkx8) |
| **…: responses (PRIVATE)** | where you approve. Open it from the Drive folder; its address is deliberately not written here, because this repository is public. |
| **…: public data (shown on the website)** | filled in by the script. Don't edit it by hand: the script overwrites it. |

The script itself is the Apps Script project **Millennium-Problems setup (keep: updates the public list)**, at https://script.google.com. **Don't delete it.** Its triggers do the copying.

If the form link or either CSV link in `content/site.json` is ever emptied, the site shows "Signatures open soon," hides the Sign button, and shows your eleven problems at zero.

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

**Settings** (at the top of the file; already filled in):

| Setting | What to put there |
|---|---|
| `ARTICLE_URL` | Your Substack link. "Read the article" stays hidden while this is empty. |
| `FORM_URL` | The Google Form's short link. |
| `SIGNATURES_CSV_URL` | CSV link of the **Public signatures** tab of the public-data spreadsheet. |
| `SUGGESTIONS_CSV_URL` | CSV link of the **Public suggestions** tab. |
| `REMOVAL_EMAIL` | Shown in the privacy note for removal requests. |

---

## Optional question for signatories

The form asks signers to name one problem and describe what evidence would convince them that someone had solved it. Signing, backing problems and suggesting a new one all work without an answer. The separate question about solving a *new suggestion* stays in the suggestion section.

### Enable it on the existing form

1. Publish the site changes through the usual GitHub Pages workflow. The updated pages can read the old public data.
2. In [Apps Script](https://script.google.com), open **Millennium-Problems setup (keep: updates the public list)**. Use the existing project with its saved form and sheet IDs. Update the main script from `setup/google-setup.gs` on the branch you deployed, preserving any other changes in the editor. Leave the ORCID endpoint alone.
3. Save and run **addSignatoryQuestion** once. It adds two optional items after the eleven checkboxes and an **Answer approved** checkbox column in your private responses sheet. It keeps your existing links, old responses and approvals. If Google is slow to create the columns, wait and run the same function again.
4. Preview the form. Check that the paragraph and the separate permission checkbox appear before **Suggest a problem**, both optional. In the private sheet, find **Answer approved** by its header. Only tick it after reading the answer and checking the sharing choice.

### Review or withdraw an answer

The **Public signatures** tab receives the answer only for the latest approved signature with that ORCID iD, when the signer explicitly chose Yes, opted in to sharing on that same response and you ticked both **Signature approved** and **Answer approved**. A new approved signature replaces the old answer even if the new one is blank or private. A later suggestion without signing leaves the existing answer alone.

To remove just the answer, untick **Answer approved** on every row with that iD. The public spreadsheet and the site drop the text on the next sync and reload. The signature and votes stay. The private response remains until deleted. Neither the answer nor the permission checkbox counts as a vote or a suggestion.

## The Google setup (already done)

`setup/google-setup.gs` created everything described above in one run. For the record, the form has:
- **Name**, **Affiliation**, **Field** (dropdown), **Career stage** (dropdown, private) and **ORCID iD**. The ORCID question only accepts the 0000-0000-0000-0000 pattern.
- A required **Do you sign this proposal?**: "Yes, list me as a signatory" or "No, I only want to suggest a problem", with the help text "Already signed and only adding a suggestion? Choose No. Your signature stays." (Added to the live form by running `addSignQuestion` once; responses from before it count as Yes.)
- A required **Consent** box: "Show my name, affiliation, field and ORCID iD publicly: as a signatory with the problems I back or suggest if I sign, or with my suggestion only if I do not sign."
- An optional checklist of the eleven problems. It is ignored for people who answer No.
- An optional signatory question and a separate opt-in to publish that answer after review.
- A suggestion section (optional for signers; the point of the form for people who don't sign): a two-to-five-word **short name**, a **description**, and **what would count as solving it**.
- An optional **email**, which is never shown.

Email collection and sign-in are off.

In the private spreadsheet, find columns by header because Google can move them when the form changes.

- **Signature approved**, **Suggestion approved** and **Answer approved** are independent review boxes.
- **Map label** starts with the suggested short name. You can edit it.

The script may only contact ORCID's public API (`https://pub.orcid.org/`), set by `urlFetchWhitelist` in its manifest (`setup/appsscript.json`). Running `checkFetchLimit` confirms it: ORCID works, any other address is blocked.

The script fills in **ORCID name**, **Name matches**, **ORCID shows** and **Check** (see *Approving* below). A **Pause** tab holds the tick box that opens and closes the form.

If you ever need the setup links again:
1. Open the script project.
2. Choose `setUp` in the toolbar.
3. Click **Run**.

It doesn't create anything twice; it only prints the links again. To set everything up from scratch (for example under another Google account), follow the instructions at the top of `setup/google-setup.gs`.

**If you rename one of the eleven problems** in `content/site.json`, rename the matching checkbox option in the form too. Do the same in `PROBLEMS` at the top of the script, which only matters if you rerun it on a new account.

**Don't rename the form questions, or the extra column headers.** The script finds columns by their header text.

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

- **New signatures:** Google Forms emails you each time someone submits (turned on in the form under **Responses → ⋮ → Get email notifications for new responses**; the setup script can't switch this on). The form tells signers their name will appear "after a short review, usually within a day", so try to approve within a day.
- **Approving:** open the private spreadsheet.
  - Look at **Check** first. It says **OK** only when all five hold:
    - the iD passes ORCID's checksum;
    - the name typed matches the name on the iD's public ORCID record (ignoring case, accents and punctuation);
    - the record shows an employment, an education entry or a work;
    - the record was not created in the 30 days before the response (once `addSignIn` has run; **ORCID shows** gives the creation date);
    - the iD is not already approved in another row.
  - Otherwise **Check** says why, and the whole row is shaded red.
  - The script fills in **ORCID name**, **Name matches** and **ORCID shows** from ORCID's public record a few seconds after each response arrives. If ORCID can't be reached, it tries again every hour.
  - Check is advice only. Nothing is ever approved automatically, and you can still approve a red row, for example someone whose ORCID record is private but whom you know.
  - When the same iD is already approved in another row, Check says what approving this row would do (the row is still shaded, so you look before ticking):
    - **"already signed in row N: approving this adds the suggestion and keeps the signature"**: a signatory came back to add a suggestion. Tick **Suggestion approved**. Leave row N ticked; unticking it would remove their signature.
    - **"replaces row N (row N backs X problems, this row backs Y)"**: a correction. Tick **Signature approved**; the site uses the newest approved signed row for their details and backed problems and still counts them once. You can leave row N ticked (its approved suggestion stays) or untick it.
    - **"already suggested without signing in row N: approving this makes them a signatory and keeps that suggestion"**: someone who first only suggested has now signed.
  - Once ORCID sign-in is switched on (see `SIGNIN.md`), **Signed in with ORCID** says Yes for responses that came through sign-in, or why not. It is advice too: a typed row can be approved, and shows on the site as "self-reported ORCID iD".
  - Look at **Do you sign this proposal?** next.
  - **Signers (Yes):** tick **Signature approved** to show the signature. Also tick **Suggestion approved** to put their suggestion on the bubble board.
  - **Optional answer:** use **Answer approved** to display a consenting signer’s answer under their name. Leave it unticked to approve the signature alone.
  - **Suggest-only (No):** tick only **Suggestion approved**. That puts their suggestion on the board. If they signed in another approved row, they stay a signatory and the suggestion appears under their name; otherwise they're listed under "Suggested a problem without signing". **Signature approved** does nothing on these rows, and their ticked problems are never published. If they left the suggestion blank, Check says "does not sign and suggests no problem: nothing to show".
  - The public list updates within seconds, and the site shows the change the next time someone loads the page.
- **Merging near-duplicate suggestions:** edit **Map label** so they share one label. For example, give "Episodic future thinking" and "Mental time travel" both the label `Mental Time Travel`.
  - Capitals, spacing and punctuation don't matter.
  - To count a suggestion toward one of your eleven, type that problem's name exactly, for example `Consciousness`.
  - When several suggestions share a label, tapping its circle lists every approved one, each with its suggester's name and texts.
- **If the form gets flooded:** open the private spreadsheet's **Pause** tab and untick the box in **B1**. One click, and it works in the Sheets app on a phone.
  - Within a few seconds the form stops accepting responses. Anyone opening it sees "Signing is paused for a short while. Please try again later."
  - Nothing already submitted changes, and nothing unapproved appears on the site, so there's no rush to clean up.
  - Tick the box again to reopen.
  - Google's own switch works too: in the form editor, click **Published** (top right), turn off **Accepting responses**, then click **Save**. The tick box follows whichever you used last.
- **Removal requests:**
  1. Untick **Signature approved**, **Suggestion approved** and **Answer approved** on every row with their iD. They leave the site within seconds.
  2. Delete the row in the private spreadsheet.
  3. In the form, open **Responses → Individual**, find the response and click the bin icon. The form keeps its own copy.
  4. Reply to confirm.
- **Corrections:** a signer can simply submit again with the same ORCID iD and answer Yes. Approve the new row; the site shows the latest approved Yes row and still counts them once. To add a suggestion without changing their signature, they answer No (the form says so).
- **Rows with an invalid ORCID iD** are left off the site even if approved. The form's check makes these rare.
- **If something stops updating:** Google emails you if the script fails. The script also re-copies everything once an hour.

## Changing the title or subtitle

The title and subtitle appear in `content/site.json` **and** in the `<head>` and heading of `index.html` and `response.html`. Link previews on social media read those files directly. Change all three; if they don't match, the tests stop publishing and tell you where.

The preview images (`assets/img/og-image.png` for page 1, `og-image-response.png` for page 2) and the PNG icons have the title written into them. To remake them, run `python3 scripts/make_og_image.py`. This needs Pillow (`pip install pillow`) and macOS's Georgia and Arial fonts. A test checks that both pages keep complete previews for X, iMessage and Slack.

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
assets/js/tally.js          dedupe by iD, board counts, top-20 cut, votes, list filters (pure)
assets/js/bubbles.js        bubble sizes, layout, label fitting (pure, no library)
assets/js/common.js         loads site.json, Sign button / article link / privacy note
assets/js/signin.js         ORCID sign-in: state, ORCID address, reply checks, form pre-fill (pure)
assets/js/signin-page.js    signin.html (see SIGNIN.md)
setup/signin-endpoint.gs    the small public sign-in endpoint, its own Apps Script project (see SIGNIN.md)
assets/js/proposal.js       page 1
assets/js/response.js       page 2
assets/css/site.css         mobile-first, WCAG AA colours (ratios in comments)
tests/                      node --test: orcid, tally (counting, top 20, votes), bubbles, content
.github/workflows/deploy.yml  test, then publish the files unchanged
```

**Counting rules** (`assets/js/tally.js`, tested in `tests/tally.test.mjs`):
- A signature counts once per valid ORCID iD, and the latest approved Yes row wins.
- A map entry's count is the number of distinct iDs that backed it or suggested it.
- The front-page strip uses the same list: the 12 latest entries, newest first; hidden below 5.
- Anyone with an approved Yes row is a signatory, whatever their other rows say. Their details and backed problems come from their latest approved Yes row; a No row from them only adds its suggestion.
- People who answered No to "Do you sign this proposal?" in every approved row are listed separately and never counted as signatories (not in the headline count, not in the front-page strip). Their "problems backed" answers are ignored, and the sync never publishes them.
- A suggestion counts only if its iD is on the public list, as a signatory or as someone who suggested without signing. So a circle can include people who did not sign, and circle counts say "people" rather than "signatories".
- Labels match ignoring case, accents, spacing and punctuation.
- The article's problems always appear, even at zero.
- A circle's area is a small base plus an amount proportional to its count.
  - On a crowded phone board, the size range narrows (still proportional) rather than the board outgrowing the screen.
  - Every circle is at least 44px across.
  - The layout is a deterministic relaxation, tested for no overlaps and for staying inside the board.

`setup/google-setup.gs` creates the form and both spreadsheets and installs the triggers: `onChange` → `syncPublic`, `onFormSubmit` → prefill Map label and add tick boxes, and an hourly `syncPublic`. It writes every value with a leading apostrophe, so nothing is ever read as a formula, number or date.

A Content-Security-Policy allows scripts, styles and images only from this site, and network requests only to Google's CSV hosts. All text from the Sheet is inserted as text, never as HTML.

See `SIGNIN.md` for the optional ORCID sign-in (with the form kept), and `UPGRADE.md` for a larger move off Google Forms.
