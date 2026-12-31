(function () {
  const PHONE_WIDTH = 390;
  const PHONE_HEIGHT = 844;
  const FRAME_BORDER = 10;
  const ROOT_ID = 'devPhoneEmulator';
  const BUTTON_ID = 'devPhoneEmulatorBtn';
  const STYLE_ID = 'devPhoneEmulatorStyle';

  function isLocalDevelopmentHost() {
    const host = String(window.location.hostname || '').trim().toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  }

  function isFramed() {
    try {
      return window.self !== window.top;
    } catch (error) {
      return true;
    }
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      '#' + BUTTON_ID + '{',
      'position:fixed;top:12px;right:16px;left:auto;bottom:auto;z-index:12000;',
      'display:inline-flex;align-items:center;justify-content:center;',
      'min-height:40px;padding:0 14px;border:0;border-radius:999px;',
      'background:#101d35;color:#fff;font:700 13px/1 Segoe UI,Arial,sans-serif;',
      'cursor:pointer;',
      '}',
      '#' + BUTTON_ID + '[hidden]{display:none;}',
      'body.has-environment-banner-fixed #' + BUTTON_ID + '{top:48px;}',
      '#' + ROOT_ID + '{',
      'position:fixed;inset:0;z-index:12010;',
      'display:flex;align-items:center;justify-content:center;',
      'padding:16px;background:rgba(15,23,42,.72);',
      '}',
      '#' + ROOT_ID + '[hidden]{display:none;}',
      '#' + ROOT_ID + ' .dev-phone-fit{position:relative;}',
      '#' + ROOT_ID + ' .dev-phone-stage{',
      'display:flex;flex-direction:column;align-items:center;gap:10px;',
      'transform-origin:top left;',
      '}',
      '#' + ROOT_ID + ' .dev-phone-toolbar{',
      'display:flex;align-items:center;justify-content:space-between;gap:12px;',
      'width:' + (PHONE_WIDTH + FRAME_BORDER * 2) + 'px;color:#fff;',
      'font:600 13px/1.3 Segoe UI,Arial,sans-serif;',
      '}',
      '#' + ROOT_ID + ' .dev-phone-close{',
      'min-height:36px;padding:0 12px;border:0;border-radius:8px;',
      'background:#fff;color:#101d35;font:700 13px/1 Segoe UI,Arial,sans-serif;cursor:pointer;',
      '}',
      '#' + ROOT_ID + ' .dev-phone-frame{',
      'box-sizing:content-box;width:' + PHONE_WIDTH + 'px;height:' + PHONE_HEIGHT + 'px;',
      'border:' + FRAME_BORDER + 'px solid #0f172a;border-radius:28px;overflow:hidden;background:#fff;',
      '}',
      '#' + ROOT_ID + ' iframe{display:block;width:100%;height:100%;border:0;background:#fff;}',
    ].join('');
    document.head.appendChild(style);
  }

  function fitPhone() {
    const root = document.getElementById(ROOT_ID);
    if (!root || root.hidden) return;
    const fit = root.querySelector('.dev-phone-fit');
    const stage = root.querySelector('.dev-phone-stage');
    if (!fit || !stage) return;

    stage.style.transform = 'none';
    const naturalWidth = stage.offsetWidth;
    const naturalHeight = stage.offsetHeight;
    const scale = Math.min(
      1,
      (window.innerWidth - 32) / naturalWidth,
      (window.innerHeight - 32) / naturalHeight
    );
    stage.style.transform = 'scale(' + scale + ')';
    fit.style.width = Math.round(naturalWidth * scale) + 'px';
    fit.style.height = Math.round(naturalHeight * scale) + 'px';
  }

  function currentPageUrl() {
    return window.location.href;
  }

  function closeEmulator() {
    const root = document.getElementById(ROOT_ID);
    const button = document.getElementById(BUTTON_ID);
    if (root) {
      const frame = root.querySelector('iframe');
      if (frame) frame.src = 'about:blank';
      root.hidden = true;
    }
    if (button) button.hidden = false;
    document.body.classList.remove('dev-phone-emulator-open');
  }

  function openEmulator() {
    const root = document.getElementById(ROOT_ID);
    const button = document.getElementById(BUTTON_ID);
    if (!root) return;
    const frame = root.querySelector('iframe');
    if (frame) frame.src = currentPageUrl();
    root.hidden = false;
    if (button) button.hidden = true;
    document.body.classList.add('dev-phone-emulator-open');
    fitPhone();
    const closeBtn = root.querySelector('.dev-phone-close');
    if (closeBtn) closeBtn.focus();
  }

  function ensureUi() {
    injectStyles();

    if (!document.getElementById(BUTTON_ID)) {
      const button = document.createElement('button');
      button.id = BUTTON_ID;
      button.type = 'button';
      button.textContent = 'Phone';
      button.setAttribute('aria-label', 'Open phone preview');
      button.addEventListener('click', openEmulator);
      document.body.appendChild(button);
    }

    if (!document.getElementById(ROOT_ID)) {
      const root = document.createElement('div');
      root.id = ROOT_ID;
      root.hidden = true;
      root.setAttribute('role', 'dialog');
      root.setAttribute('aria-modal', 'true');
      root.setAttribute('aria-label', 'Phone preview');
      root.innerHTML = [
        '<div class="dev-phone-fit">',
        '<div class="dev-phone-stage">',
        '<div class="dev-phone-toolbar">',
        '<span>Phone preview · 390 × 844</span>',
        '<button type="button" class="dev-phone-close">Close</button>',
        '</div>',
        '<div class="dev-phone-frame">',
        '<iframe title="Phone preview" src="about:blank"></iframe>',
        '</div>',
        '</div>',
        '</div>',
      ].join('');
      root.querySelector('.dev-phone-close').addEventListener('click', closeEmulator);
      root.addEventListener('click', function (event) {
        if (event.target === root) closeEmulator();
      });
      document.body.appendChild(root);
    }

    if (!window.__doubleyDevPhoneEscBound) {
      window.__doubleyDevPhoneEscBound = true;
      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') closeEmulator();
      });
      window.addEventListener('resize', fitPhone);
    }
  }

  function start() {
    if (!isLocalDevelopmentHost() || isFramed()) return;
    if (!document.body) return;
    ensureUi();
  }

  function boot() {
    if (!isLocalDevelopmentHost() || isFramed()) return;
    const env = window.DoubleYEnvironment;
    if (env && env.key === 'development') {
      start();
      return;
    }
    if (env && typeof env.whenReady === 'function') {
      env.whenReady(function (detail) {
        if (detail && detail.key === 'development') start();
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
