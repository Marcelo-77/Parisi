const { query } = require('../config/database');

const TABLE = 'user_app_visits';
const DEDUPE_MINUTES = 2;
// Pages that are not "applications" for the Recent Activity panel.
const EXCLUDED_APPS = new Set(['login.html', 'index.html', 'warehouse-home.html']);

// Records a page view for the user. Repeated reloads of the same page within
// DEDUPE_MINUTES are ignored so the list is not flooded by refreshes.
async function recordVisit(userKey, app) {
  if (!userKey || !app || EXCLUDED_APPS.has(app)) return;
  await query(
    `INSERT INTO ${TABLE} (user_key, app, visited_at)
     SELECT $1::varchar, $2::varchar, NOW()
     WHERE NOT EXISTS (
       SELECT 1 FROM ${TABLE}
       WHERE user_key = $1::varchar
         AND app = $2::varchar
         AND visited_at > NOW() - ($3::text || ' minutes')::interval
     )`,
    [userKey, app, String(DEDUPE_MINUTES)]
  );
}

// Most recently visited applications (distinct), newest first.
async function listRecent(userKey, limit = 12) {
  if (!userKey) return [];
  const result = await query(
    `SELECT app, MAX(visited_at) AS last_visit
     FROM ${TABLE}
     WHERE user_key = $1
     GROUP BY app
     ORDER BY last_visit DESC
     LIMIT $2`,
    [userKey, limit]
  );
  return (result.rows || []).map((row) => row.app);
}

module.exports = { recordVisit, listRecent };
