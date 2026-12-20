/*
 * reset.js — מוחק את בסיס הנתונים ויוצר אותו מחדש עם נתוני ההתחלה.
 * הפעלה: npm run reset-db (כשהשרת לא רץ).
 * שימושי כשעבר זמן מאז שבסיס הנתונים נוצר, וכל המשחקים כבר התחילו.
 */

const fs = require('node:fs');
const { openDatabase, DEFAULT_PATH } = require('../src/db.js');

const file = process.env.GOLIM_DB_PATH || DEFAULT_PATH;
for (const suffix of ['', '-wal', '-shm']) fs.rmSync(file + suffix, { force: true });

const db = openDatabase(file);
const counts = ['users', 'matches', 'predictions', 'leagues']
  .map((table) => `${table}: ${db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n}`);
db.close();
console.log(`בסיס הנתונים נוצר מחדש (${file})\n${counts.join(' · ')}`);
