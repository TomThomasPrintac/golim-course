-- schema.sql — מבנה בסיס הנתונים של גולים (SQLite).
-- הקובץ רץ פעם אחת, כשבסיס הנתונים נוצר (ראו server/src/db.js).
-- זמנים נשמרים כמספר: מילישניות מאז 1.1.1970 (כמו Date.now() ב-JavaScript),
-- כך שקל להשוות אותם לשעון השרת בשאילתה.

-- משתמשים. הסיסמה נשמרת רק כ-hash של bcrypt, אף פעם לא כמו שהיא.
CREATE TABLE users (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  email            TEXT    NOT NULL UNIQUE,
  name             TEXT    NOT NULL,
  password_hash    TEXT,                          -- NULL = משתמש דמו בטבלה, שאי אפשר להיכנס אליו
  failed_logins    INTEGER NOT NULL DEFAULT 0,    -- ניסיונות כניסה שגויים ברצף
  locked_until     INTEGER,                       -- הכניסה חסומה עד הזמן הזה
  terms_accepted_at INTEGER,                      -- מתי אישר את תנאי השימוש
  created_at       INTEGER NOT NULL
);

-- חיבורים פעילים. הדפדפן שומר את ה-token בעוגייה (cookie), והשרת מזהה לפיו את המשתמש.
CREATE TABLE sessions (
  token      TEXT    PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE TABLE teams (
  code TEXT PRIMARY KEY,          -- למשל ESP
  name TEXT NOT NULL,             -- ספרד
  flag TEXT NOT NULL              -- קוד לתמונת הדגל (flagcdn.com)
);

-- מחזורים. ★×2 מותר פעם אחת בכל מחזור.
CREATE TABLE rounds (
  id         TEXT    PRIMARY KEY,  -- md1, md2...
  label      TEXT    NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE matches (
  id         INTEGER PRIMARY KEY,
  round_id   TEXT    NOT NULL REFERENCES rounds(id),
  stage      TEXT    NOT NULL,     -- group / r32 / r16 / qf / sf / third / final (ראו STAGES ב-scoring.js)
  group_name TEXT,                 -- הבית, רק בשלב הבתים
  home_code  TEXT    NOT NULL REFERENCES teams(code),
  away_code  TEXT    NOT NULL REFERENCES teams(code),
  kickoff_at INTEGER NOT NULL,     -- שריקת הפתיחה. ניחושים ננעלים ברגע הזה.
  home_score INTEGER,              -- תוצאת סיום. NULL עד שהמשחק נגמר.
  away_score INTEGER,
  live_home  INTEGER,              -- תוצאה נוכחית במשחק חי
  live_away  INTEGER,
  CHECK (home_code <> away_code)
);

-- ניחושים. לכל משתמש ניחוש אחד לכל משחק.
CREATE TABLE predictions (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  match_id    INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  home_goals  INTEGER NOT NULL CHECK (home_goals BETWEEN 0 AND 15),
  away_goals  INTEGER NOT NULL CHECK (away_goals BETWEEN 0 AND 15),
  is_double   INTEGER NOT NULL DEFAULT 0 CHECK (is_double IN (0, 1)),   -- ★×2
  points      INTEGER,             -- מחושב כשנקבעת תוצאת הסיום
  points_kind TEXT CHECK (points_kind IN ('exact', 'diff', 'direction', 'miss')),
  saved_at    INTEGER NOT NULL,
  PRIMARY KEY (user_id, match_id)
);

CREATE TABLE leagues (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL,
  code       TEXT    NOT NULL UNIQUE,   -- קוד ההזמנה
  owner_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE league_members (
  league_id INTEGER NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (league_id, user_id)
);

-- אינדקסים לשאילתות הנפוצות: הניחושים של משחק, והליגות של משתמש
CREATE INDEX idx_predictions_match ON predictions(match_id);
CREATE INDEX idx_league_members_user ON league_members(user_id);
