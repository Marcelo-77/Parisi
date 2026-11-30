/**
 * Force Sidebar screen display for every funcionario.
 * Usage: set DB_* / DATABASE_URL then:
 *   node scripts/ensure-all-users-sidebar.js
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', 'config.env') });
const { query, pool } = require('../config/database');
const userUiPreferencesService = require('../services/userUiPreferencesService');

async function main() {
  await userUiPreferencesService.ensureSchema();

  const result = await query(
    `
    INSERT INTO user_ui_preferences (
      owner_key, screen_display_mode, screen_display_color, screen_display_tone, layout_notice_seen, updated_at
    )
    SELECT f.id::text, 'sidebar', '#1e3a8a', 50, false, NOW()
    FROM funcionarios f
    ON CONFLICT (owner_key) DO UPDATE SET
      screen_display_mode = 'sidebar',
      updated_at = NOW()
    RETURNING owner_key
    `
  );

  console.log(`OK: Sidebar set for ${result.rowCount} user(s)`);

  const leftover = await query(
    `SELECT owner_key, screen_display_mode
     FROM user_ui_preferences
     WHERE screen_display_mode <> 'sidebar'`
  );
  if (leftover.rows.length) {
    console.warn('Still non-sidebar:', leftover.rows);
  } else {
    console.log('OK: no classic rows left');
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await pool.end();
    } catch {
      // ignore
    }
  });
