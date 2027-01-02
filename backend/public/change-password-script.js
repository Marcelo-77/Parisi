function setupPasswordToggles() {
  document.querySelectorAll('.toggle-password-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.getAttribute('data-target'));
      if (!input) return;

      const isHidden = input.type === 'password';
      input.type = isHidden ? 'text' : 'password';
      const icon = btn.querySelector('i');
      if (icon) {
        icon.classList.toggle('fa-eye', !isHidden);
        icon.classList.toggle('fa-eye-slash', isHidden);
      }
      btn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
    });
  });
}

function showMessage(text, type) {
  const el = document.getElementById('changePasswordMessage');
  if (!el) return;
  el.textContent = text;
  el.className = `change-password-message show ${type}`;
}

function hideMessage() {
  const el = document.getElementById('changePasswordMessage');
  if (!el) return;
  el.textContent = '';
  el.className = 'change-password-message';
}

async function loadLoggedUser() {
  const infoEl = document.getElementById('loggedUserInfo');
  const form = document.getElementById('changePasswordForm');
  const saveBtn = document.getElementById('savePasswordBtn');
  const emailInput = document.getElementById('accountEmail');

  try {
    const res = await fetch('/api/auth/check');
    const data = await res.json();

    if (!data.authenticated || !data.user) {
      window.location.replace('/login.html');
      return;
    }

    if (data.user.isRoot) {
      if (infoEl) {
        infoEl.textContent = 'Signed in as root. Root account settings cannot be changed here.';
      }
      if (form) form.classList.add('is-root-account');
      return;
    }

    if (emailInput) {
      emailInput.value = data.user.email || '';
      emailInput.readOnly = true;
    }
    if (infoEl) {
      const position = data.user.cargo ? ` · ${data.user.cargo}` : '';
      const company = data.user.companyName ? ` · ${data.user.companyName}` : '';
      infoEl.textContent = `Signed in as ${data.user.nome}${position}${company}`;
    }
  } catch (error) {
    console.error(error);
    if (infoEl) infoEl.textContent = 'Unable to load user information.';
    if (saveBtn) saveBtn.disabled = true;
  }
}

function showPasswordSavedModal(message) {
  const modal = document.getElementById('passwordSavedModal');
  const messageEl = document.getElementById('passwordSavedMessage');
  if (messageEl && message) messageEl.textContent = message;
  if (!modal) return;
  modal.classList.add('show');
  modal.setAttribute('aria-hidden', 'false');
}

function setupPasswordSavedModal() {
  const okBtn = document.getElementById('passwordSavedOkBtn');
  if (okBtn) {
    okBtn.addEventListener('click', leaveChangePasswordPage);
  }
}

function leaveChangePasswordPage() {
  const ref = document.referrer;
  try {
    if (ref) {
      const refUrl = new URL(ref);
      if (
        refUrl.origin === window.location.origin &&
        !refUrl.pathname.endsWith('change-password.html')
      ) {
        window.location.href = ref;
        return;
      }
    }
  } catch {
    // ignore invalid referrer
  }
  window.location.href = 'warehouse.html';
}

function clearChangePasswordForm() {
  ['currentPassword', 'newPassword', 'confirmPassword'].forEach((id) => {
    const input = document.getElementById(id);
    if (!input) return;
    input.value = '';
    input.type = 'password';
  });

  document.querySelectorAll('.toggle-password-btn').forEach((btn) => {
    const icon = btn.querySelector('i');
    if (icon) {
      icon.classList.add('fa-eye');
      icon.classList.remove('fa-eye-slash');
    }
    btn.setAttribute('aria-label', 'Show password');
  });

  hideMessage();
  const currentInput = document.getElementById('currentPassword');
  if (currentInput) currentInput.focus();
}

async function handleSubmit(event) {
  event.preventDefault();
  if (event.currentTarget && event.currentTarget.classList.contains('is-root-account')) return;
  hideMessage();

  const currentPassword = document.getElementById('currentPassword').value;
  const newPassword = document.getElementById('newPassword').value;
  const confirmPassword = document.getElementById('confirmPassword').value;
  const saveBtn = document.getElementById('savePasswordBtn');

  if (!newPassword && !confirmPassword) {
    showMessage('Enter a new password before saving.', 'error');
    return;
  }

  if (!newPassword || !confirmPassword) {
    showMessage('Enter and confirm the new password.', 'error');
    return;
  }
  if (newPassword !== confirmPassword) {
    showMessage('New password and confirmation do not match.', 'error');
    return;
  }
  if (newPassword.length < 6) {
    showMessage('New password must have at least 6 characters.', 'error');
    return;
  }

  if (saveBtn) saveBtn.disabled = true;

  try {
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        currentPassword,
        newPassword,
        confirmPassword
      })
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok || !data.success) {
      throw new Error(data.message || data.error || 'Unable to update account.');
    }

    if (!data.passwordChanged) {
      throw new Error('No changes were saved. Check your current password and try again.');
    }

    document.getElementById('currentPassword').value = '';
    document.getElementById('newPassword').value = '';
    document.getElementById('confirmPassword').value = '';

    if (window.DoubleYMenuAccess && data.user) {
      window.DoubleYMenuAccess.renderLoggedUserInfo(data.user);
    }

    showPasswordSavedModal(data.message || 'Your password has been updated successfully.');
    if (saveBtn) saveBtn.disabled = false;
    return;
  } catch (error) {
    showMessage(error.message || 'Unable to update account.', 'error');
    if (saveBtn) saveBtn.disabled = false;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  setupPasswordToggles();
  setupPasswordSavedModal();
  loadLoggedUser();

  const form = document.getElementById('changePasswordForm');
  if (form) form.addEventListener('submit', handleSubmit);

  const clearBtn = document.getElementById('clearPasswordBtn');
  if (clearBtn) clearBtn.addEventListener('click', clearChangePasswordForm);
});
