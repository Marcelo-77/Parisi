/**
 * Ensures user_app_visits exists (Recent Activity).
 * Usage: node scripts/ensure-user-app-visits.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', 'config.env') });
const { query, pool } = require('../config/database');

(async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS user_app_visits (
      id BIGSERIAL PRIMARY KEY,
      user_key VARCHAR(100) NOT NULL,
      app VARCHAR(100) NOT NULL,
      visited_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_user_app_visits_user_visited
    ON user_app_visits (user_key, visited_at DESC)
  `);
  console.log('✅ user_app_visits ready');
  await pool.end();
})().catch(async (error) => {
  console.error('❌', error.message);
  try { await pool.end(); } catch { /* ignore */ }
  process.exit(1);
});
