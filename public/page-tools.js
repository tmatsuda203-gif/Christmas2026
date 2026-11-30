function initializeEffectsPreference() {
  const storageKey = 'christmas2026.effects';
  const listeners = new Set();
  let enabled = true;
  try { enabled = window.localStorage.getItem(storageKey) !== 'off'; } catch {}

  function apply() {
    document.body.classList.toggle('effects-disabled', !enabled);
    listeners.forEach(listener => listener());
  }

  apply();
  window.addEventListener('storage', event => {
    if (event.key !== storageKey && event.key !== null) return;
    try { enabled = window.localStorage.getItem(storageKey) !== 'off'; } catch { return; }
    apply();
  });
  return {
    isEnabled: () => enabled,
    setEnabled(value) {
      enabled = Boolean(value);
      try { window.localStorage.setItem(storageKey, enabled ? 'on' : 'off'); } catch {}
      apply();
    },
    subscribe(listener) { listeners.add(listener); }
  };
}

function initializePageTools(selectArea, effects) {
  const tools = document.querySelector('.page-tools');
  if (!tools) return () => {};
  const toggle = tools.querySelector('[data-tools-toggle]');
  const panel = tools.querySelector('[data-tools-panel]');
  const areaSelect = tools.querySelector('[data-tools-area]');
  const jumps = [...tools.querySelectorAll('[data-tools-jump]')];
  const motion = tools.querySelector('[data-tools-effects]');
  const motionState = tools.querySelector('[data-effects-state]');
  const motionHelp = tools.querySelector('[data-effects-help]');
  const status = tools.querySelector('[role="status"]');
  const copy = tools.querySelector('[data-tools-copy]');
  const fallback = tools.querySelector('[data-tools-url-fallback]');
  const urlField = tools.querySelector('[data-tools-url]');
  const tabs = [...document.querySelectorAll('.area-tabs [role="tab"]')];
  const panels = [...document.querySelectorAll('.area-panel')];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const selectors = {
    route: '.walk-map',
    skate: '[data-stage="skate"]',
    cafe: '[data-stage="cafe"]',
    lights: '[data-stage="lights"]',
    dinner: '.dinner-stop'
  };
  const activeArea = () => panels.find(area => !area.hidden);
  let copying = false;

  tabs.forEach(tab => {
    const option = document.createElement('option');
    option.value = tab.getAttribute('aria-controls');
    option.textContent = tab.textContent;
    areaSelect.append(option);
  });

  function setOpen(open, restoreFocus = false) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      refresh();
      areaSelect.focus({ preventScroll: true });
    } else if (restoreFocus) toggle.focus({ preventScroll: true });
  }

  function navigate(target) {
    if (!target) return;
    setOpen(false);
    const heading = target.querySelector('h2') || target;
    if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth', block: 'start' });
  }

  function refresh() {
    const area = activeArea();
    areaSelect.value = area?.id || '';
    jumps.forEach(button => {
      button.disabled = !area?.querySelector(selectors[button.dataset.toolsJump]);
    });
    const url = new URL(window.location.href);
    url.hash = area?.id || '';
    urlField.value = url.href;
    fallback.hidden = true;
    status.textContent = '';
  }

  function refreshMotion() {
    const enabled = effects.isEnabled() && !reducedMotion.matches;
    motion.setAttribute('aria-pressed', String(enabled));
    motionState.textContent = enabled ? 'オン' : 'オフ';
    motion.disabled = reducedMotion.matches;
    motionHelp.textContent = reducedMotion.matches
      ? '端末の「動きを減らす」設定に合わせて停止中です。'
      : '設定はこのブラウザーに保存されます。';
  }

  toggle.addEventListener('click', () => setOpen(panel.hidden));
  tools.querySelector('[data-tools-close]').addEventListener('click', () => setOpen(false, true));
  tools.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || panel.hidden) return;
    event.preventDefault();
    setOpen(false, true);
  });
  document.addEventListener('pointerdown', event => {
    if (!panel.hidden && !tools.contains(event.target)) {
      setOpen(false, tools.contains(document.activeElement));
    }
  });
  tools.addEventListener('focusout', event => {
    if (event.relatedTarget && !tools.contains(event.relatedTarget)) setOpen(false);
  });
  areaSelect.addEventListener('change', () => {
    if (selectArea(areaSelect.value)) navigate(activeArea());
  });
  jumps.forEach(button => button.addEventListener('click', () => {
    navigate(activeArea()?.querySelector(selectors[button.dataset.toolsJump]));
  }));
  tools.querySelector('[data-tools-top]').addEventListener('click', () => {
    navigate(document.querySelector('.date'));
  });
  motion.addEventListener('click', () => effects.setEnabled(!effects.isEnabled()));
  effects.subscribe(refreshMotion);
  reducedMotion.addEventListener('change', refreshMotion);
  copy.addEventListener('click', async () => {
    if (copying) return;
    copying = true;
    const url = urlField.value;
    copy.setAttribute('aria-busy', 'true');
    status.textContent = '';
    try {
      await window.navigator.clipboard.writeText(url);
      status.textContent = 'このエリアのURLをコピーしました。';
    } catch {
      fallback.hidden = false;
      urlField.focus({ preventScroll: true });
      urlField.select();
      status.textContent = 'URLを選択しました。手動でコピーしてください。';
    } finally {
      copying = false;
      copy.removeAttribute('aria-busy');
    }
  });
  refresh();
  refreshMotion();
  tools.hidden = false;
  document.body.classList.add('has-page-tools');
  return refresh;
}
