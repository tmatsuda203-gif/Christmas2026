async function loadAreaPanels() {
  const panels = [...document.querySelectorAll('[data-content]')];

  await Promise.all(panels.map(async panel => {
    try {
      const response = await fetch(panel.dataset.content);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const markup = await response.text();
      if (!markup.trim()) throw new Error('Empty area content');
      // Static hosting can return index.html instead of a missing fragment.
      if (/<(?:!doctype|html|head|body)\b/i.test(markup)) throw new Error('Expected an HTML fragment');
      panel.innerHTML = markup;
    } catch (error) {
      const message = document.createElement('p');
      message.setAttribute('role', 'alert');
      message.textContent = '予定を読み込めませんでした。もう一度お試しください。';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = '再読み込み';
      retry.addEventListener('click', () => window.location.reload());
      const container = document.createElement('div');
      container.className = 'scene-inner content-error';
      container.append(message, retry);
      panel.replaceChildren(container);
      console.error(`Failed to load ${panel.dataset.content}`, error);
    } finally {
      panel.removeAttribute('aria-busy');
    }
  }));
}
