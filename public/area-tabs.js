export function initializeAreaTabs(onChange = () => {}) {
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
    document.title = `12月23日・${tab.textContent}`;
    if (updateUrl) window.history.replaceState(null, '', `#${panelId}`);
    onChange(panelId);
  }

  function selectAreaFromHash() {
    const target = document.getElementById(window.location.hash.slice(1));
    const panel = target?.closest('.area-panel');
    const tab = areaTabs.find(button => button.getAttribute('aria-controls') === panel?.id);
    if (tab) {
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
  window.addEventListener('hashchange', selectAreaFromHash);
  selectAreaFromHash();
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
    selectAreaFromHash();
  };
  return select;
}
