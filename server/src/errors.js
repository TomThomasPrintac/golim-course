/*
 * errors.js — טיפול אחיד בשגיאות.
 * כל שגיאה צפויה נזרקת כ-HttpError עם קוד סטטוס, מזהה קבוע (code) והודעה בעברית למשתמש.
 * שגיאה לא צפויה (באג, תקלה בבסיס הנתונים) נרשמת בלוג של השרת, והמשתמש מקבל הודעה כללית
 * עם סטטוס 500, בלי פרטים פנימיים על השרת או על בסיס הנתונים.
 */

class HttpError extends Error {
  /**
   * @param {number} status — קוד סטטוס HTTP, למשל 400 או 404
   * @param {string} code — מזהה קבוע שהלקוח יכול לבדוק, למשל 'locked'
   * @param {string} message — הודעה בעברית שמוצגת למשתמש
   */
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** כתובת /api שלא קיימת. */
function apiNotFound(req, res, next) {
  next(new HttpError(404, 'not-found', 'הכתובת המבוקשת לא קיימת בשרת'));
}

/** Middleware אחרון בשרשרת: הופך כל שגיאה לתשובת JSON. */
// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
  // גוף בקשה שאינו JSON תקין, או גדול מדי — שגיאה של הלקוח
  if (error.type === 'entity.parse.failed') {
    error = new HttpError(400, 'bad-json', 'הבקשה לא נשלחה בפורמט JSON תקין');
  } else if (error.type === 'entity.too.large') {
    error = new HttpError(413, 'too-large', 'הבקשה גדולה מדי');
  }

  if (error instanceof HttpError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } });
    return;
  }

  console.error(error); // לוג פנימי בלבד
  res.status(500).json({ error: { code: 'server', message: 'משהו השתבש בשרת. נסה שוב בעוד רגע.' } });
}

module.exports = { HttpError, apiNotFound, errorHandler };
