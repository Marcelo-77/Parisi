(function () {
  const API = '/api/packing-and-send';
  const form = document.getElementById('packingForm');
  const packingIdInput = document.getElementById('packingId');
  const itemsContainer = document.getElementById('itemsContainer');
  const photoPreview = document.getElementById('photoPreview');
  const photoInput = document.getElementById('photoInput');
  const ocrStatus = document.getElementById('ocrStatus');
  let photoDataUrl = null;
  let ocrWorkerPromise = null;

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
  }

  function setOcrStatus(message) {
    if (ocrStatus) ocrStatus.textContent = message || '';
  }

  function selectedPackType() {
    return document.querySelector('input[name="packType"]:checked')?.value || 'pallet';
  }

  function setPackType(value) {
    const type = String(value || 'pallet').toLowerCase();
    const radio = document.querySelector(`input[name="packType"][value="${type}"]`);
    if (radio) radio.checked = true;
  }

  function setPhoto(dataUrl) {
    photoDataUrl = dataUrl || null;
    if (!photoPreview) return;
    if (!photoDataUrl) {
      photoPreview.textContent = 'No photo yet';
      return;
    }
    photoPreview.innerHTML = `<img src="${photoDataUrl}" alt="Picking note photo">`;
  }

  function addItemRow(item = {}) {
    const row = document.createElement('div');
    row.className = 'pwp-item-row';
    row.innerHTML = `
      <div>
        <label>Label</label>
        <input type="text" class="item-label" maxlength="40" value="${escapeHtml(item.label || '')}" placeholder="Pallet 1">
      </div>
      <div>
        <label>Length</label>
        <input type="number" class="item-length" step="0.01" min="0" value="${item.lengthCm != null ? escapeHtml(item.lengthCm) : ''}">
      </div>
      <div>
        <label>Width</label>
        <input type="number" class="item-width" step="0.01" min="0" value="${item.widthCm != null ? escapeHtml(item.widthCm) : ''}">
      </div>
      <div>
        <label>Height</label>
        <input type="number" class="item-height" step="0.01" min="0" value="${item.heightCm != null ? escapeHtml(item.heightCm) : ''}">
      </div>
      <div>
        <label>Weight kg</label>
        <input type="number" class="item-weight" step="0.01" min="0" value="${item.weightKg != null ? escapeHtml(item.weightKg) : ''}">
      </div>
      <button type="button" class="btn-icon item-remove" title="Remove"><i class="fas fa-trash"></i></button>
    `;
    row.querySelector('.item-remove')?.addEventListener('click', () => {
      row.remove();
      if (!itemsContainer.querySelector('.pwp-item-row')) addItemRow();
      syncPackCount();
    });
    itemsContainer.appendChild(row);
    syncPackCount();
  }

  function syncPackCount(force) {
    const countEl = document.getElementById('packCount');
    if (!countEl) return;
    const rows = itemsContainer.querySelectorAll('.pwp-item-row').length;
    if (force || !countEl.value || Number(countEl.value) < 1) {
      countEl.value = String(Math.max(1, rows));
    }
  }

  function readItems() {
    return Array.from(itemsContainer.querySelectorAll('.pwp-item-row')).map((row, index) => ({
      label: row.querySelector('.item-label')?.value.trim() || `${selectedPackType()} ${index + 1}`,
      lengthCm: row.querySelector('.item-length')?.value,
      widthCm: row.querySelector('.item-width')?.value,
      heightCm: row.querySelector('.item-height')?.value,
      weightKg: row.querySelector('.item-weight')?.value
    }));
  }

  function clearForm() {
    packingIdInput.value = '';
    ['pickingNumber', 'customerCode', 'customerReference', 'soNumber', 'deliverToAddress',
      'trackingNumber', 'notes'].forEach((id) => setField(id, ''));
    setField('packCount', '1');
    setField('transport', '');
    setPackType('pallet');
    setPhoto(null);
    setOcrStatus('');
    itemsContainer.innerHTML = '';
    addItemRow({ label: 'Pallet 1' });
    document.getElementById('pwpPageTitle').textContent = 'Packing and Send';
  }

  function fillForm(data) {
    packingIdInput.value = data.id || '';
    setField('pickingNumber', data.pickingNumber);
    setField('customerCode', data.customerCode);
    setField('customerReference', data.customerReference);
    setField('soNumber', data.soNumber);
    setField('deliverToAddress', data.deliverToAddress);
    setField('packCount', data.packCount || 1);
    setField('trackingNumber', data.trackingNumber);
    setField('transport', data.transport || '');
    setField('notes', data.notes);
    setPackType(data.packType || 'pallet');
    if (data.photoUrl) {
      photoDataUrl = null;
      photoPreview.innerHTML = `<img src="${escapeHtml(data.photoUrl)}" alt="Picking note photo">`;
    } else {
      setPhoto(null);
    }
    itemsContainer.innerHTML = '';
    const items = Array.isArray(data.items) && data.items.length ? data.items : [{}];
    items.forEach((item) => addItemRow(item));
    document.getElementById('pwpPageTitle').textContent = 'Edit Packing and Send';
  }

  function applyParsedNote(parsed) {
    if (!parsed) return;
    if (parsed.pickingNumber) setField('pickingNumber', parsed.pickingNumber);
    if (parsed.customerCode) setField('customerCode', parsed.customerCode);
    if (parsed.customerReference) setField('customerReference', parsed.customerReference);
    if (parsed.soNumber) setField('soNumber', parsed.soNumber);
    if (parsed.deliverToAddress) setField('deliverToAddress', parsed.deliverToAddress);
    if (parsed.packType) setPackType(parsed.packType);
    if (parsed.packCount) setField('packCount', parsed.packCount);

    if (Array.isArray(parsed.items) && parsed.items.length) {
      itemsContainer.innerHTML = '';
      parsed.items.forEach((item) => addItemRow(item));
      syncPackCount(true);
    } else if (parsed.dimensions) {
      itemsContainer.innerHTML = '';
      addItemRow({
        label: `${parsed.packType || selectedPackType()} 1`,
        lengthCm: parsed.dimensions.lengthCm,
        widthCm: parsed.dimensions.widthCm,
        heightCm: parsed.dimensions.heightCm,
        weightKg: parsed.dimensions.weightKg
      });
      syncPackCount(true);
    }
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

  async function getOcrWorker() {
    if (!window.Tesseract || typeof window.Tesseract.createWorker !== 'function') {
      throw new Error('OCR library failed to load. Refresh the page and try again.');
    }
    if (!ocrWorkerPromise) {
      ocrWorkerPromise = window.Tesseract.createWorker('eng', 1, {
        logger: (message) => {
          if (!message || message.status !== 'recognizing text') return;
          const pct = Math.round((message.progress || 0) * 100);
          setOcrStatus(`Reading photo… ${pct}%`);
        }
      });
    }
    return ocrWorkerPromise;
  }

  async function extractFromPhoto(dataUrl) {
    setOcrStatus('Reading photo…');
    const worker = await getOcrWorker();
    const result = await worker.recognize(dataUrl);
    const text = result?.data?.text || '';
    const parsed = parsePickingNoteText(text);
    applyParsedNote(parsed);

    const filled = [
      parsed.pickingNumber && 'Picking No.',
      parsed.customerCode && 'Customer Code',
      parsed.customerReference && 'Customer Reference',
      parsed.soNumber && 'SO Number',
      parsed.deliverToAddress && 'Address',
      (parsed.items?.length || parsed.dimensions) && 'Dimensions/Weight'
    ].filter(Boolean);

    if (!filled.length) {
      setOcrStatus('Photo loaded. Could not read fields automatically — please fill them manually.');
      return;
    }
    setOcrStatus(`Photo read. Filled: ${filled.join(', ')}. Check and save.`);
  }

  function readPayload() {
    return {
      pickingNumber: fieldValue('pickingNumber'),
      customerCode: fieldValue('customerCode'),
      customerReference: fieldValue('customerReference'),
      soNumber: fieldValue('soNumber'),
      deliverToAddress: fieldValue('deliverToAddress'),
      packType: selectedPackType(),
      packCount: fieldValue('packCount') || '1',
      trackingNumber: fieldValue('trackingNumber'),
      transport: fieldValue('transport'),
      notes: fieldValue('notes'),
      photoDataUrl,
      items: readItems()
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
    const payload = readPayload();
    if (!payload.pickingNumber) {
      window.alert('Picking number is required.');
      return;
    }
    if (!payload.packType) {
      window.alert('Select Box, Pallet or Skid.');
      return;
    }

    const id = packingIdInput.value.trim();
    const url = id ? `${API}/${encodeURIComponent(id)}` : API;
    const method = id ? 'PATCH' : 'POST';

    try {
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
    }
  }

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read photo'));
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxSide = 2000;
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.9));
        };
        img.onerror = () => reject(new Error('Invalid image'));
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  photoInput?.addEventListener('change', async () => {
    const file = photoInput.files && photoInput.files[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      setPhoto(dataUrl);
      await extractFromPhoto(dataUrl);
    } catch (error) {
      setOcrStatus(error.message || 'Could not read photo');
      window.alert(error.message || 'Could not load photo');
    } finally {
      photoInput.value = '';
    }
  });

  document.getElementById('clearPhotoBtn')?.addEventListener('click', () => {
    setPhoto(null);
    setOcrStatus('');
  });
  document.getElementById('addItemBtn')?.addEventListener('click', () => {
    const n = itemsContainer.querySelectorAll('.pwp-item-row').length + 1;
    addItemRow({ label: `${selectedPackType()} ${n}` });
  });
  document.getElementById('cancelBtn')?.addEventListener('click', clearForm);
  document.getElementById('closeBtn')?.addEventListener('click', () => {
    window.location.href = 'warehouse-home.html';
  });
  form?.addEventListener('submit', save);

  document.querySelectorAll('input[name="packType"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      const type = selectedPackType();
      itemsContainer.querySelectorAll('.pwp-item-row').forEach((row, index) => {
        const label = row.querySelector('.item-label');
        if (label && (!label.value || /^(pallet|skid|box)\s*\d+$/i.test(label.value))) {
          label.value = `${type} ${index + 1}`;
        }
      });
    });
  });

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
