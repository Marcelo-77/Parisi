(function () {
  const API = '/api/customers';
  const resultsBody = document.getElementById('resultsBody');
  const resultCount = document.getElementById('resultCount');
  const loadingOverlay = document.getElementById('loadingOverlay');
  const nameOptions = document.getElementById('customerNameOptions');
  const viewDialog = document.getElementById('customerViewDialog');
  const viewContent = document.getElementById('customerViewContent');

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fieldValue(id) {
    return String(document.getElementById(id)?.value || '').trim();
  }

  function setLoading(isLoading) {
    if (loadingOverlay) loadingOverlay.hidden = !isLoading;
  }

  function buildQuery() {
    const params = new URLSearchParams();
    const map = {
      custCdCode: fieldValue('filterCode'),
      custNmCustomer: fieldValue('filterName'),
      custDsRegion: fieldValue('filterRegion'),
      custDsPhone: fieldValue('filterPhone'),
      custDsCategory: fieldValue('filterCategory')
    };
    Object.entries(map).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    return params.toString();
  }

  function fillNameOptions(rows) {
    if (!nameOptions) return;
    const names = Array.from(new Set(
      (rows || []).map((row) => String(row.custNmCustomer || '').trim()).filter(Boolean)
    )).sort((a, b) => a.localeCompare(b));
    nameOptions.innerHTML = names.map((name) => `<option value="${escapeHtml(name)}"></option>`).join('');
  }

  function renderRows(rows) {
    if (!resultsBody) return;
    if (!rows.length) {
      resultsBody.innerHTML = '<tr><td colspan="6">No customers found.</td></tr>';
      if (resultCount) resultCount.textContent = '0 records';
      return;
    }

    resultsBody.innerHTML = rows.map((row) => `
      <tr>
        <td>${escapeHtml(row.custCdCode || '—')}</td>
        <td>${escapeHtml(row.custNmCustomer || '—')}</td>
        <td>${escapeHtml(row.custDsRegion || '—')}</td>
        <td>${escapeHtml(row.custDsPhone || '—')}</td>
        <td>${escapeHtml(row.custDsCategory || '—')}</td>
        <td class="td-actions">
          <div class="search-users-actions">
            <button type="button" class="btn-action btn-view" data-view="${escapeHtml(row.custCdId)}">
              <i class="fas fa-eye"></i> View
            </button>
            <a class="btn-action btn-edit" href="new-customer.html?edit=${encodeURIComponent(row.custCdId)}">
              <i class="fas fa-pen"></i> Edit
            </a>
          </div>
        </td>
      </tr>
    `).join('');

    if (resultCount) {
      resultCount.textContent = `${rows.length} record${rows.length === 1 ? '' : 's'}`;
    }
  }

  async function searchCustomers() {
    setLoading(true);
    try {
      const qs = buildQuery();
      const res = await fetch(`${API}${qs ? `?${qs}` : ''}`, { credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || data.message || 'Search failed');
      }
      const rows = Array.isArray(data.data) ? data.data : [];
      fillNameOptions(rows);
      renderRows(rows);
    } catch (error) {
      resultsBody.innerHTML = `<tr><td colspan="6">${escapeHtml(error.message || 'Search failed')}</td></tr>`;
      if (resultCount) resultCount.textContent = '0 records';
    } finally {
      setLoading(false);
    }
  }

  function clearFilters() {
    ['filterCode', 'filterName', 'filterRegion', 'filterPhone', 'filterCategory'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    if (resultsBody) {
      resultsBody.innerHTML = '<tr><td colspan="6">Use Search to load customers.</td></tr>';
    }
    if (resultCount) resultCount.textContent = '0 records';
    if (nameOptions) nameOptions.innerHTML = '';
  }

  function showCustomer(row) {
    if (!viewContent) return;
    viewContent.innerHTML = [
      `<strong>Cust Code:</strong> ${escapeHtml(row.custCdCode || '—')}<br>`,
      `<strong>Customer Name:</strong> ${escapeHtml(row.custNmCustomer || '—')}<br>`,
      `<strong>Region:</strong> ${escapeHtml(row.custDsRegion || '—')}<br>`,
      `<strong>Phone:</strong> ${escapeHtml(row.custDsPhone || '—')}<br>`,
      `<strong>Category:</strong> ${escapeHtml(row.custDsCategory || '—')}<br>`,
      `<strong>Address:</strong> ${escapeHtml(row.custDsAddress || '—')}`
    ].join('');
    if (typeof viewDialog?.showModal === 'function') viewDialog.showModal();
  }

  resultsBody?.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-view]');
    if (!btn) return;
    const id = btn.getAttribute('data-view');
    try {
      const res = await fetch(`${API}/${encodeURIComponent(id)}`, { credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.data) {
        throw new Error(data.error || 'Customer not found');
      }
      showCustomer(data.data);
    } catch (error) {
      window.alert(error.message || 'Could not open customer.');
    }
  });

  document.getElementById('customerViewClose')?.addEventListener('click', () => {
    if (typeof viewDialog?.close === 'function') viewDialog.close();
  });
  document.getElementById('searchBtn')?.addEventListener('click', searchCustomers);
  document.getElementById('clearBtn')?.addEventListener('click', clearFilters);
  ['filterCode', 'filterName', 'filterRegion', 'filterPhone', 'filterCategory'].forEach((id) => {
    document.getElementById(id)?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        searchCustomers();
      }
    });
  });
})();
