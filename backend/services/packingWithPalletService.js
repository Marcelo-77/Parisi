const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { query, getClient } = require('../config/database');

const TABLE = 'packing_with_pallet';
const ITEM_TABLE = 'packing_with_pallet_item';
const PHOTO_DIR = path.join(__dirname, '..', 'uploads', 'packing-photos');
const PACK_TYPES = new Set(['box', 'pallet', 'skid']);
const TRANSPORTS = new Set(['allied', 'australia_post', 'fastway', 'others']);
const AUS_POST_SIZES = new Set(['extra_small', 'small', 'medium', 'box']);

function ensurePhotoDir() {
  if (!fs.existsSync(PHOTO_DIR)) {
    fs.mkdirSync(PHOTO_DIR, { recursive: true });
  }
}

function mapHeader(row) {
  if (!row) return null;
  return {
    id: row.id,
    pickingNumber: row.picking_number,
    customerCode: row.customer_code,
    customerName: row.customer_name != null ? String(row.customer_name).trim() : null,
    customerReference: row.customer_reference,
    soNumber: row.so_number,
    deliverToAddress: row.deliver_to_address,
    packType: row.pack_type,
    packCount: row.pack_count != null ? Number(row.pack_count) : null,
    photoUrl: row.photo_path || null,
    trackingNumber: row.tracking_number,
    freightAmount: row.freight_amount != null ? Number(row.freight_amount) : null,
    transport: row.transport,
    parcelSize: row.parcel_size || null,
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapItem(row) {
  if (!row) return null;
  return {
    id: row.id != null ? Number(row.id) : null,
    packingId: row.packing_id,
    lineNo: row.line_no != null ? Number(row.line_no) : null,
    label: row.label,
    lengthCm: row.length_cm != null ? Number(row.length_cm) : null,
    widthCm: row.width_cm != null ? Number(row.width_cm) : null,
    heightCm: row.height_cm != null ? Number(row.height_cm) : null,
    weightKg: row.weight_kg != null ? Number(row.weight_kg) : null,
    notes: row.notes
  };
}

function normalizePackType(value) {
  const type = String(value || '').trim().toLowerCase();
  return PACK_TYPES.has(type) ? type : null;
}

function normalizeTransport(value) {
  if (value == null || String(value).trim() === '') return null;
  const transport = String(value).trim().toLowerCase().replace(/\s+/g, '_');
  if (transport === 'australia-post' || transport === 'australiapost') return 'australia_post';
  return TRANSPORTS.has(transport) ? transport : null;
}

function normalizeParcelSize(value) {
  if (value == null || String(value).trim() === '') return null;
  const size = String(value).trim().toLowerCase().replace(/\s+/g, '_');
  if (size === 'extrasmall' || size === 'xs') return 'extra_small';
  return AUS_POST_SIZES.has(size) ? size : null;
}

function parcelSizeNeedsDimensions(size) {
  return normalizeParcelSize(size) === 'box';
}

function parseNumber(value) {
  if (value == null || value === '') return null;
  const n = Number(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function normalizeItems(items) {
  const list = Array.isArray(items) ? items : [];
  return list
    .map((item, index) => ({
      lineNo: index + 1,
      label: item.label != null && String(item.label).trim()
        ? String(item.label).trim().substring(0, 40)
        : `Unit ${index + 1}`,
      lengthCm: parseNumber(item.lengthCm),
      widthCm: parseNumber(item.widthCm),
      heightCm: parseNumber(item.heightCm),
      weightKg: parseNumber(item.weightKg),
      notes: item.notes != null && String(item.notes).trim()
        ? String(item.notes).trim().substring(0, 200)
        : null
    }))
    .filter((item) =>
      item.lengthCm != null || item.widthCm != null || item.heightCm != null || item.weightKg != null
    );
}

function savePhotoDataUrl(dataUrl, packingId) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  const ext = match[1].includes('png') ? 'png' : match[1].includes('webp') ? 'webp' : 'jpg';
  ensurePhotoDir();
  const fileName = `${packingId}.${ext}`;
  const fullPath = path.join(PHOTO_DIR, fileName);
  fs.writeFileSync(fullPath, Buffer.from(match[2], 'base64'));
  return `/uploads/packing-photos/${fileName}`;
}

/** Store photo only for Product. Never store Picking note photos. */
function shouldPersistPhoto(data) {
  const kind = String(data?.photoKind || '').trim().toLowerCase();
  if (kind !== 'product') return false;
  if (data?.storePhoto === false || data?.storePhoto === 'false') return false;
  return Boolean(data?.photoDataUrl);
}

async function ensureTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS ${TABLE} (
      id UUID PRIMARY KEY,
      picking_number VARCHAR(40) NOT NULL,
      customer_code VARCHAR(40),
      customer_reference VARCHAR(80),
      so_number VARCHAR(40),
      deliver_to_address TEXT,
      pack_type VARCHAR(20) NOT NULL,
      pack_count INTEGER,
      photo_path VARCHAR(255),
      tracking_number VARCHAR(80),
      transport VARCHAR(40),
      notes TEXT,
      created_by VARCHAR(100),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS ${ITEM_TABLE} (
      id BIGSERIAL PRIMARY KEY,
      packing_id UUID NOT NULL REFERENCES ${TABLE}(id) ON DELETE CASCADE,
      line_no INTEGER NOT NULL,
      label VARCHAR(40),
      length_cm NUMERIC(10,2),
      width_cm NUMERIC(10,2),
      height_cm NUMERIC(10,2),
      weight_kg NUMERIC(10,2),
      notes VARCHAR(200)
    )
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_packing_with_pallet_picking
    ON ${TABLE} (picking_number)
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_packing_with_pallet_customer
    ON ${TABLE} (customer_code)
  `);
  await query(`
    CREATE INDEX IF NOT EXISTS idx_packing_with_pallet_created
    ON ${TABLE} (created_at)
  `);
  await query(`
    ALTER TABLE ${TABLE}
    ADD COLUMN IF NOT EXISTS freight_amount NUMERIC(12,2)
  `);
  await query(`
    ALTER TABLE ${TABLE}
    ADD COLUMN IF NOT EXISTS parcel_size VARCHAR(20)
  `);
}

async function list(filters = {}) {
  await ensureTables();
  const where = [];
  const values = [];
  let idx = 1;

  if (filters.pickingNumber) {
    where.push(`p.picking_number ILIKE $${idx++}`);
    values.push(`%${String(filters.pickingNumber).trim()}%`);
  }
  if (filters.customerCode) {
    where.push(`p.customer_code ILIKE $${idx++}`);
    values.push(`%${String(filters.customerCode).trim()}%`);
  }
  if (filters.transport) {
    const transport = normalizeTransport(filters.transport);
    if (transport) {
      where.push(`p.transport = $${idx++}`);
      values.push(transport);
    }
  }
  if (filters.packType) {
    const packType = normalizePackType(filters.packType);
    if (packType) {
      where.push(`p.pack_type = $${idx++}`);
      values.push(packType);
    }
  }
  if (filters.trackingNumber) {
    where.push(`p.tracking_number ILIKE $${idx++}`);
    values.push(`%${String(filters.trackingNumber).trim()}%`);
  }
  if (filters.uploadDate) {
    const day = String(filters.uploadDate).trim().slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      where.push(`p.created_at::date = $${idx++}::date`);
      values.push(day);
    }
  }

  const sql = `
    SELECT p.*, c.cust_nm_customer AS customer_name
    FROM ${TABLE} p
    LEFT JOIN customer c
      ON p.customer_code IS NOT NULL
     AND TRIM(p.customer_code) <> ''
     AND UPPER(TRIM(c.cust_cd_code)) = UPPER(TRIM(p.customer_code))
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY p.created_at DESC
    LIMIT 200
  `;
  const result = await query(sql, values);
  return (result.rows || []).map(mapHeader);
}

async function getById(id) {
  await ensureTables();
  const header = await query(
    `SELECT p.*, c.cust_nm_customer AS customer_name
     FROM ${TABLE} p
     LEFT JOIN customer c
       ON p.customer_code IS NOT NULL
      AND TRIM(p.customer_code) <> ''
      AND UPPER(TRIM(c.cust_cd_code)) = UPPER(TRIM(p.customer_code))
     WHERE p.id = $1`,
    [id]
  );
  const mapped = mapHeader(header.rows[0]);
  if (!mapped) return null;
  const items = await query(
    `SELECT * FROM ${ITEM_TABLE} WHERE packing_id = $1 ORDER BY line_no, id`,
    [id]
  );
  mapped.items = (items.rows || []).map(mapItem);
  return mapped;
}

async function create(data, userKey) {
  await ensureTables();
  const pickingNumber = String(data.pickingNumber || '').trim().substring(0, 40);
  if (!pickingNumber) throw new Error('Picking number is required.');

  const transport = normalizeTransport(data.transport);
  const parcelSize = transport === 'australia_post' ? normalizeParcelSize(data.parcelSize) : null;
  if (transport === 'australia_post' && !parcelSize) {
    throw new Error('Australia Post size is required (Extra Small, Small, Medium or Box).');
  }

  let packType = normalizePackType(data.packType);
  if (transport === 'australia_post') packType = 'box';
  if (!packType) throw new Error('Pack type must be box, pallet or skid.');

  const needsDims = !(transport === 'australia_post' && parcelSize && !parcelSizeNeedsDimensions(parcelSize));
  const items = needsDims ? normalizeItems(data.items) : [];
  if (needsDims && !items.length) {
    throw new Error('At least one dimension row is required.');
  }

  const id = crypto.randomUUID();
  let photoPath = null;
  if (shouldPersistPhoto(data)) {
    photoPath = savePhotoDataUrl(data.photoDataUrl, id);
  }

  const packCount = parseNumber(data.packCount) != null
    ? Math.max(1, Math.round(parseNumber(data.packCount)))
    : (items.length || 1);

  const client = await getClient();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO ${TABLE} (
        id, picking_number, customer_code, customer_reference, so_number,
        deliver_to_address, pack_type, pack_count, photo_path,
        tracking_number, freight_amount, transport, parcel_size, notes, created_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        id,
        pickingNumber,
        data.customerCode ? String(data.customerCode).trim().substring(0, 40) : null,
        data.customerReference ? String(data.customerReference).trim().substring(0, 80) : null,
        data.soNumber ? String(data.soNumber).trim().substring(0, 40) : null,
        data.deliverToAddress ? String(data.deliverToAddress).trim() : null,
        packType,
        packCount,
        photoPath,
        data.trackingNumber ? String(data.trackingNumber).trim().substring(0, 80) : null,
        parseNumber(data.freightAmount),
        transport,
        parcelSize,
        data.notes ? String(data.notes).trim() : null,
        userKey || null
      ]
    );

    for (const item of items) {
      await client.query(
        `INSERT INTO ${ITEM_TABLE}
          (packing_id, line_no, label, length_cm, width_cm, height_cm, weight_kg, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [id, item.lineNo, item.label, item.lengthCm, item.widthCm, item.heightCm, item.weightKg, item.notes]
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  return getById(id);
}

async function update(id, data) {
  await ensureTables();
  const existing = await getById(id);
  if (!existing) throw new Error('Packing record not found.');

  const transport = data.transport != null
    ? normalizeTransport(data.transport)
    : existing.transport;
  let parcelSize = existing.parcelSize || null;
  if (data.parcelSize != null || data.transport != null) {
    parcelSize = transport === 'australia_post'
      ? normalizeParcelSize(data.parcelSize != null ? data.parcelSize : existing.parcelSize)
      : null;
  }
  if (transport === 'australia_post' && !parcelSize) {
    throw new Error('Australia Post size is required (Extra Small, Small, Medium or Box).');
  }

  let packType = data.packType != null ? normalizePackType(data.packType) : existing.packType;
  if (transport === 'australia_post') packType = 'box';
  if (!packType) throw new Error('Pack type must be box, pallet or skid.');

  const needsDims = !(transport === 'australia_post' && parcelSize && !parcelSizeNeedsDimensions(parcelSize));
  let items;
  if (data.items != null) {
    items = needsDims ? normalizeItems(data.items) : [];
  } else if (!needsDims) {
    items = [];
  } else {
    items = existing.items || [];
  }
  if (needsDims && data.items != null && !items.length) {
    throw new Error('At least one dimension row is required.');
  }

  let photoPath = existing.photoUrl;
  if (shouldPersistPhoto(data)) {
    photoPath = savePhotoDataUrl(data.photoDataUrl, id) || photoPath;
  }

  const packCount = data.packCount != null
    ? Math.max(1, Math.round(parseNumber(data.packCount) || 1))
    : (items.length || existing.packCount || 1);

  const client = await getClient();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE ${TABLE}
       SET picking_number = $2,
           customer_code = $3,
           customer_reference = $4,
           so_number = $5,
           deliver_to_address = $6,
           pack_type = $7,
           pack_count = $8,
           photo_path = $9,
           tracking_number = $10,
           freight_amount = $11,
           transport = $12,
           parcel_size = $13,
           notes = $14,
           updated_at = NOW()
       WHERE id = $1`,
      [
        id,
        data.pickingNumber != null
          ? String(data.pickingNumber).trim().substring(0, 40)
          : existing.pickingNumber,
        data.customerCode != null
          ? (String(data.customerCode).trim().substring(0, 40) || null)
          : existing.customerCode,
        data.customerReference != null
          ? (String(data.customerReference).trim().substring(0, 80) || null)
          : existing.customerReference,
        data.soNumber != null
          ? (String(data.soNumber).trim().substring(0, 40) || null)
          : existing.soNumber,
        data.deliverToAddress != null
          ? (String(data.deliverToAddress).trim() || null)
          : existing.deliverToAddress,
        packType,
        packCount,
        photoPath,
        data.trackingNumber != null
          ? (String(data.trackingNumber).trim().substring(0, 80) || null)
          : existing.trackingNumber,
        data.freightAmount != null
          ? parseNumber(data.freightAmount)
          : existing.freightAmount,
        transport,
        parcelSize,
        data.notes != null
          ? (String(data.notes).trim() || null)
          : existing.notes
      ]
    );

    if (data.items != null || !needsDims) {
      await client.query(`DELETE FROM ${ITEM_TABLE} WHERE packing_id = $1`, [id]);
      for (const item of items) {
        await client.query(
          `INSERT INTO ${ITEM_TABLE}
            (packing_id, line_no, label, length_cm, width_cm, height_cm, weight_kg, notes)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [id, item.lineNo, item.label, item.lengthCm, item.widthCm, item.heightCm, item.weightKg, item.notes]
        );
      }
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  return getById(id);
}

async function remove(id) {
  await ensureTables();
  const existing = await getById(id);
  if (!existing) throw new Error('Packing record not found.');

  await query(`DELETE FROM ${TABLE} WHERE id = $1`, [id]);

  if (existing.photoUrl) {
    try {
      const fileName = path.basename(String(existing.photoUrl));
      if (fileName && !fileName.includes('..')) {
        const fullPath = path.join(PHOTO_DIR, fileName);
        if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
      }
    } catch (_) {
      // Photo cleanup is best-effort.
    }
  }

  return existing;
}

module.exports = {
  ensureTables,
  list,
  getById,
  create,
  update,
  remove,
  PACK_TYPES: Array.from(PACK_TYPES),
  TRANSPORTS: Array.from(TRANSPORTS),
  AUS_POST_SIZES: Array.from(AUS_POST_SIZES)
};
