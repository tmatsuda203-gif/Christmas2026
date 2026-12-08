export function initializePageTools(selectArea, getActivePanel) {
  const tools = document.querySelector('.page-tools');
  if (!tools) return () => {};
  const toggle = tools.querySelector('[data-tools-toggle]');
  const panel = tools.querySelector('[data-tools-panel]');
  const title = panel.querySelector('h2');
  const areaSelect = tools.querySelector('[data-tools-area]');
  const jumps = [...tools.querySelectorAll('[data-tools-jump]')];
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
  const activeArea = () => getActivePanel ? getActivePanel() : panels.find(area => !area.hidden);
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
      title.focus({ preventScroll: true });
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
  tools.hidden = false;
  document.body.classList.add('has-page-tools');
  return refresh;
}
