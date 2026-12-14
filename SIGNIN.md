# Optional ORCID sign-in

**Status: built on the `orcid-signin` branch and waiting for review. It is not live.** Merging this branch changes nothing on the site until the settings below are filled in: with them blank, the Sign button, the privacy note and the list look exactly as they do today. (`UPGRADE.md` describes a larger, separate move away from Google Forms; this is not that.)

## What it does

Signing in is optional. The front page's button becomes **Sign in with ORCID**, with **Type my iD instead** beside it, which opens the Google Form as it works now.

1. `signin.html` makes a random one-time value (the "state"), keeps it in this browser tab's `sessionStorage`, and sends the signer to `https://orcid.org/oauth/authorize`. It asks for `/authenticate` only, the smallest permission there is.
2. ORCID sends the signer back to `signin.html?code=…&state=…`. The page removes the code from the address bar and checks the state: it must match the saved one, be under 30 minutes old, and is deleted on first use.
3. The page posts the code to the **sign-in endpoint**, a small separate Apps Script web app (`setup/signin-endpoint.gs`). The endpoint trades the code with ORCID using the client secret, which exists only in the endpoint's Script properties. It keeps ORCID's iD and name and throws away the access and refresh tokens without storing or logging them.
4. The endpoint makes a one-time **sign-in code** (32 random hex characters). In the private **Sign-ins** tab it stores the code's SHA-256 fingerprint, the iD, ORCID's name and the issue and expiry times (two hours), all as plain text. The code itself is not stored, and the endpoint never reads the spreadsheet.
5. The site opens the Google Form pre-filled with the name, the iD and the sign-in code.
6. When the response arrives, the main script compares it with the Sign-ins tab once. It writes the result in the private column **Signed in with ORCID** and marks the entry "Used in row N". It also deletes expired entries, after each submission and every hour.

**Signed in with ORCID** says **Yes** only if all of these hold:
- the code is known, unexpired and not used by another row;
- the iD in the form is the one ORCID returned;
- the name typed matches ORCID's name, by the same test as **Name matches** (Yes or Partly).

Otherwise it gives the reason: "iD typed, not signed in", "sign-in code unknown or expired", "sign-in code expired", "sign-in code already used in row N", "iD changed after sign-in", "ORCID did not share a name at sign-in", or "name typed differs from the name ORCID returned (…)". A row that isn't Yes can still be approved; the site then labels it as self-reported.

The public signatures tab gains a **Verified** column (Yes or No, nothing else). The site shows "✓ ORCID iD confirmed by sign-in" or "self-reported ORCID iD", taken from the same row as the person's other details.

**Check** adds two warnings:
- A typed No row that adds a suggestion to a signatory whose signature was verified: "this suggestion did not come through ORCID sign-in, but the signature in row N did".
- A typed Yes row that would replace a verified signature: "row N was verified by ORCID sign-in and this row was not: approving it shows them as self-reported".

## The public web address (sign-in endpoint)

**Accepts** only:
- `POST` with the body `{"code":"…"}`. The body is at most 2,000 characters, and the code is 4–128 letters, digits, `-` or `_`. It is sent as `text/plain`, so browsers allow it without a preflight. Any other field in the body is ignored: the client ID, secret and redirect address always come from Script properties.
- `GET`, which returns one fixed sentence and does nothing else.

**Returns** JSON, always with HTTP 200:
- `{"ok":true,"orcid":"0000-…","name":"…","code":"<32 hex>"}`
- `{"ok":false,"error":"bad-request"}`: the body is not as above. ORCID is not contacted.
- `{"ok":false,"error":"busy"}`: more than 300 sign-ins this hour. ORCID is not contacted.
- `{"ok":false,"error":"not-configured"}`: a Script property is missing.
- `{"ok":false,"error":"orcid-refused"}`: ORCID refused the code, or its reply had no valid iD. Nothing is stored, and ORCID's error text is not passed on.
- `{"ok":false,"error":"failed"}`: anything else. Only the error's type is logged.

**Contacts** only `https://orcid.org/oauth/token`. The manifest's `urlFetchWhitelist` enforces this.

**Google permissions** (`setup/signin-endpoint.appsscript.json`) are exactly two:
- `spreadsheets.currentonly`: the one spreadsheet the project is bound to, the private one. It cannot open any other file.
- `script.external_request`: needed to call ORCID, and limited to the address above.

It runs as the owner ("Execute as: Me"), and anyone can call it ("Who has access: Anyone"). It has no Drive, Forms or Gmail access. That is why it is a separate project: a web app runs with all of its project's permissions, and the main project has six, including full Drive. The main project's permissions do not change.

## Go-live checklist (only after the review, and when you say so)

1. **Main script:** paste the branch's `setup/google-setup.gs` into the existing project and save. Then run `addSignIn` once. It:
   - adds the optional question **ORCID sign-in code** under ORCID iD;
   - adds the **Signed in with ORCID** column and the **Sign-ins** tab;
   - marks earlier rows "iD typed";
   - prints the pre-fill address and entry numbers for `FORM_PREFILL`.
   Its manifest doesn't change.
2. **ORCID** (you): at orcid.org → **Developer tools**, register a free Public API client.
   - Redirect URI: `https://contofalskyr.github.io/psych-millennium-problems/signin.html`, exactly.
   - Note the client ID (`APP-…`, public) and the client secret (keep it private).
3. **Endpoint project:**
   - Open the private spreadsheet and choose **Extensions → Apps Script**. This creates a project bound to that spreadsheet.
   - Paste `setup/signin-endpoint.gs`.
   - Turn on **Project Settings → Show "appsscript.json"** and paste `setup/signin-endpoint.appsscript.json`.
   - Under **Project Settings → Script properties**, add `ORCID_CLIENT_ID` and `ORCID_REDIRECT_URI` (the address above). **You** add `ORCID_CLIENT_SECRET`.
4. **Deploy** (you): **Deploy → New deployment → Web app**, Execute as **Me**, Who has access **Anyone**.
   - Google asks you to allow exactly two things: the current spreadsheet, and connecting to an external service. If it asks for more, stop.
   - Copy the address that ends in `/exec`.
5. **Check `getActiveSpreadsheet`:** confirm that a bound web app with only `spreadsheets.currentonly` can write to its spreadsheet. Post a made-up code: it should answer `orcid-refused`.
   - If writing fails, the fallback is the wider `spreadsheets` scope with `openById`. That is a decision for you, not a silent change.
6. **Site:** fill in `ORCID_CLIENT_ID`, `ORCID_SIGNIN_URL` (the `/exec` address) and `FORM_PREFILL` in `content/site.json`, then merge to `main`.
7. **One real sign-in** (you):
   - Confirm the row says **Signed in with ORCID: Yes** and the Sign-ins entry says "Used in row N".
   - Approve the row to see the ✓ on the site, then delete the test row and response.

**After any change to the endpoint's code:** **Deploy → Manage deployments → Edit → Version: New version**. Saving alone does not change what the web address runs.

**To switch sign-in off:** empty `ORCID_SIGNIN_URL` in `content/site.json`. The site goes back to the plain form at once, and everything already recorded stays.

## Tests

- `tests/endpoint.test.mjs` runs the endpoint's code with stand-ins for Google's services. It covers:
  - bad requests;
  - the rate limit;
  - not configured;
  - ORCID refusing;
  - the stored row (fingerprint only, plain text, two hours);
  - that no token, secret or code is returned, stored or logged;
  - the manifest's permissions;
  - that no secret is in the repository.
- `tests/checks.test.mjs` covers the main script's side: every **Signed in with ORCID** result, the name rule, the **Verified** column, and the new **Check** warnings.
- `tests/signin.test.mjs` covers the site's side:
  - sign-in stays off while the settings are blank;
  - the ORCID address asks only for `/authenticate`;
  - the state check (tampered, missing, too old, replayed);
  - the endpoint's reply is checked before use;
  - pre-fill encoding;
  - `signin.html`'s security headers;
  - the ✓ label;
  - the privacy paragraph.
