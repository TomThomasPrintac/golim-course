/*
 * routes/me.js — החשבון של המשתמש המחובר.
 *   GET    /api/me   מי מחובר                 200 / 401
 *   PUT    /api/me   שינוי שם התצוגה          200 / 400
 *   DELETE /api/me   מחיקת החשבון וכל הנתונים  204
 */

const express = require('express');
const { Validation, requireText, check } = require('../input.js');
const { requireUser, endSession } = require('../auth.js');

function meRoutes(db) {
  const router = express.Router();
  router.use(requireUser);

  router.get('/', (req, res) => {
    res.json({ user: req.user });
  });

  router.put('/', (req, res) => {
    const name = check(Validation.displayName(requireText(req.body, 'name', 'שם תצוגה')));
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, req.user.id);
    res.json({ user: { ...req.user, name } });
  });

  // ON DELETE CASCADE בטבלאות מוחק גם את הניחושים, החברות בליגות והחיבורים של המשתמש
  router.delete('/', (req, res) => {
    endSession(db, req, res);
    db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
    res.status(204).end();
  });

  return router;
}

module.exports = meRoutes;
