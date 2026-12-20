/*
 * api.js — התקשורת עם השרת.
 *
 * כל פונקציה כאן שולחת בקשת HTTP לשרת (fetch) ומחזירה Promise עם התשובה.
 * העמודים לא שולחים בקשות בעצמם — רק דרך Api. בחלק ב׳ הקובץ הזה דימה שרת עם localStorage;
 * בחלק ג׳ החלפנו את התוכן שלו בבקשות אמיתיות, והעמודים נשארו כמעט בלי שינוי.
 *
 * השרת מזהה את המשתמש לפי עוגייה (cookie) שהוא שולח בכניסה. הדפדפן מצרף אותה לכל בקשה לבד.
 */

class ApiError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.code = code; // מזהה קבוע מהשרת, למשל 'locked' או 'email-taken'
    this.details = details;
  }
}

const Api = (() => {
  /**
   * שולח בקשה לשרת ומחזיר את גוף התשובה (JSON).
   * תשובת שגיאה (4xx/5xx) הופכת ל-ApiError עם ההודעה שהשרת שלח.
   */
  async function request(method, path, body) {
    let response;
    try {
      response = await fetch(`/api${path}`, {
        method,
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: 'same-origin',
      });
    } catch {
      // fetch נכשל לפני שהגיעה תשובה: אין רשת, או שהשרת לא רץ
      throw new ApiError('network', 'אין חיבור לשרת. בדוק את החיבור ונסה שוב.');
    }

    const data = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) {
      const error = data && data.error;
      throw new ApiError(error ? error.code : 'server', error ? error.message : 'משהו השתבש בשרת. נסה שוב.',
        { status: response.status });
    }
    return data;
  }

  return {
    /** המשתמש המחובר, או null אם אין חיבור. */
    async currentUser() {
      return (await request('GET', '/auth/session')).user;
    },

    async register({ name, email, password, acceptTerms }) {
      return (await request('POST', '/auth/register', { name, email, password, acceptTerms })).user;
    },

    async login({ email, password }) {
      return (await request('POST', '/auth/login', { email, password })).user;
    },

    logout() {
      return request('POST', '/auth/logout');
    },

    async updateName(name) {
      return (await request('PUT', '/me', { name })).user;
    },

    deleteAccount() {
      return request('DELETE', '/me');
    },

    async getMatches() {
      return (await request('GET', '/matches')).matches;
    },

    /**
     * שמירת ניחוש. השרת בודק שוב את כל הכללים (נעילה, טווח, ★×2).
     * @returns {Promise<{prediction: object, movedFrom: object|null}>} movedFrom — משחק שה-★×2 הועבר ממנו
     */
    savePrediction(matchId, input) {
      return request('PUT', `/matches/${matchId}/prediction`, input);
    },

    async getMyLeagues() {
      return (await request('GET', '/leagues')).leagues;
    },

    async createLeague(name) {
      return (await request('POST', '/leagues', { name })).league;
    },

    async joinLeague(code) {
      return (await request('POST', '/leagues/join', { code })).league;
    },

    /** @returns {Promise<{rows: object[], roundLabel: string}>} */
    getLeaderboard(leagueId, period) {
      return request('GET', `/leagues/${encodeURIComponent(leagueId)}/leaderboard?period=${period}`);
    },

    /** כלים לבדיקות (עמוד הפרופיל). */
    demo: {
      /** המשחק הפתוח הבא ייפתח בעוד דקה — לבדיקת נעילה בזמן שהעמוד פתוח. */
      async kickoffSoon() {
        return (await request('POST', '/demo/kickoff-soon')).match;
      },

      /** הזנת תוצאת סיום: השרת מחשב את הנקודות של כל הניחושים למשחק. */
      setResult(matchId, home, away) {
        return request('POST', `/demo/matches/${matchId}/result`, { home, away });
      },
    },
  };
})();
