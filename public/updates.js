function initializeUpdates() {
  const updates = document.querySelector('.updates');
  if (!updates) return;
  const viewport = updates.querySelector('.updates-scroll');
  const list = updates.querySelector('.updates-list');
  const count = updates.querySelector('[data-updates-count]');
  const help = updates.querySelector('.updates-help');
  const visibleCount = 3;

  function resize() {
    const items = [...list.children];
    const overflowing = items.length > visibleCount;
    count.textContent = `${items.length}件`;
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
