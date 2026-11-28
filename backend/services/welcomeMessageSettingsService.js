const { query } = require('../config/database');

const TABLE = 'welcome_message_settings';
const DEFAULT_MODULE_TITLE = 'Warehouse and Control Module';
const DEFAULT_MODULE_SUBTITLE = 'Manage products, locations, movements and warehouse operations.';
const TITLE_MAX = 120;
const SUBTITLE_MAX = 240;

let schemaReady = false;

async function columnExists(columnName) {
  const result = await query(
    `
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = $1
      AND column_name = $2
    LIMIT 1
    `,
    [TABLE, columnName]
  );
  return Boolean(result.rows[0]);
}

async function ensureSchema() {
  if (schemaReady) return;

  await query(`
    CREATE TABLE IF NOT EXISTS ${TABLE} (
      company_id UUID PRIMARY KEY REFERENCES company(id) ON DELETE CASCADE,
      module_title VARCHAR(120) NOT NULL DEFAULT '${DEFAULT_MODULE_TITLE.replace(/'/g, "''")}',
      module_subtitle VARCHAR(240) NOT NULL DEFAULT '${DEFAULT_MODULE_SUBTITLE.replace(/'/g, "''")}',
      show_bible_verse BOOLEAN NOT NULL DEFAULT FALSE,
      criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  if (!(await columnExists('show_bible_verse'))) {
    try {
      await query(`
        ALTER TABLE ${TABLE}
        ADD COLUMN show_bible_verse BOOLEAN NOT NULL DEFAULT FALSE
      `);
    } catch (error) {
      if (!(await columnExists('show_bible_verse'))) throw error;
    }
  }

  schemaReady = true;
}

function cleanText(value, fallback, max) {
  const text = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  if (!text) return fallback;
  return text.slice(0, max);
}

function toBool(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;
  const raw = String(value == null ? '' : value).trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on';
}

function mapRow(row) {
  return {
    companyId: row.company_id,
    moduleTitle: row.module_title || DEFAULT_MODULE_TITLE,
    moduleSubtitle: row.module_subtitle || DEFAULT_MODULE_SUBTITLE,
    showBibleVerse: Boolean(row.show_bible_verse),
    criadoEm: row.criado_em,
    atualizadoEm: row.atualizado_em
  };
}

function defaultSettings(companyId) {
  return {
    companyId,
    moduleTitle: DEFAULT_MODULE_TITLE,
    moduleSubtitle: DEFAULT_MODULE_SUBTITLE,
    showBibleVerse: false
  };
}

async function getSettings(companyId) {
  await ensureSchema();
  if (!companyId) throw new Error('Company is required.');

  const result = await query(
    `SELECT * FROM ${TABLE} WHERE company_id = $1`,
    [companyId]
  );
  if (!result.rows[0]) return defaultSettings(companyId);
  return mapRow(result.rows[0]);
}

async function updateSettings(companyId, payload = {}) {
  await ensureSchema();
  if (!companyId) throw new Error('Company is required.');

  const moduleTitle = cleanText(payload.moduleTitle, DEFAULT_MODULE_TITLE, TITLE_MAX);
  const moduleSubtitle = cleanText(payload.moduleSubtitle, DEFAULT_MODULE_SUBTITLE, SUBTITLE_MAX);
  const showBibleVerse = toBool(payload.showBibleVerse);

  await query(
    `
    INSERT INTO ${TABLE} (company_id, module_title, module_subtitle, show_bible_verse, atualizado_em)
    VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
    ON CONFLICT (company_id)
    DO UPDATE SET
      module_title = EXCLUDED.module_title,
      module_subtitle = EXCLUDED.module_subtitle,
      show_bible_verse = EXCLUDED.show_bible_verse,
      atualizado_em = CURRENT_TIMESTAMP
    `,
    [companyId, moduleTitle, moduleSubtitle, showBibleVerse]
  );

  return getSettings(companyId);
}

module.exports = {
  DEFAULT_MODULE_TITLE,
  DEFAULT_MODULE_SUBTITLE,
  ensureSchema,
  getSettings,
  updateSettings
};
