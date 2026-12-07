# Phase 2: real ORCID sign-in

**Status: planned, not built.** This describes how to replace the Google Form
with sign-in through ORCID, so each signature is tied to an iD its signer
has proven they own.

## What stays the same

- `content/site.json`, the four pages, the design and the build.
- The record shape in `src/assets/js/signatures.js`. Pages only ever see that
  shape, so they don't change.
- The data source switch: set `"DATA_SOURCE": "api"` in `content/site.json`
  and the pages read `GET /api/signatures` (contract in
  `src/assets/js/data/api.js`) instead of the Google Sheet.

## What changes, in order

### 1. Hosting: Vercel plus Postgres

- Import the same GitHub repository into Vercel. Build command
  `node build.mjs`, output directory `dist`. Vercel deploys on every push,
  as GitHub Pages does now.
- Add a Postgres database from the Vercel Marketplace (for example Neon).
  Its connection string arrives as an environment variable.
- Server code lives in `api/` as Vercel Functions. All secrets are Vercel
  environment variables, never in the repository:
  `ORCID_CLIENT_ID`, `ORCID_CLIENT_SECRET`, `SESSION_SECRET`, `ADMIN_ORCID`,
  `DATABASE_URL`, `RATINGS_ENABLED` (default `false`),
  `REQUIRE_APPROVAL` (default `false`).
- Turn GitHub Pages off once the Vercel site is live, and point any custom
  domain at Vercel.

### 2. Register with ORCID

- On orcid.org, sign in, open **Developer Tools**, and register a Public API
  client. Redirect URI: `https://<site>/api/auth/callback` (exact match).
- Build and test against `https://sandbox.orcid.org` first, then switch the
  base URL to `https://orcid.org`.

### 3. Sign-in flow (authorization code, `/authenticate` scope)

1. **`GET /api/auth/start`**: make a random `state` (32 bytes), store it in a
   short-lived cookie (`HttpOnly; Secure; SameSite=Lax`, 10 minutes), and
   redirect to:
   `https://orcid.org/oauth/authorize?client_id=…&response_type=code&scope=/authenticate&redirect_uri=…&state=…`
2. **`GET /api/auth/callback`**: reject unless the returned `state` matches
   the cookie (constant-time compare); delete the cookie either way.
3. On the server only, `POST https://orcid.org/oauth/token` with
   `client_id`, `client_secret`, `grant_type=authorization_code`, `code`,
   `redirect_uri` and `Accept: application/json`. The client secret never
   reaches the browser.
4. From the token response take `orcid` (the iD) and `name`.
5. In the same request, read
   `https://pub.orcid.org/v3.0/<iD>/employments` to prefill the affiliation,
   and the record summary to decide **verified** (below).
6. **Discard the access token.** It is never stored, logged or sent to the
   browser.
7. Start the site's own session: a signed `HttpOnly; Secure; SameSite=Lax`
   cookie holding only the iD, expiring after 2 hours.

### 4. Signatures

- One signature per ORCID iD (the iD is the table's primary key).
- The signer sees a form prefilled with name and affiliation, and fills in
  field, career stage, consent, optional email, optional nomination and
  optional comment, as in Phase 1.
- The owner can edit or withdraw their signature while signed in.
  Withdrawing deletes the row and its ratings.
- Label: **ORCID-authenticated**. Additionally mark **verified** only if
  the public ORCID record shows at least one employment, education entry or
  work. Re-check whenever the signer edits.
- Decision: authenticated signatures appear without manual approval, because
  the identity question approval answered in Phase 1 is now settled by
  ORCID. Nominations still wait for approval. Change `REQUIRE_APPROVAL` if
  you prefer to approve everything.
- `POST` endpoints check the `Origin` header (CSRF) and are rate-limited.

Tables, roughly:

```
signatures(orcid PK, name, affiliation, field, career_stage, email NULL,
           consent_public, consent_at, verification, verified,
           verified_checked_at, status, nomination_title,
           nomination_description, nomination_solved_when,
           nomination_status, comment, created_at, updated_at)
ratings(orcid FK, problem_id, importance 1-5, difficulty 1-5,
        research_consent, created_at, PRIMARY KEY (orcid, problem_id))
```

### 5. Ratings (off by default)

- Shown only when `RATINGS_ENABLED=true`.
- For each problem: importance and difficulty, 1 to 5, both optional.
- A separate, unticked-by-default research-consent box. Ratings are stored
  only if it is ticked. They are never shown next to a name; only aggregates
  are published.
- Using ratings in research may need IRB review at your institution. Check
  before switching them on.

### 6. Admin page

- `/admin`, allowed only when the session's iD equals `ADMIN_ORCID`
  (supplied at upgrade time). Checked on the server for every admin request,
  not just when the page loads.
- Approve or reject nominations, hide or restore signatures, and export
  everything as CSV (including private columns, so treat exports carefully).

### 7. Import the Phase 1 signatures

- Export the `Form Responses 1` tab as CSV and run a one-off import script.
- Import approved rows only, with `verification = 'self-reported'`, keeping
  their dedupe rule (most recent entry per iD).
- If a self-reported signer later signs in with the same iD, their row
  becomes `orcid-authenticated`: they have now proven the iD is theirs.
- Rows with an invalid iD are imported without one and stay self-reported.
- Keep the Google Sheet read-only for a month, then delete it, and close
  the Google Form with a note pointing to the new sign-in.

### 8. Switch over

1. Deploy the API with `DATA_SOURCE` still `google-sheet-csv`; test sign-in
   against the sandbox.
2. Import Phase 1 data; compare counts with the live site.
3. Set `"DATA_SOURCE": "api"` and set `FORM_URL` to
   `https://<site>/api/auth/start`, so the Sign button starts ORCID sign-in.
4. Update the Privacy page: ORCID sign-in, what is read from the public
   record, the database host, the session cookie, withdrawal, and ratings
   if enabled. Update `connect-src` in the page security policy if the API
   lives on another domain.

## To have ready at upgrade time

- Your ORCID iD (for `ADMIN_ORCID`).
- A Vercel account connected to GitHub.
- The ORCID client ID and secret, entered directly into Vercel, not pasted
  into a chat.
