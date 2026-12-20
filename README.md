# גולים — פרויקט הקורס "בניית מערכות מבוססות WEB"

אוניברסיטת בן-גוריון בנגב · מרצה: איציק גורביץ · 2026
צוות: תום-תומס פרינטק, זיו עמיר, ויקטוריה קוזמין

גולים היא אפליקציית Web בעברית לניחוש תוצאות משחקי כדורגל בליגות פרטיות בין חברים: מנחשים עד שריקת הפתיחה, מקבלים נקודות לפי הדיוק ומתחרים בטבלה.

## הגשת חלק ג׳ — האפליקציה המלאה

| מה | איפה |
|---|---|
| הגרסה שהוגשה | [Release `part-c`](https://github.com/TomThomasPrintac/golim-course/releases/tag/part-c) — קובץ ZIP של האפליקציה המלאה ודוח ה-PDF |
| דוח PDF | [`docs/part-c/golim-part-c-report.pdf`](docs/part-c/golim-part-c-report.pdf) — מבנה האפליקציה, טבלת Routes, בסיס הנתונים וקוד ה-SQL, ארבע בדיקות, זרימת המידע ותקלה שפתרנו |
| צד הלקוח | [`client/`](client/) — HTML, CSS ו-JavaScript מחלק ב׳, מחוברים לשרת |
| צד השרת | [`server/`](server/) — Node.js ו-Express |
| בסיס הנתונים | [`server/db/schema.sql`](server/db/schema.sql) יצירת הטבלאות · [`server/db/seed.js`](server/db/seed.js) נתוני התחלה |
| תלויות | [`package.json`](package.json) |

## התקנה והפעלה

צריך [Node.js](https://nodejs.org) בגרסה **22.13 ומעלה**. לא צריך להתקין שרת בסיס נתונים: SQLite מובנה ב-Node.

```bash
npm install
npm start
```

ואז לפתוח בדפדפן את **http://localhost:3000**.

- **כניסה:** חשבון הדמו `demo@golim.app` עם הסיסמה `Golim2026`, או הרשמה עם חשבון חדש.
- **בהפעלה הראשונה** השרת יוצר את בסיס הנתונים (`server/data/golim.db`) וממלא נתוני התחלה: 18 משחקים, 15 שחקני דמו וארבע ליגות. הנתונים נשמרים בקובץ, ונשארים גם אחרי הפעלה מחדש.
- **קודי הצטרפות לליגה לניסיון:** `BGUWEB`, `M4RK8T`.
- **כלי בדיקה** בתחתית עמוד הפרופיל: הזנת תוצאת סיום, שאחריה השרת מחשב את הנקודות של כל הניחושים, ו"משחק שנסגר בעוד דקה" לבדיקת הנעילה.

| פקודה | מה עושה |
|---|---|
| `npm start` | מפעיל את השרת בפורט 3000 (פורט אחר: `PORT=4000 npm start`) |
| `npm run dev` | אותו דבר, ומפעיל מחדש כשקובץ משתנה |
| `npm test` | 12 בדיקות של השרת, על בסיס נתונים זמני בזיכרון |
| `npm run reset-db` | יוצר את בסיס הנתונים מחדש (כשהשרת לא רץ). זמני המשחקים נקבעים ביחס לרגע היצירה, ולכן אחרי כמה ימים כדאי לאפס כדי לקבל משחקים פתוחים לניחוש |

אין בקוד סיסמאות או מפתחות גישה: SQLite לא צריך סיסמה, וחשבון הדמו שמור רק כ-hash של bcrypt.

## מבנה

```
client/                 צד הלקוח (השרת מגיש את הקבצים האלה)
├── *.html              כניסה, משחקים, ניחוש, ליגות, טבלה, פרופיל, תנאי שימוש, פרטיות
├── css/                ארבעה קובצי עיצוב
└── js/
    ├── api.js          התקשורת עם השרת (fetch)
    ├── scoring.js      חוקי הניקוד והנעילה — משמש גם את השרת
    ├── validation.js   בדיקות הקלט — משמש גם את השרת
    ├── ui.js           פונקציות עזר לממשק
    └── pages/          קובץ אחד לכל עמוד
server/
├── src/
│   ├── server.js       נקודת הכניסה: בסיס הנתונים + הפעלת השרת
│   ├── app.js          אפליקציית Express: middleware, קבצים סטטיים, routes, שגיאות
│   ├── db.js           חיבור ל-SQLite ויצירת בסיס הנתונים
│   ├── auth.js         חיבורים (sessions) ועוגיות
│   ├── input.js        בדיקת קלט בשרת
│   ├── errors.js       שגיאות וקודי סטטוס
│   ├── matches.js      שאילתות משחקים וחישוב נקודות
│   ├── leaderboard.js  שאילתות טבלאות וליגות
│   └── routes/         auth · me · matches · leagues · demo
├── db/
│   ├── schema.sql      יצירת הטבלאות
│   ├── seed.js         נתוני התחלה
│   └── reset.js        איפוס בסיס הנתונים
└── test/api.test.js    בדיקות השרת
docs/                   הדוחות של חלקים א׳, ב׳ ו-ג׳
```

## ה-API

| שיטה | כתובת | מה עושה |
|---|---|---|
| POST | `/api/auth/register` | הרשמה |
| POST | `/api/auth/login` | כניסה (5 ניסיונות שגויים ← חסימה לדקה) |
| POST | `/api/auth/logout` | התנתקות |
| GET | `/api/auth/session` | מי מחובר עכשיו |
| GET · PUT · DELETE | `/api/me` | פרטי החשבון · שינוי שם · מחיקת החשבון |
| GET | `/api/matches` | המשחקים, הניחוש שלי והתפלגות הניחושים |
| PUT | `/api/matches/:id/prediction` | שמירת ניחוש — השירות המרכזי |
| GET · POST | `/api/leagues` | הליגות שלי · פתיחת ליגה |
| POST | `/api/leagues/join` | הצטרפות לפי קוד |
| GET | `/api/leagues/:id/leaderboard` | טבלת דירוג (`official` = הליגה הרשמית) |
| POST | `/api/demo/kickoff-soon` · `/api/demo/matches/:id/result` | כלי בדיקה |

כל התשובות ב-JSON. שגיאה מגיעה תמיד באותו מבנה, `{"error": {"code", "message"}}`, עם קוד סטטוס מתאים (400, 401, 403, 404, 409, 429, 500).

## חלקים קודמים

| חלק | מה הוגש |
|---|---|
| א׳ — אפיון | [`docs/part-a/`](docs/part-a/) |
| ב׳ — צד לקוח | [Release `part-b`](https://github.com/TomThomasPrintac/golim-course/releases/tag/part-b) · [דוח](docs/part-b/golim-part-b-report.pdf) · [האתר של חלק ב׳](https://tomthomasprintac.github.io/golim-course/) (הגרסה הסטטית, עם שרת מדומה בדפדפן) |

## הערה

גולים קיימת גם כאפליקציה אמיתית, שנבנתה ב-React Native. הקוד בריפו הזה נכתב מחדש לקורס, לפי האפיון בחלק א׳: צד לקוח ב-HTML, CSS ו-JavaScript, ושרת ב-Node.js ו-Express.
