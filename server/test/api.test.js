/*
 * api.test.js — בדיקות של צד השרת. הפעלה: npm test
 * כל קובץ בדיקות מריץ את השרת על בסיס נתונים זמני בזיכרון (':memory:'),
 * ושולח אליו בקשות HTTP אמיתיות עם fetch — בדיוק כמו שהדפדפן שולח.
 * בסיס הנתונים האמיתי (server/data/golim.db) לא נפגע.
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../src/db.js');
const { createApp } = require('../src/app.js');

let server;
let baseUrl;
let db;

before(async () => {
  db = openDatabase(':memory:');
  server = createApp(db).listen(0); // פורט פנוי כלשהו
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://localhost:${server.address().port}`;
});

after(() => server.close());

/** שולח בקשה ומחזיר { status, body, cookie }. */
async function call(method, path, { body, cookie, raw } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  const response = await fetch(baseUrl + path, {
    method,
    headers,
    body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  const setCookie = response.headers.get('set-cookie');
  return {
    status: response.status,
    body: text ? JSON.parse(text) : null,
    cookie: setCookie ? setCookie.split(';')[0] : null,
  };
}

/** נרשם עם משתמש חדש ומחזיר את העוגייה שלו. */
async function registerUser(email) {
  const res = await call('POST', '/api/auth/register', {
    body: { name: 'בודק', email, password: 'Testing123', acceptTerms: true },
  });
  assert.equal(res.status, 201);
  return res.cookie;
}

/** משחק פתוח לניחוש (שעוד לא התחיל) ומשחק שכבר התחיל. */
function pickMatches() {
  const now = Date.now();
  const open = db.prepare('SELECT id, round_id FROM matches WHERE kickoff_at > ? ORDER BY kickoff_at').all(now);
  const started = db.prepare('SELECT id FROM matches WHERE kickoff_at <= ? AND home_score IS NULL').get(now);
  return { open, started };
}

// ---------- בדיקה 1: בקשה תקינה ----------

test('1. ניחוש תקין נשמר בבסיס הנתונים (201), ועדכון שלו מחזיר 200', async () => {
  const cookie = await registerUser('valid@test.dev');
  const { open } = pickMatches();

  const first = await call('PUT', `/api/matches/${open[0].id}/prediction`, { cookie, body: { home: 2, away: 1 } });
  assert.equal(first.status, 201);
  assert.deepEqual(first.body.prediction, { home: 2, away: 1, double: false });

  const second = await call('PUT', `/api/matches/${open[0].id}/prediction`, { cookie, body: { home: 3, away: 1 } });
  assert.equal(second.status, 200);

  const list = await call('GET', '/api/matches', { cookie });
  const saved = list.body.matches.find((match) => match.id === open[0].id).myPrediction;
  assert.equal(saved.home, 3);
  assert.equal(saved.away, 1);
});

// ---------- בדיקה 2: נתונים חסרים או שגויים ----------

test('2. נתונים שגויים או חסרים נדחים (400), גם כשהם עוקפים את הבדיקה בדפדפן', async () => {
  const cookie = await registerUser('invalid@test.dev');
  const { open } = pickMatches();
  const url = `/api/matches/${open[0].id}/prediction`;

  // בדפדפן שדה השערים מקבל רק ספרות, אבל בקשה ישירה לשרת יכולה לשלוח כל דבר
  for (const body of [{ home: -1, away: 0 }, { home: 16, away: 0 }, { home: '2', away: 1 }, { home: 1.5, away: 0 }, { away: 1 }]) {
    const res = await call('PUT', url, { cookie, body });
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(res.body.error.code, 'invalid');
  }

  // הרשמה עם אימייל לא תקין וסיסמה חלשה
  const badEmail = await call('POST', '/api/auth/register', {
    body: { name: 'בודק', email: 'not-an-email', password: 'Testing123', acceptTerms: true },
  });
  assert.equal(badEmail.status, 400);
  const weak = await call('POST', '/api/auth/register', {
    body: { name: 'בודק', email: 'weak@test.dev', password: 'abc', acceptTerms: true },
  });
  assert.equal(weak.status, 400);

  // גוף שאינו JSON
  const broken = await call('PUT', url, { cookie, raw: '{ home: 2', body: undefined });
  assert.equal(broken.status, 400);

  // שום דבר מזה לא נשמר
  const count = db.prepare("SELECT COUNT(*) AS n FROM predictions p JOIN users u ON u.id = p.user_id WHERE u.email = 'invalid@test.dev'").get().n;
  assert.equal(count, 0);
});

// ---------- בדיקה 3: נתונים שלא קיימים ----------

test('3. משחק, ליגה או קוד הזמנה שלא קיימים מחזירים 404', async () => {
  const cookie = await registerUser('missing@test.dev');

  const match = await call('PUT', '/api/matches/999/prediction', { cookie, body: { home: 1, away: 0 } });
  assert.equal(match.status, 404);
  assert.equal(match.body.error.message, 'המשחק לא נמצא');

  const league = await call('GET', '/api/leagues/999/leaderboard', { cookie });
  assert.equal(league.status, 404);

  const code = await call('POST', '/api/leagues/join', { cookie, body: { code: 'ZZZZZZ' } });
  assert.equal(code.status, 404);
  assert.equal(code.body.error.code, 'invalid-code');
});

// ---------- בדיקה 4: מקרי קצה ----------

test('4. ניחוש למשחק שכבר התחיל נדחה (409) לפי שעון השרת', async () => {
  const cookie = await registerUser('locked@test.dev');
  const { started } = pickMatches();
  const res = await call('PUT', `/api/matches/${started.id}/prediction`, { cookie, body: { home: 1, away: 1 } });
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'locked');
});

test('4ב. ★×2 עובר בין משחקים פתוחים באותו מחזור, ונשאר רק על אחד', async () => {
  const cookie = await registerUser('double@test.dev');
  const { open } = pickMatches();
  const [first, second] = open.filter((match) => match.round_id === open[0].round_id);

  await call('PUT', `/api/matches/${first.id}/prediction`, { cookie, body: { home: 1, away: 0, double: true } });
  const moved = await call('PUT', `/api/matches/${second.id}/prediction`, { cookie, body: { home: 2, away: 2, double: true } });
  assert.equal(moved.status, 201);
  assert.equal(moved.body.movedFrom.id, first.id);

  const doubles = db.prepare(`SELECT match_id FROM predictions p JOIN users u ON u.id = p.user_id
    WHERE u.email = 'double@test.dev' AND is_double = 1`).all();
  assert.deepEqual(doubles.map((row) => row.match_id), [second.id]);
});

test('4ג. ניסיון הזרקת SQL נשמר כטקסט רגיל ולא מריץ פקודות', async () => {
  const cookie = await registerUser('inject@test.dev');
  const name = "ליגה'); DROP TABLE users;--";
  const res = await call('POST', '/api/leagues', { cookie, body: { name } });
  assert.equal(res.status, 201);
  assert.equal(res.body.league.name, name);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM users').get().n > 0); // הטבלה עדיין קיימת
});

// ---------- כניסה, חיבור ותוצאות ----------

test('בלי חיבור — 401; סיסמה שגויה — 401; חמישה ניסיונות שגויים — חסימה (429)', async () => {
  assert.equal((await call('GET', '/api/matches')).status, 401);

  await registerUser('lock@test.dev');
  for (let i = 0; i < 5; i += 1) {
    const res = await call('POST', '/api/auth/login', { body: { email: 'lock@test.dev', password: 'Wrong1234' } });
    assert.equal(res.status, 401);
  }
  const blocked = await call('POST', '/api/auth/login', { body: { email: 'lock@test.dev', password: 'Testing123' } });
  assert.equal(blocked.status, 429);

  const unknown = await call('POST', '/api/auth/login', { body: { email: 'nobody@test.dev', password: 'Testing123' } });
  assert.equal(unknown.status, 401);
  assert.equal(unknown.body.error.message, 'האימייל או הסיסמה שגויים');
});

test('הרשמה עם אימייל קיים — 409; בלי אישור תנאי השימוש — 400', async () => {
  const taken = await call('POST', '/api/auth/register', {
    body: { name: 'בודק', email: 'demo@golim.app', password: 'Testing123', acceptTerms: true },
  });
  assert.equal(taken.status, 409);
  const noTerms = await call('POST', '/api/auth/register', {
    body: { name: 'בודק', email: 'terms@test.dev', password: 'Testing123' },
  });
  assert.equal(noTerms.status, 400);
  assert.equal(noTerms.body.error.code, 'terms-required');
});

test('הסיסמה נשמרת כ-hash של bcrypt, וחשבון הדמו נכנס עם הסיסמה שלו', async () => {
  await registerUser('hash@test.dev');
  const { password_hash: hash } = db.prepare("SELECT password_hash FROM users WHERE email = 'hash@test.dev'").get();
  assert.match(hash, /^\$2[aby]\$10\$/);
  assert.ok(!hash.includes('Testing123'));

  const demo = await call('POST', '/api/auth/login', { body: { email: 'demo@golim.app', password: 'Golim2026' } });
  assert.equal(demo.status, 200);
  assert.equal(demo.body.user.name, 'אורח דמו');
});

test('הזנת תוצאת סיום מחשבת נקודות בשרת ומעדכנת את הטבלה', async () => {
  const cookie = await registerUser('result@test.dev');
  const { open } = pickMatches();
  const match = open[0];
  await call('PUT', `/api/matches/${match.id}/prediction`, { cookie, body: { home: 2, away: 0 } });

  // לפני שריקת הפתיחה — אי אפשר להזין תוצאה
  const early = await call('POST', `/api/demo/matches/${match.id}/result`, { cookie, body: { home: 2, away: 0 } });
  assert.equal(early.status, 409);

  db.prepare('UPDATE matches SET kickoff_at = ? WHERE id = ?').run(Date.now() - 1000, match.id);
  const res = await call('POST', `/api/demo/matches/${match.id}/result`, { cookie, body: { home: 2, away: 0 } });
  assert.equal(res.status, 200);
  assert.ok(res.body.scoredPredictions > 0);

  const board = await call('GET', '/api/leagues/official/leaderboard', { cookie });
  const me = board.body.rows.find((row) => row.isMe);
  assert.equal(me.points, 5); // מדויק בשלב הבתים
  assert.equal(me.exact, 1);
});

test('מחיקת חשבון מוחקת גם את הניחושים (ON DELETE CASCADE)', async () => {
  const cookie = await registerUser('delete@test.dev');
  const { open } = pickMatches();
  await call('PUT', `/api/matches/${open[0].id}/prediction`, { cookie, body: { home: 1, away: 1 } });
  const userId = db.prepare("SELECT id FROM users WHERE email = 'delete@test.dev'").get().id;

  assert.equal((await call('DELETE', '/api/me', { cookie })).status, 204);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM predictions WHERE user_id = ?').get(userId).n, 0);
  assert.equal((await call('GET', '/api/me', { cookie })).status, 401);
});

test('שגיאה לא צפויה מחזירה 500 בלי פרטים פנימיים', async () => {
  const cookie = await registerUser('crash@test.dev');
  const original = db.prepare;
  db.prepare = () => { throw new Error('SQLITE_IOERR: disk I/O error at /secret/path'); };
  const originalLog = console.error;
  console.error = () => {}; // השגיאה נרשמת בלוג של השרת; כאן לא צריך להדפיס אותה
  try {
    const res = await call('GET', '/api/matches', { cookie });
    assert.equal(res.status, 500);
    assert.ok(!JSON.stringify(res.body).includes('SQLITE'));
    assert.ok(!JSON.stringify(res.body).includes('secret'));
  } finally {
    db.prepare = original;
    console.error = originalLog;
  }
});
