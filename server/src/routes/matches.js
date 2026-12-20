/*
 * routes/matches.js — משחקים וניחושים (השירות המרכזי של האפליקציה).
 *   GET /api/matches                  כל המשחקים, עם הניחוש שלי והתפלגות הניחושים    200
 *   PUT /api/matches/:id/prediction   שמירת ניחוש (חדש או עדכון)   201 / 200 / 400 / 404 / 409
 */

const express = require('express');
const { HttpError } = require('../errors.js');
const { requireGoals, requireId } = require('../input.js');
const { requireUser } = require('../auth.js');
const { transaction } = require('../db.js');
const { listMatches, findMatch, statusOf } = require('../matches.js');
const { STAGES, DOUBLE_LABEL } = require('../../../client/js/scoring.js');

function matchRoutes(db) {
  const router = express.Router();
  router.use(requireUser);

  router.get('/', (req, res) => {
    res.json({ matches: listMatches(db, req.user.id) });
  });

  /**
   * שמירת ניחוש. PUT מתאים כאן: לכל משתמש יש ניחוש אחד לכל משחק,
   * והבקשה קובעת אותו — יוצרת אותו בפעם הראשונה ומחליפה אותו בפעמים הבאות.
   * גוף הבקשה: { home: 2, away: 1, double: false }
   */
  router.put('/:id/prediction', (req, res) => {
    // 1. קלט: מזהה משחק, שני מספרי שערים ו-double (לא סומכים על הבדיקה בדפדפן)
    const matchId = requireId(req.params.id);
    const home = requireGoals(req.body, 'home');
    const away = requireGoals(req.body, 'away');
    const double = req.body.double === undefined ? false : req.body.double;
    if (typeof double !== 'boolean') throw new HttpError(400, 'invalid', 'השדה double צריך להיות true או false');

    // 2. המשחק קיים ועדיין פתוח לפי שעון השרת (לא לפי השעון במחשב של המשתמש)
    const match = findMatch(db, matchId, req.user.id);
    if (!match) throw new HttpError(404, 'not-found', 'המשחק לא נמצא');
    if (statusOf(match) !== 'open') throw new HttpError(409, 'locked', 'המשחק כבר התחיל — הניחושים ננעלו.');

    // 3. ★×2: פעם אחת במחזור. אם הוא על משחק אחר שעוד לא התחיל — מעבירים אותו לכאן.
    let movedFrom = null;
    if (double) {
      if (!STAGES[match.stage].doubleAllowed) {
        throw new HttpError(409, 'double-not-allowed', `${DOUBLE_LABEL} לא זמין בשלב הזה של הטורניר.`);
      }
      const other = db.prepare(`
        SELECT p.match_id FROM predictions p JOIN matches m ON m.id = p.match_id
        WHERE p.user_id = ? AND p.is_double = 1 AND m.round_id = ? AND m.id <> ?`)
        .get(req.user.id, match.round, match.id);
      if (other) {
        movedFrom = findMatch(db, other.match_id, req.user.id);
        if (statusOf(movedFrom) !== 'open') {
          throw new HttpError(409, 'double-used', `כבר השתמשת ב-${DOUBLE_LABEL} ב${match.roundLabel}, על ` +
            `${movedFrom.home.name}–${movedFrom.away.name} שכבר התחיל.`);
        }
      }
    }

    // 4. שמירה: הסרת ה-★×2 מהמשחק הקודם והוספה/עדכון של הניחוש — יחד, בטרנזקציה אחת
    const isNew = match.myPrediction === null;
    transaction(db, () => {
      if (movedFrom) {
        db.prepare('UPDATE predictions SET is_double = 0 WHERE user_id = ? AND match_id = ?')
          .run(req.user.id, movedFrom.id);
      }
      db.prepare(`
        INSERT INTO predictions (user_id, match_id, home_goals, away_goals, is_double, saved_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (user_id, match_id) DO UPDATE SET
          home_goals = excluded.home_goals,
          away_goals = excluded.away_goals,
          is_double  = excluded.is_double,
          saved_at   = excluded.saved_at`)
        .run(req.user.id, match.id, home, away, double ? 1 : 0, Date.now());
    });

    // 5. תשובה: 201 לניחוש ראשון, 200 לעדכון
    res.status(isNew ? 201 : 200).json({
      prediction: { home, away, double },
      movedFrom: movedFrom && { id: movedFrom.id, home: movedFrom.home, away: movedFrom.away },
    });
  });

  return router;
}

module.exports = matchRoutes;
