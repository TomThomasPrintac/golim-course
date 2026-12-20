/*
 * seed.js — נתוני ההתחלה של בסיס הנתונים: נבחרות, משחקים, שחקני דמו וליגות.
 * רץ פעם אחת, כשבסיס הנתונים נוצר (או ב-npm run reset-db).
 *
 * זמני המשחקים נקבעים ביחס לשעה שבה בסיס הנתונים נוצר, כך שתמיד יש משחקים שהסתיימו,
 * משחק חי ומשחקים פתוחים לניחוש. אחרי כמה ימים כל המשחקים כבר "התחילו" —
 * אז מריצים npm run reset-db ומקבלים לוח משחקים חדש.
 */

const { calcPoints } = require('../../client/js/scoring.js');

const HOUR_MS = 60 * 60 * 1000;

const TEAMS = [
  ['ESP', 'ספרד', 'es'], ['BRA', 'ברזיל', 'br'], ['JPN', 'יפן', 'jp'], ['RSA', 'דרום אפריקה', 'za'],
  ['ARG', 'ארגנטינה', 'ar'], ['FRA', 'צרפת', 'fr'], ['MAR', 'מרוקו', 'ma'], ['USA', 'ארצות הברית', 'us'],
  ['ENG', 'אנגליה', 'gb-eng'], ['GER', 'גרמניה', 'de'], ['POR', 'פורטוגל', 'pt'], ['NED', 'הולנד', 'nl'],
];

const ROUNDS = [['md1', 'מחזור 1', 1], ['md2', 'מחזור 2', 2], ['md3', 'מחזור 3', 3]];

// offsetHours — שעת הפתיחה ביחס לתחילת השעה שבה נוצר בסיס הנתונים (שלילי = כבר התחיל)
const MATCHES = [
  { id: 1, round: 'md1', group: 'א׳', home: 'ESP', away: 'BRA', offsetHours: -74, result: [1, 1] },
  { id: 2, round: 'md1', group: 'א׳', home: 'JPN', away: 'RSA', offsetHours: -71, result: [2, 0] },
  { id: 3, round: 'md1', group: 'ב׳', home: 'ARG', away: 'FRA', offsetHours: -50, result: [2, 1] },
  { id: 4, round: 'md1', group: 'ב׳', home: 'MAR', away: 'USA', offsetHours: -47, result: [0, 0] },
  { id: 5, round: 'md1', group: 'ג׳', home: 'ENG', away: 'GER', offsetHours: -26, result: [3, 1] },
  { id: 6, round: 'md1', group: 'ג׳', home: 'POR', away: 'NED', offsetHours: -23, result: [1, 2] },
  { id: 7, round: 'md2', group: 'א׳', home: 'ESP', away: 'JPN', offsetHours: -8, result: [2, 2] },
  { id: 8, round: 'md2', group: 'א׳', home: 'BRA', away: 'RSA', offsetHours: -5, result: [0, 1] },
  { id: 9, round: 'md2', group: 'ב׳', home: 'ARG', away: 'MAR', offsetHours: -3 }, // הסתיים, התוצאה עוד לא הוזנה
  { id: 10, round: 'md2', group: 'ב׳', home: 'FRA', away: 'USA', offsetHours: -0.75, live: [1, 0] },
  { id: 11, round: 'md2', group: 'ג׳', home: 'ENG', away: 'POR', offsetHours: 2 },
  { id: 12, round: 'md2', group: 'ג׳', home: 'GER', away: 'NED', offsetHours: 5 },
  { id: 13, round: 'md3', group: 'א׳', home: 'ESP', away: 'RSA', offsetHours: 22 },
  { id: 14, round: 'md3', group: 'א׳', home: 'BRA', away: 'JPN', offsetHours: 25 },
  { id: 15, round: 'md3', group: 'ב׳', home: 'ARG', away: 'USA', offsetHours: 46 },
  { id: 16, round: 'md3', group: 'ב׳', home: 'FRA', away: 'MAR', offsetHours: 49 },
  { id: 17, round: 'md3', group: 'ג׳', home: 'ENG', away: 'NED', offsetHours: 70 },
  { id: 18, round: 'md3', group: 'ג׳', home: 'GER', away: 'POR', offsetHours: 73 },
];

// שחקני דמו שממלאים את הטבלאות. אין להם סיסמה, ולכן אי אפשר להיכנס לחשבונות שלהם.
const PLAYERS = [
  'נועה לוי', 'יואב ברק', 'עומר שגיא', 'מיכל אורן', 'אבי רוזן', 'שירן גל', 'דניאל כהן', 'מאיה פרץ',
  'איתי מזרחי', 'רוני אדלר', 'תמר בן-דוד', 'גיא שלום', 'ליה אבירם', 'אלון קרמר', 'הדר נחום',
];

// חשבון לניסיון. הסיסמה כתובה בעמוד הכניסה וב-README; כאן נשמר רק ה-hash שלה (bcrypt).
const DEMO_ACCOUNT = {
  email: 'demo@golim.app',
  name: 'אורח דמו',
  passwordHash: '$2b$10$ObomaK3DHFMCt2dMfdG50udf56czOujgker8Ce0nPFvuAgv0vUHZy',
  predictions: {
    1: [2, 1], 2: [2, 0], 3: [1, 0, true], 4: [1, 1], 5: [2, 0],
    6: [2, 1], 7: [1, 1], 8: [0, 2], 9: [2, 0], 10: [2, 1],
  },
};

// ליגות פרטיות. members = מספרי השחקנים ברשימת PLAYERS (מ-1). 'demo' = חשבון הדמו.
const LEAGUES = [
  { name: 'חבר׳ה מהצבא', code: 'K7P2QX', members: [1, 3, 5, 7, 9, 12, 'demo'] },
  { name: 'משפחה', code: 'F4M1LY', members: [13, 15, 'demo'] },
  { name: 'המשרד', code: 'M4RK8T', members: [2, 4, 6, 8, 10, 11, 14] },
  { name: 'סטודנטים ב-BGU', code: 'BGUWEB', members: [3, 6, 9, 12, 15] },
];

/** מחולל מספרים "אקראיים" קבוע (mulberry32): אותו seed נותן תמיד אותם ניחושים. */
function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** ניחוש של שחקן דמו: מספרי שערים נפוצים (0–3), שבחלק מהפעמים קרובים לתוצאה האמיתית. */
function botPrediction(playerNumber, match) {
  const random = seededRandom(playerNumber * 1000 + match.id);
  const goals = () => [0, 1, 1, 2, 2, 3][Math.floor(random() * 6)];
  if (match.result && random() < 0.25) return [match.result[0], match.result[1]];
  return [goals(), goals()];
}

/**
 * ממלא בסיס נתונים ריק. כל ההוספות בטרנזקציה אחת: או שהכול נכנס, או ששום דבר.
 * @param {import('node:sqlite').DatabaseSync} db
 */
function seed(db, now = Date.now()) {
  const base = new Date(now);
  base.setMinutes(0, 0, 0);

  const insertTeam = db.prepare('INSERT INTO teams (code, name, flag) VALUES (?, ?, ?)');
  const insertRound = db.prepare('INSERT INTO rounds (id, label, sort_order) VALUES (?, ?, ?)');
  const insertMatch = db.prepare(`
    INSERT INTO matches (id, round_id, stage, group_name, home_code, away_code, kickoff_at,
                         home_score, away_score, live_home, live_away)
    VALUES (?, ?, 'group', ?, ?, ?, ?, ?, ?, ?, ?)`);
  const insertUser = db.prepare(`
    INSERT INTO users (email, name, password_hash, terms_accepted_at, created_at) VALUES (?, ?, ?, ?, ?)`);
  const insertPrediction = db.prepare(`
    INSERT INTO predictions (user_id, match_id, home_goals, away_goals, is_double, points, points_kind, saved_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  const insertLeague = db.prepare('INSERT INTO leagues (name, code, owner_id, created_at) VALUES (?, ?, ?, ?)');
  const insertMember = db.prepare('INSERT INTO league_members (league_id, user_id, joined_at) VALUES (?, ?, ?)');

  /** שומר ניחוש, ואם למשחק כבר יש תוצאה — גם את הנקודות שלו. */
  function addPrediction(userId, match, [home, away, isDouble = false]) {
    const kickoff = base.getTime() + match.offsetHours * HOUR_MS;
    const result = match.result ? { home: match.result[0], away: match.result[1] } : null;
    const scored = result ? calcPoints({ home, away, double: isDouble }, result, 'group') : null;
    insertPrediction.run(userId, match.id, home, away, isDouble ? 1 : 0,
      scored ? scored.points : null, scored ? scored.kind : null, kickoff - 2 * HOUR_MS);
  }

  db.exec('BEGIN');
  try {
    TEAMS.forEach((team) => insertTeam.run(...team));
    ROUNDS.forEach((round) => insertRound.run(...round));
    for (const match of MATCHES) {
      const [homeScore, awayScore] = match.result || [null, null];
      const [liveHome, liveAway] = match.live || [null, null];
      insertMatch.run(match.id, match.round, match.group, match.home, match.away,
        base.getTime() + match.offsetHours * HOUR_MS, homeScore, awayScore, liveHome, liveAway);
    }

    // שחקני הדמו: מנחשים כמעט את כל המשחקים (על משחק 18 רק שלושה, כדי שתהיה דוגמה ל"אין מספיק ניחושים")
    const playerIds = PLAYERS.map((name, index) => {
      const { lastInsertRowid } = insertUser.run(`player${index + 1}@demo.golim.app`, name, null, now, now);
      return Number(lastInsertRowid);
    });
    playerIds.forEach((userId, index) => {
      const playerNumber = index + 1;
      for (const match of MATCHES) {
        if (match.id === 18 && playerNumber > 3) continue;
        const prediction = botPrediction(playerNumber, match);
        // חלק מהשחקנים משתמשים ב-★×2 על המשחק הראשון של מחזור 1
        if (match.id === 1 && playerNumber % 3 === 0) prediction.push(true);
        addPrediction(userId, match, prediction);
      }
    });

    const demoId = Number(insertUser.run(DEMO_ACCOUNT.email, DEMO_ACCOUNT.name, DEMO_ACCOUNT.passwordHash, now, now)
      .lastInsertRowid);
    for (const [matchId, prediction] of Object.entries(DEMO_ACCOUNT.predictions)) {
      addPrediction(demoId, MATCHES.find((match) => match.id === Number(matchId)), prediction);
    }

    for (const league of LEAGUES) {
      const memberIds = league.members.map((member) => (member === 'demo' ? demoId : playerIds[member - 1]));
      const leagueId = Number(insertLeague.run(league.name, league.code, memberIds[0], now).lastInsertRowid);
      memberIds.forEach((userId) => insertMember.run(leagueId, userId, now));
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

module.exports = { seed };
