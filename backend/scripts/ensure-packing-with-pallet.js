/**
 * Ensure Packing and Send tables + app grants.
 * Usage: node scripts/ensure-packing-with-pallet.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', 'config.env') });
const packingWithPalletService = require('../services/packingWithPalletService');
const { query, pool } = require('../config/database');

(async () => {
  await packingWithPalletService.ensureTables();

  for (const [name, detail] of [
    ['packing-and-send.html', 'Packing_and_Send'],
    ['search-packing-and-send.html', 'Packing_and_Send_Search']
  ]) {
    await query(
      `INSERT INTO system_applications (syap_nm_application, syap_ds_detailed)
       SELECT $1::VARCHAR(100), $2::VARCHAR(150)
       WHERE NOT EXISTS (
         SELECT 1 FROM system_applications WHERE syap_nm_application = $1::VARCHAR(100)
       )`,
      [name, detail]
    );
  }

  // Grant to users who already have picking.html
  await query(`
    INSERT INTO user_applications (id_funcionario, syap_cd_seq, access_mode)
    SELECT ua.id_funcionario, neo.syap_cd_seq, ua.access_mode
    FROM user_applications ua
    JOIN system_applications old ON old.syap_cd_seq = ua.syap_cd_seq
      AND old.syap_nm_application = 'picking.html'
    JOIN system_applications neo ON neo.syap_nm_application = 'packing-and-send.html'
    WHERE NOT EXISTS (
      SELECT 1 FROM user_applications x
      WHERE x.id_funcionario = ua.id_funcionario
        AND x.syap_cd_seq = neo.syap_cd_seq
    )
  `);

  console.log('✅ Packing and Send ready');
  await pool.end();
})().catch(async (error) => {
  console.error('❌', error.message);
  try { await pool.end(); } catch { /* ignore */ }
  process.exit(1);
});
