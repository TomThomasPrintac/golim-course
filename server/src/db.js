/*
 * db.js — החיבור לבסיס הנתונים (SQLite).
 * SQLite שומר את כל בסיס הנתונים בקובץ אחד (server/data/golim.db), ולכן הנתונים
 * נשארים גם אחרי הפעלה מחדש של השרת. אין צורך בשרת בסיס נתונים נפרד או בסיסמה.
 * בהפעלה הראשונה הקובץ לא קיים: יוצרים את הטבלאות (schema.sql) וממלאים נתוני התחלה (seed.js).
 */

const fs = require('node:fs');
const path = require('node:path');
const { seed } = require('../db/seed.js');

let DatabaseSync;
try {
  ({ DatabaseSync } = require('node:sqlite'));
} catch {
  console.error('השרת צריך Node.js בגרסה 22.13 ומעלה (המודול node:sqlite). הגרסה כאן:', process.version);
  process.exit(1);
}

const DEFAULT_PATH = path.join(__dirname, '..', 'data', 'golim.db');
const SCHEMA_PATH = path.join(__dirname, '..', 'db', 'schema.sql');

/**
 * פותח את בסיס הנתונים, ויוצר אותו אם הוא עוד לא קיים.
 * @param {string} file — נתיב לקובץ, או ':memory:' לבסיס נתונים זמני (בבדיקות)
 */
function openDatabase(file = process.env.GOLIM_DB_PATH || DEFAULT_PATH) {
  const isNew = file === ':memory:' || !fs.existsSync(file);
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });

  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON'); // בלי זה SQLite לא אוכף REFERENCES ו-ON DELETE CASCADE

  if (isNew) {
    db.exec(fs.readFileSync(SCHEMA_PATH, 'utf8'));
    seed(db);
  }
  return db;
}

/** מריץ כמה שאילתות כיחידה אחת: אם אחת נכשלת, אף אחת לא נשמרת. */
function transaction(db, work) {
  db.exec('BEGIN');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

module.exports = { openDatabase, transaction, DEFAULT_PATH };
