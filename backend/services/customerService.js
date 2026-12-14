const { query } = require('../config/database');

const TABLE = 'customer';

function mapRow(row) {
  if (!row) return null;
  return {
    custCdId: row.cust_cd_id != null ? parseInt(row.cust_cd_id, 10) : null,
    custNmCustomer: row.cust_nm_customer != null ? String(row.cust_nm_customer).trim() : null,
    custCdCode: row.cust_cd_code != null ? String(row.cust_cd_code).trim() : null,
    custDsAddress: row.cust_ds_address != null ? String(row.cust_ds_address).trim() : null,
    custDsRegion: row.cust_ds_region != null ? String(row.cust_ds_region).trim() : null,
    custDsPhone: row.cust_ds_phone != null ? String(row.cust_ds_phone).trim() : null,
    custDsCategory: row.cust_ds_category != null ? String(row.cust_ds_category).trim() : null
  };
}

function normalizePayload(data = {}) {
  const name = data.custNmCustomer != null && String(data.custNmCustomer).trim()
    ? String(data.custNmCustomer).trim().substring(0, 100)
    : null;
  const code = data.custCdCode != null && String(data.custCdCode).trim()
    ? String(data.custCdCode).trim().substring(0, 20)
    : null;
  const address = data.custDsAddress != null && String(data.custDsAddress).trim()
    ? String(data.custDsAddress).trim().substring(0, 100)
    : '';
  const region = data.custDsRegion != null && String(data.custDsRegion).trim()
    ? String(data.custDsRegion).trim().substring(0, 20)
    : null;
  const phone = data.custDsPhone != null && String(data.custDsPhone).trim()
    ? String(data.custDsPhone).trim().substring(0, 30)
    : null;
  const category = data.custDsCategory != null && String(data.custDsCategory).trim()
    ? String(data.custDsCategory).trim().substring(0, 20)
    : null;
  return { name, code, address, region, phone, category };
}

async function list(filters = {}) {
  const whereClauses = [];
  const values = [];
  let idx = 1;

  if (filters.custNmCustomer && String(filters.custNmCustomer).trim()) {
    whereClauses.push(`cust_nm_customer ILIKE $${idx++}`);
    values.push(`%${String(filters.custNmCustomer).trim()}%`);
  }
  if (filters.custCdCode && String(filters.custCdCode).trim()) {
    whereClauses.push(`cust_cd_code ILIKE $${idx++}`);
    values.push(`%${String(filters.custCdCode).trim()}%`);
  }
  if (filters.custDsRegion && String(filters.custDsRegion).trim()) {
    whereClauses.push(`cust_ds_region ILIKE $${idx++}`);
    values.push(`%${String(filters.custDsRegion).trim()}%`);
  }
  if (filters.custDsPhone && String(filters.custDsPhone).trim()) {
    whereClauses.push(`cust_ds_phone ILIKE $${idx++}`);
    values.push(`%${String(filters.custDsPhone).trim()}%`);
  }
  if (filters.custDsCategory && String(filters.custDsCategory).trim()) {
    whereClauses.push(`cust_ds_category ILIKE $${idx++}`);
    values.push(`%${String(filters.custDsCategory).trim()}%`);
  }

  const where = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const sql = `
    SELECT cust_cd_id, cust_nm_customer, cust_cd_code, cust_ds_address,
           cust_ds_region, cust_ds_phone, cust_ds_category
    FROM ${TABLE}
    ${where}
    ORDER BY cust_nm_customer NULLS LAST, cust_cd_id
  `;

  try {
    const result = await query(sql, values);
    return (result.rows || []).map(mapRow);
  } catch (error) {
    console.error('❌ Error listing customers:', error);
    throw new Error(`Error listing customers: ${error.message}`);
  }
}

async function getById(id) {
  const custCdId = Number.parseInt(id, 10);
  if (!Number.isInteger(custCdId) || custCdId <= 0) return null;
  const result = await query(
    `SELECT cust_cd_id, cust_nm_customer, cust_cd_code, cust_ds_address,
            cust_ds_region, cust_ds_phone, cust_ds_category
     FROM ${TABLE}
     WHERE cust_cd_id = $1`,
    [custCdId]
  );
  return mapRow(result.rows[0]);
}

async function getByCode(code) {
  const cleaned = String(code || '').trim();
  if (!cleaned) return null;
  const result = await query(
    `SELECT cust_cd_id, cust_nm_customer, cust_cd_code, cust_ds_address,
            cust_ds_region, cust_ds_phone, cust_ds_category
     FROM ${TABLE}
     WHERE UPPER(TRIM(cust_cd_code)) = UPPER($1)
     LIMIT 1`,
    [cleaned]
  );
  return mapRow(result.rows[0]);
}

/**
 * If customer exists and master address is empty, fill it from picking-note OCR.
 * @returns {Promise<{ updated: boolean, reason: string, customer?: object }>}
 */
async function fillAddressIfEmpty(customerCode, address) {
  const code = String(customerCode || '').trim();
  const nextAddress = String(address || '').trim().replace(/\s+/g, ' ').substring(0, 100);
  if (!code || nextAddress.length < 8) {
    return { updated: false, reason: 'missing_data' };
  }

  const customer = await getByCode(code);
  if (!customer) return { updated: false, reason: 'not_found' };

  const current = customer.custDsAddress != null ? String(customer.custDsAddress).trim() : '';
  if (current) return { updated: false, reason: 'has_address', customer };

  const updated = await update(customer.custCdId, { custDsAddress: nextAddress });
  return { updated: true, reason: 'filled', customer: updated };
}

async function create(data) {
  const { name, code, address, region, phone, category } = normalizePayload(data);
  if (!name && !code) throw new Error('Customer name or code is required.');

  try {
    const result = await query(
      `INSERT INTO ${TABLE}
        (cust_nm_customer, cust_cd_code, cust_ds_address, cust_ds_region, cust_ds_phone, cust_ds_category)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [name, code, address, region, phone, category]
    );
    return mapRow(result.rows[0]);
  } catch (error) {
    if (error.code === '23505') throw new Error('Customer code already exists.');
    console.error('❌ Error creating customer:', error);
    throw new Error(`Error creating customer: ${error.message}`);
  }
}

async function update(id, data) {
  const existing = await getById(id);
  if (!existing) throw new Error('Customer not found.');

  const { name, code, address, region, phone, category } = normalizePayload({
    custNmCustomer: data.custNmCustomer != null ? data.custNmCustomer : existing.custNmCustomer,
    custCdCode: data.custCdCode != null ? data.custCdCode : existing.custCdCode,
    custDsAddress: data.custDsAddress != null ? data.custDsAddress : existing.custDsAddress,
    custDsRegion: data.custDsRegion != null ? data.custDsRegion : existing.custDsRegion,
    custDsPhone: data.custDsPhone != null ? data.custDsPhone : existing.custDsPhone,
    custDsCategory: data.custDsCategory != null ? data.custDsCategory : existing.custDsCategory
  });

  if (!name && !code) throw new Error('Customer name or code is required.');

  try {
    const result = await query(
      `UPDATE ${TABLE}
       SET cust_nm_customer = $2,
           cust_cd_code = $3,
           cust_ds_address = $4,
           cust_ds_region = $5,
           cust_ds_phone = $6,
           cust_ds_category = $7
       WHERE cust_cd_id = $1
       RETURNING *`,
      [existing.custCdId, name, code, address, region, phone, category]
    );
    return mapRow(result.rows[0]);
  } catch (error) {
    if (error.code === '23505') throw new Error('Customer code already exists.');
    console.error('❌ Error updating customer:', error);
    throw new Error(`Error updating customer: ${error.message}`);
  }
}

module.exports = { list, getById, getByCode, create, update, fillAddressIfEmpty };
