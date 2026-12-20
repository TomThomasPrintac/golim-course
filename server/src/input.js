/*
 * input.js — בדיקת קלט בצד השרת.
 * לא סומכים על הבדיקות שבדפדפן: אפשר לשלוח לשרת בקשה ישירות (למשל עם curl או Postman),
 * בלי לעבור דרך הטפסים. לכן כל route בודק כאן שוב כל שדה שהוא מקבל.
 * הבדיקות עצמן (אימייל, שם, סיסמה...) הן אותן פונקציות שהדפדפן מריץ — client/js/validation.js.
 */

const { Validation, MAX_GOALS } = require('../../client/js/validation.js');
const { HttpError } = require('./errors.js');

/** בודק ששדה קיים ושהוא טקסט. בלי זה, קלט כמו { "email": 5 } היה מפיל את הבדיקות. */
function requireText(body, field, label) {
  const value = body ? body[field] : undefined;
  if (typeof value !== 'string') throw new HttpError(400, 'invalid', `חסר השדה "${label}"`);
  return value;
}

/** מריץ בדיקה מ-validation.js. אם היא נכשלה — שגיאה 400 עם אותה הודעה שהדפדפן מציג. */
function check(result) {
  if (!result.valid) throw new HttpError(400, 'invalid', result.error);
  return result.value;
}

const GOAL_FIELDS = { home: 'קבוצת הבית', away: 'קבוצת החוץ' };

/** מספר שערים: מספר שלם בין 0 ל-15. מחרוזת כמו "2" או מספר כמו 1.5 נדחים. */
function requireGoals(body, field) {
  const value = body ? body[field] : undefined;
  if (value === undefined || value === null) {
    throw new HttpError(400, 'invalid', `חסר מספר השערים של ${GOAL_FIELDS[field]}`);
  }
  if (!Number.isInteger(value) || value < 0 || value > MAX_GOALS) {
    throw new HttpError(400, 'invalid', `תוצאה לא תקינה: מספר שלם בין 0 ל-${MAX_GOALS} לכל קבוצה`);
  }
  return value;
}

/** מזהה מתוך הכתובת (למשל ‎/api/matches/12). מזהה שאינו מספר — 400. */
function requireId(param) {
  if (!/^\d{1,9}$/.test(param)) throw new HttpError(400, 'invalid', 'מזהה לא תקין');
  return Number(param);
}

module.exports = { Validation, requireText, check, requireGoals, requireId };
