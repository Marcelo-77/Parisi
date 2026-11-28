(function () {
  const API = '/api/welcome-message-settings';
  const DEFAULT_TITLE = 'Warehouse and Control Module';
  const DEFAULT_SUBTITLE = 'Manage products, locations, movements and warehouse operations.';

  const form = document.getElementById('welcomeMessageSettingsForm');
  const companyLabel = document.getElementById('welcomeMessageCompanyLabel');
  const messageEl = document.getElementById('welcomeMessageSettingsMessage');
  const titleInput = document.getElementById('welcomeModuleTitle');
  const subtitleInput = document.getElementById('welcomeModuleSubtitle');
  const previewTitle = document.getElementById('welcomePreviewTitle');
  const previewSubtitle = document.getElementById('welcomePreviewSubtitle');
  const saveBtn = document.getElementById('saveWelcomeMessageSettingsBtn');
  const cancelBtn = document.getElementById('cancelWelcomeMessageSettingsBtn');
  const closeBtn = document.getElementById('closeWelcomeMessageSettingsBtn');
  const savedModal = document.getElementById('welcomeSavedModal');
  const savedOkBtn = document.getElementById('welcomeSavedOkBtn');
  const savedMessage = document.getElementById('welcomeSavedMessage');

  let loaded = {
    moduleTitle: DEFAULT_TITLE,
    moduleSubtitle: DEFAULT_SUBTITLE,
    showBibleVerse: false,
    companyName: ''
  };

  function showMessage(text, type) {
    if (!messageEl) return;
    if (!text) {
      messageEl.textContent = '';
      messageEl.className = 'system-settings-message';
      return;
    }
    messageEl.textContent = text;
    messageEl.className = `system-settings-message show ${type || 'info'}`;
  }

  function openSavedDialog(text) {
    if (savedMessage) {
      savedMessage.textContent = text || 'Message Welcome Back saved successfully.';
    }
    if (!savedModal) return;
    savedModal.classList.add('show');
    savedModal.setAttribute('aria-hidden', 'false');
    savedOkBtn?.focus();
  }

  function closeSavedDialog() {
    if (!savedModal) return;
    savedModal.classList.remove('show');
    savedModal.setAttribute('aria-hidden', 'true');
    saveBtn?.focus();
  }

  function syncPreview() {
    if (previewTitle) previewTitle.textContent = (titleInput?.value || '').trim() || DEFAULT_TITLE;
    if (previewSubtitle) previewSubtitle.textContent = (subtitleInput?.value || '').trim() || DEFAULT_SUBTITLE;
  }

  function getShowBibleVerse() {
    const selected = document.querySelector('input[name="showBibleVerse"]:checked');
    return selected ? selected.value === 'yes' : false;
  }

  function setShowBibleVerse(enabled) {
    const value = enabled ? 'yes' : 'no';
    const input = document.querySelector(`input[name="showBibleVerse"][value="${value}"]`);
    if (input) input.checked = true;
  }

  function applySettings(data) {
    loaded = {
      moduleTitle: data.moduleTitle || DEFAULT_TITLE,
      moduleSubtitle: data.moduleSubtitle || DEFAULT_SUBTITLE,
      showBibleVerse: Boolean(data.showBibleVerse),
      companyName: data.companyName || ''
    };
    if (titleInput) titleInput.value = loaded.moduleTitle;
    if (subtitleInput) subtitleInput.value = loaded.moduleSubtitle;
    setShowBibleVerse(loaded.showBibleVerse);
    if (companyLabel) companyLabel.textContent = loaded.companyName || '—';
    syncPreview();
  }

  function resetToLoaded() {
    if (titleInput) titleInput.value = loaded.moduleTitle;
    if (subtitleInput) subtitleInput.value = loaded.moduleSubtitle;
    setShowBibleVerse(loaded.showBibleVerse);
    syncPreview();
    showMessage('Changes discarded.', 'info');
  }

  async function loadSettings() {
    showMessage('Loading settings...', 'info');
    const response = await fetch(API, { credentials: 'same-origin' });
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.error || 'Unable to load Message Welcome Back.');
    }
    applySettings(result.data || {});
    showMessage('', '');
  }

  async function saveSettings(event) {
    event.preventDefault();
    if (saveBtn) saveBtn.disabled = true;
    showMessage('Saving...', 'info');
    try {
      const response = await fetch(API, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          moduleTitle: titleInput?.value || DEFAULT_TITLE,
          moduleSubtitle: subtitleInput?.value || DEFAULT_SUBTITLE,
          showBibleVerse: getShowBibleVerse()
        })
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to save Message Welcome Back.');
      }
      applySettings(result.data || {});
      try {
        window.sessionStorage.setItem('doubley_welcome_message', JSON.stringify({
          moduleTitle: loaded.moduleTitle,
          moduleSubtitle: loaded.moduleSubtitle,
          showBibleVerse: loaded.showBibleVerse
        }));
      } catch {
        /* ignore */
      }
      if (window.DoubleYScreenDisplay?.ensureWelcomeMessageLoaded) {
        window.__doubleyWelcomeMessageLoading = null;
        window.DoubleYScreenDisplay.ensureWelcomeMessageLoaded();
      }
      window.dispatchEvent(new CustomEvent('doubley:welcome-message-loaded', {
        detail: {
          moduleTitle: loaded.moduleTitle,
          moduleSubtitle: loaded.moduleSubtitle,
          showBibleVerse: loaded.showBibleVerse
        }
      }));
      showMessage('', '');
      openSavedDialog('Message Welcome Back saved successfully.');
    } catch (error) {
      showMessage(error.message || 'Unable to save Message Welcome Back.', 'error');
    } finally {
      if (saveBtn) saveBtn.disabled = false;
    }
  }

  function init() {
    if (window.DoubleYHeaderMenu) {
      window.DoubleYHeaderMenu.ensure();
      window.DoubleYHeaderMenu.setupDropdowns();
    }

    form?.addEventListener('submit', saveSettings);
    titleInput?.addEventListener('input', syncPreview);
    subtitleInput?.addEventListener('input', syncPreview);
    cancelBtn?.addEventListener('click', resetToLoaded);
    closeBtn?.addEventListener('click', () => {
      window.location.href = 'warehouse-home.html';
    });
    savedOkBtn?.addEventListener('click', closeSavedDialog);

    loadSettings().catch((error) => {
      showMessage(error.message || 'Unable to load Message Welcome Back.', 'error');
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
