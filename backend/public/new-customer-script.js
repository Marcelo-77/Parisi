(function () {
  const API = '/api/customers';
  const form = document.getElementById('customerForm');
  const customerIdInput = document.getElementById('customerId');
  const titleEl = document.getElementById('customerFormSectionTitle');
  const pageTitle = document.getElementById('customerPageTitle');
  const subtitle = document.getElementById('customerFormSubtitle');
  const badge = document.getElementById('formModeBadge');
  const dialog = document.getElementById('customerSaveDialog');
  const dialogTitle = document.getElementById('customerSaveDialogTitle');
  const dialogMessage = document.getElementById('customerSaveDialogMessage');

  function fieldValue(id) {
    return String(document.getElementById(id)?.value || '').trim();
  }

  function setField(id, value) {
    const el = document.getElementById(id);
    if (el) el.value = value == null ? '' : String(value);
  }

  function showDialog(title, message) {
    if (dialogTitle) dialogTitle.textContent = title;
    if (dialogMessage) dialogMessage.textContent = message;
    if (typeof dialog?.showModal === 'function') dialog.showModal();
    else window.alert(message);
  }

  function clearForm(keepId) {
    if (!keepId && customerIdInput) customerIdInput.value = '';
    ['custCdCode', 'custNmCustomer', 'custDsRegion', 'custDsPhone', 'custDsCategory', 'custDsAddress']
      .forEach((id) => setField(id, ''));
  }

  function setEditMode(isEdit) {
    if (badge) badge.hidden = !isEdit;
    if (titleEl) {
      titleEl.innerHTML = isEdit
        ? '<i class="fas fa-user-pen"></i> Edit Customer'
        : '<i class="fas fa-user-plus"></i> New Customer';
    }
    if (pageTitle) pageTitle.textContent = isEdit ? 'Edit Customer' : 'New Customer';
    if (subtitle) {
      subtitle.textContent = isEdit
        ? 'Update Cust Code, name, region, phone and category.'
        : 'Register Cust Code, name, region, phone and category.';
    }
  }

  function readPayload() {
    return {
      custCdCode: fieldValue('custCdCode'),
      custNmCustomer: fieldValue('custNmCustomer'),
      custDsRegion: fieldValue('custDsRegion'),
      custDsPhone: fieldValue('custDsPhone'),
      custDsCategory: fieldValue('custDsCategory'),
      custDsAddress: fieldValue('custDsAddress')
    };
  }

  function fillForm(customer) {
    if (!customer) return;
    if (customerIdInput) customerIdInput.value = String(customer.custCdId || '');
    setField('custCdCode', customer.custCdCode);
    setField('custNmCustomer', customer.custNmCustomer);
    setField('custDsRegion', customer.custDsRegion);
    setField('custDsPhone', customer.custDsPhone);
    setField('custDsCategory', customer.custDsCategory);
    setField('custDsAddress', customer.custDsAddress);
  }

  async function loadForEdit(id) {
    const res = await fetch(`${API}/${encodeURIComponent(id)}`, { credentials: 'same-origin' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.data) {
      throw new Error(data.error || data.message || 'Customer not found');
    }
    fillForm(data.data);
    setEditMode(true);
  }

  async function saveCustomer(event) {
    event.preventDefault();
    const payload = readPayload();
    if (!payload.custCdCode || !payload.custNmCustomer) {
      showDialog('Missing data', 'Cust Code and Customer Name are required.');
      return;
    }

    const editId = String(customerIdInput?.value || '').trim();
    const url = editId ? `${API}/${encodeURIComponent(editId)}` : API;
    const method = editId ? 'PATCH' : 'POST';

    try {
      const res = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || data.message || 'Save failed');
      }
      fillForm(data.data);
      setEditMode(true);
      showDialog('Saved', editId ? 'Customer updated successfully.' : 'Customer created successfully.');
    } catch (error) {
      showDialog('Error', error.message || 'Could not save customer.');
    }
  }

  document.getElementById('customerSaveDialogClose')?.addEventListener('click', () => {
    if (typeof dialog?.close === 'function') dialog.close();
  });

  document.getElementById('clearCustomerBtn')?.addEventListener('click', () => {
    clearForm(false);
    setEditMode(false);
  });

  document.getElementById('cancelCustomerBtn')?.addEventListener('click', () => {
    clearForm(false);
    setEditMode(false);
    if (editIdOnLoad) {
      loadForEdit(editIdOnLoad).catch((error) => {
        showDialog('Error', error.message || 'Could not restore customer.');
      });
      return;
    }
    window.history.replaceState({}, '', 'new-customer.html');
  });

  document.getElementById('closeCustomerBtn')?.addEventListener('click', () => {
    window.location.href = 'warehouse-home.html';
  });

  form?.addEventListener('submit', saveCustomer);

  const params = new URLSearchParams(window.location.search);
  const editIdOnLoad = params.get('edit');
  if (editIdOnLoad) {
    loadForEdit(editIdOnLoad).catch((error) => {
      setEditMode(false);
      showDialog('Error', error.message || 'Could not load customer.');
    });
  } else {
    setEditMode(false);
  }
})();
