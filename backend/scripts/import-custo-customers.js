/**
 * Replace customer table with CUSTO.xls data.
 * Maps: Cust Code, Customer Name, Region, Phone, Category. Address left empty.
 *
 * Usage: node scripts/import-custo-customers.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', 'config.env') });
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const { query, pool } = require('../config/database');

const XLS_PATH = path.join(__dirname, 'CUSTO.xls');

function cellText(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    // Excel may store phones as numbers; keep digits only as string.
    return String(Math.trunc(value));
  }
  const text = String(value).trim();
  return text || null;
}

function pick(row, names) {
  for (const name of names) {
    if (Object.prototype.hasOwnProperty.call(row, name) && row[name] != null && String(row[name]).trim() !== '') {
      return row[name];
    }
  }
  // Case-insensitive fallback
  const keys = Object.keys(row || {});
  for (const name of names) {
    const found = keys.find((key) => key.trim().toLowerCase() === String(name).toLowerCase());
    if (found && row[found] != null && String(row[found]).trim() !== '') return row[found];
  }
  return null;
}

async function ensureSchema() {
  await query(`ALTER TABLE customer ADD COLUMN IF NOT EXISTS cust_ds_region VARCHAR(20)`);
  await query(`ALTER TABLE customer ADD COLUMN IF NOT EXISTS cust_ds_phone VARCHAR(30)`);
  await query(`ALTER TABLE customer ADD COLUMN IF NOT EXISTS cust_ds_category VARCHAR(20)`);
  await query(`ALTER TABLE customer ALTER COLUMN cust_nm_customer TYPE VARCHAR(100)`);
}

async function main() {
  if (!fs.existsSync(XLS_PATH)) {
    throw new Error(`File not found: ${XLS_PATH}`);
  }

  await ensureSchema();

  const workbook = XLSX.readFile(XLS_PATH);
  const sheetName = workbook.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '' });
  if (!rows.length) throw new Error('CUSTO.xls has no data rows');

  const customers = [];
  const seen = new Set();
  for (const row of rows) {
    const code = cellText(pick(row, ['Cust Code', 'CustCode', 'cust code']));
    const name = cellText(pick(row, ['Customer Name', 'CustomerName', 'customer name']));
    const region = cellText(pick(row, ['Region', 'region']));
    const phone = cellText(pick(row, ['Phone', 'phone']));
    const category = cellText(pick(row, ['Category', 'category']));
    if (!code || !name) continue;
    const key = code.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    customers.push({
      code: code.substring(0, 20),
      name: name.substring(0, 100),
      region: region ? region.substring(0, 20) : null,
      phone: phone ? phone.substring(0, 30) : null,
      category: category ? category.substring(0, 20) : null
    });
  }

  if (!customers.length) throw new Error('No valid customers found in CUSTO.xls');

  await query('BEGIN');
  try {
    // Keep movement rows valid after customer wipe.
    await query('UPDATE movement SET cust_cd_id = NULL WHERE cust_cd_id IS NOT NULL');
    await query('DELETE FROM customer');
    await query('ALTER SEQUENCE customer_cust_cd_id_seq RESTART WITH 1');

    for (const customer of customers) {
      await query(
        `INSERT INTO customer
          (cust_nm_customer, cust_cd_code, cust_ds_address, cust_ds_region, cust_ds_phone, cust_ds_category)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [customer.name, customer.code, '', customer.region, customer.phone, customer.category]
      );
    }
    await query('COMMIT');
  } catch (error) {
    await query('ROLLBACK');
    throw error;
  }

  const count = await query('SELECT COUNT(*)::int AS total FROM customer');
  console.log(`✅ Imported ${customers.length} customers from CUSTO.xls (table now ${count.rows[0].total})`);
}

main()
  .catch((error) => {
    console.error('❌', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    try { await pool.end(); } catch { /* ignore */ }
  });
