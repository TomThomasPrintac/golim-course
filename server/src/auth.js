/*
 * auth.js — חיבורים (sessions).
 * אחרי כניסה מוצלחת השרת יוצר מחרוזת אקראית ארוכה (token), שומר אותה בטבלת sessions
 * ושולח אותה לדפדפן בעוגייה (cookie). בכל בקשה הדפדפן שולח את העוגייה, והשרת מוצא לפיה
 * את המשתמש. העוגייה מסומנת httpOnly, כך ש-JavaScript בדף לא יכול לקרוא אותה.
 */

const crypto = require('node:crypto');
const { HttpError } = require('./errors.js');

const COOKIE_NAME = 'golim_session';
const SESSION_DAYS = 30;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;

/** יוצר חיבור חדש למשתמש ושולח את העוגייה. */
function startSession(db, res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
    .run(token, userId, Date.now() + SESSION_MS);
  res.cookie(COOKIE_NAME, token, { httpOnly: true, sameSite: 'lax', maxAge: SESSION_MS });
}

/** מוחק את החיבור הנוכחי (התנתקות). */
function endSession(db, req, res) {
  const token = req.cookies[COOKIE_NAME];
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  res.clearCookie(COOKIE_NAME);
}

/** המשתמש שהעוגייה שייכת לו, או null אם אין חיבור תקף. */
function sessionUser(db, req) {
  const token = req.cookies[COOKIE_NAME];
  if (!token) return null;
  const user = db.prepare(`
    SELECT u.id, u.email, u.name
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token = ? AND s.expires_at > ?`).get(token, Date.now());
  return user ? { ...user } : null;
}

/**
 * Middleware לכל route שדורש משתמש מחובר: מוצא את המשתמש לפי העוגייה ושם אותו ב-req.user.
 * בלי חיבור תקף — 401, והדפדפן מעביר לעמוד הכניסה.
 */
function requireUser(req, res, next) {
  const user = sessionUser(req.app.locals.db, req);
  if (!user) {
    next(new HttpError(401, 'unauthorized', 'צריך להתחבר מחדש'));
    return;
  }
  req.user = user;
  next();
}

module.exports = { startSession, endSession, sessionUser, requireUser };
