/*
 * routes/leagues.js — ליגות פרטיות וטבלאות דירוג.
 *   GET  /api/leagues                     הליגות שלי                       200
 *   POST /api/leagues                     פתיחת ליגה חדשה                   201 / 400
 *   POST /api/leagues/join                הצטרפות לפי קוד הזמנה              200 / 400 / 404 / 409
 *   GET  /api/leagues/:id/leaderboard     טבלת דירוג (:id או official)       200 / 400 / 403 / 404
 */

const crypto = require('node:crypto');
const express = require('express');
const { HttpError } = require('../errors.js');
const { Validation, requireText, check, requireId } = require('../input.js');
const { requireUser } = require('../auth.js');
const { transaction } = require('../db.js');
const { currentRound } = require('../matches.js');
const { leaderboardRows, leagueSummary, myLeagues } = require('../leaderboard.js');

// בלי O/0 ו-I/1, שקל להתבלבל ביניהם כשמעתיקים קוד
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** קוד הזמנה חדש בן 6 תווים שעוד לא קיים בבסיס הנתונים. */
function newInviteCode(db) {
  const exists = db.prepare('SELECT 1 FROM leagues WHERE code = ?');
  let code;
  do {
    code = Array.from({ length: 6 }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join('');
  } while (exists.get(code));
  return code;
}

function leagueRoutes(db) {
  const router = express.Router();
  router.use(requireUser);

  router.get('/', (req, res) => {
    res.json({ leagues: myLeagues(db, req.user.id) });
  });

  router.post('/', (req, res) => {
    const myNames = myLeagues(db, req.user.id).map((league) => league.name);
    const name = check(Validation.leagueName(requireText(req.body, 'name', 'שם הליגה'), myNames));

    const league = transaction(db, () => {
      const code = newInviteCode(db);
      const { lastInsertRowid } = db.prepare('INSERT INTO leagues (name, code, owner_id, created_at) VALUES (?, ?, ?, ?)')
        .run(name, code, req.user.id, Date.now());
      const id = Number(lastInsertRowid);
      db.prepare('INSERT INTO league_members (league_id, user_id, joined_at) VALUES (?, ?, ?)')
        .run(id, req.user.id, Date.now());
      return { id, name, code };
    });
    res.status(201).json({ league: leagueSummary(db, league, req.user.id) });
  });

  router.post('/join', (req, res) => {
    const code = check(Validation.inviteCode(requireText(req.body, 'code', 'קוד הזמנה')));
    const league = db.prepare('SELECT id, name, code FROM leagues WHERE code = ?').get(code);
    if (!league) throw new HttpError(404, 'invalid-code', 'קוד שגוי או פג תוקף. בקש מהחבר קישור חדש.');

    const isMember = db.prepare('SELECT 1 FROM league_members WHERE league_id = ? AND user_id = ?')
      .get(league.id, req.user.id);
    if (isMember) throw new HttpError(409, 'already-member', `אתה כבר חבר בליגה "${league.name}".`);

    db.prepare('INSERT INTO league_members (league_id, user_id, joined_at) VALUES (?, ?, ?)')
      .run(league.id, req.user.id, Date.now());
    res.json({ league: leagueSummary(db, league, req.user.id) });
  });

  router.get('/:id/leaderboard', (req, res) => {
    const period = req.query.period || 'total';
    if (!['total', 'round'].includes(period)) throw new HttpError(400, 'invalid', 'תקופה לא תקינה: total או round');

    let leagueId = 'official';
    if (req.params.id !== 'official') {
      leagueId = requireId(req.params.id);
      if (!db.prepare('SELECT 1 FROM leagues WHERE id = ?').get(leagueId)) {
        throw new HttpError(404, 'not-found', 'הליגה לא נמצאה');
      }
      // טבלה של ליגה פרטית רואים רק החברים בה
      if (!db.prepare('SELECT 1 FROM league_members WHERE league_id = ? AND user_id = ?').get(leagueId, req.user.id)) {
        throw new HttpError(403, 'not-member', 'רק חברי הליגה יכולים לראות את הטבלה שלה');
      }
    }

    const round = currentRound(db);
    const { label } = db.prepare('SELECT label FROM rounds WHERE id = ?').get(round);
    res.json({ rows: leaderboardRows(db, leagueId, period, req.user.id), roundLabel: label });
  });

  return router;
}

module.exports = leagueRoutes;
