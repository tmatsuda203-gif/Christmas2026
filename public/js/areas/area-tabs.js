import { SITE_DAY_LABEL_JA } from '../shared/site-config.js';

export function initializeAreaTabs(onChange = () => {}, { reloaded = false } = {}) {
  const areaTablist = document.querySelector('.area-tabs');
  if (!areaTablist) return;
  const areaTabs = [...areaTablist.querySelectorAll('[role="tab"]')];
  const areaPanels = [...document.querySelectorAll('.area-panel')];
  if (!areaTabs.length) return;

  function selectArea(tab, updateUrl = false) {
    const panelId = tab.getAttribute('aria-controls');
    areaTabs.forEach(button => {
      const selected = button === tab;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    areaPanels.forEach(panel => { panel.hidden = panel.id !== panelId; });
    document.querySelector('[data-active-area]').textContent = tab.textContent;
    document.title = `${SITE_DAY_LABEL_JA}・${tab.textContent}`;
    if (updateUrl) window.history.replaceState(null, '', `#${panelId}`);
    onChange(panelId);
  }

  // A reload keeps the selected area but starts from the top, not at a section reached earlier.
  function selectAreaFromHash(reveal = true) {
    const target = document.getElementById(window.location.hash.slice(1));
    const panel = target?.closest('.area-panel');
    const tab = areaTabs.find(button => button.getAttribute('aria-controls') === panel?.id);
    if (tab && !reveal) {
      selectArea(tab);
      if (target !== panel) window.history.replaceState(null, '', `#${panel.id}`);
    }
    else if (tab) {
      let disclosure = target.closest('details');
      while (disclosure) {
        disclosure.open = true;
        disclosure = disclosure.parentElement?.closest('details');
      }
      selectArea(tab);
      if (target !== panel) window.requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
    }
    else if (!window.location.hash) selectArea(areaTabs[0]);
  }

  areaTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectArea(tab, true));
    tab.addEventListener('keydown', event => {
      let nextIndex;
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % areaTabs.length;
      else if (event.key === 'ArrowLeft') nextIndex = (index + areaTabs.length - 1) % areaTabs.length;
      else if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = areaTabs.length - 1;
      else return;
      event.preventDefault();
      areaTabs[nextIndex].focus();
      selectArea(areaTabs[nextIndex], true);
    });
  });
  window.addEventListener('hashchange', () => selectAreaFromHash());
  selectAreaFromHash(!reloaded);
  if (reloaded) {
    // The browser would otherwise restore the old scroll position on reload. Back navigation
    // from a linked site keeps its restored position, so the setting is returned on leaving.
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
      window.addEventListener('pagehide', () => { window.history.scrollRestoration = 'auto'; });
    }
    window.scrollTo(0, 0);
    // A fragment scroll by the browser can land after this script runs.
    window.requestAnimationFrame(() => window.scrollTo(0, 0));
  }
  areaTablist.hidden = false;
  const select = panelId => {
    const tab = areaTabs.find(button => button.getAttribute('aria-controls') === panelId);
    if (!tab) return false;
    selectArea(tab, true);
    return true;
  };
  select.syncHash = loadedPanel => {
    const target = document.getElementById(window.location.hash.slice(1));
    if (loadedPanel && target?.closest('.area-panel') !== loadedPanel) return;
    selectAreaFromHash(!reloaded);
  };
  return select;
}
