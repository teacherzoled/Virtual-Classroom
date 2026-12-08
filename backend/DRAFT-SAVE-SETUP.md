# Server-side saving of pupils' answers: Worker part (Dec 8, 2026)

**Status: Worker side LIVE (Dec 8, 2026).** Done in the built-in browser with Edwin signed in: live code checked
identical to the mirror · table created (7 columns checked) · `ANSWER_KEYS` bound to `EDLO_ANSWER_KEYS` · Edwin pasted
and deployed the code · live code = `backend/edlo-lms-worker.js` byte for byte (SHA-256 `9a7571a9…`) · live checks from
edlovirtualclassroom.com: ping ok, the 3 routes 401 without a valid sign-in (not 503, so table + secret + binding are all
there), bad JSON 400, lesson routes unchanged.

**What it adds:** three routes on the `edlo-lms` Worker that save each pupil's answers to the D1 database
`edlo-lms-db` while they work, so the answers follow the pupil to any computer. Existing routes are unchanged.

**Still to build:** the page side — step 2 (shared helper in `edlo-utils.js`) and step 3 (first page + the 6
acceptance tests). Until then no page calls these routes.

The steps below are kept as the record of how it was set up (and to redo it on a new account).

## Your part in Cloudflare (about 10 minutes, when you have time)

### 1. Check the live Worker still matches the mirror (2 min)
dash.cloudflare.com → **Workers & Pages** → **edlo-lms** → **Edit code**. Its `ROUTES = { … }` block should list
exactly: `/login`, `/save-result`, `/progress`, `/leaderboard`, `/teacher-data`, `/award-bonus`, `/prizes`,
`/redeem-prize`, `/lesson-locks`, `/set-lesson-locks`, and further down there must be a `/load-state` /
`/save-state` block. If it has anything else, STOP and send Claude the live code first.

### 2. Create the table (1 min)
**Storage & databases** → **D1 SQL database** → **`edlo-lms-db`** → **Console** → paste this ONE line → **Execute**:

```sql
CREATE TABLE IF NOT EXISTS assessment_draft (username TEXT NOT NULL, draft_key TEXT NOT NULL, test_id TEXT NOT NULL, answers TEXT, rev INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, submitted_at INTEGER, PRIMARY KEY (username, draft_key));
```

### 3. Let edlo-lms see which tests are open (2 min)
**Workers & Pages** → **edlo-lms** → **Settings** → **Bindings** → **Add binding** → **KV namespace**.
Variable name: **`ANSWER_KEYS`** (capitals, exactly) · KV namespace: **the same one edlo-gemini uses**
(check edlo-gemini → Settings → Bindings to see its name) → **Add binding** / Deploy.
It only reads each test's open/closed switch and schedule. It never reads out or sends questions or answers.

### 4. Paste the new Worker code (2 min)
**edlo-lms** → **Edit code** → select all → paste the whole of `backend/edlo-lms-worker.js` → **Deploy**.
Quick check: `https://edlo-lms.smartstandardsix.workers.dev/?action=ping` → `{"ok":true,"message":"LMS backend is alive"}`.
**Undo if anything breaks:** edlo-lms → **Deployments** → the previous version → **Rollback**.

### 5. Keep the mirror in step
`backend/edlo-lms-worker.js` is the live code (done Dec 8). Commit and push it with this file.

The full live acceptance test (the 6 tests in `SERVER_SAVE_REQUEST_2026-12-08.md`, with test.student) comes after
steps 2 and 3 are built. Those need the page side.

## How it works (for the Math project and future pages)

| Route (POST, body sent as text) | Sends | Gets back |
|---|---|---|
| `/draft-load` | `{ token, testId, attempt? }` | `{ ok, found:false, rev }` · `{ ok, found:false, submitted:true, rev }` · `{ ok, found:true, rev, answers, savedAt }` |
| `/draft-save` | `{ token, testId, attempt?, answers, baseRev }` | `{ ok, rev, savedAt }` · 403 `{ closed:true }` · 409 `{ submitted:true }` · 409 `{ conflict:true, rev }` |
| `/draft-done` | `{ token, testId, attempt? }` | `{ ok, rev }` (call only after the result is confirmed saved) |

All three: 401 `{ auth:true }` for a bad or expired sign-in, and 503 when something isn't set up yet (the page
then just keeps its browser copy).

- `answers` is the page's own JSON text (up to 60,000 characters). The server does not look inside it.
- The pupil is taken ONLY from the signed sign-in token. A username in the body is ignored.
- `rev` is the version number. A save goes through only if it was based on the current version; otherwise
  409 `conflict`. This is how "newer" is judged, never by the computer's clock (lab clocks differ).
- `attempt` (optional, e.g. `"v2"`) gives a fresh-start re-sit its own clean save.
- Closed tests: saves refused (403), loading still answers. "Open" follows the same rule as edlo-gemini (a
  switched-on schedule decides, otherwise the manual switch). KV caches the switch for 60–80 s, so closing a test
  stops saves within about a minute and a half.
- **Only for gated tests.** A test whose page holds its own questions (not gated) may show "closed" in KV while
  pupils are using it. Saves would be refused there, and the page keeps its browser copy.
- After `/draft-done`, the answers are deleted and further saves for that pupil and test are refused. Saves older
  than 7 days are ignored and cleaned up now and then.

## If a pupil needs a re-sit
Their submitted mark stays as a blocker in D1 for 7 days. To clear one pupil for one test, run in the D1 Console:
`DELETE FROM assessment_draft WHERE username = 'their.username' AND draft_key = 'the-test-id';`
(or give the page a new `attempt` tag for everyone).

## Tested (Dec 8, 2026): local D1 + KV (Miniflare), `test-draft-routes.mjs`, 49/49
Not set up → 503 with CORS (no KV, no D1, no secret, table missing) · sign-in: missing, forged, expired → 401 ·
bad test id, bad tag, non-text answers → 400, too large → 413 · save → load on "computer B" → same answers ·
answer key and questions never in a response · old version → 409 conflict, nothing changed · pupil 2 can't see
pupil 1, and can't save as pupil 1 by putting a username in the body · closed, missing, not-yet-started schedule,
broken schedule → refused, nothing written; running schedule and switched-off schedule follow the right rule ·
done → answers deleted, later saves refused even with the right version, done twice is fine, done after closing is
fine, other pupils untouched · fresh-start tag saves clean · 8-day-old save ignored, new save starts at rev 1 · two
computers saving at the same moment → exactly one saved, one conflict · lesson `/save-state` + `/load-state`,
preflight, 404s unchanged.
Found while testing: KV's shortest cache is 60 s (30 was rejected), and the error read as "closed" would have
refused every save. Fixed to 60 s.
