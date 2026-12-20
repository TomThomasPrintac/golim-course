/*
 * leaderboard.js — טבלאות הדירוג והליגות של משתמש.
 * הנקודות כבר שמורות בטבלת predictions (מחושבות כשמוזנת תוצאת סיום), ולכן הדירוג הוא
 * שאילתת SQL אחת: סכום לכל משתמש, ומיקום לפי שוברי השוויון מהאפיון.
 */

const { currentRound } = require('./matches.js');

/**
 * שורות הדירוג של ליגה.
 * @param {string|number} leagueId — מזהה ליגה, או 'official' לליגה הרשמית (כל המשתמשים)
 * @param {'total'|'round'} period — כל הטורניר, או המחזור הנוכחי בלבד
 */
function leaderboardRows(db, leagueId, period, userId, now = Date.now()) {
  const isOfficial = leagueId === 'official';
  const round = currentRound(db, now);

  // RANK(): שוויון מלא בכל ארבעת הקריטריונים = אותו מקום, והבא אחריהם מדלג (1, 2, 2, 4)
  const rows = db.prepare(`
    WITH members AS (
      SELECT id AS user_id FROM users WHERE ?1 = 1
      UNION
      SELECT user_id FROM league_members WHERE league_id = ?2
    ),
    stats AS (
      SELECT u.id, u.name,
             COALESCE(SUM(p.points), 0)                       AS points,
             COUNT(CASE WHEN p.points_kind = 'exact' THEN 1 END)     AS exact,
             COUNT(CASE WHEN p.points_kind = 'diff' THEN 1 END)      AS diff,
             COUNT(CASE WHEN p.points_kind = 'direction' THEN 1 END) AS direction
      FROM members mb
      JOIN users u ON u.id = mb.user_id
      LEFT JOIN predictions p
             ON p.user_id = u.id
            AND p.points IS NOT NULL
            AND (?3 = 'total' OR p.match_id IN (SELECT id FROM matches WHERE round_id = ?4))
      GROUP BY u.id, u.name
    )
    SELECT *, RANK() OVER (ORDER BY points DESC, exact DESC, diff DESC, direction DESC) AS rank
    FROM stats
    ORDER BY rank, name`).all(isOfficial ? 1 : 0, isOfficial ? null : leagueId, period, round);

  return rows.map((row) => ({
    id: String(row.id),
    name: row.name,
    isMe: row.id === userId,
    points: row.points,
    exact: row.exact,
    diff: row.diff,
    direction: row.direction,
    rank: row.rank,
  }));
}

/** ליגה כמו שעמוד הליגות מציג אותה: שם, קוד, מספר חברים והמקום שלי. */
function leagueSummary(db, league, userId) {
  const rows = leaderboardRows(db, league.id, 'total', userId);
  const me = rows.find((row) => row.isMe);
  return {
    id: String(league.id),
    name: league.name,
    code: league.code,
    memberCount: rows.length,
    myRank: me ? me.rank : null,
  };
}

/** הליגות הפרטיות שהמשתמש חבר בהן, לפי סדר ההצטרפות. */
function myLeagues(db, userId) {
  return db.prepare(`
    SELECT l.id, l.name, l.code
    FROM leagues l JOIN league_members m ON m.league_id = l.id
    WHERE m.user_id = ?
    ORDER BY m.joined_at, l.id`).all(userId)
    .map((league) => leagueSummary(db, league, userId));
}

module.exports = { leaderboardRows, leagueSummary, myLeagues };
