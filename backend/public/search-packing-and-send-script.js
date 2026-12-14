(function () {
  const API = '/api/packing-and-send';
  const resultsBody = document.getElementById('resultsBody');
  const resultCount = document.getElementById('resultCount');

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

  function transportLabel(value) {
    const map = {
      allied: 'Allied',
      australia_post: 'Australia Post',
      fastway: 'Fastway',
      others: 'Others'
    };
    return map[value] || (value || '—');
  }

  function formatUploadDate(value) {
    if (!value) return '—';
    const raw = String(value);
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
      const [y, m, d] = raw.slice(0, 10).split('-');
      return `${d}/${m}/${y}`;
    }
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
      soNumber: fieldValue('filterSo'),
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
    return `
      <tr class="item-data-row mobile-result-row">
        <td data-label="Upload Date">${escapeHtml(formatUploadDate(row.createdAt))}</td>
        <td data-label="Picking No."><strong>${escapeHtml(row.pickingNumber || '—')}</strong></td>
        <td data-label="Customer">${escapeHtml(row.customerCode || '—')}</td>
        <td data-label="SO">${escapeHtml(row.soNumber || '—')}</td>
        <td data-label="Address">${escapeHtml(row.deliverToAddress || '—')}</td>
        <td data-label="Type">${escapeHtml(row.packType || '—')}</td>
        <td data-label="Qty">${escapeHtml(row.packCount || '—')}</td>
        <td data-label="Tracking">${escapeHtml(row.trackingNumber || '—')}</td>
        <td data-label="Freight">${escapeHtml(freight)}</td>
        <td data-label="Transport">${escapeHtml(transportLabel(row.transport))}</td>
      </tr>
      <tr class="item-actions-row" data-packing-id="${escapeHtml(row.id)}">
        <td colspan="10" class="action-buttons-cell td-actions">
          <div class="action-buttons">
            <a class="btn btn-primary btn-action" href="packing-and-send.html?edit=${encodeURIComponent(row.id)}">
              <i class="fas fa-pen"></i> Edit
            </a>
            <button type="button" class="btn btn-danger btn-action pwp-delete-btn"
              data-id="${escapeHtml(row.id)}"
              data-picking="${escapeHtml(row.pickingNumber || '')}">
              <i class="fas fa-trash-alt"></i> Delete
            </button>
          </div>
        </td>
      </tr>
    `;
  }

  async function search() {
    try {
      const qs = buildQuery();
      const res = await fetch(`${API}${qs ? `?${qs}` : ''}`, { credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || 'Search failed');
      const rows = Array.isArray(data.data) ? data.data : [];
      if (!rows.length) {
        resultsBody.innerHTML = emptyRow('No packing records found.');
        resultCount.textContent = '(0)';
        return;
      }
      resultsBody.innerHTML = rows.map(renderRow).join('');
      resultCount.textContent = `(${rows.length})`;
    } catch (error) {
      resultsBody.innerHTML = emptyRow(error.message || 'Search failed');
      resultCount.textContent = '(0)';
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

  function clearFilters() {
    ['filterPicking', 'filterCustomer', 'filterSo', 'filterType', 'filterTracking', 'filterUploadDate'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    resultsBody.innerHTML = emptyRow('Use Search to load records.');
    resultCount.textContent = '';
  }

  resultsBody?.addEventListener('click', (event) => {
    const btn = event.target.closest('.pwp-delete-btn');
    if (!btn) return;
    deletePacking(btn.getAttribute('data-id'), btn.getAttribute('data-picking') || '');
  });

  document.getElementById('searchBtn')?.addEventListener('click', search);
  document.getElementById('clearBtn')?.addEventListener('click', clearFilters);
})();
