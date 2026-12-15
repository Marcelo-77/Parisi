(function () {
  const API = '/api/packing-and-send';
  const resultsBody = document.getElementById('resultsBody');
  const resultCount = document.getElementById('resultCount');
  const viewModal = document.getElementById('pwpViewModal');
  const viewDetails = document.getElementById('pwpViewDetails');
  const viewTitle = document.getElementById('pwpViewTitle');
  const viewSubtitle = document.getElementById('pwpViewSubtitle');
  const viewEditBtn = document.getElementById('pwpViewEditBtn');
  let lastSearchResults = [];

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function escapeXml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatExportFileDate(date) {
    const d = date instanceof Date ? date : new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
  }

  function buildPackingExcelXml(list) {
    const headers = [
      'Upload Date',
      'Picking No.',
      'Customer Code',
      'Customer Name',
      'SO',
      'Address',
      'Type',
      'Qty',
      'Tracking',
      'Freight',
      'Transport',
      'Aus Post Size',
      'Express',
      'Notes',
      'Created By'
    ];
    const headerRow = headers.map((header) =>
      `<Cell><Data ss:Type="String">${escapeXml(header)}</Data></Cell>`
    ).join('');

    const dataRows = list.map((row) => {
      const freight = row.freightAmount != null && Number.isFinite(Number(row.freightAmount))
        ? Number(row.freightAmount)
        : null;
      const isExpress = Boolean(row.express) && row.transport === 'australia_post';
      const cells = [
        formatUploadDate(row.createdAt),
        row.pickingNumber || '',
        row.customerCode || '',
        row.customerName || '',
        row.soNumber || '',
        row.deliverToAddress || '',
        row.packType || '',
        row.packCount != null ? String(row.packCount) : '',
        row.trackingNumber || '',
        freight != null ? freight.toFixed(2) : '',
        transportLabel(row.transport),
        parcelSizeLabel(row.parcelSize),
        isExpress ? 'Yes' : '',
        row.notes || '',
        row.createdByName || row.createdBy || ''
      ].map((value) => `<Cell><Data ss:Type="String">${escapeXml(value)}</Data></Cell>`).join('');
      return `<Row>${cells}</Row>`;
    }).join('');

    return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="Packing">
<Table ss:ExpandedColumnCount="${headers.length}" ss:ExpandedRowCount="${list.length + 1}">
<Row>${headerRow}</Row>
${dataRows}
</Table>
</Worksheet>
</Workbook>`;
  }

  function downloadPackingExcel(list) {
    if (!list.length) {
      window.alert('No packing records to export. Run Search first.');
      return;
    }
    const xml = buildPackingExcelXml(list);
    const blob = new Blob(['\ufeff', xml], {
      type: 'application/vnd.ms-excel;charset=utf-8;'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `packing-and-send-search-${formatExportFileDate(new Date())}.xls`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function fieldValue(id) {
    return String(document.getElementById(id)?.value || '').trim();
  }

  function transportLabel(value) {
    const map = {
      allied: 'Allied',
      australia_post: 'Australia Post',
      fastway: 'Fastway',
      others: 'Others'
    };
    return map[value] || (value || '—');
  }

  function sectionFromPickingNumber(picking) {
    const raw = String(picking == null ? '' : picking)
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .trim();
    if (!raw) return '—';
    const match = raw.match(/[A-Za-z]/);
    const first = match ? match[0].toUpperCase() : '';
    if (first === 'B') return 'Bathware';
    if (first === 'F') return 'Furniture';
    if (first === 'D') return 'Doorware';
    return 'Other';
  }

  function parcelSizeLabel(value) {
    const map = {
      extra_small: 'Extra Small',
      small: 'Small',
      medium: 'Medium',
      box: 'Box'
    };
    return map[value] || '';
  }

  function formatUploadDate(value) {
    if (!value) return '—';
    const raw = String(value).trim();
    // Date-only (YYYY-MM-DD) — use as calendar day, no TZ shift.
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      const [y, m, d] = raw.split('-');
      return `${d}/${m}/${y}`;
    }
    // Timestamps: format in the browser's local timezone (Australia for warehouse users).
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return '—';
    const d = String(parsed.getDate()).padStart(2, '0');
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    return `${d}/${m}/${parsed.getFullYear()}`;
  }

  function buildQuery() {
    const params = new URLSearchParams();
    const map = {
      pickingNumber: fieldValue('filterPicking'),
      customerCode: fieldValue('filterCustomer'),
      transport: fieldValue('filterTransport'),
      packType: fieldValue('filterType'),
      trackingNumber: fieldValue('filterTracking'),
      uploadDate: fieldValue('filterUploadDate')
    };
    Object.entries(map).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    return params.toString();
  }

  function emptyRow(message) {
    return `<tr class="pwp-empty-row"><td colspan="10">${escapeHtml(message)}</td></tr>`;
  }

  function renderRow(row) {
    const freight = row.freightAmount != null ? Number(row.freightAmount).toFixed(2) : '—';
    const isExpress = Boolean(row.express) && row.transport === 'australia_post';
    const expressClass = isExpress ? ' pwp-row-express' : '';
    const transportExtra = [
      row.parcelSize ? `<div class="pwp-result-customer-name">${escapeHtml(parcelSizeLabel(row.parcelSize))}</div>` : '',
      isExpress ? '<div class="pwp-result-customer-name">Express</div>' : ''
    ].join('');
    return `
      <tr class="item-data-row mobile-result-row${expressClass}">
        <td data-label="Upload Date">${escapeHtml(formatUploadDate(row.createdAt))}</td>
        <td data-label="Picking No."><strong>${escapeHtml(row.pickingNumber || '—')}</strong></td>
        <td data-label="Customer">${escapeHtml(row.customerCode || '—')}${row.customerName ? `<div class="pwp-result-customer-name">${escapeHtml(row.customerName)}</div>` : ''}</td>
        <td data-label="SO">${escapeHtml(row.soNumber || '—')}</td>
        <td data-label="Address">${escapeHtml(row.deliverToAddress || '—')}</td>
        <td data-label="Type">${escapeHtml(row.packType || '—')}</td>
        <td data-label="Qty">${escapeHtml(row.packCount || '—')}</td>
        <td data-label="Tracking">${escapeHtml(row.trackingNumber || '—')}</td>
        <td data-label="Freight">${escapeHtml(freight)}</td>
        <td data-label="Transport">${escapeHtml(transportLabel(row.transport))}${transportExtra}</td>
      </tr>
      <tr class="item-actions-row${expressClass}" data-packing-id="${escapeHtml(row.id)}">
        <td colspan="10" class="action-buttons-cell td-actions">
          <div class="action-buttons">
            <button type="button" class="btn-action view pwp-view-btn" data-id="${escapeHtml(row.id)}" title="View details">
              <i class="fas fa-eye"></i> <span>View</span>
            </button>
            <a class="btn-action edit" href="packing-and-send.html?edit=${encodeURIComponent(row.id)}" title="Edit">
              <i class="fas fa-edit"></i> <span>Edit</span>
            </a>
            <button type="button" class="btn-action delete pwp-delete-btn"
              data-id="${escapeHtml(row.id)}"
              data-picking="${escapeHtml(row.pickingNumber || '')}"
              title="Delete">
              <i class="fas fa-trash"></i> <span>Del.</span>
            </button>
          </div>
        </td>
      </tr>
    `;
  }

  function closeViewModal() {
    if (!viewModal) return;
    viewModal.classList.remove('show');
    viewModal.style.display = 'none';
    viewModal.setAttribute('aria-hidden', 'true');
  }

  function openViewModal() {
    if (!viewModal) return;
    viewModal.classList.add('show');
    viewModal.style.display = 'block';
    viewModal.setAttribute('aria-hidden', 'false');
  }

  function renderViewDetails(data) {
    const items = Array.isArray(data.items) ? data.items : [];
    const freight = data.freightAmount != null ? Number(data.freightAmount).toFixed(2) : '—';
    const photoSrc = data.photoUrl && String(data.photoUrl).trim() ? String(data.photoUrl).trim() : '';
    const photoHtml = photoSrc
      ? `<div class="detail-section detail-section--full pwp-view-photo">
           <h4><i class="fas fa-image"></i> Product Photo</h4>
           <a class="pwp-view-photo-link" href="${escapeHtml(photoSrc)}" target="_blank" rel="noopener noreferrer" title="Open full size">
             <img src="${escapeHtml(photoSrc)}" alt="Product photo" class="pwp-view-photo-img">
           </a>
         </div>`
      : '';

    const dimsHtml = items.length
      ? `<table class="product-location-table" style="width:100%">
           <thead>
             <tr><th>#</th><th>Unit</th><th>L</th><th>W</th><th>H</th><th>Weight</th></tr>
           </thead>
           <tbody>
             ${items.map((item, i) => `
               <tr>
                 <td>${i + 1}</td>
                 <td>${escapeHtml(item.label || '—')}</td>
                 <td>${escapeHtml(item.lengthCm != null ? item.lengthCm : '—')}</td>
                 <td>${escapeHtml(item.widthCm != null ? item.widthCm : '—')}</td>
                 <td>${escapeHtml(item.heightCm != null ? item.heightCm : '—')}</td>
                 <td>${escapeHtml(item.weightKg != null ? item.weightKg : '—')}</td>
               </tr>
             `).join('')}
           </tbody>
         </table>`
      : '<p>—</p>';

    return `
      <div class="item-details-grid">
        ${photoHtml}
        <div class="detail-section">
          <h4><i class="fas fa-hashtag"></i> Picking</h4>
          <p><strong>Picking No.:</strong> ${escapeHtml(data.pickingNumber || '—')}</p>
          <p><strong>Upload Date:</strong> ${escapeHtml(formatUploadDate(data.createdAt))}</p>
          <p><strong>Created By:</strong> ${escapeHtml(data.createdByName || data.createdBy || '—')}</p>
          <p><strong>Qty:</strong> ${escapeHtml(data.packCount != null ? data.packCount : '—')}</p>
          <p><strong>Type:</strong> ${escapeHtml(data.packType || '—')}</p>
        </div>
        <div class="detail-section">
          <h4><i class="fas fa-user"></i> Customer</h4>
          <p><strong>Code:</strong> ${escapeHtml(data.customerCode || '—')}</p>
          <p><strong>Name:</strong> ${escapeHtml(data.customerName || '—')}</p>
          <p><strong>Section:</strong> ${escapeHtml(sectionFromPickingNumber(data.pickingNumber))}</p>
          <p><strong>Reference:</strong> ${escapeHtml(data.customerReference || '—')}</p>
          <p><strong>SO:</strong> ${escapeHtml(data.soNumber || '—')}</p>
        </div>
        <div class="detail-section detail-section--full">
          <h4><i class="fas fa-map-marker-alt"></i> Deliver to</h4>
          <p>${escapeHtml(data.deliverToAddress || '—')}</p>
        </div>
        <div class="detail-section">
          <h4><i class="fas fa-truck"></i> Shipping</h4>
          <p><strong>Tracking:</strong> ${escapeHtml(data.trackingNumber || '—')}</p>
          <p><strong>Freight:</strong> ${escapeHtml(freight)}</p>
          <p><strong>Transport:</strong> ${escapeHtml(transportLabel(data.transport))}</p>
          <p><strong>Aus Post Size:</strong> ${escapeHtml(parcelSizeLabel(data.parcelSize) || '—')}</p>
          <p><strong>Express:</strong> ${escapeHtml(Boolean(data.express) && data.transport === 'australia_post' ? 'Yes' : '—')}</p>
        </div>
        <div class="detail-section">
          <h4><i class="fas fa-sticky-note"></i> Notes</h4>
          <p>${escapeHtml(data.notes || '—')}</p>
        </div>
        <div class="detail-section detail-section--full">
          <h4><i class="fas fa-ruler-combined"></i> Dimensions & Weight</h4>
          ${dimsHtml}
        </div>
      </div>
    `;
  }

  async function viewPacking(id) {
    try {
      const res = await fetch(`${API}/${encodeURIComponent(id)}`, { credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.data) throw new Error(data.error || 'Record not found');
      const row = data.data;
      if (viewTitle) {
        viewTitle.innerHTML = '<i class="fas fa-info-circle"></i> Packing Details';
      }
      if (viewSubtitle) {
        viewSubtitle.textContent = `${row.pickingNumber || '—'} · ${formatUploadDate(row.createdAt)}`;
        viewSubtitle.style.display = '';
      }
      if (viewDetails) viewDetails.innerHTML = renderViewDetails(row);
      if (viewEditBtn) viewEditBtn.href = `packing-and-send.html?edit=${encodeURIComponent(row.id)}`;
      openViewModal();
    } catch (error) {
      window.alert(error.message || 'Could not load packing.');
    }
  }

  function sumUnitCounts(rows) {
    return (Array.isArray(rows) ? rows : []).reduce((acc, row) => {
      acc.pallets += Number(row.palletCount) || 0;
      acc.skids += Number(row.skidCount) || 0;
      acc.boxes += Number(row.boxCount) || 0;
      return acc;
    }, { pallets: 0, skids: 0, boxes: 0 });
  }

  function setResultCount(rows) {
    const countEl = document.getElementById('resultCount');
    const totalsEl = document.getElementById('pwpUnitTotals');
    const list = Array.isArray(rows) ? rows : [];
    if (countEl) countEl.textContent = `(${list.length})`;
    if (!totalsEl) return;
    if (!list.length) {
      totalsEl.hidden = true;
      totalsEl.innerHTML = '';
      return;
    }
    const sums = sumUnitCounts(list);
    totalsEl.hidden = false;
    totalsEl.innerHTML = `
      <span class="pwp-unit-chip pwp-unit-chip--pallet"><strong>${sums.pallets}</strong> Pallets</span>
      <span class="pwp-unit-chip pwp-unit-chip--skid"><strong>${sums.skids}</strong> Skids</span>
      <span class="pwp-unit-chip pwp-unit-chip--box"><strong>${sums.boxes}</strong> Boxes</span>
    `;
  }

  async function search() {
    try {
      const qs = buildQuery();
      const res = await fetch(`${API}${qs ? `?${qs}` : ''}`, { credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || 'Search failed');
      const rows = Array.isArray(data.data) ? data.data : [];
      lastSearchResults = rows;
      if (!rows.length) {
        resultsBody.innerHTML = emptyRow('No packing records found.');
        setResultCount([]);
        return;
      }
      resultsBody.innerHTML = rows.map(renderRow).join('');
      setResultCount(rows);
    } catch (error) {
      lastSearchResults = [];
      resultsBody.innerHTML = emptyRow(error.message || 'Search failed');
      setResultCount([]);
    }
  }

  async function deletePacking(id, pickingNumber) {
    const label = pickingNumber ? `picking "${pickingNumber}"` : 'this packing record';
    if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return;

    try {
      const res = await fetch(`${API}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'same-origin'
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || 'Delete failed');
      await search();
    } catch (error) {
      window.alert(error.message || 'Could not delete packing.');
    }
  }

  function todayLocalIsoDate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function setDefaultUploadDate() {
    const el = document.getElementById('filterUploadDate');
    if (el) el.value = todayLocalIsoDate();
  }

  function clearFilters() {
    ['filterPicking', 'filterCustomer', 'filterTransport', 'filterType', 'filterTracking'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    setDefaultUploadDate();
    lastSearchResults = [];
    resultsBody.innerHTML = emptyRow('Use Search to load records.');
    setResultCount([]);
    const countEl = document.getElementById('resultCount');
    if (countEl) countEl.textContent = '';
  }

  resultsBody?.addEventListener('click', (event) => {
    const viewBtn = event.target.closest('.pwp-view-btn');
    if (viewBtn) {
      viewPacking(viewBtn.getAttribute('data-id'));
      return;
    }
    const deleteBtn = event.target.closest('.pwp-delete-btn');
    if (deleteBtn) {
      deletePacking(deleteBtn.getAttribute('data-id'), deleteBtn.getAttribute('data-picking') || '');
    }
  });

  document.getElementById('pwpViewCloseX')?.addEventListener('click', closeViewModal);
  document.getElementById('pwpViewCloseBtn')?.addEventListener('click', closeViewModal);
  viewModal?.addEventListener('click', (event) => {
    if (event.target === viewModal) closeViewModal();
  });

  document.getElementById('searchBtn')?.addEventListener('click', search);
  document.getElementById('clearBtn')?.addEventListener('click', clearFilters);
  document.getElementById('downloadPackingExcel')?.addEventListener('click', () => {
    downloadPackingExcel(lastSearchResults);
  });

  setDefaultUploadDate();
})();
