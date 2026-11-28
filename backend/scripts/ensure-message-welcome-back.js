/**
 * Register Message-Welcome-Back.html and grant it to users who already have System Settings.
 * Usage: node scripts/ensure-message-welcome-back.js
 * Uses DATABASE_URL / config.env (local, approval, or live).
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', 'config.env') });
const { query, pool } = require('../config/database');
const welcomeMessageSettingsService = require('../services/welcomeMessageSettingsService');

const APP = {
  application: 'Message-Welcome-Back.html',
  menuName: 'Applications_Settings_Message_Welcome_Back'
};

async function main() {
  await welcomeMessageSettingsService.ensureSchema();
  console.log('OK: welcome_message_settings schema');

  await query(
    `INSERT INTO system_applications (syap_nm_application, syap_ds_detailed)
     SELECT $1::VARCHAR(100), $2::TEXT
     WHERE NOT EXISTS (
       SELECT 1 FROM system_applications WHERE syap_nm_application = $1::VARCHAR(100)
     )`,
    [APP.application, APP.menuName]
  );
  await query(
    `UPDATE system_applications
     SET syap_ds_detailed = $2::TEXT
     WHERE syap_nm_application = $1::VARCHAR(100)`,
    [APP.application, APP.menuName]
  );
  console.log(`OK: ${APP.application}`);

  const grant = await query(
    `
    INSERT INTO user_applications (id_funcionario, syap_cd_seq, access_mode)
    SELECT DISTINCT ON (ua.id_funcionario, sa.syap_cd_seq)
           ua.id_funcionario, sa.syap_cd_seq, COALESCE(ua.access_mode, 'all')
    FROM user_applications ua
    JOIN system_applications src ON src.syap_cd_seq = ua.syap_cd_seq
    JOIN system_applications sa ON sa.syap_nm_application = $1
    WHERE src.syap_nm_application IN ('System-settings.html', 'Setting-Screen-Display.html', 'warehouse.html')
    ON CONFLICT (id_funcionario, syap_cd_seq) DO NOTHING
    RETURNING id_funcionario
    `,
    [APP.application]
  );
  console.log(`OK: granted to ${grant.rowCount} user(s)`);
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
