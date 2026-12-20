/*
 * matches.js — שאילתות על משחקים וניחושים.
 * מחזיר את המשחקים באותו מבנה שצד הלקוח עבד איתו בחלק ב׳, כך שהעמודים לא היו צריכים להשתנות.
 */

const { STAGES, calcPoints, getMatchStatus } = require('../../client/js/scoring.js');

// משחק שהתחיל לפני יותר משעתיים ועדיין אין לו תוצאה — הסתיים, והתוצאה בדרך ("ממתין")
const MATCH_LENGTH_MS = 2 * 60 * 60 * 1000;
// פחות ניחושים מזה — לא מציגים התפלגות ("עוד אין מספיק ניחושים")
const MIN_FOR_DISTRIBUTION = 5;

// כל משחק עם שתי הנבחרות, המחזור והניחוש של המשתמש (LEFT JOIN: גם אם לא ניחש)
const MATCH_QUERY = `
  SELECT m.id, m.round_id, r.label AS round_label, m.stage, m.group_name, m.kickoff_at,
         m.home_score, m.away_score, m.live_home, m.live_away,
         h.code AS home_code, h.name AS home_name, h.flag AS home_flag,
         a.code AS away_code, a.name AS away_name, a.flag AS away_flag,
         p.home_goals, p.away_goals, p.is_double, p.saved_at
  FROM matches m
  JOIN rounds r ON r.id = m.round_id
  JOIN teams h ON h.code = m.home_code
  JOIN teams a ON a.code = m.away_code
  LEFT JOIN predictions p ON p.match_id = m.id AND p.user_id = ?`;

/** שורה מבסיס הנתונים → אובייקט משחק כמו שהלקוח מצפה לו. */
function toMatch(row, distribution, now) {
  const hasResult = row.home_score !== null;
  return {
    id: row.id,
    round: row.round_id,
    roundLabel: row.round_label,
    stage: row.stage,
    stageLabel: STAGES[row.stage].label,
    group: row.group_name,
    home: { code: row.home_code, name: row.home_name, flag: row.home_flag },
    away: { code: row.away_code, name: row.away_name, flag: row.away_flag },
    kickoff: row.kickoff_at,
    result: hasResult ? { home: row.home_score, away: row.away_score } : null,
    live: !hasResult && row.live_home !== null ? { home: row.live_home, away: row.live_away } : null,
    awaitingResult: !hasResult && now > row.kickoff_at + MATCH_LENGTH_MS,
    distribution,
    myPrediction: row.home_goals === null ? null : {
      home: row.home_goals,
      away: row.away_goals,
      double: row.is_double === 1,
      savedAt: row.saved_at,
    },
  };
}

/**
 * התפלגות הניחושים לכל משחק: כמה אחוז ניחשו ניצחון בית / תיקו / ניצחון חוץ.
 * @returns {Map<number, number[]|null>}
 */
function distributions(db) {
  const rows = db.prepare(`
    SELECT match_id,
           COUNT(*) AS total,
           SUM(home_goals > away_goals) AS home_wins,
           SUM(home_goals = away_goals) AS draws
    FROM predictions
    GROUP BY match_id`).all();

  const result = new Map();
  for (const row of rows) {
    if (row.total < MIN_FOR_DISTRIBUTION) continue;
    const home = Math.round((row.home_wins / row.total) * 100);
    const draw = Math.round((row.draws / row.total) * 100);
    result.set(row.match_id, [home, draw, 100 - home - draw]); // סכום של 100 בדיוק
  }
  return result;
}

/** כל המשחקים לפי סדר שריקת הפתיחה, עם הניחוש של המשתמש. */
function listMatches(db, userId, now = Date.now()) {
  const shares = distributions(db);
  return db.prepare(`${MATCH_QUERY} ORDER BY m.kickoff_at`).all(userId)
    .map((row) => toMatch(row, shares.get(row.id) ?? null, now));
}

/** משחק אחד, או null אם אין משחק כזה. */
function findMatch(db, matchId, userId, now = Date.now()) {
  const row = db.prepare(`${MATCH_QUERY} WHERE m.id = ?`).get(userId, matchId);
  return row ? toMatch(row, distributions(db).get(row.id) ?? null, now) : null;
}

/** מצב המשחק לפי שעון השרת: open / live / pending / finished. */
function statusOf(match, now = Date.now()) {
  return getMatchStatus(match, now);
}

/** המחזור הנוכחי = המחזור של המשחק האחרון שכבר התחיל. */
function currentRound(db, now = Date.now()) {
  const row = db.prepare('SELECT round_id FROM matches WHERE kickoff_at <= ? ORDER BY kickoff_at DESC LIMIT 1').get(now)
    || db.prepare('SELECT id AS round_id FROM rounds ORDER BY sort_order LIMIT 1').get();
  return row.round_id;
}

/**
 * מחשב את הנקודות של כל הניחושים למשחק שקיבל תוצאת סיום, ושומר אותן בטבלת predictions.
 * @returns {number} כמה ניחושים עודכנו
 */
function scoreMatch(db, match, result) {
  const predictions = db.prepare(
    'SELECT user_id, home_goals, away_goals, is_double FROM predictions WHERE match_id = ?').all(match.id);
  const update = db.prepare('UPDATE predictions SET points = ?, points_kind = ? WHERE user_id = ? AND match_id = ?');

  for (const row of predictions) {
    const prediction = { home: row.home_goals, away: row.away_goals, double: row.is_double === 1 };
    const { points, kind } = calcPoints(prediction, result, match.stage);
    update.run(points, kind, row.user_id, match.id);
  }
  return predictions.length;
}

module.exports = { listMatches, findMatch, statusOf, currentRound, scoreMatch };
