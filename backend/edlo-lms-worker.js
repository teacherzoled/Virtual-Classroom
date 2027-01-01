/**
 * ═══════════════════════════════════════════════════════════════
 *  edlo-lms — Cloudflare Worker (dedicated LMS proxy)
 *  Routes:  POST /login  ·  POST /save-result  ·  POST /progress
 *           POST /leaderboard · POST /teacher-data · POST /award-bonus
 *           POST /prizes · POST /redeem-prize
 *           GET or POST /lesson-locks   (PUBLIC — read released weeks, no auth)
 *           POST /set-lesson-locks      (teacher_code required)
 *           POST /load-state · POST /save-state   (lesson progress — D1, NOT Apps Script)
 *           POST /draft-load · POST /draft-save · POST /draft-done
 *                                (assessment answers saved while pupils work — D1, NOT Apps Script)
 *           POST /keep-answers   (the answers of a SUBMITTED paper, for the teacher — D1; write only)
 *           GET  /?action=ping   (health check)
 *
 *  ⚠️ LOCAL MASTER COPY — mirrors the code deployed in the "edlo-lms"
 *  Cloudflare Worker (dash.cloudflare.com → Workers → edlo-lms). It is
 *  NOT run by GitHub Pages; it is the source of truth so future edits start
 *  from here and produce a complete file to paste back.
 *  When you change the live Worker, update this file too (and vice versa).
 *  Last synced: July 19, 2026 (added lesson unlock routes — IDEAS #8).
 *  Oct 24, 2026: lesson-progress routes /load-state + /save-state written —
 *  LIVE ONLY once Edwin pastes this file and adds the D1 binding + secret below.
 *
 *  Job: add CORS + attach the secret API key, then forward the
 *  request to the Google Apps Script backend. All real logic
 *  (passwords, tokens, Sheet writes) lives in Apps Script.
 *
 *  Secrets required (Worker > Settings > Variables and Secrets):
 *    APPS_SCRIPT_URL → your Apps Script web app /exec URL
 *    APPS_SCRIPT_KEY → must match API_KEY in Apps Script properties
 *    SESSION_SECRET  → EXACT copy of SESSION_SECRET in the Apps Script's Script
 *                      Properties. The Worker checks the student's sign-in token
 *                      itself for the progress routes (same signature as
 *                      checkToken() in VC-LMS-Backend.gs).
 *  Binding required for the progress routes (Worker > Settings > Bindings):
 *    D1 database, variable name DB  → database "edlo-lms-db", table lesson_state:
 *      CREATE TABLE IF NOT EXISTS lesson_state (username TEXT NOT NULL, lesson_key TEXT NOT NULL, state TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL, PRIMARY KEY (username, lesson_key));
 *  Without DB or SESSION_SECRET those two routes answer 503 and every lesson
 *  page simply keeps working from the browser copy, as before.
 *
 *  Dec 8, 2026: assessment answers saved on the server while pupils work
 *  (/draft-load, /draft-save, /draft-done). Same D1 database + same SESSION_SECRET, plus:
 *    table assessment_draft (one line, run once in the edlo-lms-db Console):
 *      CREATE TABLE IF NOT EXISTS assessment_draft (username TEXT NOT NULL, draft_key TEXT NOT NULL, test_id TEXT NOT NULL, answers TEXT, rev INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, submitted_at INTEGER, PRIMARY KEY (username, draft_key));
 *    KV binding, variable name ANSWER_KEYS → the SAME KV namespace edlo-gemini uses.
 *      Read ONLY to see whether a test is open (open / schedule fields). Questions and
 *      answers in the entry are never read out or sent anywhere by this Worker.
 *  Without the table or ANSWER_KEYS these routes answer 503 and the pages keep
 *  their browser copy, exactly as before.
 *
 *  Jan 1, 2027: submitted answers kept for the teacher (/keep-answers). Same bindings and secret, plus:
 *    table submitted_answers (one line, run once in the edlo-lms-db Console):
 *      CREATE TABLE IF NOT EXISTS submitted_answers (username TEXT NOT NULL, attempt_id TEXT NOT NULL, test_id TEXT NOT NULL, activity_name TEXT NOT NULL, score REAL, max_score REAL, answers TEXT NOT NULL, received_at INTEGER NOT NULL, PRIMARY KEY (username, attempt_id));
 *  LIVE ONLY once Edwin makes the table and pastes this file. Until then it answers 503 and nothing else
 *  changes. No route here reads that table: see backend/KEEP-ANSWERS-SETUP.md.
 * ═══════════════════════════════════════════════════════════════
 */

const ALLOWED_ORIGINS = [
  'https://edlovirtualclassroom.com',
  'https://www.edlovirtualclassroom.com',
  'https://teacherzoled.github.io',
  'http://localhost:5500',           // VS Code Live Server testing
  'http://127.0.0.1:5500'
];

const ROUTES = {
  '/login': 'login', '/save-result': 'save-result', '/progress': 'progress',
  '/leaderboard': 'leaderboard', '/teacher-data': 'teacher-data', '/award-bonus': 'award-bonus',
  '/prizes': 'prizes', '/redeem-prize': 'redeem-prize',
  '/lesson-locks': 'lesson-locks', '/set-lesson-locks': 'set-lesson-locks'
};

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const cors = corsHeaders(origin);

    // Preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);

    // Health check: GET /?action=ping  or  GET /ping
    if (request.method === 'GET' && (url.searchParams.get('action') === 'ping' || url.pathname === '/ping')) {
      const upstream = await callAppsScript(env, { action: 'ping' });
      return json(upstream, cors);
    }

    // PUBLIC read: GET /lesson-locks — hub pages call this while logged OUT.
    // Allowed as a GET so the browser can cache it; no body, no auth, no token.
    if (request.method === 'GET' && url.pathname === '/lesson-locks') {
      const upstream = await callAppsScript(env, { action: 'lesson-locks' });
      return json(upstream, cors);
    }

    // Lesson progress (D1) — answered here, never forwarded to Apps Script
    if (request.method === 'POST' && (url.pathname === '/load-state' || url.pathname === '/save-state')) {
      try {
        return await handleLessonState(url.pathname, request, env, cors);
      } catch (err) {
        // e.g. the D1 table was never created — answer with CORS so the page stops asking
        return json({ ok: false, error: 'Progress storage error: ' + err.message }, cors, 503);
      }
    }

    // Assessment answers saved while pupils work (D1) — answered here, never forwarded to Apps Script
    if (request.method === 'POST' && DRAFT_ROUTES.includes(url.pathname)) {
      try {
        return await handleDraft(url.pathname, request, env, cors);
      } catch (err) {
        // e.g. the assessment_draft table was never created — answer with CORS so the page keeps its browser copy
        return json({ ok: false, error: 'Answer storage error: ' + err.message }, cors, 503);
      }
    }

    // Answers of a submitted paper, kept for the teacher (D1) — written here, never read back by any route
    if (request.method === 'POST' && url.pathname === '/keep-answers') {
      try {
        return await handleKeepAnswers(request, env, cors);
      } catch {
        // e.g. the table was never created — the page keeps its copy and tries again another day
        return json({ ok: false, error: 'Answers could not be kept just now' }, cors, 503);
      }
    }

    // LMS routes
    const action = ROUTES[url.pathname];
    if (!action || request.method !== 'POST') {
      return json({ ok: false, error: 'Not found' }, cors, 404);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, error: 'Invalid JSON body' }, cors, 400);
    }

    // Never allow the client to smuggle in a key
    delete body.key;
    body.action = action;

    const upstream = await callAppsScript(env, body);
    return json(upstream, cors);
  }
};

// ─────────────────────────────────────────────
// LESSON PROGRESS (Oct 24, 2026)
//   /load-state { token, lesson }  → { ok, found, rev, state, beans, savedAt }
//   /save-state { token, lesson, state (string|null), beans {key:value}, baseRev, force, savedAt }
//               → { ok, rev }  ·  { ok:false, conflict:true, rev }  when another computer saved first
// The username comes from the signed token, never from the request.
// ─────────────────────────────────────────────
const STATE_MAX_BYTES = 200000;
const LESSON_KEY_RE = /^[A-Za-z0-9._:-]{1,100}$/;

async function handleLessonState(path, request, env, cors) {
  if (!env.DB || !env.SESSION_SECRET) {
    return json({ ok: false, error: 'Progress storage is not set up yet' }, cors, 503);
  }
  let body;
  try {
    body = JSON.parse(await request.text());      // pages send text/plain (no CORS preflight)
  } catch {
    return json({ ok: false, error: 'Invalid JSON body' }, cors, 400);
  }
  const who = await verifyToken(body && body.token, env.SESSION_SECRET);
  if (!who.ok) return json({ ok: false, auth: true, error: who.error }, cors, 401);

  const lesson = String((body && body.lesson) || '');
  if (!LESSON_KEY_RE.test(lesson)) return json({ ok: false, error: 'Bad lesson key' }, cors, 400);

  const row = await env.DB.prepare(
    'SELECT state, rev FROM lesson_state WHERE username = ?1 AND lesson_key = ?2'
  ).bind(who.username, lesson).first();
  const saved = row ? parseStored(row.state) : null;

  if (path === '/load-state') {
    if (!row) return json({ ok: true, found: false }, cors);
    return json({ ok: true, found: true, rev: row.rev, state: saved.s, beans: saved.b, savedAt: saved.t }, cors);
  }

  // /save-state
  const state = body.state;
  if (state !== null && typeof state !== 'string') return json({ ok: false, error: 'Bad state' }, cors, 400);
  const beans = Object.assign({}, saved ? saved.b : {});       // bean locks only ever ADD up
  if (body.beans && typeof body.beans === 'object') {
    for (const [k, v] of Object.entries(body.beans).slice(0, 200)) {
      if (k.startsWith('vc-pts-') && k.length <= 200 && typeof v === 'string' && v.length <= 300) beans[k] = v;
    }
  }
  const stored = JSON.stringify({ s: state, b: beans, t: Number(body.savedAt) || Date.now() });
  if (stored.length > STATE_MAX_BYTES) return json({ ok: false, error: 'Saved work is too large' }, cors, 413);

  const now = Date.now();
  const base = Number(body.baseRev) || 0;
  let res;
  if (body.force) {
    res = await env.DB.prepare(
      'INSERT INTO lesson_state (username, lesson_key, state, rev, updated_at) VALUES (?1, ?2, ?3, 1, ?4) ' +
      'ON CONFLICT (username, lesson_key) DO UPDATE SET state = excluded.state, rev = lesson_state.rev + 1, updated_at = excluded.updated_at ' +
      'RETURNING rev'
    ).bind(who.username, lesson, stored, now).first();
  } else {
    // Only overwrite the version this computer last saw; otherwise report a conflict.
    res = await env.DB.prepare(
      'INSERT INTO lesson_state (username, lesson_key, state, rev, updated_at) VALUES (?1, ?2, ?3, 1, ?4) ' +
      'ON CONFLICT (username, lesson_key) DO UPDATE SET state = excluded.state, rev = lesson_state.rev + 1, updated_at = excluded.updated_at ' +
      'WHERE lesson_state.rev = ?5 RETURNING rev'
    ).bind(who.username, lesson, stored, now, base).first();
  }
  if (!res) return json({ ok: false, conflict: true, rev: row ? row.rev : 0 }, cors, 409);
  return json({ ok: true, rev: res.rev }, cors);
}

function parseStored(text) {
  try {
    const o = JSON.parse(text);
    return { s: (typeof o.s === 'string') ? o.s : null, b: (o.b && typeof o.b === 'object') ? o.b : {}, t: Number(o.t) || 0 };
  } catch {
    return { s: null, b: {}, t: 0 };
  }
}

// ─────────────────────────────────────────────
// ASSESSMENT ANSWERS SAVED WHILE PUPILS WORK (Dec 8, 2026)
//   Why: a pupil whose computer failed moved seats and her answers stayed behind —
//   the pages kept work in progress only in that browser, and lab browsers start fresh.
//
//   /draft-load { token, testId, attempt? }
//       → { ok, found:false, rev }                              nothing saved (or older than 7 days)
//       → { ok, found:false, submitted:true, rev }              this pupil already submitted
//       → { ok, found:true, rev, answers, savedAt }             answers = the page's own JSON text
//   /draft-save { token, testId, attempt?, answers (string), baseRev }
//       → { ok, rev, savedAt }
//       → 403 { ok:false, closed:true }        test is closed (teacher switch / schedule)
//       → 409 { ok:false, submitted:true }     this pupil already submitted — save refused
//       → 409 { ok:false, conflict:true, rev } another computer saved first: load, decide, resend
//   /draft-done { token, testId, attempt? }    after a CONFIRMED submit: answers deleted,
//       → { ok, rev }                          further saves for this pupil + test refused
//   Every route: 401 { ok:false, auth:true } bad/expired sign-in · 503 not set up yet.
//
//   • The pupil is ONLY the username inside the signed token — never a name the page sends,
//     so one pupil can never read or overwrite another's answers.
//   • "Newer" is decided by the version number (rev), never by a computer's clock.
//   • attempt = optional fresh-start tag (e.g. "v2"), so a re-sit starts clean.
//   • Open/closed is read from the test's ANSWER_KEYS entry (open / schedule only),
//     cached up to ~80 s (KV's shortest cache is 60 s), so closing a test stops saves within
//     about a minute and a half.
//   • Saves older than 7 days are ignored and cleaned up now and then.
// ─────────────────────────────────────────────
const DRAFT_ROUTES = ['/draft-load', '/draft-save', '/draft-done'];
const DRAFT_MAX_BYTES = 60000;
const DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const TEST_ID_RE = /^[A-Za-z0-9._:-]{1,100}$/;
const ATTEMPT_RE = /^[A-Za-z0-9-]{1,20}$/;
const OPEN_CACHE_MS = 20000;
const openCache = new Map();          // testId → { open, at }  (per Worker instance)

async function handleDraft(path, request, env, cors) {
  if (!env.DB || !env.SESSION_SECRET || !env.ANSWER_KEYS) {
    return json({ ok: false, error: 'Answer storage is not set up yet' }, cors, 503);
  }
  let body;
  try {
    body = JSON.parse(await request.text());      // pages send text/plain (no CORS preflight)
  } catch {
    return json({ ok: false, error: 'Invalid JSON body' }, cors, 400);
  }
  const who = await verifyToken(body && body.token, env.SESSION_SECRET);
  if (!who.ok) return json({ ok: false, auth: true, error: who.error }, cors, 401);

  const testId = String((body && body.testId) || '');
  if (!TEST_ID_RE.test(testId)) return json({ ok: false, error: 'Bad test id' }, cors, 400);
  const attempt = (body.attempt === undefined || body.attempt === null || body.attempt === '') ? '' : String(body.attempt);
  if (attempt && !ATTEMPT_RE.test(attempt)) return json({ ok: false, error: 'Bad attempt tag' }, cors, 400);
  const draftKey = attempt ? testId + '#' + attempt : testId;
  const user = who.username;
  const now = Date.now();

  let row = await env.DB.prepare(
    'SELECT answers, rev, updated_at, submitted_at FROM assessment_draft WHERE username = ?1 AND draft_key = ?2'
  ).bind(user, draftKey).first();
  if (row && now - Number(row.updated_at) >= DRAFT_MAX_AGE_MS) {
    // Too old to trust: throw it away and carry on as if nothing was saved.
    await env.DB.prepare('DELETE FROM assessment_draft WHERE username = ?1 AND draft_key = ?2 AND updated_at = ?3')
      .bind(user, draftKey, row.updated_at).run();
    row = null;
  }

  if (path === '/draft-load') {
    if (!row) return json({ ok: true, found: false, rev: 0 }, cors);
    if (row.submitted_at) return json({ ok: true, found: false, submitted: true, rev: row.rev }, cors);
    if (row.answers === null) return json({ ok: true, found: false, rev: row.rev }, cors);
    return json({ ok: true, found: true, rev: row.rev, answers: row.answers, savedAt: Number(row.updated_at) }, cors);
  }

  if (path === '/draft-done') {
    // Called only after the result is CONFIRMED saved. Allowed even after the test closes.
    const done = await env.DB.prepare(
      'INSERT INTO assessment_draft (username, draft_key, test_id, answers, rev, updated_at, submitted_at) VALUES (?1, ?2, ?3, NULL, 1, ?4, ?4) ' +
      'ON CONFLICT (username, draft_key) DO UPDATE SET answers = NULL, rev = assessment_draft.rev + 1, updated_at = excluded.updated_at, ' +
      'submitted_at = COALESCE(assessment_draft.submitted_at, excluded.submitted_at) RETURNING rev'
    ).bind(user, draftKey, testId, now).first();
    return json({ ok: true, rev: done ? done.rev : 0 }, cors);
  }

  // /draft-save
  const answers = body.answers;
  if (typeof answers !== 'string') return json({ ok: false, error: 'Bad answers' }, cors, 400);
  if (answers.length > DRAFT_MAX_BYTES) return json({ ok: false, error: 'Saved answers are too large' }, cors, 413);
  if (row && row.submitted_at) return json({ ok: false, submitted: true, rev: row.rev }, cors, 409);
  if (!(await isTestOpen(env, testId, now))) return json({ ok: false, closed: true }, cors, 403);

  const base = Number(body.baseRev) || 0;
  // One statement: a new row starts at rev 1; an existing row is overwritten ONLY if this computer
  // saw its current version AND the pupil has not submitted. Otherwise nothing changes.
  const res = await env.DB.prepare(
    'INSERT INTO assessment_draft (username, draft_key, test_id, answers, rev, updated_at, submitted_at) VALUES (?1, ?2, ?3, ?4, 1, ?5, NULL) ' +
    'ON CONFLICT (username, draft_key) DO UPDATE SET answers = excluded.answers, rev = assessment_draft.rev + 1, updated_at = excluded.updated_at ' +
    'WHERE assessment_draft.rev = ?6 AND assessment_draft.submitted_at IS NULL RETURNING rev'
  ).bind(user, draftKey, testId, answers, now, base).first();

  if (Math.random() < 0.02) {          // now and then: clear out saves older than 7 days (all pupils)
    await env.DB.prepare('DELETE FROM assessment_draft WHERE updated_at < ?1').bind(now - DRAFT_MAX_AGE_MS).run();
  }

  if (res) return json({ ok: true, rev: res.rev, savedAt: now }, cors);
  const cur = await env.DB.prepare(
    'SELECT rev, submitted_at FROM assessment_draft WHERE username = ?1 AND draft_key = ?2'
  ).bind(user, draftKey).first();
  if (cur && cur.submitted_at) return json({ ok: false, submitted: true, rev: cur.rev }, cors, 409);
  return json({ ok: false, conflict: true, rev: cur ? cur.rev : 0 }, cors, 409);
}

// ─────────────────────────────────────────────
// SUBMITTED ANSWERS KEPT FOR THE TEACHER (Jan 1, 2027)
//   /keep-answers { token, testId, attempt_id, activity_name, score, max_score, answers: [row, …] }
//       → { ok }  ·  { ok, duplicate:true }  this attempt_id is already kept (the first copy stands)
//       → 400 bad request or unknown test · 401 { auth:true } · 409 { full:true } · 413 too large · 503 not set up
//   • WRITE ONLY. No route reads this table, so no page and no pupil, signed in or not, can get answers out.
//     The teacher reads it in the Cloudflare dashboard (or Claude does, through his Cloudflare connection).
//   • The pupil is ONLY the username inside the signed token. No full name is stored.
//   • One row per submitted paper: PRIMARY KEY (username, attempt_id). A retry or a double submit of the same
//     result adds nothing and changes nothing. attempt_id = column M of 'All Results', where the marks are.
//   • Nothing here touches /save-result: marks, beans and locks do not depend on it.
//   • Rows are rebuilt from the known fields only. "typed" is stored letter for letter.
// ─────────────────────────────────────────────
const KEEP_MAX_BYTES = 120000;
const KEEP_MAX_ROWS = 150;
const KEEP_MAX_PER_TEST = 10;          // papers per pupil and test (re-sits included)

async function handleKeepAnswers(request, env, cors) {
  if (!env.DB || !env.SESSION_SECRET || !env.ANSWER_KEYS) {
    return json({ ok: false, error: 'Answer storage is not set up yet' }, cors, 503);
  }
  const text = await request.text();
  if (text.length > KEEP_MAX_BYTES) return json({ ok: false, error: 'Answers are too large' }, cors, 413);
  let body;
  try {
    body = JSON.parse(text) || {};                // pages send text/plain (no CORS preflight)
  } catch {
    return json({ ok: false, error: 'Invalid JSON body' }, cors, 400);
  }
  const who = await verifyToken(body.token, env.SESSION_SECRET);
  if (!who.ok) return json({ ok: false, auth: true, error: who.error }, cors, 401);

  const testId = String(body.testId || ''), attemptId = String(body.attempt_id || '').trim();
  if (!TEST_ID_RE.test(testId)) return json({ ok: false, error: 'Bad test id' }, cors, 400);
  if (!attemptId || attemptId.length > 120) return json({ ok: false, error: 'Bad attempt id' }, cors, 400);
  if (!Array.isArray(body.answers) || !body.answers.length || body.answers.length > KEEP_MAX_ROWS) {
    return json({ ok: false, error: 'Bad answers' }, cors, 400);
  }
  // Only for real tests. Only "is there an entry?" is used; its questions and answers go nowhere.
  if (!(await env.ANSWER_KEYS.get(testId, { type: 'text', cacheTtl: 60 }))) {
    return json({ ok: false, error: 'Unknown test' }, cors, 400);
  }

  const line = (v, max) => String(v === null || v === undefined ? '' : v).slice(0, max);
  const num = v => (v === null || v === undefined || !Number.isFinite(Number(v))) ? null : Number(v);
  const rows = body.answers.map(r => {
    r = (r && typeof r === 'object') ? r : {};
    const out = { id: line(r.id, 40), question: line(r.question, 2000), answer: line(r.answer, 10000), earned: num(r.earned), points: num(r.points) };
    if (Array.isArray(r.typed)) out.typed = r.typed.slice(0, 40).map(v => line(v, 10000));
    else if (typeof r.typed === 'string') out.typed = line(r.typed, 10000);
    if (out.typed !== undefined) out.spellcheck = r.spellcheck === true;
    if (r.no) out.no = line(r.no, 20);
    if (r.skill) out.skill = line(r.skill, 200);
    if (r.waiting === true) out.waiting = true;
    if (r.right) out.right = line(r.right, 2000);
    if (r.note) out.note = line(r.note, 4000);
    return out;
  });

  const res = await env.DB.prepare(
    'INSERT INTO submitted_answers (username, attempt_id, test_id, activity_name, score, max_score, answers, received_at) ' +
    'SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8 WHERE (SELECT COUNT(*) FROM submitted_answers WHERE username = ?1 AND test_id = ?3) < ?9 ' +
    'ON CONFLICT (username, attempt_id) DO NOTHING RETURNING attempt_id'
  ).bind(who.username, attemptId, testId, line(body.activity_name, 300), num(body.score), num(body.max_score),
         JSON.stringify(rows), Date.now(), KEEP_MAX_PER_TEST).first();
  if (res) return json({ ok: true }, cors);
  const there = await env.DB.prepare('SELECT 1 AS yes FROM submitted_answers WHERE username = ?1 AND attempt_id = ?2')
    .bind(who.username, attemptId).first();
  return there ? json({ ok: true, duplicate: true }, cors) : json({ ok: false, full: true }, cors, 409);
}

// Is this test open right now? Same rule as isOpenNow() in edlo-gemini.js:
// a switched-on schedule decides; otherwise the manual `open` switch. No entry → closed.
async function isTestOpen(env, testId, nowMs) {
  const hit = openCache.get(testId);
  if (hit && nowMs - hit.at < OPEN_CACHE_MS) return gateOpenNow(hit.gate, nowMs);
  let gate = null;
  try {
    const key = await env.ANSWER_KEYS.get(testId, { type: 'json', cacheTtl: 60 });
    if (key && typeof key === 'object') gate = { open: key.open === true, schedule: key.schedule || null };
  } catch { gate = null; }                // unreadable entry stays closed
  openCache.set(testId, { gate, at: nowMs });
  return gateOpenNow(gate, nowMs);
}

function gateOpenNow(gate, nowMs) {
  if (!gate) return false;
  const s = gate.schedule;
  if (s && s.enabled === true) {
    const from = Date.parse(s.from), until = Date.parse(s.until);
    if (isNaN(from) || isNaN(until)) return false;      // a broken schedule stays closed
    return nowMs >= from && nowMs < until;
  }
  return gate.open === true;
}

// Same token as Apps Script makeToken(): base64url("username|expires") + "." + hex(SHA-256(payload + "::" + SESSION_SECRET))
async function verifyToken(token, secret) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return { ok: false, error: token ? 'Invalid session' : 'Not logged in' };
  let payload;
  try {
    let b64 = parts[0].replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    payload = new TextDecoder().decode(Uint8Array.from(atob(b64), c => c.charCodeAt(0)));
  } catch {
    return { ok: false, error: 'Invalid session' };
  }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload + '::' + secret));
  const hex = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
  if (!sameText(hex, parts[1])) return { ok: false, error: 'Invalid session' };
  const bar = payload.lastIndexOf('|');
  const username = payload.slice(0, bar), expires = Number(payload.slice(bar + 1));
  if (bar < 1 || !username) return { ok: false, error: 'Invalid session' };
  if (!(Date.now() <= expires)) return { ok: false, error: 'Session expired. Please log in again.' };
  return { ok: true, username };
}

function sameText(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function callAppsScript(env, payload) {
  payload.key = env.APPS_SCRIPT_KEY;
  try {
    const res = await fetch(env.APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      redirect: 'follow' // Apps Script replies via 302 redirect
    });
    return await res.json();
  } catch (err) {
    return { ok: false, error: 'Backend unreachable: ' + err.message };
  }
}

function corsHeaders(origin) {
  const allowed = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400'
  };
}

function json(obj, cors, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', ...cors }
  });
}
