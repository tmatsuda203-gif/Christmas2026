// Shared by the update log and the checklist: each scrolls after three entries.
function initializeUpdates() {
  document.querySelectorAll('.updates').forEach(initializeUpdatePanel);
}

function initializeUpdatePanel(updates) {
  const viewport = updates.querySelector('.updates-scroll');
  const list = viewport.querySelector('ul');
  const count = updates.querySelector('[data-updates-count]');
  const help = updates.querySelector('.updates-help');
  const checks = [...list.querySelectorAll('input[type="checkbox"][data-check-id]')];
  const visibleCount = 3;

  // Items hidden by the area filter are left out of the count and the scroll height.
  const visibleItems = () => [...list.children].filter(item => !item.hidden);

  function showCount() {
    if (!checks.length) {
      count.textContent = `${visibleItems().length}件`;
      return;
    }
    const shown = checks.filter(box => !box.closest('li').hidden);
    const done = shown.filter(box => box.checked).length;
    const complete = shown.length > 0 && done === shown.length;
    count.textContent = complete ? 'すべて確認済み' : `${done}/${shown.length} 確認済み`;
    updates.toggleAttribute('data-checks-complete', complete);
    updates.style.setProperty('--checks-progress', shown.length ? done / shown.length : 0);
  }

  if (checks.length) initializeChecklist(updates, list, checks, resize);

  function resize() {
    const items = visibleItems();
    const overflowing = items.length > visibleCount;
    showCount();
    help.hidden = !overflowing;
    viewport.tabIndex = overflowing ? 0 : -1;
    if (overflowing) viewport.setAttribute('aria-describedby', help.id);
    else viewport.removeAttribute('aria-describedby');

    // Measure actual wrapped text: never truncate a long update to fit a row.
    if (!updates.open || items.length === 0) {
      if (items.length === 0) viewport.style.removeProperty('max-height');
      return;
    }
    const lastVisible = items[Math.min(visibleCount, items.length) - 1];
    const height = lastVisible.getBoundingClientRect().bottom - list.getBoundingClientRect().top;
    viewport.style.maxHeight = `${height}px`;
  }

  updates.addEventListener('toggle', resize);
  if (typeof ResizeObserver !== 'undefined') {
    // Recalculate after wrapping, browser zoom, or an update being added.
    new ResizeObserver(resize).observe(list);
  } else {
    window.addEventListener('resize', resize);
  }
  if (document.fonts) document.fonts.ready.then(resize);
  resize();
}

// Checks are shared through the Worker's /api/checks (Cloudflare KV).
// The browser copy shows them instantly and keeps them when the API is unreachable.
function initializeChecklist(panel, list, checks, refresh) {
  const status = panel.querySelector('[data-checks-status]');

  // Show the selected area's items plus data-check-area="all"; hide the panel when none apply.
  function filterByArea() {
    const tab = document.querySelector('.area-tabs [role="tab"][aria-selected="true"]');
    const area = tab?.getAttribute('aria-controls');
    let shown = 0;
    [...list.children].forEach(item => {
      const itemArea = item.dataset.checkArea;
      item.hidden = Boolean(area) && itemArea !== 'all' && itemArea !== area;
      if (!item.hidden) shown += 1;
    });
    panel.hidden = shown === 0;
    const areaName = panel.querySelector('[data-checks-area]');
    if (areaName && tab) areaName.textContent = tab.textContent;
    refresh();
  }
  const tablist = document.querySelector('.area-tabs');
  if (tablist) {
    new MutationObserver(filterByArea).observe(tablist, { subtree: true, attributeFilter: ['aria-selected'] });
  }
  filterByArea();

  const saved = readSavedChecks();
  const ids = checks.map(box => box.dataset.checkId);
  // Ticks that failed to reach the server: kept locally and sent again on the next pull.
  const unsynced = new Set();
  let localChanges = 0;

  function apply(values) {
    checks.forEach(box => {
      const id = box.dataset.checkId;
      if (typeof values[id] === 'boolean' && !unsynced.has(id)) box.checked = values[id];
    });
    refresh();
  }

  function setShared(shared) {
    if (!status) return;
    status.dataset.shared = String(shared);
    status.textContent = shared
      ? 'チェックは互いに共有されるよ'
      : 'サーバーに接続できないため、この端末だけに保存中…';
  }

  async function pull() {
    const changesAtStart = localChanges;
    try {
      const response = await fetch(`/api/checks?ids=${ids.join(',')}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(response.status);
      const { checks: values } = await response.json();
      // Skip a stale answer if someone ticked a box while it was loading.
      if (localChanges !== changesAtStart) return;
      apply(values);
      checks.forEach(box => { saved[box.dataset.checkId] = box.checked; });
      writeSavedChecks(saved);
      setShared(true);
      unsynced.forEach(id => push(id, saved[id] === true));
    } catch {
      setShared(false);
    }
  }

  async function push(id, checked) {
    try {
      const response = await fetch('/api/checks', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, checked })
      });
      if (!response.ok) throw new Error(response.status);
      unsynced.delete(id);
      setShared(true);
    } catch {
      unsynced.add(id);
      setShared(false);
    }
  }

  apply(saved);
  checks.forEach(box => {
    box.addEventListener('change', () => {
      localChanges += 1;
      box.closest('.check-item')?.setAttribute('data-check-changed', '');
      saved[box.dataset.checkId] = box.checked;
      writeSavedChecks(saved);
      refresh();
      push(box.dataset.checkId, box.checked);
    });
  });
  // Pick up the other person's ticks when the list is opened or the tab comes back.
  panel.addEventListener('toggle', () => { if (panel.open) pull(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') pull();
  });
  pull();
}

const savedChecksKey = 'christmas2026-checks';

function readSavedChecks() {
  try {
    const value = JSON.parse(window.localStorage.getItem(savedChecksKey));
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

function writeSavedChecks(value) {
  try {
    window.localStorage.setItem(savedChecksKey, JSON.stringify(value));
  } catch {
    // Private browsing may block storage: the checks still work until reload.
  }
}
