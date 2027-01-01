// Tests for the /keep-answers route of edlo-lms (local D1 + KV via Miniflare 4). Made-up pupils only.
// Run from a folder that has miniflare: node backend/test-keep-answers.mjs
import { Miniflare } from 'miniflare';
import crypto from 'node:crypto';
import fs from 'node:fs';

const WORKER = new URL('./edlo-lms-worker.js', import.meta.url).pathname;
const SECRET = 'test-secret-xyz', ORIGIN = 'https://edlovirtualclassroom.com', TEST = 'sy2627-std5-test-open';
const KEY_ANSWER = 'ANSWER-KEY-MUST-NOT-LEAK-42';
// The very line that goes in the D1 Console
const TABLE = fs.readFileSync(WORKER, 'utf8').match(/CREATE TABLE IF NOT EXISTS submitted_answers .*?;/)[0];
const DRAFTS = 'CREATE TABLE IF NOT EXISTS assessment_draft (username TEXT NOT NULL, draft_key TEXT NOT NULL, test_id TEXT NOT NULL, answers TEXT, rev INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, submitted_at INTEGER, PRIMARY KEY (username, draft_key));';

function token(user, expires = Date.now() + 3600e3, secret = SECRET) {
  const payload = user + '|' + expires;
  return Buffer.from(payload).toString('base64url') + '.' + crypto.createHash('sha256').update(payload + '::' + secret).digest('hex');
}
function make(o = {}) {
  return new Miniflare({
    modules: true, scriptPath: WORKER,
    d1Databases: o.noDB ? {} : { DB: 'db-' + Math.random() },
    kvNamespaces: o.noKV ? [] : ['ANSWER_KEYS'],
    bindings: o.noSecret ? {} : { SESSION_SECRET: SECRET },
  });
}
let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
async function call(mf, path, body, o = {}) {
  const r = await mf.dispatchFetch('https://edlo-lms.test' + path, {
    method: o.method || 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8', Origin: ORIGIN },
    body: o.method === 'GET' ? undefined : (o.raw !== undefined ? o.raw : JSON.stringify(body)),
  });
  const text = await r.text();
  let j = null; try { j = JSON.parse(text); } catch {}
  return { status: r.status, j: j || {}, text, cors: r.headers.get('Access-Control-Allow-Origin') };
}
const ana = token('ana.demo'), ben = token('ben.demo');
const TYPED = '  He forgoted the Zero,  becuase 1 is a TEN ';
const paper = (o = {}) => ({ token: ana, testId: TEST, attempt_id: 'ana.demo-1', activity_name: 'Demo test', score: 3, max_score: 5,
  answers: [{ id: 'q1', question: 'Why?', answer: TYPED.trim(), typed: TYPED, spellcheck: true, earned: 1, points: 1 }, { id: 'q2', question: 'Parts', answer: '(a): 1', typed: ['1 ', ''], earned: 0, points: 2 }], ...o });

for (const [label, o] of [['no KV binding', { noKV: true }], ['no D1 binding', { noDB: true }], ['no SESSION_SECRET', { noSecret: true }]]) {
  const mf = make(o), r = await call(mf, '/keep-answers', paper());
  check(label + ' → 503 with CORS', r.status === 503 && r.cors === ORIGIN, r);
  await mf.dispose();
}
const mf = make();
const kv = await mf.getKVNamespace('ANSWER_KEYS'), db = await mf.getD1Database('DB');
await kv.put(TEST, JSON.stringify({ open: false, items: { q1: { answer: KEY_ANSWER } } }));
let r = await call(mf, '/keep-answers', paper());
check('table not made yet → 503 with CORS, nothing about the database in the reply', r.status === 503 && r.cors === ORIGIN && !/table|sql/i.test(r.text), r);
await db.exec(TABLE); await db.exec(DRAFTS);
const all = async () => (await db.prepare('SELECT * FROM submitted_answers ORDER BY received_at, attempt_id').all()).results;

console.log('Signing in');
for (const [n, t] of [['missing', undefined], ['forged', token('ana.demo', Date.now() + 1e6, 'guess')], ['expired', token('ana.demo', Date.now() - 1)], ['rubbish', 'a.b.c']]) {
  r = await call(mf, '/keep-answers', paper({ token: t })); check(n + ' token → 401', r.status === 401 && r.j.auth === true, r);
}
check('nothing was written', (await all()).length === 0);

console.log('Keeping a paper');
r = await call(mf, '/keep-answers', paper({ username: 'ben.demo', student_name: 'Made-up Name', answers: paper().answers.map(a => ({ ...a, full_name: 'Made-up Name' })) }));
let rows = await all(), a = JSON.parse(rows[0].answers);
check('a closed test still takes a late paper → ok', r.status === 200 && r.j.ok && rows.length === 1, r);
check('pupil comes from the sign-in, not from the request', rows[0].username === 'ana.demo');
check('typing kept letter for letter', a[0].typed === TYPED && a[1].typed[0] === '1 ', a);
check('marks kept beside it', rows[0].score === 3 && rows[0].max_score === 5 && a[0].earned === 1 && a[1].points === 2);
check('no full name anywhere', !JSON.stringify(rows).includes('Made-up Name'));
check('the reply holds no answers', !r.text.includes('forgoted') && !r.text.includes(KEY_ANSWER), r.text);

console.log('Retries and double submits');
r = await call(mf, '/keep-answers', paper());
check('same paper again → ok, duplicate, one row', r.j.ok && r.j.duplicate && (await all()).length === 1, r);
await call(mf, '/keep-answers', paper({ score: 5, answers: [{ id: 'q1', answer: 'changed later' }] }));
check('same id with other answers → the first copy stands', (await all())[0].answers === rows[0].answers && (await all())[0].score === 3);
const many = await Promise.all(Array.from({ length: 12 }, () => call(mf, '/keep-answers', paper({ attempt_id: 'ana.demo-2' }))));
check('12 at the same moment → all ok, one row', many.every(x => x.j.ok) && (await all()).filter(x => x.attempt_id === 'ana.demo-2').length === 1);
r = await call(mf, '/keep-answers', paper({ token: ben }));
check('another pupil using the same id does not touch the first', r.j.ok && !r.j.duplicate && (await all()).filter(x => x.attempt_id === 'ana.demo-1').length === 2 && (await all()).find(x => x.username === 'ana.demo' && x.attempt_id === 'ana.demo-1').answers === rows[0].answers);
for (let i = 3; i < 14; i++) r = await call(mf, '/keep-answers', paper({ attempt_id: 'ana.demo-' + i }));
check('at most 10 papers per pupil and test → 409 after that', r.status === 409 && r.j.full && (await all()).filter(x => x.username === 'ana.demo').length === 10, r);
r = await call(mf, '/keep-answers', paper()); check('… and a retry of a kept paper is still fine', r.j.ok && r.j.duplicate, r);

console.log('Nobody can read them back');
const WORDS = /forgoted|becuase/;
for (const [who, t] of [['the pupil', ana], ['another pupil', ben], ['nobody signed in', undefined]]) {
  const tries = await Promise.all([
    ...['/keep-answers', '/kept-answers', '/submitted-answers', '/draft-load', '/load-state', '/draft-done', '/answers'].map(p => call(mf, p, { token: t, testId: TEST, lesson: TEST, attempt_id: 'ana.demo-1', username: 'ana.demo' })),
    call(mf, '/keep-answers?username=ana.demo&attempt_id=ana.demo-1&testId=' + TEST, null, { method: 'GET' }),
    call(mf, '/keep-answers', null, { method: 'PUT', raw: '{}' }),
  ]);
  check(who + ' → no route gives answers out', tries.every(x => !WORDS.test(x.text)), tries.map(x => x.status));
}
r = await call(mf, '/draft-load', { token: ana, testId: "x' OR 1=1 --" }); check('SQL in the test id → 400', r.status === 400);
r = await call(mf, '/keep-answers', paper({ attempt_id: "x'); DROP TABLE submitted_answers; --" , token: ben})); check('SQL in the paper id is only text', r.j.ok && (await all()).length > 1, r);

console.log('Bad requests');
for (const [n, b, s] of [['unknown test', { testId: 'sy2627-no-such-test' }, 400], ['bad test id', { testId: '../x' }, 400], ['no attempt id', { attempt_id: '' }, 400], ['attempt id too long', { attempt_id: 'x'.repeat(121) }, 400],
  ['no answers', { answers: [] }, 400], ['answers not a list', { answers: 'x' }, 400], ['151 answers', { answers: Array(151).fill({ id: 'q' }) }, 400], ['too large', { answers: [{ id: 'q', typed: 'x'.repeat(130000) }] }, 413]]) {
  r = await call(mf, '/keep-answers', paper({ attempt_id: 'bad', token: ben, ...b })); check(n + ' → ' + s, r.status === s, r);
}
r = await call(mf, '/keep-answers', null, { raw: 'not json' }); check('not JSON → 400', r.status === 400);
r = await call(mf, '/keep-answers', null, { raw: 'null' }); check('null → 401', r.status === 401, r);
r = await call(mf, '/keep-answers', paper({ token: ben, attempt_id: 'odd', answers: [null, 5, { id: 'q', earned: 'x', typed: { a: 1 } }] })); check('odd rows are tidied, not a crash', r.j.ok, r);

console.log('Taking a pupil out (the lines in KEEP-ANSWERS-SETUP.md)');
await db.prepare("DELETE FROM submitted_answers WHERE username = 'ana.demo'").run();
check('one pupil removed, the others stay', (await all()).length > 0 && (await all()).every(x => x.username === 'ben.demo'));
await mf.dispose();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
