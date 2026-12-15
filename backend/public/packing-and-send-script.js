(function () {
  const API = '/api/packing-and-send';
  const CUSTOMERS_API = '/api/customers';
  const form = document.getElementById('packingForm');
  const packingIdInput = document.getElementById('packingId');
  const itemsContainer = document.getElementById('itemsContainer');
  const photoPreview = document.getElementById('photoPreview');
  const cameraInput = document.getElementById('cameraInput');
  const uploadInput = document.getElementById('uploadInput');
  const ocrStatus = document.getElementById('ocrStatus');
  const readPhotoBtn = document.getElementById('readPhotoBtn');
  const skipOcrBtn = document.getElementById('skipOcrBtn');
  const customerNameDisplay = document.getElementById('customerNameDisplay');
  const saveBtn = document.getElementById('saveBtn');
  const saveOverlay = document.getElementById('pwpSaveOverlay');
  let photoDataUrl = null;
  let ocrRunId = 0;
  let ocrBusy = false;
  let ocrAbort = null;
  let customerLookupToken = 0;
  let saveBusy = false;

  function setSaveBusy(busy) {
    saveBusy = Boolean(busy);
    document.body.classList.toggle('pwp-saving', saveBusy);
    if (saveOverlay) {
      saveOverlay.hidden = !saveBusy;
      saveOverlay.setAttribute('aria-hidden', saveBusy ? 'false' : 'true');
    }
    if (saveBtn) {
      saveBtn.disabled = saveBusy;
      saveBtn.innerHTML = saveBusy
        ? '<i class="fas fa-spinner fa-spin"></i> Saving...'
        : '<i class="fas fa-save"></i> Save';
    }
    if (form) {
      form.querySelectorAll('input, select, textarea, button').forEach((el) => {
        if (el === saveBtn) return;
        if (saveBusy) {
          if (!el.dataset.pwpPrevDisabled) {
            el.dataset.pwpPrevDisabled = el.disabled ? '1' : '0';
          }
          el.disabled = true;
        } else if (el.dataset.pwpPrevDisabled != null) {
          el.disabled = el.dataset.pwpPrevDisabled === '1';
          delete el.dataset.pwpPrevDisabled;
        }
      });
    }
  }

  function selectedPhotoKind() {
    return document.querySelector('input[name="photoKind"]:checked')?.value || 'picking_note';
  }

  function setPhotoKind(value) {
    const kind = value === 'product' ? 'product' : 'picking_note';
    const radio = document.querySelector(`input[name="photoKind"][value="${kind}"]`);
    if (radio) radio.checked = true;
    refreshPhotoKindUi();
  }

  function shouldStorePhoto() {
    return selectedPhotoKind() === 'product' && Boolean(photoDataUrl);
  }

  function refreshPhotoKindUi() {
    const kind = selectedPhotoKind();
    const isNote = kind === 'picking_note';
    if (readPhotoBtn) {
      readPhotoBtn.hidden = !isNote || !photoDataUrl || ocrBusy;
    }
    if (skipOcrBtn && !ocrBusy) skipOcrBtn.hidden = true;
    if (!photoDataUrl) return;
    if (isNote) {
      if (!ocrBusy && ocrStatus && !ocrStatus.textContent) {
        setOcrStatus('Picking note photo ready. Tap Read fields. This note photo will not be stored.');
      }
    } else {
      setOcrStatus('Product photo ready. Fill the header manually. This photo will be saved with the packing record.');
    }
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fieldValue(id) {
    return String(document.getElementById(id)?.value || '').trim();
  }

  function setField(id, value) {
    const el = document.getElementById(id);
    if (el) el.value = value == null ? '' : String(value);
    if (id === 'pickingNumber') refreshCustomerSection(el ? el.value : value);
  }

  function setOcrStatus(message) {
    if (ocrStatus) ocrStatus.textContent = message || '';
  }

  function normalizeUnitType(value) {
    const type = String(value || '').trim().toLowerCase();
    if (type === 'skid' || type === 'box' || type === 'pallet') return type;
    return 'pallet';
  }

  function typeFromLabel(label, fallback) {
    const text = String(label || '');
    if (/\bskid\b/i.test(text)) return 'skid';
    if (/\bbox\b/i.test(text)) return 'box';
    if (/\bpallet\b/i.test(text)) return 'pallet';
    return normalizeUnitType(fallback);
  }

  function unitLabel(type, index) {
    const t = normalizeUnitType(type);
    const name = t.charAt(0).toUpperCase() + t.slice(1);
    return `${name} ${index + 1}`;
  }

  function selectedPackType() {
    if (isAustraliaPost() && selectedAusPostSize()) return 'box';
    const first = itemsContainer?.querySelector('.item-type')?.value;
    return normalizeUnitType(first || 'pallet');
  }

  function isAustraliaPost() {
    return fieldValue('transport') === 'australia_post';
  }

  function selectedAusPostSize() {
    return fieldValue('ausPostSize');
  }

  function ausPostNeedsDimensions() {
    return selectedAusPostSize() === 'box';
  }

  function dimensionsRequired() {
    if (!isAustraliaPost()) return true;
    return ausPostNeedsDimensions();
  }

  function isAusPostExpress() {
    return Boolean(document.getElementById('ausPostExpress')?.checked);
  }

  function setAusPostExpress(checked) {
    const el = document.getElementById('ausPostExpress');
    if (el) el.checked = Boolean(checked);
  }

  function refreshTransportUi() {
    const ausGroup = document.getElementById('ausPostSizeGroup');
    const ausSize = document.getElementById('ausPostSize');
    const ausExpress = document.getElementById('ausPostExpress');
    const ausHelp = document.getElementById('ausPostSizeHelp');
    const dimsSection = document.getElementById('dimensionsSection');
    const help = document.getElementById('itemsHelp');
    const isAus = isAustraliaPost();
    if (ausGroup) ausGroup.classList.toggle('is-disabled', !isAus);
    if (ausSize) ausSize.disabled = !isAus;
    if (ausExpress) ausExpress.disabled = !isAus;
    if (ausHelp) ausHelp.hidden = !isAus;
    if (!isAus) {
      setField('ausPostSize', '');
      setAusPostExpress(false);
      if (dimsSection) dimsSection.hidden = false;
      if (help) {
        help.textContent = 'Qty above creates the rows. On each row choose Pallet, Skid or Box and enter dimensions/weight.';
      }
      return;
    }
    const size = selectedAusPostSize();
    const needsDims = size === 'box';
    if (dimsSection) dimsSection.hidden = Boolean(size) && !needsDims;
    const ausMsg = needsDims
      ? 'Australia Post Box: enter dimensions/weight for each row.'
      : size
        ? 'Australia Post Extra Small / Small / Medium: no dimensions required.'
        : 'Select Australia Post size. Box needs dimensions; Extra Small, Small and Medium do not.';
    if (ausHelp) ausHelp.textContent = ausMsg;
    if (help) help.textContent = ausMsg;
  }

  function desiredRowCount() {
    const n = Number(document.getElementById('packCount')?.value);
    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.min(40, Math.round(n));
  }

  function setPhoto(dataUrl) {
    photoDataUrl = dataUrl || null;
    if (!photoPreview) return;
    if (!photoDataUrl) {
      photoPreview.textContent = 'No photo yet';
      if (readPhotoBtn) readPhotoBtn.hidden = true;
      if (skipOcrBtn) skipOcrBtn.hidden = true;
      return;
    }
    const alt = selectedPhotoKind() === 'product' ? 'Product photo' : 'Picking note photo';
    photoPreview.innerHTML = `<img src="${photoDataUrl}" alt="${alt}">`;
    refreshPhotoKindUi();
  }

  function numOrEmpty(value) {
    if (value == null || value === '') return '';
    const n = Number(value);
    return Number.isFinite(n) ? String(n) : '';
  }

  function addItemRow(item = {}, index) {
    if (!itemsContainer) return;
    const rowIndex = index != null ? index : itemsContainer.querySelectorAll('.pwp-item-row').length;
    const unitType = normalizeUnitType(item.unitType || typeFromLabel(item.label, 'pallet'));
    const row = document.createElement('div');
    row.className = 'pwp-item-row';
    row.innerHTML = `
      <div>
        <label>Type</label>
        <select class="item-type" aria-label="Unit type">
          <option value="pallet">Pallet</option>
          <option value="skid">Skid</option>
          <option value="box">Box</option>
        </select>
      </div>
      <div>
        <label title="Length"><span class="pwp-label-full">Length</span><span class="pwp-label-short">L</span></label>
        <input type="number" class="item-length" step="0.01" min="0" aria-label="Length">
      </div>
      <div>
        <label title="Width"><span class="pwp-label-full">Width</span><span class="pwp-label-short">W</span></label>
        <input type="number" class="item-width" step="0.01" min="0" aria-label="Width">
      </div>
      <div>
        <label title="Height"><span class="pwp-label-full">Height</span><span class="pwp-label-short">H</span></label>
        <input type="number" class="item-height" step="0.01" min="0" aria-label="Height">
      </div>
      <div>
        <label title="Weight kg"><span class="pwp-label-full">Weight kg</span><span class="pwp-label-short">kg</span></label>
        <input type="number" class="item-weight" step="0.01" min="0" aria-label="Weight kg">
      </div>
      <button type="button" class="btn-icon item-remove" title="Remove"><i class="fas fa-trash"></i></button>
    `;
    row.querySelector('.item-type').value = unitType;
    row.querySelector('.item-length').value = numOrEmpty(item.lengthCm);
    row.querySelector('.item-width').value = numOrEmpty(item.widthCm);
    row.querySelector('.item-height').value = numOrEmpty(item.heightCm);
    row.querySelector('.item-weight').value = numOrEmpty(item.weightKg);
    row.querySelector('.item-remove')?.addEventListener('click', () => {
      row.remove();
      const countEl = document.getElementById('packCount');
      const remaining = itemsContainer.querySelectorAll('.pwp-item-row').length;
      if (countEl) countEl.value = String(Math.max(1, remaining));
      if (!remaining) syncRowsFromQty();
    });
    itemsContainer.appendChild(row);
  }

  function readItems() {
    return Array.from(itemsContainer.querySelectorAll('.pwp-item-row')).map((row, index) => {
      const toNum = (sel) => {
        const raw = row.querySelector(sel)?.value;
        if (raw == null || String(raw).trim() === '') return null;
        const n = Number(raw);
        return Number.isFinite(n) ? n : null;
      };
      const unitType = normalizeUnitType(row.querySelector('.item-type')?.value);
      return {
        label: unitLabel(unitType, index),
        unitType,
        lengthCm: toNum('.item-length'),
        widthCm: toNum('.item-width'),
        heightCm: toNum('.item-height'),
        weightKg: toNum('.item-weight')
      };
    });
  }

  function syncRowsFromQty(options = {}) {
    const reset = Boolean(options && options.reset);
    const count = reset ? 1 : desiredRowCount();
    const countEl = document.getElementById('packCount');
    if (countEl) countEl.value = String(count);
    const existing = reset ? [] : readItems();
    if (itemsContainer) itemsContainer.innerHTML = '';
    for (let i = 0; i < count; i += 1) {
      addItemRow(existing[i] || { unitType: existing[i - 1]?.unitType || 'pallet' }, i);
    }
  }

  function todayLocalIsoDate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function toDateInputValue(value) {
    if (!value) return todayLocalIsoDate();
    const raw = String(value).trim();
    // Date-only (YYYY-MM-DD) — keep as-is. Do not slice ISO timestamps (UTC day ≠ local day).
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return todayLocalIsoDate();
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function setCustomerNameDisplay(name, state) {
    if (!customerNameDisplay) return;
    if (!name) {
      customerNameDisplay.textContent = state === 'missing'
        ? 'Customer not found for this code.'
        : '';
      customerNameDisplay.classList.toggle('is-missing', state === 'missing');
      customerNameDisplay.classList.toggle('is-found', false);
      return;
    }
    customerNameDisplay.textContent = name;
    customerNameDisplay.classList.toggle('is-missing', false);
    customerNameDisplay.classList.toggle('is-found', true);
  }

  function sectionFromPickingNumber(picking) {
    const raw = String(picking == null ? '' : picking)
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .trim();
    if (!raw) return '';
    const match = raw.match(/[A-Za-z]/);
    const first = match ? match[0].toUpperCase() : '';
    if (first === 'B') return 'Bathware';
    if (first === 'F') return 'Furniture';
    if (first === 'D') return 'Doorware';
    return 'Other';
  }

  function refreshCustomerSection(pickingOverride) {
    const pickingEl = document.getElementById('pickingNumber');
    const sectionEl = document.getElementById('customerSection');
    // Ignore Event/objects from addEventListener (String(event) => "[object Event]" → Other)
    const picking = (typeof pickingOverride === 'string' || typeof pickingOverride === 'number')
      ? String(pickingOverride)
      : (pickingEl ? pickingEl.value : '');
    if (!sectionEl) return;
    sectionEl.value = sectionFromPickingNumber(picking);
  }

  async function lookupCustomerName(code) {
    const cleaned = String(code || '').trim();
    const token = ++customerLookupToken;
    if (!cleaned) {
      setCustomerNameDisplay('');
      return;
    }
    try {
      const res = await fetch(`${CUSTOMERS_API}/by-code/${encodeURIComponent(cleaned)}`, {
        credentials: 'same-origin'
      });
      if (token !== customerLookupToken) return;
      if (res.status === 404) {
        setCustomerNameDisplay('', 'missing');
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.data) {
        setCustomerNameDisplay('', 'missing');
        return;
      }
      setCustomerNameDisplay(data.data.custNmCustomer || data.data.cust_nm_customer || '');
    } catch (_) {
      if (token !== customerLookupToken) return;
      setCustomerNameDisplay('');
    }
  }

  function clearForm() {
    packingIdInput.value = '';
    ['pickingNumber', 'customerCode', 'customerReference', 'customerSection', 'soNumber', 'deliverToAddress',
      'trackingNumber', 'freightAmount', 'notes'].forEach((id) => setField(id, ''));
    setField('packCount', '1');
    setField('transport', '');
    setField('ausPostSize', '');
    setAusPostExpress(false);
    setField('uploadDate', todayLocalIsoDate());
    setCustomerNameDisplay('');
    refreshCustomerSection();
    setPhotoKind('picking_note');
    setPhoto(null);
    setOcrStatus('');
    // New/Cancel must wipe pallet/skid/box rows (dims + type), not keep the previous first row.
    syncRowsFromQty({ reset: true });
    refreshTransportUi();
    document.getElementById('pwpPageTitle').textContent = 'Packing and Send';
  }

  function fillForm(data) {
    packingIdInput.value = data.id || '';
    setField('pickingNumber', data.pickingNumber);
    refreshCustomerSection(data.pickingNumber);
    setField('customerCode', data.customerCode);
    setField('customerReference', data.customerReference);
    setField('soNumber', data.soNumber);
    setField('deliverToAddress', data.deliverToAddress);
    setField('trackingNumber', data.trackingNumber);
    setField('freightAmount', data.freightAmount != null ? String(data.freightAmount) : '');
    setField('transport', data.transport || '');
    setField('ausPostSize', data.parcelSize || '');
    setAusPostExpress(Boolean(data.express) && String(data.transport || '') === 'australia_post');
    setField('notes', data.notes);
    setField('uploadDate', toDateInputValue(data.createdAt));
    if (data.customerName) {
      setCustomerNameDisplay(data.customerName);
    } else {
      lookupCustomerName(data.customerCode);
    }
    if (data.photoUrl) {
      setPhotoKind('product');
      photoDataUrl = null;
      photoPreview.innerHTML = `<img src="${escapeHtml(data.photoUrl)}" alt="Product photo">`;
      if (readPhotoBtn) readPhotoBtn.hidden = true;
      setOcrStatus('Saved product photo on file. Header can be edited; take a new Product photo to replace it.');
    } else {
      setPhotoKind('picking_note');
      setPhoto(null);
    }
    const items = Array.isArray(data.items) && data.items.length
      ? data.items.map((item) => ({
        ...item,
        unitType: typeFromLabel(item.label, data.packType || 'pallet')
      }))
      : [{ unitType: normalizeUnitType(data.packType) }];
    setField('packCount', Math.max(1, items.length, Number(data.packCount) || 1));
    itemsContainer.innerHTML = '';
    const count = desiredRowCount();
    for (let i = 0; i < count; i += 1) {
      addItemRow(items[i] || { unitType: items[0]?.unitType || 'pallet' }, i);
    }
    document.getElementById('pwpPageTitle').textContent = 'Edit Packing and Send';
    refreshTransportUi();
  }

  function applyParsedNote(parsed) {
    if (!parsed) return;
    if (parsed.pickingNumber) {
      setField('pickingNumber', parsed.pickingNumber);
      refreshCustomerSection(parsed.pickingNumber);
    }
    if (parsed.customerCode) {
      setField('customerCode', parsed.customerCode);
      lookupCustomerName(parsed.customerCode);
    }
    if (parsed.customerReference) setField('customerReference', parsed.customerReference);
    if (parsed.soNumber) setField('soNumber', parsed.soNumber);
    if (parsed.deliverToAddress) setField('deliverToAddress', parsed.deliverToAddress);
    // Qty / type / dimensions stay manual.
  }

  function firstMatch(text, patterns) {
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match && match[1]) return String(match[1]).trim();
    }
    return '';
  }

  function cleanCode(value) {
    return String(value || '')
      .replace(/[^A-Za-z0-9&./\-]/g, '')
      .trim()
      .toUpperCase();
  }

  function parseDimensionsChunk(chunk) {
    const match = String(chunk || '').match(
      /(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)(?:\s*[-–:]?\s*(\d+(?:\.\d+)?)\s*(?:kg|kgs)?)?/i
    );
    if (!match) return null;
    return {
      lengthCm: Number(match[1]),
      widthCm: Number(match[2]),
      heightCm: Number(match[3]),
      weightKg: match[4] != null ? Number(match[4]) : null
    };
  }

  function parsePickingNoteText(raw) {
    const text = String(raw || '').replace(/\r/g, '\n');
    const flat = text.replace(/[ \t]+/g, ' ');

    const pickingNumber = cleanCode(firstMatch(flat, [
      /Picking\s*No\.?\s*[:|]?\s*([A-Z0-9]{4,})/i,
      /\b(B\d{5,})\b/
    ]));

    const customerCode = cleanCode(firstMatch(flat, [
      /Customer\s*Code\s*[:|]?\s*([A-Z0-9&./\-]{2,})/i
    ]));

    const customerReference = cleanCode(firstMatch(flat, [
      /Customer\s*Reference\s*[:|]?\s*([A-Z0-9&./\-]{2,})/i
    ]));

    const soNumber = cleanCode(firstMatch(flat, [
      /SO\s*Number\s*[:|]?\s*([A-Z0-9]{4,})/i,
      /\bSO\b\s*[:|]?\s*([A-Z0-9]{4,})/i
    ]));

    let deliverToAddress = '';
    const deliverMatch = text.match(
      /Deliver\s*to\s*[:|]?\s*([\s\S]{8,220}?)(?=\n\s*(?:Picking\s*No|Date\s*:|Customer\s*Code|Instructions|Internal|Product\b|Qty|Quantity)|$)/i
    );
    if (deliverMatch) {
      deliverToAddress = deliverMatch[1]
        .split('\n')
        .map((line) => line.replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .slice(0, 4)
        .join(', ');
    }

    let packType = 'pallet';
    if (/\bskid\b/i.test(flat) && !/\bpallet\b/i.test(flat)) packType = 'skid';
    if (/\bbox\b/i.test(flat) && !/\bpallet\b/i.test(flat) && !/\bskid\b/i.test(flat)) packType = 'box';
    // Prefer pallet when the note uses the Box/Pallet/Skid footer line.
    if (/Box\s*\/\s*Pallet\s*\/\s*Skid/i.test(flat) && /\bpallet\b/i.test(flat)) packType = 'pallet';

    const items = [];
    const multiRe = /(?:Pallet|Skid|Box)\s*(\d+)\s*[:\-]?\s*(\d+(?:\.\d+)?\s*[x×*]\s*\d+(?:\.\d+)?\s*[x×*]\s*\d+(?:\.\d+)?(?:\s*[-–:]?\s*\d+(?:\.\d+)?\s*(?:kg|kgs)?)?)/gi;
    let multiMatch;
    while ((multiMatch = multiRe.exec(flat)) !== null) {
      const dims = parseDimensionsChunk(multiMatch[2]);
      if (!dims) continue;
      const labelType = /pallet/i.test(multiMatch[0]) ? 'pallet'
        : /skid/i.test(multiMatch[0]) ? 'skid'
          : 'box';
      packType = labelType;
      items.push({
        label: `${labelType[0].toUpperCase()}${labelType.slice(1)} ${multiMatch[1]}`,
        ...dims
      });
    }

    let dimensions = null;
    if (!items.length) {
      const footerDims = firstMatch(flat, [
        /Dimensions?\s*[:|]?\s*(\d+(?:\.\d+)?\s*[x×*]\s*\d+(?:\.\d+)?\s*[x×*]\s*\d+(?:\.\d+)?)/i
      ]);
      const footerWeight = firstMatch(flat, [
        /Weight\s*[:|]?\s*(\d+(?:\.\d+)?)\s*(?:kg|kgs)?/i
      ]);
      dimensions = parseDimensionsChunk(footerDims);
      if (dimensions && footerWeight) dimensions.weightKg = Number(footerWeight);
    }

    let packCount = items.length || null;
    const countMatch = flat.match(/Box\s*\/\s*Pallet\s*\/\s*Skid[\s\S]{0,40}?(\d{1,2})\b/i)
      || flat.match(/\b(?:Pallet|Skid|Box)\b[\s\S]{0,12}?(\d{1,2})\b/i);
    if (countMatch && Number(countMatch[1]) > 0) {
      packCount = Number(countMatch[1]);
    }

    return {
      pickingNumber,
      customerCode,
      customerReference,
      soNumber,
      deliverToAddress,
      packType,
      packCount: packCount || (items.length ? items.length : 1),
      items,
      dimensions
    };
  }

  function setOcrBusy(isBusy) {
    ocrBusy = Boolean(isBusy);
    if (skipOcrBtn) skipOcrBtn.hidden = !ocrBusy;
    if (readPhotoBtn) {
      readPhotoBtn.hidden = selectedPhotoKind() !== 'picking_note' || !photoDataUrl || ocrBusy;
    }
  }

  function canvasToDataUrl(canvas, quality) {
    return canvas.toDataURL('image/jpeg', quality);
  }

  async function bitmapToDataUrl(bitmap, maxSide, quality) {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    if (typeof bitmap.close === 'function') bitmap.close();
    return canvasToDataUrl(canvas, quality);
  }

  // Honor EXIF orientation from phone cameras.
  async function fileToOrientedDataUrl(file, maxSide, quality) {
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
        return bitmapToDataUrl(bitmap, maxSide, quality);
      } catch {
        // Fall through to FileReader path.
      }
    }
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read photo'));
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(file);
    });
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Invalid image'));
      el.src = dataUrl;
    });
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvasToDataUrl(canvas, quality);
  }

  function summarizeFilled(parsed) {
    return [
      parsed.pickingNumber && 'Picking No.',
      parsed.customerCode && 'Customer Code',
      parsed.customerReference && 'Customer Reference',
      parsed.soNumber && 'SO Number',
      parsed.deliverToAddress && 'Address'
    ].filter(Boolean);
  }

  async function extractFromPhoto(dataUrl) {
    const runId = ++ocrRunId;
    if (ocrAbort) ocrAbort.abort();
    ocrAbort = new AbortController();
    setOcrBusy(true);
    const started = Date.now();
    try {
      setOcrStatus('Reading picking note…');
      const res = await fetch(`${API}/ocr`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: dataUrl }),
        signal: ocrAbort.signal
      });
      const data = await res.json().catch(() => ({}));
      if (runId !== ocrRunId) return;
      if (!res.ok || !data.success) throw new Error(data.error || 'OCR failed');

      const parsed = data.fields && typeof data.fields === 'object'
        ? data.fields
        : parsePickingNoteText(data.text || '');
      applyParsedNote(parsed);
      const filled = summarizeFilled(parsed);
      const seconds = Math.max(1, Math.round((Date.now() - started) / 1000));
      const addressFilled = data.customerAddressUpdate && data.customerAddressUpdate.updated;
      let status = !filled.length
        ? `Could not read header in ${seconds}s. Fill fields manually, then Save.`
        : `Header filled in ${seconds}s: ${filled.join(', ')}. Enter dimensions manually, then Save.`;
      if (addressFilled) {
        status += ` Customer ${parsed.customerCode} master address was empty and was updated.`;
      }
      setOcrStatus(status);

      let alertMsg =
        'Picking note photo will not be stored.\n\n'
        + 'Only the header fields read from the note are kept. '
        + 'Enter dimensions manually and Save.';
      if (addressFilled) {
        alertMsg += `\n\nCustomer ${parsed.customerCode} had no address in master data — it was updated from this picking note.`;
      }
      window.alert(alertMsg);
      // Discard picking-note image so it is never kept or saved.
      setPhoto(null);
      setOcrStatus(`${status} Note photo discarded (not stored).`);
    } catch (error) {
      if (runId !== ocrRunId || error.name === 'AbortError') return;
      setOcrStatus(error.message || 'Could not read photo. Fill the fields manually.');
    } finally {
      if (runId === ocrRunId) setOcrBusy(false);
    }
  }

  function skipReading() {
    ocrRunId += 1;
    if (ocrAbort) ocrAbort.abort();
    setOcrBusy(false);
    if (selectedPhotoKind() === 'picking_note') {
      setPhoto(null);
      setOcrStatus('Reading skipped. Note photo discarded (not stored). Fill the fields manually and Save.');
      return;
    }
    setOcrStatus('Reading skipped. Fill the fields manually and Save.');
  }

  function readPayload() {
    const needsDims = dimensionsRequired();
    const items = needsDims ? readItems() : [];
    const photoKind = selectedPhotoKind();
    const storePhoto = photoKind === 'product' && Boolean(photoDataUrl);
    const transport = fieldValue('transport');
    const parcelSize = transport === 'australia_post' ? selectedAusPostSize() : '';
    return {
      pickingNumber: fieldValue('pickingNumber'),
      customerCode: fieldValue('customerCode'),
      customerReference: fieldValue('customerReference'),
      soNumber: fieldValue('soNumber'),
      deliverToAddress: fieldValue('deliverToAddress'),
      packType: selectedPackType(),
      packCount: String(needsDims ? (items.length || desiredRowCount()) : Math.max(1, desiredRowCount())),
      trackingNumber: fieldValue('trackingNumber'),
      freightAmount: fieldValue('freightAmount'),
      transport,
      parcelSize: parcelSize || null,
      express: transport === 'australia_post' ? isAusPostExpress() : false,
      notes: fieldValue('notes'),
      photoKind,
      storePhoto,
      // Picking-note photos are OCR-only — never sent for storage.
      photoDataUrl: storePhoto ? photoDataUrl : null,
      items
    };
  }

  async function loadForEdit(id) {
    const res = await fetch(`${API}/${encodeURIComponent(id)}`, { credentials: 'same-origin' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || 'Record not found');
    fillForm(data.data);
  }

  async function save(event) {
    event.preventDefault();
    if (saveBusy) return;
    const payload = readPayload();
    if (!payload.pickingNumber) {
      window.alert('Picking number is required.');
      return;
    }
    if (payload.transport === 'australia_post' && !payload.parcelSize) {
      window.alert('Select Australia Post size: Extra Small, Small, Medium or Box.');
      return;
    }
    const needsDims = !(payload.transport === 'australia_post'
      && payload.parcelSize
      && payload.parcelSize !== 'box');
    if (needsDims) {
      if (!payload.items.length) {
        window.alert('Set Qty and fill at least one dimension row.');
        return;
      }
      if (payload.items.some((item) => !item.unitType)) {
        window.alert('Select Pallet, Skid or Box on each row.');
        return;
      }
    }

    const id = packingIdInput.value.trim();
    const url = id ? `${API}/${encodeURIComponent(id)}` : API;
    const method = id ? 'PATCH' : 'POST';

    setSaveBusy(true);
    try {
      // Never keep a picking-note image around during save.
      if (payload.photoKind !== 'product') {
        photoDataUrl = null;
        payload.photoDataUrl = null;
        payload.storePhoto = false;
      }
      const res = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || 'Save failed');
      fillForm(data.data);
      window.alert(id ? 'Packing updated.' : 'Packing saved.');
    } catch (error) {
      window.alert(error.message || 'Could not save packing.');
    } finally {
      setSaveBusy(false);
    }
  }

  async function handlePhotoFile(file, inputEl) {
    if (!file) return;
    try {
      const storedPhoto = await fileToOrientedDataUrl(file, 1400, 0.82);
      setPhoto(storedPhoto);
      if (selectedPhotoKind() === 'product') {
        setOcrStatus('Product photo ready. Fill the header manually. This photo will be saved.');
      } else {
        setOcrStatus('Picking note photo ready. Tap Read fields. This note photo will not be stored.');
      }
    } catch (error) {
      setOcrStatus(error.message || 'Could not load photo');
      window.alert(error.message || 'Could not load photo');
    } finally {
      if (inputEl) inputEl.value = '';
    }
  }

  cameraInput?.addEventListener('change', () => {
    handlePhotoFile(cameraInput.files && cameraInput.files[0], cameraInput);
  });
  uploadInput?.addEventListener('change', () => {
    handlePhotoFile(uploadInput.files && uploadInput.files[0], uploadInput);
  });

  readPhotoBtn?.addEventListener('click', () => {
    if (!photoDataUrl || ocrBusy) return;
    extractFromPhoto(photoDataUrl);
  });
  skipOcrBtn?.addEventListener('click', skipReading);

  document.getElementById('clearPhotoBtn')?.addEventListener('click', () => {
    ocrRunId += 1;
    if (ocrAbort) ocrAbort.abort();
    setOcrBusy(false);
    setPhoto(null);
    setOcrStatus('');
  });
  document.getElementById('packCount')?.addEventListener('change', syncRowsFromQty);
  document.getElementById('packCount')?.addEventListener('input', () => {
    // Debounce-free: rebuild when value is a valid integer >= 1
    const n = Number(document.getElementById('packCount')?.value);
    if (Number.isFinite(n) && n >= 1) syncRowsFromQty();
  });
  document.querySelectorAll('input[name="photoKind"]').forEach((radio) => {
    radio.addEventListener('change', refreshPhotoKindUi);
  });
  function startNew() {
    clearForm();
    if (window.history && window.history.replaceState) {
      window.history.replaceState({}, '', 'packing-and-send.html');
    }
  }

  const pickingNumberInput = document.getElementById('pickingNumber');
  pickingNumberInput?.addEventListener('input', () => {
    refreshCustomerSection(pickingNumberInput.value);
  });
  pickingNumberInput?.addEventListener('blur', () => {
    refreshCustomerSection(pickingNumberInput.value);
  });
  pickingNumberInput?.addEventListener('change', () => {
    refreshCustomerSection(pickingNumberInput.value);
  });

  const customerCodeInput = document.getElementById('customerCode');
  customerCodeInput?.addEventListener('blur', () => {
    lookupCustomerName(customerCodeInput.value);
  });
  customerCodeInput?.addEventListener('change', () => {
    lookupCustomerName(customerCodeInput.value);
  });
  refreshCustomerSection(pickingNumberInput?.value || '');

  document.getElementById('transport')?.addEventListener('change', refreshTransportUi);
  document.getElementById('ausPostSize')?.addEventListener('change', refreshTransportUi);

  document.getElementById('newBtn')?.addEventListener('click', startNew);
  document.getElementById('cancelBtn')?.addEventListener('click', clearForm);
  document.getElementById('closeBtn')?.addEventListener('click', () => {
    window.location.href = 'warehouse-home.html';
  });
  form?.addEventListener('submit', save);

  const params = new URLSearchParams(window.location.search);
  const editId = params.get('edit');
  if (editId) {
    loadForEdit(editId).catch((error) => {
      clearForm();
      window.alert(error.message || 'Could not load packing.');
    });
  } else {
    clearForm();
  }
})();
