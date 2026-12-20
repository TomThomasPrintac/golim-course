/*
 * routes/auth.js — הרשמה, כניסה והתנתקות.
 *   POST /api/auth/register  חשבון חדש          201 / 400 / 409
 *   POST /api/auth/login     כניסה               200 / 400 / 401 / 429
 *   POST /api/auth/logout    התנתקות             204
 *   GET  /api/auth/session   מי מחובר עכשיו      200 (user או null)
 */

const express = require('express');
const bcrypt = require('bcryptjs');
const { HttpError } = require('../errors.js');
const { Validation, requireText, check } = require('../input.js');
const { startSession, endSession, sessionUser } = require('../auth.js');

const BCRYPT_ROUNDS = 10;
const MAX_LOGIN_ATTEMPTS = 5;     // ניסיונות שגויים לפני חסימה
const LOCKOUT_MS = 60 * 1000;     // אורך החסימה
// hash של סיסמה שלא קיימת. משווים אליו כשהאימייל לא רשום, כדי שהתשובה תיקח אותו זמן
// כמו סיסמה שגויה, ומי שמנחש לא יוכל לגלות לפי הזמן אילו כתובות רשומות.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

function authRoutes(db) {
  const router = express.Router();

  router.post('/register', async (req, res) => {
    const name = check(Validation.displayName(requireText(req.body, 'name', 'שם תצוגה')));
    const email = check(Validation.email(requireText(req.body, 'email', 'אימייל')));
    const password = check(Validation.password(requireText(req.body, 'password', 'סיסמה')));
    if (req.body.acceptTerms !== true) {
      throw new HttpError(400, 'terms-required', 'כדי להירשם צריך לאשר את תנאי השימוש ומדיניות הפרטיות');
    }

    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      throw new HttpError(409, 'email-taken', 'כבר יש חשבון עם האימייל הזה. אפשר להיכנס בלשונית "כניסה".');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const now = Date.now();
    const { lastInsertRowid } = db.prepare(`
      INSERT INTO users (email, name, password_hash, terms_accepted_at, created_at)
      VALUES (?, ?, ?, ?, ?)`).run(email, name, passwordHash, now, now);

    const userId = Number(lastInsertRowid);
    startSession(db, res, userId);
    res.status(201).json({ user: { id: userId, email, name } });
  });

  router.post('/login', async (req, res) => {
    const email = requireText(req.body, 'email', 'אימייל').trim().toLowerCase();
    const password = requireText(req.body, 'password', 'סיסמה');
    const user = db.prepare(
      'SELECT id, email, name, password_hash, failed_logins, locked_until FROM users WHERE email = ?').get(email);

    if (user && user.locked_until > Date.now()) {
      const seconds = Math.ceil((user.locked_until - Date.now()) / 1000);
      throw new HttpError(429, 'locked-out', `יותר מדי ניסיונות שגויים. אפשר לנסות שוב בעוד ${seconds} שניות.`);
    }

    const correct = await bcrypt.compare(password, (user && user.password_hash) || DUMMY_HASH);
    if (!user || !user.password_hash || !correct) {
      if (user) {
        // ניסיון שגוי נוסף. בחמישי ברצף — חסימה לדקה, ומתחילים לספור מחדש.
        const failed = user.failed_logins + 1;
        const locked = failed >= MAX_LOGIN_ATTEMPTS;
        db.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?')
          .run(locked ? 0 : failed, locked ? Date.now() + LOCKOUT_MS : null, user.id);
      }
      // אותה הודעה לאימייל שלא קיים ולסיסמה שגויה
      throw new HttpError(401, 'bad-credentials', 'האימייל או הסיסמה שגויים');
    }

    db.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?').run(user.id);
    startSession(db, res, user.id);
    res.json({ user: { id: user.id, email: user.email, name: user.name } });
  });

  router.post('/logout', (req, res) => {
    endSession(db, req, res);
    res.status(204).end();
  });

  // עמוד הכניסה שואל אם כבר יש חיבור. "אין חיבור" הוא מצב רגיל כאן, ולכן 200 עם null ולא 401.
  router.get('/session', (req, res) => {
    res.json({ user: sessionUser(db, req) });
  });

  return router;
}

module.exports = authRoutes;
