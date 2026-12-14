/**
 * Ensure new-customer / search-customer apps exist and share customer.html grants.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', 'config.env') });
const { query, pool } = require('../config/database');

async function ensureApp(name, detail) {
  await query(
    `INSERT INTO system_applications (syap_nm_application, syap_ds_detailed)
     SELECT $1::VARCHAR(100), $2::VARCHAR(150)
     WHERE NOT EXISTS (
       SELECT 1 FROM system_applications WHERE syap_nm_application = $1::VARCHAR(100)
     )`,
    [name, detail]
  );
  await query(
    `UPDATE system_applications
     SET syap_ds_detailed = $2::VARCHAR(150)
     WHERE syap_nm_application = $1::VARCHAR(100)`,
    [name, detail]
  );
}

(async () => {
  await ensureApp('new-customer.html', 'Customer_New');
  await ensureApp('search-customer.html', 'Customer_Search');

  // Copy grants from customer.html to the split pages when missing.
  await query(`
    INSERT INTO user_applications (id_funcionario, syap_cd_seq, access_mode)
    SELECT ua.id_funcionario, neo.syap_cd_seq, ua.access_mode
    FROM user_applications ua
    JOIN system_applications old ON old.syap_cd_seq = ua.syap_cd_seq
      AND old.syap_nm_application = 'customer.html'
    JOIN system_applications neo ON neo.syap_nm_application IN ('new-customer.html', 'search-customer.html')
    WHERE NOT EXISTS (
      SELECT 1 FROM user_applications x
      WHERE x.id_funcionario = ua.id_funcionario
        AND x.syap_cd_seq = neo.syap_cd_seq
    )
  `);

  console.log('✅ Customer apps ensured');
  await pool.end();
})().catch(async (error) => {
  console.error('❌', error.message);
  try { await pool.end(); } catch { /* ignore */ }
  process.exit(1);
});
