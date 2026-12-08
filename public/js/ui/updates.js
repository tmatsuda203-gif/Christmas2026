// Shared by the update log and the checklist: each scrolls after three entries.
export function initializeUpdates(mountChecklist) {
  document.querySelectorAll('.updates').forEach(panel => initializeUpdatePanel(panel, mountChecklist));
}

function initializeUpdatePanel(updates, mountChecklist) {
  const viewport = updates.querySelector('.updates-scroll');
  const list = viewport.querySelector('ul');
  const count = updates.querySelector('[data-updates-count]');
  const progress = updates.querySelector('.checks-progress');
  const help = updates.querySelector('.updates-help');
  const isChecklist = list.classList.contains('checks-list');
  const visibleCount = 3;

  // Items hidden by the area filter are left out of the count and the scroll height.
  const visibleItems = () => [...list.children].filter(item => !item.hidden);

  function showCount() {
    if (!isChecklist) {
      count.textContent = `${visibleItems().length}件`;
      return;
    }
    const shown = visibleItems().map(item => item.querySelector('input[type="checkbox"]')).filter(Boolean);
    const done = shown.filter(box => box.checked).length;
    const complete = shown.length > 0 && done === shown.length;
    const text = complete ? 'すべて確認済み' : `${done}/${shown.length} 確認済み`;
    if (count.textContent !== text) count.textContent = text;
    if (updates.hasAttribute('data-checks-complete') !== complete) {
      updates.toggleAttribute('data-checks-complete', complete);
    }
    const value = String(shown.length ? done / shown.length : 0);
    if (progress && progress.style.getPropertyValue('--checks-progress') !== value) {
      progress.style.setProperty('--checks-progress', value);
    }
  }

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

  if (isChecklist) mountChecklist(updates, list, resize);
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
