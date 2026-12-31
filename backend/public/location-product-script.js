const API_BASE = (typeof window !== 'undefined' && window.location && window.location.origin) ? window.location.origin : 'http://localhost:3000';
const API_LOCATION_PRODUCT = API_BASE + '/api/location-product';
const API_LOCATIONS = API_BASE + '/api/locations';
const API_WAREHOUSE = API_BASE + '/api/warehouse';
const API_SITUATIONS = API_BASE + '/api/situations';

let records = [];
let locations = [];
let products = [];
let situations = [];
let loggedUserExportPrefix = null;

function escapeXml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatExportFileDate(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}`;
}

function formatExportDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function sanitizeFileNamePart(value) {
  return String(value == null ? '' : value)
    .trim()
    .toLowerCase()
    .replace(/@/g, '_at_')
    .replace(/[^a-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'user';
}

async function getLoggedUserExportPrefix() {
  if (loggedUserExportPrefix) return loggedUserExportPrefix;
  try {
    const res = await fetch('/api/auth/check');
    const data = await res.json();
    if (data.authenticated && data.user) {
      if (data.user.isRoot) loggedUserExportPrefix = 'root';
      else if (data.user.email) loggedUserExportPrefix = sanitizeFileNamePart(data.user.email);
      else loggedUserExportPrefix = 'user';
    } else {
      loggedUserExportPrefix = 'user';
    }
  } catch {
    loggedUserExportPrefix = 'user';
  }
  return loggedUserExportPrefix;
}

function getInsertedByName(record) {
  if (!record) return '';
  return record.usuarioInseriuNome || record.usuarioInseriu || record.usuario_inseriu_nome || record.usuario_inseriu || '';
}

function buildLocationProductExcelXml(list) {
  const headers = [
    'Location Code',
    'Product Code',
    'Qty Current',
    'Inserted By',
    'Date Time Last Update'
  ];
  const headerRow = headers.map((header) =>
    `<Cell><Data ss:Type="String">${escapeXml(header)}</Data></Cell>`
  ).join('');

  const dataRows = list.map((record) => {
    const qty = Number(record.quantityCurrent);
    const qtyCell = Number.isFinite(qty)
      ? `<Cell><Data ss:Type="Number">${qty}</Data></Cell>`
      : `<Cell><Data ss:Type="String">${escapeXml(record.quantityCurrent ?? 0)}</Data></Cell>`;
    const lastUpdate = record.lastUpdateDatetime || record.entryDatetime || '';
    return `<Row>${[
      `<Cell><Data ss:Type="String">${escapeXml(record.locationCode || '')}</Data></Cell>`,
      `<Cell><Data ss:Type="String">${escapeXml(record.productCode || '')}</Data></Cell>`,
      qtyCell,
      `<Cell><Data ss:Type="String">${escapeXml(getInsertedByName(record))}</Data></Cell>`,
      `<Cell><Data ss:Type="String">${escapeXml(formatExportDateTime(lastUpdate))}</Data></Cell>`
    ].join('')}</Row>`;
  }).join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="Location Product">
<Table ss:ExpandedColumnCount="${headers.length}" ss:ExpandedRowCount="${list.length + 1}">
<Column ss:Width="120"/>
<Column ss:Width="140"/>
<Column ss:Width="90"/>
<Column ss:Width="140"/>
<Column ss:Width="160"/>
<Row>${headerRow}</Row>
${dataRows}
</Table>
</Worksheet>
</Workbook>`;
}

async function downloadLocationProductExcel(list) {
  if (!list.length) {
    alert('No records to export. Adjust filters or run Search first.');
    return;
  }

  const userPrefix = await getLoggedUserExportPrefix();
  const xml = buildLocationProductExcelXml(list);
  const blob = new Blob(['\ufeff', xml], {
    type: 'application/vnd.ms-excel;charset=utf-8;'
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${userPrefix}-location-product-${formatExportFileDate(new Date())}.xls`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function setupHeaderDropdowns() {
  const usersMenuBtn = document.getElementById('usersMenuBtn');
  const usersDropdownMenu = document.getElementById('usersDropdownMenu');
  const productMenuBtn = document.getElementById('productMenuBtn');
  const productDropdownMenu = document.getElementById('productDropdownMenu');
  const applicationsMenuBtn = document.getElementById('applicationsMenuBtn');
  const applicationsDropdownMenu = document.getElementById('applicationsDropdownMenu');
  const locationMenuBtn = document.getElementById('locationMenuBtn');
  const locationDropdownMenu = document.getElementById('locationDropdownMenu');
  const locationProductMenuBtn = document.getElementById('locationProductMenuBtn');
  const locationProductDropdownMenu = document.getElementById('locationProductDropdownMenu');
  const movementMenuBtn = document.getElementById('movementMenuBtn');
  const movementDropdownMenu = document.getElementById('movementDropdownMenu');
  const pickingMenuBtn = document.getElementById('pickingMenuBtn');
  const pickingDropdownMenu = document.getElementById('pickingDropdownMenu');
  const customerMenuBtn = document.getElementById('customerMenuBtn');
  const customerDropdownMenu = document.getElementById('customerDropdownMenu');
  const helpMenuBtn = document.getElementById('helpMenuBtn');
  const helpDropdownMenu = document.getElementById('helpDropdownMenu');

  function closeAll() {
    [usersDropdownMenu, productDropdownMenu, applicationsDropdownMenu, locationDropdownMenu, locationProductDropdownMenu, movementDropdownMenu, pickingDropdownMenu, customerDropdownMenu, helpDropdownMenu].forEach(el => {
      if (el) el.setAttribute('aria-hidden', 'true');
    });
    [usersMenuBtn, productMenuBtn, applicationsMenuBtn, locationMenuBtn, locationProductMenuBtn, movementMenuBtn, pickingMenuBtn, customerMenuBtn, helpMenuBtn].forEach(el => {
      if (el) el.setAttribute('aria-expanded', 'false');
    });
  }
  if (usersMenuBtn && usersDropdownMenu) {
    usersMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeAll();
      const open = usersDropdownMenu.getAttribute('aria-hidden') !== 'true';
      usersDropdownMenu.setAttribute('aria-hidden', open ? 'true' : 'false');
      usersMenuBtn.setAttribute('aria-expanded', !open);
    });
  }
  if (productMenuBtn && productDropdownMenu) {
    productMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeAll();
      const open = productDropdownMenu.getAttribute('aria-hidden') !== 'true';
      productDropdownMenu.setAttribute('aria-hidden', open ? 'true' : 'false');
      productMenuBtn.setAttribute('aria-expanded', !open);
    });
  }
  if (applicationsMenuBtn && applicationsDropdownMenu) {
    applicationsMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeAll();
      const open = applicationsDropdownMenu.getAttribute('aria-hidden') !== 'true';
      applicationsDropdownMenu.setAttribute('aria-hidden', open ? 'true' : 'false');
      applicationsMenuBtn.setAttribute('aria-expanded', !open);
    });
  }
  if (locationMenuBtn && locationDropdownMenu) {
    locationMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeAll();
      const open = locationDropdownMenu.getAttribute('aria-hidden') !== 'true';
      locationDropdownMenu.setAttribute('aria-hidden', open ? 'true' : 'false');
      locationMenuBtn.setAttribute('aria-expanded', !open);
    });
  }
  if (locationProductMenuBtn && locationProductDropdownMenu) {
    locationProductMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeAll();
      const open = locationProductDropdownMenu.getAttribute('aria-hidden') !== 'true';
      locationProductDropdownMenu.setAttribute('aria-hidden', open ? 'true' : 'false');
      locationProductMenuBtn.setAttribute('aria-expanded', !open);
    });
  }
  if (movementMenuBtn && movementDropdownMenu) {
    movementMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeAll();
      const open = movementDropdownMenu.getAttribute('aria-hidden') !== 'true';
      movementDropdownMenu.setAttribute('aria-hidden', open ? 'true' : 'false');
      movementMenuBtn.setAttribute('aria-expanded', !open);
    });
  }
  if (pickingMenuBtn && pickingDropdownMenu) {
    pickingMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeAll();
      const open = pickingDropdownMenu.getAttribute('aria-hidden') !== 'true';
      pickingDropdownMenu.setAttribute('aria-hidden', open ? 'true' : 'false');
      pickingMenuBtn.setAttribute('aria-expanded', !open);
    });
  }
  if (customerMenuBtn && customerDropdownMenu) {
    customerMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeAll();
      const open = customerDropdownMenu.getAttribute('aria-hidden') !== 'true';
      customerDropdownMenu.setAttribute('aria-hidden', open ? 'true' : 'false');
      customerMenuBtn.setAttribute('aria-expanded', !open);
    });
  }
  if (helpMenuBtn && helpDropdownMenu) {
    helpMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeAll();
      const open = helpDropdownMenu.getAttribute('aria-hidden') !== 'true';
      helpDropdownMenu.setAttribute('aria-hidden', open ? 'true' : 'false');
      helpMenuBtn.setAttribute('aria-expanded', !open);
    });
  }
  const newProductBtn = document.getElementById('newProductBtn');
  const searchProductBtn = document.getElementById('searchProductBtn');
  if (newProductBtn) newProductBtn.addEventListener('click', () => { window.location.href = 'warehouse.html?action=new'; });
  if (searchProductBtn) searchProductBtn.addEventListener('click', () => { window.location.href = 'warehouse.html?action=search'; });
  document.addEventListener('click', closeAll);
}

document.addEventListener('DOMContentLoaded', () => {
  function revealLocationProductPanel() {
    const target = document.getElementById('locationProductPanel');
    if (!target) return;
    const offset = 8;
    const top = target.getBoundingClientRect().top + window.pageYOffset - offset;
    window.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
  }

  requestAnimationFrame(() => {
    revealLocationProductPanel();
    setTimeout(revealLocationProductPanel, 50);
  });
  window.addEventListener('load', revealLocationProductPanel);

  const tableBody = document.getElementById('tableBody');
  const newRecordsPanel = document.getElementById('newRecordsPanel');
  const newRecordsBody = document.getElementById('newRecordsBody');
  const bulkEntryDatetime = document.getElementById('bulkEntryDatetime');
  const filterLocationCode = document.getElementById('filterLocationCode');
  const filterProductCode = document.getElementById('filterProductCode');
  const filterCategoria = document.getElementById('filterCategoria');
  const filterSubcategoria = document.getElementById('filterSubcategoria');
  const filterSubcategoriaGroup = document.getElementById('filterSubcategoriaGroup');
  const filterSituation = document.getElementById('filterSituation');
  const filterEntryFrom = document.getElementById('filterEntryFrom');
  const filterEntryTo = document.getElementById('filterEntryTo');

  function categoryHasSubcategories(categoria) {
    if (typeof BathwareSubcategoryOptions !== 'undefined'
      && typeof BathwareSubcategoryOptions.categoryHasSubcategories === 'function') {
      return BathwareSubcategoryOptions.categoryHasSubcategories(categoria);
    }
    const category = String(categoria || '').trim().toUpperCase();
    return category === 'BATHWARE' || category === 'BATH';
  }

  function toggleFilterSubcategoriaField() {
    if (!filterCategoria || !filterSubcategoriaGroup || !filterSubcategoria) return;
    const category = String(filterCategoria.value || '').trim().toUpperCase();
    const show = categoryHasSubcategories(category);
    filterSubcategoriaGroup.style.display = show ? '' : 'none';
    if (!show) {
      filterSubcategoria.value = '';
      return;
    }
    if (typeof BathwareSubcategoryOptions !== 'undefined') {
      BathwareSubcategoryOptions.populateBathwareSubcategorySelect(filterSubcategoria, {
        emptyLabel: 'All Subcategory',
        emptyValue: '',
        category: category || undefined
      });
    }
  }

  function setupCategoryFilters() {
    if (filterCategoria && typeof SectionOptions !== 'undefined') {
      SectionOptions.populateSectionSelect(filterCategoria, {
        emptyLabel: 'All Category',
        emptyValue: ''
      });
      const hasBath = Array.from(filterCategoria.options).some((opt) => opt.value === 'BATH');
      if (!hasBath) {
        const bathOpt = document.createElement('option');
        bathOpt.value = 'BATH';
        bathOpt.textContent = 'Bath';
        // Insert after BathWare when present
        const bathwareOpt = Array.from(filterCategoria.options).find((opt) => opt.value === 'BATHWARE');
        if (bathwareOpt && bathwareOpt.nextSibling) {
          filterCategoria.insertBefore(bathOpt, bathwareOpt.nextSibling);
        } else {
          filterCategoria.appendChild(bathOpt);
        }
      }
    }
    if (filterSubcategoria && typeof BathwareSubcategoryOptions !== 'undefined') {
      BathwareSubcategoryOptions.populateBathwareSubcategorySelect(filterSubcategoria, {
        emptyLabel: 'All Subcategory',
        emptyValue: ''
      });
    }
    toggleFilterSubcategoriaField();
    if (filterCategoria) {
      filterCategoria.addEventListener('change', toggleFilterSubcategoriaField);
    }
  }

  function escapeHtml(text) {
    if (text == null) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function formatDateTime(isoStr) {
    if (!isoStr) return '-';
    try {
      const d = new Date(isoStr);
      return isNaN(d.getTime()) ? isoStr : d.toLocaleString();
    } catch (_) {
      return isoStr;
    }
  }

  function toISODateTimeLocal(dt) {
    if (!dt) return '';
    const d = new Date(dt);
    if (isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  async function loadLocations() {
    try {
      const res = await fetch(API_LOCATIONS);
      const data = await res.json();
      locations = (data.success && data.data) ? data.data : [];
    } catch (e) {
      console.error('Error loading locations:', e);
      locations = [];
    }
  }

  async function loadProducts() {
    try {
      const res = await fetch(API_WAREHOUSE);
      const data = await res.json();
      products = (data.success && data.data) ? data.data : [];
    } catch (e) {
      console.error('Error loading products:', e);
      products = [];
    }
  }

  async function loadSituations() {
    try {
      const res = await fetch(API_SITUATIONS);
      const data = await res.json();
      situations = (data.success && data.data) ? data.data : [];
    } catch (e) {
      console.error('Error loading situations:', e);
      situations = [];
    }
  }

  function getSituationOptionsHtml(selectedValue) {
    if (!situations.length) {
      return '<option value="">No situations loaded</option>';
    }
    return situations.map((s) => {
      const value = Number(s.siprSqNumber);
      const label = (s.siprNmDescription && String(s.siprNmDescription).trim()) || (`Situation #${s.siprSqNumber}`);
      const selected = String(selectedValue) === String(value) ? ' selected' : '';
      return `<option value="${value}"${selected}>${escapeHtml(label)}</option>`;
    }).join('');
  }

  function getDefaultSituationValue() {
    if (!situations.length) return '';
    const full = situations.find((s) => String(s.siprNmDescription || '').trim().toLowerCase() === 'full');
    return full ? Number(full.siprSqNumber) : Number(situations[0].siprSqNumber);
  }

  function getSituationDescriptionById(siprSqNumber) {
    const found = situations.find((s) => String(s.siprSqNumber) === String(siprSqNumber));
    return found ? String(found.siprNmDescription || '').trim() : '';
  }

  function isSituationRequiringDetails(descriptionOrId) {
    const asDesc = getSituationDescriptionById(descriptionOrId);
    const value = String(asDesc || descriptionOrId || '').trim().toLowerCase();
    return value === 'missing' || value === 'damaged';
  }

  function syncSituationDetailsField(row) {
    if (!row) return;
    const situationSelect = row.querySelector('.new-row-situation');
    const detailsCell = row.querySelector('.td-situation-details');
    const detailsInput = row.querySelector('.new-row-situation-details');
    if (!situationSelect || !detailsInput) return;
    const required = isSituationRequiringDetails(situationSelect.value);
    detailsInput.disabled = !required;
    detailsInput.required = required;
    if (detailsCell) detailsCell.classList.toggle('is-disabled', !required);
    if (!required) detailsInput.value = '';
    detailsInput.placeholder = required
      ? 'Details of the situation *'
      : 'Enabled for Missing or Damaged';
  }

  function fillEntryDatalists() {
    const locList = document.getElementById('locationCodesList');
    const prodList = document.getElementById('productCodesList');
    if (locList) {
      locList.innerHTML = locations
        .map((location) => {
          const code = getLocationCode(location);
          const details = [
            location.section,
            location.accessType || location.access_type
          ].filter(Boolean).join(' · ');
          return `<option value="${escapeHtml(code)}">${escapeHtml(details)}</option>`;
        })
        .join('');
    }
    if (prodList) {
      prodList.innerHTML = products
        .map((p) => `<option value="${escapeHtml(p.codigo)}">${escapeHtml(p.nome || '')}</option>`)
        .join('');
    }
  }

  function getLocationCode(location) {
    return String(location?.location || location?.locationCode || location?.location_code || '')
      .trim()
      .toUpperCase();
  }

  function createNewRecordRow(defaults = {}) {
    const tr = document.createElement('tr');
    tr.className = 'new-record-row';
    tr.innerHTML = `
      <td data-label="Location Code">
        <input type="text" class="new-row-location" list="locationCodesList" placeholder="Location code" value="${escapeHtml(defaults.locationCode || '')}" style="text-transform:uppercase;" autocomplete="off">
      </td>
      <td data-label="Product Code">
        <input type="text" class="new-row-product" list="productCodesList" placeholder="Product code" value="${escapeHtml(defaults.productCode || '')}" style="text-transform:uppercase;" autocomplete="off">
      </td>
      <td data-label="Situation">
        <select class="new-row-situation" required>${getSituationOptionsHtml(defaults.siprSqNumber ?? getDefaultSituationValue())}</select>
      </td>
      <td class="td-situation-details" data-label="Details of the situation">
        <input type="text" class="new-row-situation-details" maxlength="500"
               value="${escapeHtml(defaults.situationDetails || '')}"
               placeholder="Enabled for Missing or Damaged" autocomplete="off" disabled>
      </td>
      <td data-label="Quantity">
        <input type="number" class="new-row-qty-informed" min="1" step="1" value="${Number(defaults.quantityInformed ?? 1)}">
      </td>
      <td class="td-actions" data-label="Actions">
        <button type="button" class="btn-remove-row" title="Remove line"><i class="fas fa-times"></i></button>
      </td>
    `;

    const locationInput = tr.querySelector('.new-row-location');
    const productInput = tr.querySelector('.new-row-product');
    [locationInput, productInput].forEach((input) => {
      if (!input) return;
      input.addEventListener('input', () => {
        input.value = input.value.toUpperCase();
      });
    });

    const situationSelect = tr.querySelector('.new-row-situation');
    situationSelect?.addEventListener('change', () => syncSituationDetailsField(tr));
    syncSituationDetailsField(tr);

    tr.querySelector('.btn-remove-row')?.addEventListener('click', () => {
      if (newRecordsBody.querySelectorAll('.new-record-row').length <= 1) {
        alert('At least one line is required.');
        return;
      }
      tr.remove();
    });

    return tr;
  }

  function addNewRecordLine(defaults = {}) {
    if (!newRecordsBody) return;
    newRecordsBody.appendChild(createNewRecordRow(defaults));
  }

  function clearNewRecordLines() {
    if (newRecordsBody) newRecordsBody.innerHTML = '';
  }

  function readNewRecordRows() {
    return Array.from(newRecordsBody?.querySelectorAll('.new-record-row') || []).map((row, index) => ({
      lineNumber: index + 1,
      rowElement: row,
      locationCode: row.querySelector('.new-row-location')?.value.trim().toUpperCase() || '',
      productCode: row.querySelector('.new-row-product')?.value.trim().toUpperCase() || '',
      siprSqNumber: parseInt(row.querySelector('.new-row-situation')?.value, 10),
      situationDetails: row.querySelector('.new-row-situation-details')?.value.trim() || '',
      quantityInformed: parseInt(row.querySelector('.new-row-qty-informed')?.value, 10) || 0,
      quantityCurrent: parseInt(row.querySelector('.new-row-qty-informed')?.value, 10) || 0
    }));
  }

  function clearRowInputErrors() {
    newRecordsBody?.querySelectorAll('.new-row-location, .new-row-product, .new-row-situation, .new-row-situation-details, .new-row-qty-informed')
      .forEach((el) => {
        el.style.borderColor = '';
      });
  }

  function markFieldError(rowElement, selector) {
    const el = rowElement?.querySelector(selector);
    if (el) {
      el.style.borderColor = '#b91c1c';
      el.focus();
    }
  }

  function validateNewRecordRows(rows) {
    const errors = [];

    for (const row of rows) {
      if (!row.locationCode) {
        errors.push(`Line ${row.lineNumber} - Location: required.`);
        markFieldError(row.rowElement, '.new-row-location');
        continue;
      }
      const knownLocation = locations.some((location) => getLocationCode(location) === row.locationCode);
      if (!knownLocation) {
        errors.push(`Line ${row.lineNumber} - Location "${row.locationCode}": not found.`);
        markFieldError(row.rowElement, '.new-row-location');
        continue;
      }

      if (!row.productCode) {
        errors.push(`Line ${row.lineNumber} - Product: required.`);
        markFieldError(row.rowElement, '.new-row-product');
        continue;
      }
      const knownProduct = products.some((product) =>
        String(product?.codigo || '').trim().toUpperCase() === row.productCode
      );
      if (!knownProduct) {
        errors.push(`Line ${row.lineNumber} - Product "${row.productCode}": not found.`);
        markFieldError(row.rowElement, '.new-row-product');
        continue;
      }

      if (!row.siprSqNumber || Number.isNaN(row.siprSqNumber)) {
        errors.push(`Line ${row.lineNumber} - Situation: required.`);
        markFieldError(row.rowElement, '.new-row-situation');
        continue;
      }

      if (isSituationRequiringDetails(row.siprSqNumber) && !row.situationDetails) {
        errors.push(`Line ${row.lineNumber} - Details of the situation: required for Missing or Damaged.`);
        markFieldError(row.rowElement, '.new-row-situation-details');
        continue;
      }

      const qtyInput = row.rowElement?.querySelector('.new-row-qty-informed');
      const qtyRaw = qtyInput ? String(qtyInput.value).trim() : '';
      if (!qtyRaw) {
        errors.push(`Line ${row.lineNumber} - Quantity: required.`);
        markFieldError(row.rowElement, '.new-row-qty-informed');
        continue;
      }
      if (!/^\d+$/.test(qtyRaw)) {
        errors.push(`Line ${row.lineNumber} - Quantity "${qtyRaw}": must be a positive integer (> 0).`);
        markFieldError(row.rowElement, '.new-row-qty-informed');
        continue;
      }
      const qtyValue = parseInt(qtyRaw, 10);
      if (Number.isNaN(qtyValue) || qtyValue <= 0) {
        errors.push(`Line ${row.lineNumber} - Quantity "${qtyRaw}": must be greater than 0.`);
        markFieldError(row.rowElement, '.new-row-qty-informed');
        continue;
      }
    }

    return errors;
  }

  function translateBulkSaveMessage(message) {
    const text = String(message || '').trim();
    if (!text) return 'Failed to create record.';
    const lower = text.toLowerCase();

    if (lower.includes('já existe') || lower.includes('ja existe') || lower.includes('duplic')) {
      return 'An active record already exists for this location, product, and situation. Duplicates are not allowed.';
    }

    if (lower.includes('não encontrado') || lower.includes('nao encontrado') || lower.includes('not found')) {
      if (lower.includes('location') || lower.includes('local')) return 'Location was not found.';
      if (lower.includes('product') || lower.includes('produto')) return 'Product was not found.';
      if (lower.includes('situation') || lower.includes('situa')) return 'Situation was not found.';
      return 'Referenced data was not found.';
    }

    if (lower.includes('obrig') || lower.includes('required')) {
      if (lower.includes('location') || lower.includes('local')) return 'Location is required.';
      if (lower.includes('product') || lower.includes('produto')) return 'Product is required.';
      if (lower.includes('quantity') || lower.includes('quant')) return 'Quantity is required.';
      if (lower.includes('situation') || lower.includes('situa')) return 'Situation is required.';
      return 'Required data is missing.';
    }

    const dictionary = [
      ['localização', 'location'],
      ['localizacao', 'location'],
      ['produto', 'product'],
      ['quantidade', 'quantity'],
      ['situação', 'situation'],
      ['situacao', 'situation'],
      ['inválido', 'invalid'],
      ['invalido', 'invalid'],
      ['erro', 'error'],
      ['falha ao criar', 'failed to create'],
      ['registro', 'record']
    ];

    return dictionary.reduce(
      (translated, [ptWord, enWord]) => translated.replace(new RegExp(ptWord, 'gi'), enWord),
      text
    );
  }

  function fillFilterSituation() {
    const sel = document.getElementById('filterSituation');
    const current = sel.value;
    const opts = situations.map(s => {
      const label = (s.siprNmDescription && String(s.siprNmDescription).trim()) || ('Situation #' + s.siprSqNumber);
      return `<option value="${Number(s.siprSqNumber)}">${escapeHtml(label)}</option>`;
    }).join('');
    sel.innerHTML = '<option value="">All</option>' + opts;
    sel.value = current || '';
  }

  let hasSearched = false;

  function entryDateBoundIso(dateValue, endOfDay) {
    const match = String(dateValue || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return '';
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const bound = endOfDay
      ? new Date(year, month - 1, day, 23, 59, 59, 999)
      : new Date(year, month - 1, day, 0, 0, 0, 0);
    if (Number.isNaN(bound.getTime())) return '';
    return bound.toISOString();
  }

  async function loadRecords() {
    hasSearched = true;
    const params = new URLSearchParams();
    if (filterLocationCode.value.trim()) params.set('locationCode', filterLocationCode.value.trim());
    if (filterProductCode.value.trim()) params.set('productCode', filterProductCode.value.trim());
    const categoria = filterCategoria && filterCategoria.value ? String(filterCategoria.value).trim() : '';
    const subcategoria = filterSubcategoria && filterSubcategoria.value ? String(filterSubcategoria.value).trim() : '';
    if (categoria) params.set('categoria', categoria);
    if (categoria && categoryHasSubcategories(categoria) && subcategoria) {
      params.set('subcategoria', subcategoria);
    }
    if (filterSituation.value) params.set('siprSqNumber', filterSituation.value);
    const entryFrom = entryDateBoundIso(filterEntryFrom.value, false);
    const entryTo = entryDateBoundIso(filterEntryTo.value, true);
    if (entryFrom) params.set('entryFrom', entryFrom);
    if (entryTo) params.set('entryTo', entryTo);

    try {
      const res = await fetch(`${API_LOCATION_PRODUCT}?${params}`);
      const data = await res.json();
      records = (data.success && data.data) ? data.data : [];
      renderTable();
    } catch (e) {
      console.error('Error loading records:', e);
      records = [];
      renderTable();
    }
  }

  function renderTable() {
    const tbody = document.getElementById('tableBody');
    const countEl = document.getElementById('resultsCount');

    if (!hasSearched) {
      tbody.innerHTML = `
        <tr class="empty-state-row">
          <td colspan="9" class="empty-state">
            <i class="fas fa-search"></i>
            <p>Use filters and click Search to load records.</p>
          </td>
        </tr>
      `;
      if (countEl) countEl.textContent = '';
      return;
    }

    if (!records.length) {
      tbody.innerHTML = `
        <tr class="empty-state-row">
          <td colspan="9" class="empty-state">
            <i class="fas fa-inbox"></i>
            <p>No records. Click "New Record" to add.</p>
          </td>
        </tr>
      `;
      countEl.textContent = '0 records';
      return;
    }

    tbody.innerHTML = records.map(r => {
      const entryDt = r.entryDatetime ? (typeof r.entryDatetime === 'string' ? r.entryDatetime : new Date(r.entryDatetime).toISOString()) : '';
      const qtyCurrent = Number(r.quantityCurrent ?? 0);
      const zeroQtyClass = qtyCurrent <= 0 ? ' location-product-zero-qty' : '';
      return `
        <tr class="mobile-result-row${zeroQtyClass}">
          <td data-label="Location Code">${escapeHtml(r.locationCode)}</td>
          <td data-label="Product Code">${escapeHtml(r.productCode)}</td>
          <td data-label="Entry Date/Time">${formatDateTime(r.entryDatetime)}</td>
          <td data-label="Situation">${escapeHtml(r.situationDescription || '')}</td>
          <td data-label="Details of the situation">${escapeHtml(r.situationDetails || '-')}</td>
          <td data-label="Qty Current">${r.quantityCurrent ?? 0}</td>
          <td data-label="Inserted by">${escapeHtml(r.usuarioInseriuNome || r.usuarioInseriu || '-')}</td>
          <td data-label="Date Time Last Update">${formatDateTime(r.lastUpdateDatetime || r.entryDatetime)}</td>
          <td data-label="Actions" class="td-actions">
            <div class="action-buttons">
              <button type="button" class="btn btn-edit btn-edit-qty-current" data-location="${escapeHtml(r.locationCode)}" data-product="${escapeHtml(r.productCode)}" data-entry="${escapeHtml(entryDt)}" data-sipr="${r.siprSqNumber}" data-qty-informed="${r.quantityInformed ?? 0}" data-qty-current="${r.quantityCurrent ?? 0}" title="Edit Location / Quantity">
                <i class="fas fa-edit"></i> <span>Edit</span>
              </button>
              <button type="button" class="btn btn-forklift btn-request-forklift${forkliftUseEnabled ? '' : ' is-disabled'}" data-location="${escapeHtml(r.locationCode)}" data-product="${escapeHtml(r.productCode)}" data-product-name="${escapeHtml(r.productName || '')}" title="${forkliftUseEnabled ? 'Request Forklift Driver' : 'Forklift is disabled in Setting Forklift Driver'}" aria-disabled="${forkliftUseEnabled ? 'false' : 'true'}">
                <i class="fas fa-truck"></i> <span>Forklift</span>
              </button>
              <button type="button" class="btn btn-delete btn-delete-record" data-location="${escapeHtml(r.locationCode)}" data-product="${escapeHtml(r.productCode)}" data-entry="${escapeHtml(entryDt)}" data-sipr="${r.siprSqNumber}" title="Delete">
                <i class="fas fa-trash-alt"></i> <span>Del</span>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    countEl.textContent = `${records.length} record${records.length !== 1 ? 's' : ''}`;

    tbody.querySelectorAll('.btn-edit-qty-current').forEach(btn => {
      btn.addEventListener('click', () => openEditQuantityCurrentModal(btn.dataset));
    });
    tbody.querySelectorAll('.btn-request-forklift').forEach(btn => {
      btn.addEventListener('click', () => openForkliftRequestModal(btn.dataset));
    });
    tbody.querySelectorAll('.btn-delete-record').forEach(btn => {
      btn.addEventListener('click', () => confirmDelete(btn.dataset));
    });
    syncForkliftButtonsState();
  }

  const editQuantityCurrentModal = document.getElementById('editQuantityCurrentModal');
  const editQuantityCurrentForm = document.getElementById('editQuantityCurrentForm');

  async function openEditQuantityCurrentModal(dataset) {
    await Promise.all([loadLocations(), loadProducts()]);
    fillEntryDatalists();

    document.getElementById('editOriginalLocationCode').value = dataset.location || '';
    document.getElementById('editLocationCode').value = dataset.location || '';
    document.getElementById('editProductCode').value = dataset.product || '';
    document.getElementById('editEntryDatetime').value = dataset.entry || '';
    document.getElementById('editSiprSqNumber').value = dataset.sipr || '';
    document.getElementById('editQuantityInformed').value = dataset.qtyInformed ?? 0;
    document.getElementById('editQuantityCurrent').value = dataset.qtyCurrent ?? 0;
    document.getElementById('editRecordSummary').textContent =
      `${dataset.product} / ${formatDateTime(dataset.entry)} — Quantity Informed: ${dataset.qtyInformed ?? 0} (read-only)`;
    editQuantityCurrentModal.classList.add('show');
    document.getElementById('editLocationCode')?.focus();
  }

  function closeEditQuantityCurrentModal() {
    editQuantityCurrentModal.classList.remove('show');
  }

  const editLocationInput = document.getElementById('editLocationCode');
  if (editLocationInput) {
    editLocationInput.addEventListener('input', () => {
      editLocationInput.value = editLocationInput.value.toUpperCase();
    });
  }

  editQuantityCurrentForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const originalLocationCode = String(document.getElementById('editOriginalLocationCode').value || '').trim().toUpperCase();
    const newLocationCode = String(document.getElementById('editLocationCode').value || '').trim().toUpperCase();
    const productCode = document.getElementById('editProductCode').value;
    const entryDatetime = document.getElementById('editEntryDatetime').value;
    const siprSqNumber = parseInt(document.getElementById('editSiprSqNumber').value, 10);
    const quantityInformed = parseInt(document.getElementById('editQuantityInformed').value, 10) || 0;
    const quantityCurrent = parseInt(document.getElementById('editQuantityCurrent').value, 10) || 0;

    if (!newLocationCode) {
      alert('Location Code is required.');
      document.getElementById('editLocationCode')?.focus();
      return;
    }
    const knownLocation = locations.some((location) => getLocationCode(location) === newLocationCode);
    if (!knownLocation) {
      alert(`Location "${newLocationCode}" was not found. Select a valid Location Code.`);
      document.getElementById('editLocationCode')?.focus();
      return;
    }
    if (quantityInformed <= 0) {
      alert('Quantity Informed must be greater than 0.');
      return;
    }
    if (quantityCurrent < 0) {
      alert('Quantity Current must be >= 0.');
      return;
    }

    try {
      const res = await fetch(API_LOCATION_PRODUCT, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          locationCode: originalLocationCode,
          productCode,
          entryDatetime,
          siprSqNumber,
          quantityInformed,
          quantityCurrent,
          newLocationCode
        })
      });
      const data = await res.json();
      if (data.success) {
        alert(data.message || 'Record updated.');
        closeEditQuantityCurrentModal();
        loadRecords();
      } else {
        alert('Error: ' + (data.message || data.error || 'Failed to update'));
      }
    } catch (err) {
      console.error(err);
      alert('Error: ' + err.message);
    }
  });

  const API_MESSAGE_REQUEST = API_BASE + '/api/message-request';
  const forkliftRequestModal = document.getElementById('forkliftRequestModal');
  const forkliftConfirmModal = document.getElementById('forkliftConfirmModal');
  const forkliftRequestForm = document.getElementById('forkliftRequestForm');
  const forkliftDriverSelect = document.getElementById('forkliftDriver');
  const forkliftMessageType = document.getElementById('forkliftMessageType');
  let forkliftDrivers = [];
  let forkliftPreferredMessageType = 'SMS';
  let forkliftUseEnabled = true;
  let pendingForkliftPayload = null;
  let cachedRequesterName = null;
  let forkliftDriversLoadedAt = 0;
  let forkliftDriversLoading = null;
  const FORKLIFT_DRIVERS_TTL_MS = 90 * 1000;

  function getLocationSection(locationCode) {
    const code = String(locationCode || '').trim().toUpperCase();
    if (!code) return '';
    const found = locations.find((location) => getLocationCode(location) === code);
    return found?.section != null ? String(found.section).trim() : '';
  }

  function buildForkliftMessageContent({ locationCode, productCode, productName, requester, locationSection }) {
    const location = String(locationCode || '').trim();
    const code = String(productCode || '').trim();
    const name = String(productName || '').trim();
    const productLine = name ? `${code} - ${name}` : code;
    const section = String(locationSection || '').trim() || getLocationSection(location);
    const requestedBy = String(requester || '').trim();
    const lines = [];
    if (requestedBy) lines.push(`Requested by: ${requestedBy}`);
    if (section) lines.push(`Location section: ${section}`);
    lines.push(`Location Code: ${location}`);
    lines.push(`Product Code and name: ${productLine}`);
    return lines.join('\n');
  }

  function refreshForkliftMessageContent(dataset, requester) {
    const el = document.getElementById('forkliftMessageContent');
    if (!el) return;
    el.value = buildForkliftMessageContent({
      locationCode: dataset.location || '',
      productCode: dataset.product || '',
      productName: dataset.productName || '',
      requester: requester || document.getElementById('forkliftRequester')?.value || '',
      locationSection: getLocationSection(dataset.location || '')
    });
  }

  async function getLoggedRequesterName() {
    if (cachedRequesterName) return cachedRequesterName;
    try {
      const res = await fetch('/api/auth/check', { credentials: 'same-origin' });
      const data = await res.json();
      if (data.authenticated && data.user) {
        if (data.user.isRoot) {
          cachedRequesterName = 'Root';
          return cachedRequesterName;
        }
        cachedRequesterName = data.user.nome || data.user.email || 'User';
        return cachedRequesterName;
      }
    } catch (_) { /* ignore */ }
    return 'User';
  }

  function syncForkliftButtonsState() {
    document.querySelectorAll('.btn-request-forklift').forEach((btn) => {
      btn.classList.toggle('is-disabled', !forkliftUseEnabled);
      btn.setAttribute('aria-disabled', forkliftUseEnabled ? 'false' : 'true');
      btn.title = forkliftUseEnabled
        ? 'Request Forklift Driver'
        : 'Forklift is disabled in Setting Forklift Driver';
    });
  }

  async function loadForkliftDrivers() {
    try {
      const res = await fetch(`${API_BASE}/api/forklift-drivers/assigned`, {
        credentials: 'include'
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        forkliftDrivers = [];
        forkliftPreferredMessageType = 'SMS';
        forkliftUseEnabled = true;
        forkliftDriversLoadedAt = 0;
        syncForkliftButtonsState();
        return;
      }
      // Only drivers assigned in Settings → Setting Forklift Driver
      forkliftUseEnabled = data.useForklift !== false;
      forkliftDrivers = forkliftUseEnabled && Array.isArray(data.data) ? data.data.slice() : [];
      forkliftPreferredMessageType = String(data.preferredMessageType || 'SMS').trim().toUpperCase() === 'EMAIL'
        ? 'EMAIL'
        : 'SMS';
      forkliftDriversLoadedAt = Date.now();
      syncForkliftButtonsState();
    } catch (err) {
      console.error('Error loading forklift drivers:', err);
      forkliftDrivers = [];
      forkliftPreferredMessageType = 'SMS';
      forkliftUseEnabled = true;
      forkliftDriversLoadedAt = 0;
      syncForkliftButtonsState();
    }
  }

  function loadForkliftDriversCached(force = false) {
    const fresh = forkliftDriversLoadedAt
      && (Date.now() - forkliftDriversLoadedAt) < FORKLIFT_DRIVERS_TTL_MS
      && forkliftDrivers.length >= 0
      && !force;
    if (fresh && !forkliftDriversLoading) {
      return Promise.resolve();
    }
    if (forkliftDriversLoading) return forkliftDriversLoading;
    forkliftDriversLoading = loadForkliftDrivers().finally(() => {
      forkliftDriversLoading = null;
    });
    return forkliftDriversLoading;
  }

  function prefetchForkliftRequestData() {
    loadForkliftDriversCached().catch(() => {});
    getLoggedRequesterName().catch(() => {});
    if (!locations.length) {
      loadLocations().catch(() => {});
    }
  }

  async function fetchNextForkliftRequestNumber() {
    try {
      const metaRes = await fetch(`${API_MESSAGE_REQUEST}/meta`, { credentials: 'same-origin' });
      const metaData = await metaRes.json();
      if (metaRes.ok && metaData.success && metaData.data?.nextRequestNumber != null) {
        return String(metaData.data.nextRequestNumber);
      }
    } catch (_) { /* ignore */ }
    return 'Next available';
  }

  function fillForkliftDriverOptions(messageType) {
    if (!forkliftDriverSelect) return;
    const type = String(messageType || 'SMS').toUpperCase();
    const filtered = forkliftDrivers.filter((u) => {
      if (type === 'EMAIL') return !!String(u.email || '').trim();
      return !!String(u.telefone || '').trim();
    });
    const previous = forkliftDriverSelect.value;
    const notDefinedOption = '<option value="__NOT_DEFINED__">~Driver not defined</option>';
    let placeholder = 'Select forklift driver...';
    if (!forkliftDrivers.length) {
      placeholder = 'Select forklift driver...';
    } else if (!filtered.length) {
      placeholder = type === 'EMAIL'
        ? 'Select driver (none with email)...'
        : 'Select driver (none with phone)...';
    }
    forkliftDriverSelect.innerHTML = `<option value="">${escapeHtml(placeholder)}</option>`
      + notDefinedOption
      + filtered.map((u) => {
        const id = u.id || '';
        const name = u.nome || u.email || id;
        const phone = String(u.telefone || '').trim();
        const email = String(u.email || '').trim();
        const contact = type === 'EMAIL' ? email : phone;
        const label = contact ? `${name} (${contact})` : name;
        return `<option value="${escapeHtml(id)}">${escapeHtml(label)}</option>`;
      }).join('');
    if (previous === '__NOT_DEFINED__'
      || (previous && filtered.some((u) => String(u.id) === String(previous)))) {
      forkliftDriverSelect.value = previous;
    }
    updateForkliftDriverContactHint();
  }

  function isDriverNotDefinedSelected() {
    return String(forkliftDriverSelect?.value || '') === '__NOT_DEFINED__';
  }

  function getSelectedForkliftDriver() {
    const id = forkliftDriverSelect?.value || '';
    if (!id || id === '__NOT_DEFINED__') return null;
    return forkliftDrivers.find((u) => String(u.id) === String(id)) || null;
  }

  function updateForkliftDriverContactHint() {
    const hint = document.getElementById('forkliftDriverContact');
    if (!hint) return;
    if (isDriverNotDefinedSelected()) {
      hint.textContent = 'No driver selected — request will wait for a forklift driver to assign.';
      return;
    }
    const driver = getSelectedForkliftDriver();
    if (!driver) {
      hint.textContent = '';
      return;
    }
    const phone = String(driver.telefone || '').trim();
    const email = String(driver.email || '').trim();
    const parts = [];
    if (phone) parts.push(`Phone: ${phone}`);
    if (email) parts.push(`Email: ${email}`);
    hint.textContent = parts.join(' · ');
  }

  async function openForkliftRequestModal(dataset) {
    if (!forkliftRequestModal) return;
    if (!forkliftUseEnabled) {
      alert('Forklift is disabled. Turn on Use forklift in Setting Forklift Driver to enable requests.');
      return;
    }
    pendingForkliftPayload = null;

    const locationCode = dataset.location || '';
    const productCode = dataset.product || '';
    const productName = dataset.productName || '';

    // Show modal immediately — do not wait for network on homolog/Approval.
    document.getElementById('forkliftRequestNumber').value = 'Loading...';
    document.getElementById('forkliftRequestDatetime').value = new Date().toLocaleString();
    document.getElementById('forkliftSubject').value = 'Lower the pallet';
    document.getElementById('forkliftRequester').value = cachedRequesterName || 'Loading...';
    const prioritySelect = document.getElementById('forkliftPriority');
    if (prioritySelect) prioritySelect.value = 'NORMAL';
    if (forkliftDriverSelect && !forkliftDriverSelect.options.length) {
      forkliftDriverSelect.innerHTML = '<option value="">Loading drivers...</option>'
        + '<option value="__NOT_DEFINED__">~Driver not defined</option>';
    }
    refreshForkliftMessageContent(dataset, cachedRequesterName || '');
    forkliftRequestModal.classList.add('show');

    const tasks = [
      getLoggedRequesterName(),
      loadForkliftDriversCached(),
      fetchNextForkliftRequestNumber()
    ];
    if (!locations.length) {
      tasks.push(loadLocations());
    }

    try {
      const [requester, , nextRequestNumber] = await Promise.all(tasks);
      document.getElementById('forkliftRequester').value = requester;
      document.getElementById('forkliftRequestNumber').value = nextRequestNumber;
      if (forkliftMessageType) {
        forkliftMessageType.value = forkliftPreferredMessageType;
        forkliftMessageType.disabled = true;
        forkliftMessageType.title = 'Configured in Settings → Setting Forklift Driver';
      }
      fillForkliftDriverOptions(forkliftPreferredMessageType);
      refreshForkliftMessageContent(dataset, requester);
      forkliftDriverSelect?.focus();
    } catch (err) {
      console.error('Error preparing forklift request modal:', err);
      document.getElementById('forkliftRequestNumber').value = 'Next available';
      if (!document.getElementById('forkliftRequester').value
        || document.getElementById('forkliftRequester').value === 'Loading...') {
        document.getElementById('forkliftRequester').value = cachedRequesterName || 'User';
      }
      fillForkliftDriverOptions(forkliftPreferredMessageType);
      refreshForkliftMessageContent(dataset, document.getElementById('forkliftRequester').value);
    }
  }

  function closeForkliftRequestModal() {
    forkliftRequestModal?.classList.remove('show');
    pendingForkliftPayload = null;
  }

  function closeForkliftConfirmModal() {
    forkliftConfirmModal?.classList.remove('show');
  }

  function openForkliftConfirmModal(payload) {
    pendingForkliftPayload = payload;
    const confirmText = document.getElementById('forkliftConfirmText');
    if (confirmText) {
      const priorityLabel = payload.priority || 'NORMAL';
      if (payload.driverNotDefined) {
        confirmText.textContent =
          `Create forklift request without a driver?\n\n`
          + `Status will be: Waiting for driver for request\n`
          + `Priority: ${priorityLabel}\n\n`
          + `Subject: ${payload.subject}\n\n`
          + `${payload.messageContent}`;
      } else {
        confirmText.textContent =
          `Send ${payload.messageType} to ${payload.assignedToName}?\n\n`
          + `Priority: ${priorityLabel}\n\n`
          + `Subject: ${payload.subject}\n\n`
          + `${payload.messageContent}`;
      }
    }
    forkliftConfirmModal?.classList.add('show');
  }

  forkliftMessageType?.addEventListener('change', () => {
    fillForkliftDriverOptions(forkliftMessageType.value);
  });
  forkliftDriverSelect?.addEventListener('change', updateForkliftDriverContactHint);

  forkliftRequestForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const messageType = forkliftPreferredMessageType || String(forkliftMessageType?.value || 'SMS').toUpperCase();
    const priorityRaw = String(document.getElementById('forkliftPriority')?.value || 'NORMAL').trim().toUpperCase();
    const allowedPriorities = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];
    const priority = allowedPriorities.includes(priorityRaw) ? priorityRaw : 'NORMAL';
    const subject = String(document.getElementById('forkliftSubject')?.value || '').trim() || 'Lower the pallet';
    const messageContent = String(document.getElementById('forkliftMessageContent')?.value || '').trim();
    const selectedValue = String(forkliftDriverSelect?.value || '');
    const driverNotDefined = selectedValue === '__NOT_DEFINED__';
    const driver = getSelectedForkliftDriver();

    if (!selectedValue) {
      alert('Select a forklift driver or ~Driver not defined.');
      forkliftDriverSelect?.focus();
      return;
    }
    if (!messageContent) {
      alert('Message content is required.');
      document.getElementById('forkliftMessageContent')?.focus();
      return;
    }

    if (driverNotDefined) {
      openForkliftConfirmModal({
        messageType,
        priority,
        subject,
        messageContent,
        driverNotDefined: true,
        assignedTo: '__NOT_DEFINED__',
        assignedToName: 'Driver not defined'
      });
      return;
    }

    const phone = String(driver.telefone || '').trim();
    const email = String(driver.email || '').trim();
    if (messageType === 'SMS' && !phone) {
      alert('Selected driver has no phone registered.');
      return;
    }
    if (messageType === 'EMAIL' && !email) {
      alert('Selected driver has no email registered.');
      return;
    }

    openForkliftConfirmModal({
      messageType,
      priority,
      subject,
      messageContent,
      driverNotDefined: false,
      assignedTo: driver.id,
      assignedToName: driver.nome || driver.email || 'Forklift driver',
      recipientName: driver.nome || driver.email || 'Forklift driver',
      recipientEmail: email || null,
      recipientPhone: phone || null
    });
  });

  document.getElementById('confirmForkliftSendBtn')?.addEventListener('click', async () => {
    if (!pendingForkliftPayload) return;
    const btn = document.getElementById('confirmForkliftSendBtn');
    if (btn) btn.disabled = true;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller
      ? setTimeout(() => controller.abort(), 45000)
      : null;
    try {
      const res = await fetch(`${API_MESSAGE_REQUEST}/forklift`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(pendingForkliftPayload),
        signal: controller?.signal
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to send forklift request');
      }
      const reqNo = data.data?.requestNumber != null ? data.data.requestNumber : '';
      const waiting = !!pendingForkliftPayload.driverNotDefined || !!data.waitingForDriver;
      const driverName = pendingForkliftPayload.assignedToName || 'Driver not defined';
      pendingForkliftPayload = null;
      closeForkliftConfirmModal();
      closeForkliftRequestModal();
      if (waiting) {
        alert(
          `Request #${reqNo} created.\nStatus: Waiting for driver for request.`
        );
      } else if (data.sendPending) {
        alert(
          `Request #${reqNo} created.\nStatus: Forklift driver request selected.\nNotification is being sent to ${driverName}.`
        );
      } else {
        alert(
          `Request #${reqNo} created.\nStatus: Forklift driver request selected.\nMessage sent to ${driverName}.`
        );
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        alert('Request timed out waiting for the server. Check Search Message Request — the request may still have been created.');
      } else {
        alert(err.message || 'Error sending forklift request');
      }
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      if (btn) btn.disabled = false;
    }
  });

  document.getElementById('closeForkliftRequestModal')?.addEventListener('click', closeForkliftRequestModal);
  document.getElementById('cancelForkliftRequestBtn')?.addEventListener('click', closeForkliftRequestModal);
  document.getElementById('closeForkliftConfirmModal')?.addEventListener('click', closeForkliftConfirmModal);
  document.getElementById('cancelForkliftConfirmBtn')?.addEventListener('click', closeForkliftConfirmModal);

  forkliftRequestModal?.addEventListener('click', (e) => {
    if (e.target === forkliftRequestModal) closeForkliftRequestModal();
  });
  forkliftConfirmModal?.addEventListener('click', (e) => {
    if (e.target === forkliftConfirmModal) closeForkliftConfirmModal();
  });

  async function openNewRecordsPanel() {
    if (!newRecordsPanel) return;
    await Promise.all([loadLocations(), loadProducts(), loadSituations()]);
    fillEntryDatalists();
    clearNewRecordLines();
    addNewRecordLine();
    if (bulkEntryDatetime) {
      bulkEntryDatetime.value = toISODateTimeLocal(new Date());
    }
    newRecordsPanel.classList.add('show');
    newRecordsPanel.setAttribute('aria-hidden', 'false');
    newRecordsPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    newRecordsBody?.querySelector('.new-row-location')?.focus();
  }

  function closeNewRecordsPanel() {
    if (!newRecordsPanel) return;
    newRecordsPanel.classList.remove('show');
    newRecordsPanel.setAttribute('aria-hidden', 'true');
    clearNewRecordLines();
  }

  async function saveAllNewRecords() {
    clearRowInputErrors();
    let entryDatetime = bulkEntryDatetime?.value || '';
    if (!entryDatetime) {
      alert('Entry date/time is required.');
      return;
    }
    if (entryDatetime.length === 16) entryDatetime += ':00';

    const rows = readNewRecordRows();
    if (!rows.length) {
      alert('Add at least one line.');
      return;
    }

    const validationErrors = validateNewRecordRows(rows);
    if (validationErrors.length) {
      alert(`Please fix the following errors:\n\n${validationErrors.join('\n')}`);
      return;
    }

    const saveBtn = document.getElementById('saveNewRecordsBtn');
    if (saveBtn) saveBtn.disabled = true;

    const entryIso = new Date(entryDatetime).toISOString();
    let saved = 0;
    let restocked = 0;
    const errors = [];

    for (const row of rows) {
      const payload = {
        locationCode: row.locationCode,
        productCode: row.productCode,
        entryDatetime: entryIso,
        siprSqNumber: row.siprSqNumber,
        quantityInformed: row.quantityInformed,
        quantityCurrent: row.quantityCurrent,
        situationDetails: row.situationDetails || null,
        statCdId: 'A'
      };

      try {
        const res = await fetch(API_LOCATION_PRODUCT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!data.success) {
          const serverMsg = translateBulkSaveMessage(data.message || data.error || 'Failed to create');
          let detailed = serverMsg;
          const msgLower = serverMsg.toLowerCase();
          if (msgLower.includes('location')) {
            detailed = `Location "${row.locationCode}": ${serverMsg}`;
            markFieldError(row.rowElement, '.new-row-location');
          } else if (msgLower.includes('product')) {
            detailed = `Product "${row.productCode}": ${serverMsg}`;
            markFieldError(row.rowElement, '.new-row-product');
          } else if (msgLower.includes('quant')) {
            detailed = `Quantity "${row.quantityInformed}": ${serverMsg}`;
            markFieldError(row.rowElement, '.new-row-qty-informed');
          } else if (msgLower.includes('situation')) {
            detailed = `Situation: ${serverMsg}`;
            markFieldError(row.rowElement, '.new-row-situation');
          }
          errors.push(`Line ${row.lineNumber} - ${detailed}`);
        } else if (data.restocked) {
          restocked += 1;
        } else {
          saved += 1;
        }
      } catch (err) {
        errors.push(`Line ${row.lineNumber} - Unexpected error: ${err.message}`);
      }
    }

    if (saveBtn) saveBtn.disabled = false;

    if (errors.length) {
      const summary = [];
      if (saved > 0) summary.push(`${saved} record(s) created`);
      if (restocked > 0) summary.push(`${restocked} record(s) restocked`);
      alert(`${summary.join(', ') || '0 records saved'}.\n\nErrors:\n${errors.join('\n')}`);
      if (saved > 0 || restocked > 0) {
        hasSearched = true;
        loadRecords();
      }
      return;
    }

    const summary = [];
    if (saved > 0) summary.push(`${saved} record(s) created`);
    if (restocked > 0) summary.push(`${restocked} record(s) restocked`);
    alert(summary.join(', ') || 'Records saved.');
    closeNewRecordsPanel();
    hasSearched = true;
    loadRecords();
  }

  function confirmDelete(dataset) {
    const loc = dataset.location || '';
    const prod = dataset.product || '';
    if (!confirm(`Delete record: ${loc} / ${prod}?`)) return;

    const params = new URLSearchParams({
      locationCode: loc,
      productCode: prod,
      entryDatetime: dataset.entry || '',
      siprSqNumber: dataset.sipr || ''
    });

    fetch(`${API_LOCATION_PRODUCT}?${params}`, { method: 'DELETE', credentials: 'same-origin' })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          alert('Record deleted.');
          loadRecords();
        } else {
          alert('Error: ' + (data.message || data.error || 'Failed to delete'));
        }
      })
      .catch(err => {
        console.error(err);
        alert('Error: ' + err.message);
      });
  }

  document.getElementById('newRecordBtn').addEventListener('click', openNewRecordsPanel);
  document.getElementById('addNewRecordLineBtn')?.addEventListener('click', () => {
    const rows = newRecordsBody?.querySelectorAll('.new-record-row');
    const lastRow = rows?.length ? rows[rows.length - 1] : null;
    const lastLocationCode = lastRow
      ?.querySelector('.new-row-location')
      ?.value.trim().toUpperCase() || '';

    addNewRecordLine({ locationCode: lastLocationCode });

    const newRow = newRecordsBody?.lastElementChild;
    const productInput = newRow?.querySelector('.new-row-product');
    productInput?.focus();
  });
  document.getElementById('saveNewRecordsBtn')?.addEventListener('click', saveAllNewRecords);
  document.getElementById('cancelNewRecordsBtn')?.addEventListener('click', closeNewRecordsPanel);
  document.getElementById('closeEditQuantityCurrentModal').addEventListener('click', closeEditQuantityCurrentModal);
  document.getElementById('cancelEditQuantityCurrentBtn').addEventListener('click', closeEditQuantityCurrentModal);
  document.getElementById('applyFiltersBtn').addEventListener('click', loadRecords);

  (function applyLocationProductDeepLink() {
    const params = new URLSearchParams(window.location.search);
    const locationParam = String(params.get('location') || params.get('locationCode') || '').trim();
    const productParam = String(params.get('product') || params.get('productCode') || '').trim();
    if (!locationParam && !productParam) return;
    if (filterLocationCode && locationParam) filterLocationCode.value = locationParam.toUpperCase();
    if (filterProductCode && productParam) filterProductCode.value = productParam.toUpperCase();
    loadRecords();
  })();
  const downloadExcelBtn = document.getElementById('downloadLocationProductExcel');
  if (downloadExcelBtn) {
    downloadExcelBtn.addEventListener('click', async () => {
      if (!hasSearched) {
        await loadRecords();
      }
      await downloadLocationProductExcel(records);
    });
  }
  document.getElementById('clearFiltersBtn').addEventListener('click', () => {
    filterLocationCode.value = '';
    filterProductCode.value = '';
    if (filterCategoria) filterCategoria.value = '';
    if (filterSubcategoria) filterSubcategoria.value = '';
    toggleFilterSubcategoriaField();
    filterSituation.value = '';
    filterEntryFrom.value = '';
    filterEntryTo.value = '';
    loadRecords();
  });
  const printBtn = document.getElementById('printBtn');
  const printModal = document.getElementById('printModal');
  const closePrintModalBtn = document.getElementById('closePrintModal');
  const closePrintModalBtn2 = document.getElementById('closePrintModalBtn');
  const doPrintBtn = document.getElementById('doPrintBtn');
  const printLocationCodesList = document.getElementById('printLocationCodesList');
  const printLocationSearch = document.getElementById('printLocationSearch');
  const printLocationSearchBtn = document.getElementById('printLocationSearchBtn');
  const printLocationPickerSummary = document.getElementById('printLocationPickerSummary');
  const showEmptyPrintLocations = document.getElementById('showEmptyPrintLocations');
  let printLocationOptions = [];
  let printLocationsReady = false;
  let printSearchApplied = false;
  let printLastSearchTerm = '';
  let printSearchInProgress = false;

  function getRecordProductCode(record) {
    return record.productCode != null ? record.productCode : record.product_code || '';
  }

  function normalizeLocationCode(code) {
    return String(code == null ? '' : code).trim().toUpperCase();
  }

  function locationCodesMatch(a, b) {
    return normalizeLocationCode(a) === normalizeLocationCode(b);
  }

  function getRecordBarcode(record) {
    if (record.barcode != null) {
      const fromRecord = String(record.barcode).trim();
      if (fromRecord) return fromRecord;
    }
    const productCode = getRecordProductCode(record);
    if (!productCode) return null;
    const product = products.find((p) =>
      normalizeLocationCode(p.codigo) === normalizeLocationCode(productCode)
    );
    if (product && product.barcode != null) {
      const fromProduct = String(product.barcode).trim();
      if (fromProduct) return fromProduct;
    }
    return null;
  }

  function getRecordSituationDescription(record) {
    const fromRecord = String(record?.situationDescription || record?.sipr_nm_description || '').trim();
    if (fromRecord) return fromRecord;
    return getSituationDescriptionById(record?.siprSqNumber ?? record?.sipr_sq_number);
  }

  /** For Missing/Damaged print: show situation text instead of product barcode. */
  function getPrintSituationBarcodeReplacement(record) {
    const desc = getRecordSituationDescription(record);
    const lower = desc.toLowerCase();
    if (lower === 'missing') return 'Missing';
    if (lower === 'damaged') return 'Damaged';
    return null;
  }

  function getJsBarcodeOptions(barcodeValue) {
    const digits = String(barcodeValue).replace(/\D/g, '');
    const base = { width: 1.5, height: 52, displayValue: true };
    if (digits.length === 13) return { ...base, format: 'EAN13' };
    if (digits.length === 8) return { ...base, format: 'EAN8' };
    return { ...base, format: 'CODE128' };
  }

  function renderBarcodeSvg(svgId, barcodeValue) {
    const opts = getJsBarcodeOptions(barcodeValue);
    try {
      JsBarcode('#' + svgId, barcodeValue, opts);
      return true;
    } catch (e) {
      if (opts.format !== 'CODE128') {
        try {
          JsBarcode('#' + svgId, barcodeValue, { ...opts, format: 'CODE128' });
          return true;
        } catch (e2) {}
      }
    }
    return false;
  }

  function setPrintLocationSummary(html) {
    if (printLocationPickerSummary) printLocationPickerSummary.innerHTML = html;
  }

  function bindPrintLocationCardSelection() {
    printLocationCodesList?.querySelectorAll('input[name="printLocationCode"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        printLocationCodesList.querySelectorAll('.print-location-card').forEach((card) => {
          card.classList.toggle('is-selected', card.querySelector('input')?.checked);
        });
      });
    });
  }

  function renderPrintLocationIdle(message) {
    if (!printLocationCodesList) return;
    printLocationCodesList.innerHTML = `
      <div class="print-location-empty">
        <i class="fas fa-keyboard"></i>
        <p>${escapeHtml(message || 'Type a Location Code and click Search.')}</p>
      </div>
    `;
    setPrintLocationSummary('<span>Type a location and click Search</span>');
  }

  function renderPrintLocationOptions(searchTerm = '', showEmpty = false) {
    if (!printLocationCodesList) return;
    const search = normalizeLocationCode(searchTerm);
    if (!search) {
      printSearchApplied = false;
      renderPrintLocationIdle();
      return;
    }

    const filtered = printLocationOptions.filter((option) => {
      if (!showEmpty && !option.hasStock) return false;
      return option.code.includes(search) ||
        option.section.toUpperCase().includes(search) ||
        option.accessType.toUpperCase().includes(search);
    });

    const selected = getSelectedLocationCode();
    printLocationCodesList.innerHTML = filtered.length
      ? filtered.map((option) => `
          <label class="print-location-card${option.code === selected ? ' is-selected' : ''}">
            <input type="radio" name="printLocationCode" value="${escapeHtml(option.code)}"${option.code === selected ? ' checked' : ''}>
            <span class="print-location-card-icon"><i class="fas fa-map-marker-alt"></i></span>
            <span class="print-location-card-content">
              <strong>${escapeHtml(option.code)}</strong>
              <small>${escapeHtml([option.section, option.accessType].filter(Boolean).join(' · ') || 'Location')}</small>
            </span>
            <span class="print-location-stock ${option.hasStock ? 'has-stock' : 'no-stock'}">
              ${option.hasStock ? '<i class="fas fa-box"></i> In stock' : 'No stock'}
            </span>
          </label>
        `).join('')
      : '<div class="print-location-empty"><i class="fas fa-search"></i><p>No matching locations found.</p></div>';

    setPrintLocationSummary(`<span><strong>${filtered.length}</strong> shown</span>`);
    bindPrintLocationCardSelection();
  }

  async function ensurePrintLocationOptions() {
    if (printLocationsReady && printLocationOptions.length) return;
    if (locations.length === 0) {
      await loadLocations();
    }
    const qtyRes = await fetch(API_LOCATION_PRODUCT + '/location-codes-with-quantity');
    if (!qtyRes.ok) throw new Error('Failed to load locations with stock');
    const qtyData = await qtyRes.json();
    const withQty = new Set(
      (qtyData.success && Array.isArray(qtyData.data) ? qtyData.data : [])
        .map((code) => normalizeLocationCode(code))
        .filter(Boolean)
    );

    printLocationOptions = locations
      .map((location) => ({
        code: getLocationCode(location),
        section: String(location.section || ''),
        accessType: String(location.accessType || location.access_type || ''),
        hasStock: withQty.has(getLocationCode(location))
      }))
      .filter((option) => option.code)
      .sort((a, b) => {
        const aHasQty = a.hasStock ? 0 : 1;
        const bHasQty = b.hasStock ? 0 : 1;
        if (aHasQty !== bHasQty) return aHasQty - bHasQty;
        return a.code.localeCompare(b.code, undefined, { sensitivity: 'base' });
      });
    printLocationsReady = true;
  }

  async function searchPrintLocations() {
    if (printSearchInProgress) return;
    const searchTerm = printLocationSearch?.value || '';
    const showEmpty = Boolean(showEmptyPrintLocations?.checked);
    if (!String(searchTerm).trim()) {
      printSearchApplied = false;
      printLastSearchTerm = '';
      renderPrintLocationIdle('Type a Location Code and click Search.');
      printLocationSearch?.focus();
      return;
    }

    printSearchInProgress = true;
    if (printLocationSearchBtn) printLocationSearchBtn.disabled = true;
    printLocationCodesList.innerHTML = `
      <div class="print-location-empty">
        <i class="fas fa-spinner fa-spin"></i>
        <p>Searching...</p>
      </div>
    `;
    setPrintLocationSummary('<span>Searching...</span>');
    try {
      await ensurePrintLocationOptions();
      if (printLocationOptions.length === 0) {
        printLocationCodesList.innerHTML = '<div class="print-location-empty"><i class="fas fa-map-marker-alt"></i><p>No location codes found. Register locations first.</p></div>';
        setPrintLocationSummary('<span>No locations available</span>');
        return;
      }
      printSearchApplied = true;
      printLastSearchTerm = searchTerm;
      renderPrintLocationOptions(searchTerm, showEmpty);
    } catch (e) {
      console.error('Print location search error:', e);
      printLocationCodesList.innerHTML = '<div class="print-location-empty"><i class="fas fa-exclamation-triangle"></i><p>Error loading locations. Check console and ensure the server is running.</p></div>';
      setPrintLocationSummary('<span>Search failed</span>');
    } finally {
      printSearchInProgress = false;
      if (printLocationSearchBtn) printLocationSearchBtn.disabled = false;
    }
  }

  function openPrintModal() {
    if (!printModal || !printLocationCodesList) return;
    const printBarcodesCheckbox = document.getElementById('printBarcodesCheckbox');
    if (printBarcodesCheckbox) printBarcodesCheckbox.checked = true;
    resetPrintFontSize();
    printSearchApplied = false;
    printLastSearchTerm = '';
    if (printLocationSearch) printLocationSearch.value = '';
    if (showEmptyPrintLocations) showEmptyPrintLocations.checked = false;
    renderPrintLocationIdle();
    printModal.classList.add('show');
    printLocationSearch?.focus();
  }

  function closePrintModal() {
    printModal.classList.remove('show');
  }

  function getSelectedLocationCode() {
    const selected = printLocationCodesList
      ?.querySelector('input[name="printLocationCode"]:checked');
    return selected?.value || null;
  }

  function getPrintFontSize() {
    const selected = document.querySelector('input[name="printFontSize"]:checked');
    const size = selected ? parseInt(selected.value, 10) : 64;
    return [64, 70, 80, 85].includes(size) ? size : 64;
  }

  function resetPrintFontSize() {
    const defaultSize = document.querySelector('input[name="printFontSize"][value="64"]');
    if (defaultSize) defaultSize.checked = true;
  }

  if (printBtn) printBtn.addEventListener('click', openPrintModal);
  if (closePrintModalBtn) closePrintModalBtn.addEventListener('click', closePrintModal);
  if (closePrintModalBtn2) closePrintModalBtn2.addEventListener('click', closePrintModal);
  if (printLocationSearchBtn) printLocationSearchBtn.addEventListener('click', searchPrintLocations);
  if (printLocationSearch) {
    printLocationSearch.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        searchPrintLocations();
      }
    });
  }
  if (showEmptyPrintLocations) {
    showEmptyPrintLocations.addEventListener('change', () => {
      if (printSearchApplied) {
        renderPrintLocationOptions(printLastSearchTerm, Boolean(showEmptyPrintLocations.checked));
      }
    });
  }
  if (doPrintBtn) {
    doPrintBtn.addEventListener('click', async () => {
      const selected = getSelectedLocationCode();
      if (!selected) {
        alert('Select one location code.');
        return;
      }
      try {
        if (products.length === 0) {
          await loadProducts();
        }
        const res = await fetch(API_LOCATION_PRODUCT + '?locationCode=' + encodeURIComponent(selected));
        if (!res.ok) throw new Error('Failed to load records');
        const data = await res.json();
        const allRecords = (data.success && data.data) ? data.data : [];
        const records = allRecords
          .filter((r) => locationCodesMatch(r.locationCode || r.location_code, selected))
          .sort((a, b) => {
            const pa = String(getRecordProductCode(a)).toUpperCase();
            const pb = String(getRecordProductCode(b)).toUpperCase();
            return pa.localeCompare(pb);
          });
        if (records.length === 0) {
          alert('No products with quantity at this location. Choose a location without "(no stock)".');
          return;
        }
        const printBarcodes = document.getElementById('printBarcodesCheckbox')?.checked !== false;
        const printFontSize = getPrintFontSize();
        if (printBarcodes && typeof JsBarcode === 'undefined') {
          alert('Barcode library not loaded. Refresh the page and try again.');
          return;
        }

        const tempId = 'printTemp_' + Date.now();
        const temp = document.createElement('div');
        temp.id = tempId;
        temp.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;';
        document.body.appendChild(temp);

        const barcodeSvgs = [];
        const barcodePrefix = 'bcPrint_' + Date.now() + '_';
        if (printBarcodes) {
          for (let i = 0; i < records.length; i++) {
            if (getPrintSituationBarcodeReplacement(records[i])) {
              barcodeSvgs.push('');
              continue;
            }
            const barcodeValue = getRecordBarcode(records[i]);
            if (!barcodeValue) {
              barcodeSvgs.push('');
              continue;
            }
            const svgId = barcodePrefix + i;
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('class', 'report-barcode');
            svg.id = svgId;
            temp.appendChild(svg);
            barcodeSvgs.push(renderBarcodeSvg(svgId, barcodeValue) ? svg.outerHTML : '');
            temp.removeChild(svg);
          }
        }

        let locationBarcodeSvg = '';
        if (printBarcodes) {
          const locationSvgId = 'locationBarcode_' + Date.now();
          const locationSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          locationSvg.setAttribute('class', 'report-location-barcode');
          locationSvg.id = locationSvgId;
          temp.appendChild(locationSvg);
          if (renderBarcodeSvg(locationSvgId, selected)) {
            locationBarcodeSvg = locationSvg.outerHTML;
          }
          temp.removeChild(locationSvg);
        }

        document.body.removeChild(temp);
        const rowsHtml = records.map((r, i) => {
          const productCode = escapeHtml(String(getRecordProductCode(r)));
          const quantityCurrent = r.quantityCurrent != null ? r.quantityCurrent : (r.quantity_current ?? 0);
          const situationReplacement = getPrintSituationBarcodeReplacement(r);
          const productBarcode = getRecordBarcode(r);
          let markHtml = '';
          if (printBarcodes) {
            if (situationReplacement) {
              markHtml = `<div class="report-situation-label">${escapeHtml(situationReplacement)}</div>`;
            } else if (barcodeSvgs[i]) {
              markHtml = `<div class="report-barcode-wrapper">${barcodeSvgs[i]}</div>`;
            } else if (productBarcode) {
              markHtml = `<div class="report-barcode-fallback">${escapeHtml(productBarcode)}</div>`;
            }
          }
          return `
            <tr>
              <td>
                <div class="report-product-row">
                  ${printBarcodes ? `<div class="report-product-mark">${markHtml}</div>` : ''}
                  <div class="report-product-code">${productCode}</div>
                </div>
              </td>
              <td class="report-quantity">${quantityCurrent}</td>
            </tr>
          `;
        }).join('');

        const locationBarcodeHtml = printBarcodes && locationBarcodeSvg
          ? `<div class="report-location-barcode-wrapper">${locationBarcodeSvg}</div>`
          : '';
        const printDate = new Date().toLocaleString();
        const w = window.open('', '_blank', 'width=1100,height=750');
        if (!w) {
          alert('Allow popups to print.');
          return;
        }
        w.document.write(`
<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Report - ${escapeHtml(selected)}</title>
<style>
  @page{size:landscape;margin:10mm;}
  *{box-sizing:border-box;}
  body{font-family:Arial,sans-serif;margin:0;padding:0;color:#111;}
  .report-header{position:relative;display:flex;justify-content:center;align-items:center;gap:18px;min-height:84px;margin-bottom:14px;border-bottom:2px solid #222;padding:8px 0 12px;}
  .report-print-date{position:absolute;top:0;left:0;font-size:10px;font-weight:400;color:#555;white-space:nowrap;}
  .report-location-text{text-align:center;}
  .report-location-title{font-size:18px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;}
  .report-location-code{display:block;margin-top:3px;font-size:${printFontSize}px;font-weight:800;line-height:1.05;}
  .report-location-barcode-wrapper{display:flex;align-items:center;max-height:72px;overflow:hidden;}
  .report-location-barcode{display:block;max-width:360px;height:68px;}
  table{width:100%;border-collapse:collapse;}
  td{border:1px solid #aaa;padding:8px 12px;vertical-align:middle;}
  td:first-child{width:82%;}
  .report-product-row{display:flex;align-items:center;gap:16px;min-width:0;}
  .report-product-mark{flex:0 0 180px;width:180px;max-width:180px;display:flex;align-items:center;justify-content:center;min-height:64px;}
  .report-product-code{flex:1 1 auto;min-width:0;max-width:100%;font-size:${printFontSize}px;font-weight:800;line-height:1.05;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .report-barcode-wrapper{display:flex;align-items:center;width:100%;height:64px;overflow:hidden;}
  .report-barcode{display:block;max-width:100%;height:62px;}
  .report-barcode-fallback{font-size:14px;font-family:monospace;width:100%;}
  .report-situation-label{width:100%;font-size:22px;font-weight:800;letter-spacing:.03em;text-transform:uppercase;color:#111;line-height:1.1;text-align:center;}
  .report-quantity{width:18%;font-size:${printFontSize}px;font-weight:800;text-align:center;white-space:nowrap;}
</style>
</head><body>
<div class="report-header">
  <div class="report-print-date">${escapeHtml(printDate)}</div>
  ${locationBarcodeHtml}
  <div class="report-location-text">
    <div class="report-location-title">Location Code</div>
    <span class="report-location-code">${escapeHtml(selected)}</span>
  </div>
</div>
<table>
  <tbody>${rowsHtml}</tbody>
</table>
</body></html>
        `);
        w.document.close();
        w.focus();
        setTimeout(function() { w.print(); }, 800);
      } catch (e) {
        console.error(e);
        alert('Error loading report data.');
      }
    });
  }
  if (printModal) printModal.addEventListener('click', (e) => { if (e.target === printModal) closePrintModal(); });

  if (editQuantityCurrentModal) {
    editQuantityCurrentModal.addEventListener('click', (e) => {
      if (e.target === editQuantityCurrentModal) closeEditQuantityCurrentModal();
    });
  }

  const locationHelpBtn = document.getElementById('locationHelpBtn');
  const locationHelpModal = document.getElementById('locationHelpModal');
  const closeLocationHelpModal = document.getElementById('closeLocationHelpModal');
  const closeLocationHelpBtn = document.getElementById('closeLocationHelpBtn');

  function openLocationHelp() {
    if (!locationHelpModal) return;
    locationHelpModal.classList.add('is-open');
    locationHelpModal.style.display = 'flex';
    closeLocationHelpBtn?.focus();
  }

  function closeLocationHelp() {
    if (!locationHelpModal) return;
    locationHelpModal.classList.remove('is-open');
    locationHelpModal.style.display = 'none';
  }

  if (locationHelpBtn) locationHelpBtn.addEventListener('click', openLocationHelp);
  if (closeLocationHelpModal) closeLocationHelpModal.addEventListener('click', closeLocationHelp);
  if (closeLocationHelpBtn) closeLocationHelpBtn.addEventListener('click', closeLocationHelp);
  if (locationHelpModal) {
    locationHelpModal.addEventListener('click', (e) => {
      if (e.target === locationHelpModal) closeLocationHelp();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'F1') {
      e.preventDefault();
      openLocationHelp();
      return;
    }
    if (e.key === 'Escape') {
      if (forkliftConfirmModal?.classList.contains('show')) {
        closeForkliftConfirmModal();
        return;
      }
      if (forkliftRequestModal?.classList.contains('show')) {
        closeForkliftRequestModal();
        return;
      }
      if (locationHelpModal?.classList.contains('is-open')) {
        closeLocationHelp();
      }
    }
  });

  (async () => {
    setupCategoryFilters();
    await Promise.all([loadLocations(), loadProducts(), loadSituations()]);
    fillFilterSituation();
    renderTable();
    // Warm forklift modal data so the first click is fast on Approval/homolog.
    prefetchForkliftRequestData();
  })();
});
