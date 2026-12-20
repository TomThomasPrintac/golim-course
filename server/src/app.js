/*
 * app.js — בניית אפליקציית Express.
 * השרת עושה שני דברים:
 *   1. מגיש את קובצי צד הלקוח (HTML, CSS, JS) מהתיקייה client.
 *   2. מטפל בבקשות ה-API תחת ‎/api, ועונה ב-JSON.
 * בסיס הנתונים מועבר מבחוץ (createApp(db)), כך שבבדיקות אפשר להריץ את השרת על בסיס נתונים זמני.
 */

const path = require('node:path');
const express = require('express');
const cookieParser = require('cookie-parser');
const { apiNotFound, errorHandler } = require('./errors.js');

const CLIENT_DIR = path.join(__dirname, '..', '..', 'client');

function createApp(db) {
  const app = express();
  app.locals.db = db;

  app.use(express.json({ limit: '10kb' })); // גוף הבקשה כ-JSON → req.body
  app.use(cookieParser());                   // עוגיות → req.cookies

  app.use('/api/auth', require('./routes/auth.js')(db));
  app.use('/api/me', require('./routes/me.js')(db));
  app.use('/api/matches', require('./routes/matches.js')(db));
  app.use('/api/leagues', require('./routes/leagues.js')(db));
  app.use('/api/demo', require('./routes/demo.js')(db));
  app.use('/api', apiNotFound);

  app.use(express.static(CLIENT_DIR));
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
