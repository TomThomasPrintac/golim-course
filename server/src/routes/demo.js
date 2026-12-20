/*
 * routes/demo.js — כלי הבדיקה בעמוד הפרופיל.
 * באפליקציה האמיתית תוצאות מגיעות משירות נתוני ספורט. בגרסת הקורס אפשר להזין אותן כאן,
 * כדי לראות את כל התהליך: ניחוש ← תוצאת סיום ← חישוב נקודות בשרת ← עדכון הטבלה.
 *   POST /api/demo/kickoff-soon          המשחק הפתוח הבא ייפתח בעוד דקה          200 / 404
 *   POST /api/demo/matches/:id/result    הזנת תוצאת סיום וחישוב הנקודות     200 / 400 / 404 / 409
 */

const express = require('express');
const { HttpError } = require('../errors.js');
const { requireGoals, requireId } = require('../input.js');
const { requireUser } = require('../auth.js');
const { transaction } = require('../db.js');
const { listMatches, findMatch, statusOf, scoreMatch } = require('../matches.js');

function demoRoutes(db) {
  const router = express.Router();
  router.use(requireUser);

  router.post('/kickoff-soon', (req, res) => {
    const next = listMatches(db, req.user.id).find((match) => statusOf(match) === 'open');
    if (!next) throw new HttpError(404, 'not-found', 'אין משחקים פתוחים');

    const kickoff = Date.now() + 60 * 1000;
    db.prepare('UPDATE matches SET kickoff_at = ? WHERE id = ?').run(kickoff, next.id);
    res.json({ match: { ...next, kickoff } });
  });

  router.post('/matches/:id/result', (req, res) => {
    const matchId = requireId(req.params.id);
    const result = { home: requireGoals(req.body, 'home'), away: requireGoals(req.body, 'away') };

    const match = findMatch(db, matchId, req.user.id);
    if (!match) throw new HttpError(404, 'not-found', 'המשחק לא נמצא');
    if (statusOf(match) === 'open') {
      throw new HttpError(409, 'not-started', 'אי אפשר להזין תוצאה למשחק שעוד לא התחיל');
    }

    // התוצאה והנקודות נשמרות יחד: אין מצב של תוצאה בלי נקודות
    const scored = transaction(db, () => {
      db.prepare('UPDATE matches SET home_score = ?, away_score = ?, live_home = NULL, live_away = NULL WHERE id = ?')
        .run(result.home, result.away, match.id);
      return scoreMatch(db, match, result);
    });
    res.json({ match: findMatch(db, match.id, req.user.id), scoredPredictions: scored });
  });

  return router;
}

module.exports = demoRoutes;
