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
const APP_TIMEZONE = String(process.env.APP_TIMEZONE || 'Australia/Sydney').trim() || 'Australia/Sydney';

function ensurePhotoDir() {
  if (!fs.existsSync(PHOTO_DIR)) {
    fs.mkdirSync(PHOTO_DIR, { recursive: true });
  }
}

function hasStoredPhoto(row) {
  if (!row) return false;
  if (row.has_photo === true || row.has_photo === 't') return true;
  if (row.photo_data != null && row.photo_data.length) return true;
  return Boolean(row.photo_path && String(row.photo_path).trim());
}

function publicPhotoUrl(id) {
  return `/api/packing-and-send/${id}/photo`;
}

function resolveUnitCounts(row) {
  const itemTotal = row.item_total != null ? Number(row.item_total) : 0;
  if (itemTotal > 0) {
    return {
      palletCount: Number(row.pallet_count) || 0,
      skidCount: Number(row.skid_count) || 0,
      boxCount: Number(row.box_count) || 0
    };
  }
  // No dimension rows (e.g. Aus Post XS/S/M): fall back to header pack_type × pack_count.
  const qty = Math.max(0, Number(row.pack_count) || 0);
  const type = String(row.pack_type || '').trim().toLowerCase();
  return {
    palletCount: type === 'pallet' ? qty : 0,
    skidCount: type === 'skid' ? qty : 0,
    boxCount: type === 'box' ? qty : 0
  };
}

function mapHeader(row) {
  if (!row) return null;
  const units = resolveUnitCounts(row);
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
    palletCount: units.palletCount,
    skidCount: units.skidCount,
    boxCount: units.boxCount,
    photoUrl: hasStoredPhoto(row) ? publicPhotoUrl(row.id) : null,
    trackingNumber: row.tracking_number,
    freightAmount: row.freight_amount != null ? Number(row.freight_amount) : null,
    transport: row.transport,
    parcelSize: row.parcel_size || null,
    express: row.express_post === true || row.express_post === 't',
    notes: row.notes,
    createdBy: row.created_by || null,
    createdByName: resolveCreatedByName(row),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function resolveCreatedByName(row) {
  if (!row) return null;
  const fromJoin = row.created_by_name != null ? String(row.created_by_name).trim() : '';
  if (fromJoin) return fromJoin;
  const key = row.created_by != null ? String(row.created_by).trim() : '';
  if (!key) return null;
  if (key.toLowerCase() === 'root') return 'Root';
  return key;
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

function parseBooleanFlag(value) {
  if (value === true || value === 1) return true;
  const raw = String(value == null ? '' : value).trim().toLowerCase();
  return raw === 'true' || raw === '1' || raw === 'yes' || raw === 'on';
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

function parsePhotoDataUrl(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  const mimeType = match[1];
  const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
  return {
    mimeType,
    ext,
    buffer: Buffer.from(match[2], 'base64')
  };
}

function writePhotoToDisk(packingId, parsed) {
  if (!parsed?.buffer) return null;
  ensurePhotoDir();
  const fileName = `${packingId}.${parsed.ext || 'jpg'}`;
  fs.writeFileSync(path.join(PHOTO_DIR, fileName), parsed.buffer);
  return `/uploads/packing-photos/${fileName}`;
}

function mimeFromPath(photoPath) {
  const lower = String(photoPath || '').toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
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
  await query(`
    ALTER TABLE ${TABLE}
    ADD COLUMN IF NOT EXISTS photo_data BYTEA
  `);
  await query(`
    ALTER TABLE ${TABLE}
    ADD COLUMN IF NOT EXISTS photo_mime VARCHAR(40)
  `);
  await query(`
    ALTER TABLE ${TABLE}
    ADD COLUMN IF NOT EXISTS express_post BOOLEAN NOT NULL DEFAULT FALSE
  `);
}

const HEADER_SELECT = `
  p.id, p.picking_number, p.customer_code, p.customer_reference, p.so_number,
  p.deliver_to_address, p.pack_type, p.pack_count, p.photo_path,
  p.tracking_number, p.freight_amount, p.transport, p.parcel_size, p.express_post, p.notes,
  p.created_by, p.created_at, p.updated_at,
  (p.photo_data IS NOT NULL OR (p.photo_path IS NOT NULL AND BTRIM(p.photo_path) <> '')) AS has_photo,
  c.cust_nm_customer AS customer_name,
  COALESCE(NULLIF(BTRIM(f.nome), ''), NULLIF(BTRIM(f.email), '')) AS created_by_name,
  COALESCE(ic.item_total, 0) AS item_total,
  COALESCE(ic.pallet_count, 0) AS pallet_count,
  COALESCE(ic.skid_count, 0) AS skid_count,
  COALESCE(ic.box_count, 0) AS box_count
`;

const HEADER_FROM = `
  FROM ${TABLE} p
  LEFT JOIN customer c
    ON p.customer_code IS NOT NULL
   AND TRIM(p.customer_code) <> ''
   AND UPPER(TRIM(c.cust_cd_code)) = UPPER(TRIM(p.customer_code))
  LEFT JOIN funcionarios f
    ON p.created_by IS NOT NULL
   AND TRIM(p.created_by) <> ''
   AND LOWER(TRIM(p.created_by)) <> 'root'
   AND f.id::text = TRIM(p.created_by)
  LEFT JOIN (
    SELECT
      packing_id,
      COUNT(*)::int AS item_total,
      -- Postgres ~* uses POSIX regex: \\b is NOT a word boundary (use ^ / \\y).
      COUNT(*) FILTER (WHERE label ~* '^[[:space:]]*pallet([[:space:]]|$)')::int AS pallet_count,
      COUNT(*) FILTER (WHERE label ~* '^[[:space:]]*skid([[:space:]]|$)')::int AS skid_count,
      COUNT(*) FILTER (WHERE label ~* '^[[:space:]]*box([[:space:]]|$)')::int AS box_count
    FROM ${ITEM_TABLE}
    GROUP BY packing_id
  ) ic ON ic.packing_id = p.id
`;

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
      // Compare calendar day in app timezone (UTC::date shifts to "yesterday" in Sydney evenings/mornings).
      where.push(`(p.created_at AT TIME ZONE $${idx++})::date = $${idx++}::date`);
      values.push(APP_TIMEZONE, day);
    }
  }

  const sql = `
    SELECT ${HEADER_SELECT}
    ${HEADER_FROM}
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
    `SELECT ${HEADER_SELECT}
     ${HEADER_FROM}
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

async function getPhoto(id) {
  await ensureTables();
  const result = await query(
    `SELECT photo_data, photo_mime, photo_path FROM ${TABLE} WHERE id = $1`,
    [id]
  );
  const row = result.rows[0];
  if (!row) return null;

  if (row.photo_data && row.photo_data.length) {
    const buffer = Buffer.isBuffer(row.photo_data) ? row.photo_data : Buffer.from(row.photo_data);
    return {
      buffer,
      mimeType: row.photo_mime || mimeFromPath(row.photo_path) || 'image/jpeg'
    };
  }

  if (row.photo_path) {
    const fileName = path.basename(String(row.photo_path));
    if (fileName && !fileName.includes('..') && !fileName.startsWith('db:')) {
      const fullPath = path.join(PHOTO_DIR, fileName);
      if (fs.existsSync(fullPath)) {
        return {
          buffer: fs.readFileSync(fullPath),
          mimeType: row.photo_mime || mimeFromPath(row.photo_path)
        };
      }
    }
  }

  return null;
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
  const expressPost = transport === 'australia_post' ? parseBooleanFlag(data.express) : false;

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
  let photoData = null;
  let photoMime = null;
  if (shouldPersistPhoto(data)) {
    const parsed = parsePhotoDataUrl(data.photoDataUrl);
    if (parsed) {
      photoData = parsed.buffer;
      photoMime = parsed.mimeType;
      try {
        photoPath = writePhotoToDisk(id, parsed);
      } catch (_) {
        photoPath = publicPhotoUrl(id);
      }
    }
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
        deliver_to_address, pack_type, pack_count, photo_path, photo_data, photo_mime,
        tracking_number, freight_amount, transport, parcel_size, express_post, notes, created_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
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
        photoData,
        photoMime,
        data.trackingNumber ? String(data.trackingNumber).trim().substring(0, 80) : null,
        parseNumber(data.freightAmount),
        transport,
        parcelSize,
        expressPost,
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
  const expressPost = transport === 'australia_post'
    ? (data.express != null ? parseBooleanFlag(data.express) : Boolean(existing.express))
    : false;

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

  const photoMeta = await query(
    `SELECT photo_path, photo_mime FROM ${TABLE} WHERE id = $1`,
    [id]
  );
  let photoPath = photoMeta.rows[0]?.photo_path || null;
  let photoData = null;
  let photoMime = photoMeta.rows[0]?.photo_mime || null;
  let replacePhoto = false;
  if (shouldPersistPhoto(data)) {
    const parsed = parsePhotoDataUrl(data.photoDataUrl);
    if (parsed) {
      replacePhoto = true;
      photoData = parsed.buffer;
      photoMime = parsed.mimeType;
      try {
        photoPath = writePhotoToDisk(id, parsed) || photoPath;
      } catch (_) {
        photoPath = publicPhotoUrl(id);
      }
    }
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
           photo_data = CASE WHEN $15::boolean THEN $16::bytea ELSE photo_data END,
           photo_mime = CASE WHEN $15::boolean THEN $17 ELSE photo_mime END,
           tracking_number = $10,
           freight_amount = $11,
           transport = $12,
           parcel_size = $13,
           notes = $14,
           express_post = $18,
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
          : existing.notes,
        replacePhoto,
        replacePhoto ? photoData : null,
        replacePhoto ? photoMime : null,
        expressPost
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

  const meta = await query(`SELECT photo_path FROM ${TABLE} WHERE id = $1`, [id]);
  const photoPath = meta.rows[0]?.photo_path || null;

  await query(`DELETE FROM ${TABLE} WHERE id = $1`, [id]);

  if (photoPath) {
    try {
      const fileName = path.basename(String(photoPath));
      if (fileName && !fileName.includes('..') && !fileName.startsWith('db:')) {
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
  getPhoto,
  create,
  update,
  remove,
  PACK_TYPES: Array.from(PACK_TYPES),
  TRANSPORTS: Array.from(TRANSPORTS),
  AUS_POST_SIZES: Array.from(AUS_POST_SIZES)
};
