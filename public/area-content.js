export async function loadAreaPanels(onReady = () => {}) {
  const panels = [...document.querySelectorAll('[data-content]')];
  const versions = new WeakMap();

  async function load(panel) {
    const version = (versions.get(panel) ?? 0) + 1;
    versions.set(panel, version);
    let loaded = false;
    panel.setAttribute('aria-busy', 'true');
    try {
      const response = await fetch(panel.dataset.content);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const markup = await response.text();
      if (!markup.trim()) throw new Error('Empty area content');
      // Static hosting can return index.html instead of a missing fragment.
      if (/<(?:!doctype|html|head|body)\b/i.test(markup)) throw new Error('Expected an HTML fragment');
      if (versions.get(panel) !== version) return;
      panel.innerHTML = markup;
      loaded = true;
    } catch (error) {
      if (versions.get(panel) !== version) return;
      const message = document.createElement('p');
      message.setAttribute('role', 'alert');
      message.textContent = '予定を読み込めませんでした。もう一度お試しください。';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = '再読み込み';
      retry.addEventListener('click', () => load(panel));
      const container = document.createElement('div');
      container.className = 'scene-inner content-error';
      container.append(message, retry);
      panel.replaceChildren(container);
      console.error(`Failed to load ${panel.dataset.content}`, error);
    } finally {
      if (versions.get(panel) === version) panel.removeAttribute('aria-busy');
    }
    onReady(panel, loaded);
  }
  await Promise.all(panels.map(load));
}
