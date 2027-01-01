# Keeping the answers pupils hand in (Jan 1, 2027)

**Status: LIVE since Jan 1, 2027** (Edwin's yes). Table made, Worker pasted by Edwin and read back (same as the copy here),
branch merged into `main`. ⬜ Still to do: one try on the live site as `test.student`, then remove that row (with Edwin's yes).

**What it adds:** when a pupil submits, the page also sends what he or she typed to the class server, which keeps it in a
private table beside the marks. Until now only the PDF had it. The PDF, the marking, the beans, the locks and the record
book work as before, and none of them waits for this.

## How it went live: three steps, in this order (all done Jan 1, kept as the record)
Stopping after any step is safe: the site keeps working as it does today. (Any other order is safe too. Answers that the
server cannot take yet wait on the pupil's device and go out the next time that pupil opens the site there.)

1. **Make the table.** dash.cloudflare.com → **Storage & databases** → **D1 SQL database** → **`edlo-lms-db`** →
   **Console** → paste this ONE line → **Execute**. Nothing changes on the site.
   ```sql
   CREATE TABLE IF NOT EXISTS submitted_answers (username TEXT NOT NULL, attempt_id TEXT NOT NULL, test_id TEXT NOT NULL, activity_name TEXT NOT NULL, score REAL, max_score REAL, answers TEXT NOT NULL, received_at INTEGER NOT NULL, PRIMARY KEY (username, attempt_id));
   ```
2. **Paste the Worker.** **Workers & Pages** → **edlo-lms** → **Edit code** → select all → paste the whole of
   `backend/edlo-lms-worker.js` → **Deploy**. No new binding and no new secret. Check:
   `https://edlo-lms.smartstandardsix.workers.dev/?action=ping` → `{"ok":true,"message":"LMS backend is alive"}`.
   Undo: edlo-lms → **Deployments** → the previous version → **Rollback**.
   (Jan 1: the live code was read and is the same as `main`'s copy, so this paste adds the new part and nothing else.)
3. **Merge the branch into `main` and push.** From then on the pages send the answers.

**Then check once** as `test.student`: open a test, submit, and run
`SELECT username, test_id, score, max_score, answers FROM submitted_answers;` in the D1 Console → one row. Remove it:
`DELETE FROM submitted_answers WHERE username = 'test.student';`

## Which pages
24 Standard 5 pages, one line each in `lmsSave()` and `lmsRecover()`: Maths Problem Sets 1 (both cycles), 2 and 3, Classwork
Check 1, Classwork: Decimals (and its card trial), both Cycle 1 Maths tests; the 4 Science quizzes; Science Cycle 1 Unit Tests
1 and 2 and all Cycle 2, 3 and 4 tests and reviews.
**Not:** Science `c1-review` and `diagnostic` and Maths `c1-classwork2` (older saving code, already sat), the Computer Science
lessons (their quiz goes another way; their work in progress is in `lesson_state`), Power-Ups and Standard 6.
**New assessment page?** Clone one of the 24 and it is included.

## What is kept
D1 `edlo-lms-db` → table `submitted_answers`, one row per paper handed in:

| Column | What it is |
|---|---|
| `username` | the site username, from the signed sign-in. No full name is stored |
| `attempt_id` | the same id as **column M (`attempt_id`) of `All Results`**: this joins the answers to the marks |
| `test_id` | e.g. `sy2627-std5-c2-homework3-math` |
| `activity_name` | the same words as in `All Results` |
| `score`, `max_score` | as the page had them at submit. The record book stays the one to trust |
| `answers` | the questions as JSON text, see below |
| `received_at` | when the server got it, in milliseconds (UTC) |

`answers` is a list, one entry per question (one per part on Problem Set 3). Made-up example:
```json
[{"id":"q6a","no":"6(a)","question":"Andre's mistake","skill":"Long multiplication",
  "typed":"  He forgoted the Zero becuase 1 is a ten","spellcheck":true,
  "answer":"He forgoted the Zero becuase 1 is a ten","earned":1,"points":1,"note":"Good thinking."}]
```
- `typed` = letter for letter what stood in the box: spelling, capitals, punctuation, spaces. A list when a question has
  several boxes. Not there for picked answers (options, drop-downs) or when the box was no longer on screen (see "Older work").
- `spellcheck` = was the browser's spell check on in that box. It does not show what a phone's autocorrect changed.
- `answer` = the answer as the pupil's report shows it. `earned` is `null` with `"waiting": true` when AI had not marked it.
- `right`, `note` = the right answer, and the hint or comment the pupil got. **Problem Set 3: right answers are held from
  pupils until Jan 12**, so a parent report made before that should leave `right` out.
- `no` and `skill` only on Problem Set 3.
- A page reloaded halfway puts saved answers back without spaces at the start and the end. Spelling and capitals stay.

## Reading them
Only in the Cloudflare account: the D1 Console, or Claude through Edwin's Cloudflare connection. **No route of the Worker
reads this table**, so no page, no pupil and no class code can get answers out. Do not add one.
```sql
SELECT username, test_id, attempt_id, score, max_score, answers, datetime(received_at/1000, 'unixepoch', '-6 hours') AS belize_time
FROM submitted_answers WHERE username = 'their.username' ORDER BY received_at;
```
A mark in `All Results` with no row here = handed in before this went live, or still waiting on the pupil's device.

## Backup and removal (children's records)
- **Undo a mistake:** Cloudflare keeps its own history of the database (Time Travel): 7 days on the free plan, 30 on the paid one.
- **Backup:** ask Claude to copy the table into a private file in Edwin's Drive, at least at the end of each cycle. Never
  into this repo: it is public.
- **Take out one pupil:** `DELETE FROM submitted_answers WHERE username = 'their.username';`
- **Take out one test:** `DELETE FROM submitted_answers WHERE test_id = 'the-test-id';`
- **End of the school year:** back up, then `DELETE FROM submitted_answers;`
- Nothing is removed by itself.

## Older work
Answers handed in before this are not on the server. But a device keeps a pupil's own result after submitting, so if the
pupil signs in and opens that same test page again on the same device and browser, the answers are sent then (as the report
shows them, without `typed`). Computer-room browsers that are wiped have nothing left. For the rest, the PDF is the only copy.

## How it is kept safe
- The pupil is taken only from the signed token. One row per `(username, attempt_id)`: a retry or double submit adds nothing,
  and the first copy is never changed. At most 10 papers per pupil and test.
- Not delivered → the page tries 3 more times, then the copy waits on the device (`vc-answers-unsent::<username>`) and goes out
  5 s after any page of the site opens. The pupil sees nothing of this.
- Teacher → Try a test (branch `claude/teacher-test-page-0u8hgo`, runs in VS Code only) answers this call itself: nothing is saved.

## Tested Jan 1, 2027 (on a copy, made-up pupils)
Real pages in Chrome + the real `edlo-lms` and `edlo-gemini` code (Miniflare: D1 + KV), pretend record book and AI.
- `test-keep-answers.mjs` 38/38 (sign-in, one row, 12 at the same moment, nobody can read, odd requests, removal) ·
  `test-draft-routes.mjs` still 49/49.
- Problem Set 3: normal, server error, server silent, connection cut, reply lost, old Worker, no table, double click, tab closed
  at once, record book down, next pupil on the same computer, device storage full, the new code itself failing: marks
  saved every time, never two answer rows for one result.
- All 24 pages against `main`'s version: same PDF (on the results page and the lock screen), same screen, same record-book row.
- Try a test still works. **Not tested: the live site, live Cloudflare, real AI, real phones and tablets.**
- Found, not changed (`main` has it too): pressing Enter twice within about 20 thousandths of a second in the class-code box
  hands in twice, so the record book gets two rows. At a pupil's speed (50 or more) it does not happen.
