/*
 * server.js — נקודת הכניסה: פותח את בסיס הנתונים ומפעיל את השרת.
 * הפעלה: npm start, ואז פותחים בדפדפן את http://localhost:3000
 * פורט אחר: PORT=4000 npm start
 */

const { openDatabase } = require('./db.js');
const { createApp } = require('./app.js');

const PORT = Number(process.env.PORT) || 3000;

const db = openDatabase();
const app = createApp(db);

app.listen(PORT, () => {
  console.log(`גולים רץ בכתובת http://localhost:${PORT}`);
});
