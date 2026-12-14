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

  async function search() {
    try {
      const qs = buildQuery();
      const res = await fetch(`${API}${qs ? `?${qs}` : ''}`, { credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || 'Search failed');
      const rows = Array.isArray(data.data) ? data.data : [];
      if (!rows.length) {
        resultsBody.innerHTML = '<tr><td colspan="11">No packing records found.</td></tr>';
        resultCount.textContent = '(0)';
        return;
      }
      resultsBody.innerHTML = rows.map((row) => `
        <tr>
          <td>${escapeHtml(formatUploadDate(row.createdAt))}</td>
          <td>${escapeHtml(row.pickingNumber || '—')}</td>
          <td>${escapeHtml(row.customerCode || '—')}</td>
          <td>${escapeHtml(row.soNumber || '—')}</td>
          <td>${escapeHtml(row.deliverToAddress || '—')}</td>
          <td>${escapeHtml(row.packType || '—')}</td>
          <td>${escapeHtml(row.packCount || '—')}</td>
          <td>${escapeHtml(row.trackingNumber || '—')}</td>
          <td>${escapeHtml(row.freightAmount != null ? Number(row.freightAmount).toFixed(2) : '—')}</td>
          <td>${escapeHtml(transportLabel(row.transport))}</td>
          <td>
            <a class="btn btn-primary" style="padding:6px 10px;font-size:0.8rem" href="packing-and-send.html?edit=${encodeURIComponent(row.id)}">
              <i class="fas fa-pen"></i> Edit
            </a>
          </td>
        </tr>
      `).join('');
      resultCount.textContent = `(${rows.length})`;
    } catch (error) {
      resultsBody.innerHTML = `<tr><td colspan="11">${escapeHtml(error.message || 'Search failed')}</td></tr>`;
      resultCount.textContent = '(0)';
    }
  }

  function clearFilters() {
    ['filterPicking', 'filterCustomer', 'filterSo', 'filterType', 'filterTracking', 'filterUploadDate'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    resultsBody.innerHTML = '<tr><td colspan="11">Use Search to load records.</td></tr>';
    resultCount.textContent = '';
  }

  document.getElementById('searchBtn')?.addEventListener('click', search);
  document.getElementById('clearBtn')?.addEventListener('click', clearFilters);
})();
