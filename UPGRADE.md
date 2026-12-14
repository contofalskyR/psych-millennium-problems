# Upgrading to real ORCID sign-in

**Status: planned, not built.** (A lighter optional sign-in that keeps the Google Form is in `SIGNIN.md`.) This describes how to replace the Google Form with sign-in through ORCID, so each signature is tied to an iD its signer has proven they own. It is written so that you, or a developer you hire, can follow it later.

## What stays the same

- `content/site.json`, both pages, the design and the bubble board.
- The counting in `assets/js/tally.js`. Today `response.js` turns two CSVs into `signatories` and `suggestions` and passes them to `buildMap()`. After the upgrade, an API returns those same two lists, so the counting code and its tests don't change:
  ```
  GET /api/response  →  {
    signatories: [{ name, affiliation, field, orcid, backed: [problem keys], verification }],
    suggestions: [{ orcid, label, key, description, finishLine }]
  }
  ```
- In `response.js`, `loadData()` becomes a single `fetch('/api/response')`.

## "Back this" on the bubble board

The vote logic is already written and tested: `toggleVote()` and `hasVoted()` in `assets/js/tally.js`, and `buildMap(..., votes)` (see `tests/tally.test.mjs`). The rule is one vote per ORCID iD per problem, and voting again undoes it.

The button stays hidden while `state.session` in `assets/js/response.js` is `null`, which is always the case on the static site. To switch it on:

1. Have `GET /api/response` also return `votes: [{ orcid, key }]`. Put them in `state.votes`.
2. Set `state.session = { orcid }` from `GET /api/session` when someone is signed in.
3. Set `state.onVote = (key, on) => fetch('/api/votes', { method: on ? 'POST' : 'DELETE', … })`.
   - The circle already updates in the page immediately.
   - The server must enforce the same rule with `PRIMARY KEY (orcid, problem_key)` in a `votes` table.
   - The server must take the iD from the session cookie, never from the request body.

## 1. Hosting: Vercel + Postgres

- Import the GitHub repository into **Vercel**. Leave the framework as "Other" with **no build command**: Vercel serves `index.html`, `response.html`, `content/` and `assets/` as they are.
- Add a **Postgres** database from the Vercel Marketplace, for example Neon. Its connection string arrives as `DATABASE_URL`.
- Server code goes in `api/` as Vercel Functions (Node).
- Secrets are stored only as Vercel environment variables, never in the repository:
  - `ORCID_CLIENT_ID`
  - `ORCID_CLIENT_SECRET`
  - `SESSION_SECRET`
  - `ADMIN_ORCID` (your own iD)
  - `DATABASE_URL`
- Update the Content-Security-Policy `connect-src` in both pages to `'self'`, since the Google hosts are no longer needed.
- Once the Vercel site is live, turn GitHub Pages off and point any custom domain at Vercel.

## 2. Register with ORCID

- Sign in at orcid.org and open **Developer Tools**. Register a free **Public API** client.
- Redirect URI: `https://<your-site>/api/auth/callback`. It must match exactly.
- Build and test against `https://sandbox.orcid.org` first (it needs a separate sandbox account and client), then switch the base URL to `https://orcid.org`.

## 3. Sign-in flow: authorization code with the `/authenticate` scope

1. **`GET /api/auth/start`**
   - Create a random `state` (32 bytes) and store it in a short-lived cookie (`HttpOnly; Secure; SameSite=Lax`, 10 minutes).
   - Redirect to:
     ```
     https://orcid.org/oauth/authorize?client_id=…&response_type=code&scope=/authenticate&redirect_uri=…&state=…
     ```
2. **`GET /api/auth/callback`**
   - Reject the request unless the returned `state` matches the cookie, compared in constant time.
   - Delete the cookie either way.
3. On the server only, `POST https://orcid.org/oauth/token` with these form fields: `client_id`, `client_secret`, `grant_type=authorization_code`, `code`, `redirect_uri`. Send the header `Accept: application/json`. The client secret never reaches the browser.
4. Take `orcid` (the iD) and `name` from the token response.
5. Optionally, read `https://pub.orcid.org/v3.0/<iD>/employments` to prefill the affiliation.
6. **Discard the access token.** Never store it, log it or send it to the browser. `/authenticate` only proves identity, and that's all this site needs.
7. Start the site's own session: a signed `HttpOnly; Secure; SameSite=Lax` cookie holding only the iD, expiring after 2 hours.

## 4. Data

```sql
signatures (
  orcid        text primary key,          -- one signature per iD
  name, affiliation, field, career_stage  text,
  email        text null,                 -- private
  consent_at   timestamptz not null,
  approved     boolean not null default false,
  created_at, updated_at timestamptz
);
backed      (orcid references signatures on delete cascade, problem_key text,
             primary key (orcid, problem_key));
votes       (orcid text, problem_key text, created_at timestamptz,
             primary key (orcid, problem_key));   -- "Back this", one per iD per problem
suggestions (id serial primary key, orcid references signatures on delete cascade,
             short_name text, map_label text null, description text, finish_line text,
             approved boolean not null default false, created_at timestamptz);
```

- The form is the same as the Google Form, but name and ORCID iD come from ORCID instead of being typed. The consent text stays word for word.
- Signers can edit or withdraw while signed in. Withdrawing deletes their rows, which makes the removal email mostly unnecessary.
- Label authenticated signatures **"ORCID-authenticated"**. Imported Google Form rows keep **"self-reported ORCID iD"** until their owner signs in.
- Every `POST` checks the `Origin` header (CSRF protection) and is rate-limited.

## 5. Admin page

- `/admin` is allowed only when the session's iD equals `ADMIN_ORCID`. Check this on the server for every admin request, not only when the page loads.
- It offers the same controls as the Sheet:
  - approve signatures and suggestions
  - edit `map_label`
  - export CSV (this includes private columns, so handle exports carefully)

## 6. Moving the existing signatures

1. Download the **Form Responses 1** tab as CSV and run a one-off import script.
2. Import only approved rows with a valid iD, keeping the latest row per iD, and copy their approval and Map label values.
3. Keep the Sheet read-only for a month, then delete it.
4. Close the Google Form with a note pointing to the new sign-in.

## 7. Privacy note

Update the footer text in `content/site.json`:
- Signing now goes through ORCID, which receives your sign-in. The site stores only your iD and name from ORCID.
- Data is stored in a Postgres database hosted by Vercel's database provider instead of Google.
