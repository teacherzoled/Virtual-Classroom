// Tests for the /draft-* routes of edlo-lms (local D1 + KV via Miniflare).
import { Miniflare } from 'miniflare';
import crypto from 'node:crypto';

const SECRET = 'test-secret-xyz';
const TABLE = 'CREATE TABLE IF NOT EXISTS assessment_draft (username TEXT NOT NULL, draft_key TEXT NOT NULL, test_id TEXT NOT NULL, answers TEXT, rev INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, submitted_at INTEGER, PRIMARY KEY (username, draft_key));';
const LESSON = 'CREATE TABLE IF NOT EXISTS lesson_state (username TEXT NOT NULL, lesson_key TEXT NOT NULL, state TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL, PRIMARY KEY (username, lesson_key));';
const ORIGIN = 'https://edlovirtualclassroom.com';

function token(user, expires = Date.now() + 3600e3, secret = SECRET) {
  const payload = user + '|' + expires;
  const b64 = Buffer.from(payload).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return b64 + '.' + crypto.createHash('sha256').update(payload + '::' + secret).digest('hex');
}

function make(opts = {}) {
  return new Miniflare({
    modules: true, scriptPath: new URL('./edlo-lms-worker.js', import.meta.url).pathname,
    d1Databases: opts.noDB ? {} : { DB: 'db-' + Math.random() },
    kvNamespaces: opts.noKV ? [] : ['ANSWER_KEYS'],
    bindings: opts.noSecret ? {} : { SESSION_SECRET: SECRET },
  });
}

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}

async function call(mf, path, body, raw) {
  const r = await mf.dispatchFetch('https://edlo-lms.test' + path, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8', Origin: ORIGIN },
    body: raw !== undefined ? raw : JSON.stringify(body),
  });
  const text = await r.text();
  let j = null; try { j = JSON.parse(text); } catch {}
  return { status: r.status, j: j || {}, text, cors: r.headers.get('Access-Control-Allow-Origin') };
}

const OPEN = 'sy2627-std5-test-open';
const CLOSED = 'sy2627-std5-test-closed';
const SECRET_ANSWER = 'ANSWER-KEY-MUST-NOT-LEAK-42';
const p1 = token('pupil.one'), p2 = token('pupil.two');
const A1 = JSON.stringify({ t: 1, a: { q1: '3.5', q2: 'b' } });

async function main() {
  // ── Not set up ─────────────────────────────────────────
  console.log('Not set up yet');
  for (const [label, o] of [['no KV binding', { noKV: true }], ['no D1 binding', { noDB: true }], ['no SESSION_SECRET', { noSecret: true }]]) {
    const mf = make(o);
    const r = await call(mf, '/draft-save', { token: p1, testId: OPEN, answers: A1, baseRev: 0 });
    check(label + ' → 503 with CORS', r.status === 503 && r.cors === ORIGIN, r);
    await mf.dispose();
  }
  {
    const mf = make();     // bindings present, table never created
    const kv = await mf.getKVNamespace('ANSWER_KEYS');
    await kv.put(OPEN, JSON.stringify({ open: true }));
    const r = await call(mf, '/draft-load', { token: p1, testId: OPEN });
    check('table missing → 503 with CORS', r.status === 503 && r.cors === ORIGIN, r);
    await mf.dispose();
  }

  const mf = make();
  const db = await mf.getD1Database('DB');
  await db.exec(TABLE); await db.exec(LESSON);
  const kv = await mf.getKVNamespace('ANSWER_KEYS');
  const now = Date.now();
  await kv.put(OPEN, JSON.stringify({ open: true, title: 'Open', items: { q1: { answer: SECRET_ANSWER } }, questions: [{ id: 'q1', text: SECRET_ANSWER }] }));
  await kv.put(CLOSED, JSON.stringify({ open: false, items: {} }));
  await kv.put('sched-in', JSON.stringify({ open: false, schedule: { enabled: true, from: new Date(now - 60e3).toISOString(), until: new Date(now + 3600e3).toISOString() } }));
  await kv.put('sched-out', JSON.stringify({ open: true, schedule: { enabled: true, from: new Date(now + 3600e3).toISOString(), until: new Date(now + 7200e3).toISOString() } }));
  await kv.put('sched-broken', JSON.stringify({ open: true, schedule: { enabled: true, from: 'nonsense', until: 'x' } }));
  await kv.put('sched-off', JSON.stringify({ open: true, schedule: { enabled: false, from: new Date(now + 3600e3).toISOString(), until: new Date(now + 7200e3).toISOString() } }));

  // ── Sign-in ────────────────────────────────────────────
  console.log('Sign-in');
  let r = await call(mf, '/draft-load', { testId: OPEN });
  check('no token → 401 auth', r.status === 401 && r.j.auth === true, r);
  r = await call(mf, '/draft-load', { token: token('pupil.one', Date.now() + 3600e3, 'wrong'), testId: OPEN });
  check('forged token → 401 auth', r.status === 401 && r.j.auth === true, r);
  r = await call(mf, '/draft-save', { token: token('pupil.one', Date.now() - 1000), testId: OPEN, answers: A1, baseRev: 0 });
  check('expired token → 401 auth', r.status === 401 && r.j.auth === true && /expired/i.test(r.j.error), r);
  r = await call(mf, '/draft-load', null, '{not json');
  check('bad JSON → 400', r.status === 400, r);

  // ── Input checks ───────────────────────────────────────
  console.log('Input checks');
  r = await call(mf, '/draft-load', { token: p1, testId: '../../etc' });
  check('bad test id → 400', r.status === 400, r);
  r = await call(mf, '/draft-load', { token: p1, testId: OPEN, attempt: 'v2; DROP TABLE' });
  check('bad attempt tag → 400', r.status === 400, r);
  r = await call(mf, '/draft-save', { token: p1, testId: OPEN, answers: { q1: 1 }, baseRev: 0 });
  check('answers not text → 400', r.status === 400, r);
  r = await call(mf, '/draft-save', { token: p1, testId: OPEN, answers: 'x'.repeat(60001), baseRev: 0 });
  check('answers too large → 413, nothing saved', r.status === 413, r);

  // ── Save and load ──────────────────────────────────────
  console.log('Save and load');
  r = await call(mf, '/draft-load', { token: p1, testId: OPEN });
  check('nothing saved yet → found:false rev 0', r.status === 200 && r.j.ok && r.j.found === false && r.j.rev === 0, r);
  r = await call(mf, '/draft-save', { token: p1, testId: OPEN, answers: A1, baseRev: 0 });
  check('first save → rev 1', r.status === 200 && r.j.ok && r.j.rev === 1 && r.j.savedAt > 0, r);
  r = await call(mf, '/draft-load', { token: p1, testId: OPEN });
  check('load (computer B) → same answers, rev 1', r.j.found === true && r.j.answers === A1 && r.j.rev === 1, r);
  check('load never contains the answer key or questions', !r.text.includes(SECRET_ANSWER), r.text);
  const A2 = JSON.stringify({ t: 2, a: { q1: '3.5', q2: 'b', q3: '-7' } });
  r = await call(mf, '/draft-save', { token: p1, testId: OPEN, answers: A2, baseRev: 1 });
  check('next save on rev 1 → rev 2', r.j.ok && r.j.rev === 2, r);
  r = await call(mf, '/draft-save', { token: p1, testId: OPEN, answers: A1, baseRev: 1 });
  check('save based on old rev 1 → 409 conflict, rev 2', r.status === 409 && r.j.conflict === true && r.j.rev === 2, r);
  r = await call(mf, '/draft-load', { token: p1, testId: OPEN });
  check('conflict changed nothing', r.j.answers === A2 && r.j.rev === 2, r);

  // ── Two pupils ─────────────────────────────────────────
  console.log('Two pupils kept apart');
  r = await call(mf, '/draft-load', { token: p2, testId: OPEN });
  check('pupil 2 sees nothing of pupil 1', r.j.found === false && !r.text.includes('-7'), r);
  r = await call(mf, '/draft-save', { token: p2, testId: OPEN, answers: '{"a":{"q1":"9"}}', baseRev: 0, username: 'pupil.one' });
  check('pupil 2 saving with username:"pupil.one" in the body → saved as pupil 2 (rev 1)', r.j.ok && r.j.rev === 1, r);
  r = await call(mf, '/draft-load', { token: p1, testId: OPEN });
  check('pupil 1 answers untouched', r.j.answers === A2 && r.j.rev === 2, r);
  r = await call(mf, '/draft-load', { token: p2, testId: OPEN });
  check('pupil 2 gets only their own', r.j.answers === '{"a":{"q1":"9"}}', r);

  // ── Open / closed ──────────────────────────────────────
  console.log('Open / closed');
  r = await call(mf, '/draft-save', { token: p1, testId: CLOSED, answers: A1, baseRev: 0 });
  check('closed test → 403 closed', r.status === 403 && r.j.closed === true, r);
  r = await call(mf, '/draft-save', { token: p1, testId: 'sy2627-no-such-test', answers: A1, baseRev: 0 });
  check('test not in KV → 403 closed', r.status === 403 && r.j.closed === true, r);
  r = await call(mf, '/draft-save', { token: p1, testId: 'sched-in', answers: A1, baseRev: 0 });
  check('schedule running now (switch off) → saved', r.j.ok === true, r);
  r = await call(mf, '/draft-save', { token: p1, testId: 'sched-out', answers: A1, baseRev: 0 });
  check('schedule not started yet (switch on) → 403 closed', r.status === 403 && r.j.closed, r);
  r = await call(mf, '/draft-save', { token: p1, testId: 'sched-broken', answers: A1, baseRev: 0 });
  check('broken schedule → 403 closed', r.status === 403 && r.j.closed, r);
  r = await call(mf, '/draft-save', { token: p1, testId: 'sched-off', answers: A1, baseRev: 0 });
  check('schedule switched off → manual switch decides (open) → saved', r.j.ok === true, r);
  let rows = await db.prepare('SELECT COUNT(*) AS n FROM assessment_draft WHERE draft_key IN (?1, ?2, ?3)').bind(CLOSED, 'sched-out', 'sched-broken').first();
  check('nothing written for closed tests', rows.n === 0, rows);
  r = await call(mf, '/draft-load', { token: p1, testId: CLOSED });
  check('load on a closed test still answers (no error for the pupil)', r.status === 200 && r.j.ok, r);

  // ── Submit ─────────────────────────────────────────────
  console.log('Submit');
  r = await call(mf, '/draft-done', { token: p1, testId: OPEN });
  check('draft-done → ok', r.j.ok === true && r.j.rev === 3, r);
  const row = await db.prepare('SELECT answers, submitted_at FROM assessment_draft WHERE username = ?1 AND draft_key = ?2').bind('pupil.one', OPEN).first();
  check('answers deleted on the server, submitted time kept', row.answers === null && row.submitted_at > 0, row);
  r = await call(mf, '/draft-load', { token: p1, testId: OPEN });
  check('load after submit → found:false, submitted:true', r.j.found === false && r.j.submitted === true, r);
  r = await call(mf, '/draft-save', { token: p1, testId: OPEN, answers: A1, baseRev: 3 });
  check('save after submit → 409 submitted (even with the right rev)', r.status === 409 && r.j.submitted === true, r);
  r = await call(mf, '/draft-done', { token: p1, testId: OPEN });
  check('draft-done twice → still ok', r.j.ok === true, r);
  r = await call(mf, '/draft-load', { token: p2, testId: OPEN });
  check("pupil 1's submit does not touch pupil 2", r.j.found === true, r);
  await kv.put(CLOSED, JSON.stringify({ open: false }));
  r = await call(mf, '/draft-done', { token: p2, testId: CLOSED });
  check('draft-done allowed after the test closes', r.j.ok === true, r);
  r = await call(mf, '/draft-save', { token: p1, testId: OPEN, attempt: 'v3', answers: A1, baseRev: 0 });
  check('fresh-start tag (attempt v3) → clean save allowed', r.j.ok === true && r.j.rev === 1, r);
  r = await call(mf, '/draft-load', { token: p1, testId: OPEN, attempt: 'v3' });
  check('load with the same tag → that copy', r.j.found === true && r.j.answers === A1, r);

  // ── 7 days ─────────────────────────────────────────────
  console.log('Older than 7 days');
  await db.prepare('INSERT INTO assessment_draft VALUES (?1, ?2, ?2, ?3, 5, ?4, NULL)').bind('pupil.old', OPEN, A1, Date.now() - 8 * 864e5).run();
  r = await call(mf, '/draft-load', { token: token('pupil.old'), testId: OPEN });
  check('8-day-old save → found:false', r.j.found === false && r.j.rev === 0, r);
  r = await call(mf, '/draft-save', { token: token('pupil.old'), testId: OPEN, answers: A2, baseRev: 0 });
  check('then a new save starts at rev 1', r.j.ok && r.j.rev === 1, r);

  // ── Two computers at once ──────────────────────────────
  console.log('Two computers at once');
  const p3 = token('pupil.three');
  await call(mf, '/draft-save', { token: p3, testId: OPEN, answers: A1, baseRev: 0 });
  const [x, y] = await Promise.all([
    call(mf, '/draft-save', { token: p3, testId: OPEN, answers: '{"from":"A"}', baseRev: 1 }),
    call(mf, '/draft-save', { token: p3, testId: OPEN, answers: '{"from":"B"}', baseRev: 1 }),
  ]);
  const oks = [x, y].filter(z => z.j.ok).length, conf = [x, y].filter(z => z.j.conflict).length;
  check('same base rev at once → exactly one saved, one conflict', oks === 1 && conf === 1, [x.j, y.j]);
  r = await call(mf, '/draft-load', { token: p3, testId: OPEN });
  check('the saved one is on the server at rev 2', r.j.rev === 2 && (r.j.answers === '{"from":"A"}' || r.j.answers === '{"from":"B"}'), r);

  // ── Existing routes unchanged ──────────────────────────
  console.log('Existing routes');
  const opt = await mf.dispatchFetch('https://edlo-lms.test/draft-save', { method: 'OPTIONS', headers: { Origin: ORIGIN } });
  check('OPTIONS preflight → 204', opt.status === 204);
  r = await call(mf, '/save-state', { token: p1, lesson: 'cs-l3', state: '{"visited":{}}', baseRev: 0 });
  check('lesson /save-state still works', r.j.ok === true && r.j.rev === 1, r);
  r = await call(mf, '/load-state', { token: p1, lesson: 'cs-l3' });
  check('lesson /load-state still works', r.j.found === true, r);
  r = await call(mf, '/no-such-route', {});
  check('unknown route → 404', r.status === 404, r);
  const g = await mf.dispatchFetch('https://edlo-lms.test/draft-load', { method: 'GET', headers: { Origin: ORIGIN } });
  check('GET /draft-load → 404 (POST only)', g.status === 404);

  await mf.dispose();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
