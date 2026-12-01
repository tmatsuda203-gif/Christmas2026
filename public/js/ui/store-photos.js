import { createStorePhotoPreloader } from './store-photo-preloader.js';

// Only local, curated metadata is fetched by visitors; external galleries are collected offline.
export function createStorePhotoLoader(fetchPhotos) {
  let pending;
  return () => {
    if (!pending) {
      pending = fetchPhotos('content/store-photos.json').then(response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      }).catch(error => {
        pending = null;
        throw error;
      });
    }
    return pending;
  };
}

export function initializeStorePhotos(loadCollections = async () => ({}), areas) {
  const dialog = document.querySelector('.store-photo-viewer');
  if (!dialog || typeof dialog.showModal !== 'function') return () => {};
  const title = dialog.querySelector('.store-photo-title');
  const stage = dialog.querySelector('.store-photo-stage');
  const status = dialog.querySelector('.store-photo-status');
  const position = dialog.querySelector('.store-photo-position');
  const previous = dialog.querySelector('[data-photo-previous]');
  const next = dialog.querySelector('[data-photo-next]');
  const close = dialog.querySelector('[data-photo-close]');
  const more = dialog.querySelector('[data-photo-more]');
  const bound = new WeakSet();
  const preloader = createStorePhotoPreloader({
    loadCollections,
    createImage: () => document.createElement('img'),
    schedule: (callback, delay) => window.setTimeout(callback, delay),
    cancel: timer => window.clearTimeout(timer),
    canPrefetch: () => {
      const connection = window.navigator?.connection;
      return !document.hidden && window.navigator?.onLine !== false && !connection?.saveData
        && !['slow-2g', '2g', '3g'].includes(connection?.effectiveType);
    }
  });
  const refreshPrefetch = () => preloader.selectArea(areas?.get());
  areas?.subscribe(area => preloader.selectArea(area));
  document.addEventListener('visibilitychange', refreshPrefetch);
  window.navigator?.connection?.addEventListener('change', refreshPrefetch);
  refreshPrefetch();
  let photos = [], index = 0, opener, currentImage, displayedImage, displayedSource, scroll, savedStyles, touch, version = 0;

  function updatePosition() {
    position.textContent = `${index + 1} / ${photos.length}枚`;
    previous.hidden = next.hidden = photos.length < 2;
    dialog.style.setProperty('--photo-progress', `${((index + 1) / photos.length) * 100}%`);
  }

  function showPhoto(value) {
    index = (value + photos.length) % photos.length;
    const original = photos[index];
    const reused = preloader.take(original.src);
    const image = reused || document.createElement('img');
    if (currentImage !== displayedImage) currentImage?.remove();
    currentImage = image;
    image.alt = original.alt || '店舗の掲載写真';
    image.hidden = true;
    image.draggable = false;
    image.fetchPriority = 'high';
    image.decoding = 'async';
    status.hidden = false;
    status.textContent = '写真を読み込んでいます…';
    stage.setAttribute('aria-busy', 'true');
    updatePosition();
    function reveal() {
      if (currentImage !== image) return;
      if (displayedImage && displayedImage !== image) {
        displayedImage.remove();
        preloader.remember(displayedSource, displayedImage);
      }
      displayedImage = image;
      displayedSource = original.src;
      image.hidden = false;
      status.hidden = true;
      stage.removeAttribute('aria-busy');
    }
    function fail() {
      if (currentImage !== image) return;
      displayedImage?.remove();
      displayedImage = null;
      status.textContent = '写真を読み込めませんでした。別の写真を選ぶか、下の外部サイトをご覧ください。';
      stage.removeAttribute('aria-busy');
    }
    stage.insertBefore(image, stage.querySelector('img') || status);
    if (reused && image.complete && image.naturalWidth > 0) reveal();
    else {
      image.addEventListener('load', reveal, { once: true });
      image.addEventListener('error', fail, { once: true });
      // Reuse the very same prefetched image, even when the preview server disables HTTP caching.
      if (!reused) image.src = original.src;
      if (image.complete && image.naturalWidth > 0) reveal();
    }
    preloader.nearby(photos, index);
  }

  function open(card, images, trigger, selected) {
    if (dialog.open) return;
    photos = images.map(image => ({ src: image.getAttribute('src'), alt: image.alt }));
    const openedVersion = ++version;
    opener = trigger;
    const heading = card.querySelector('h3') || card.querySelector('h4');
    title.textContent = heading?.textContent.trim() || '店舗の写真';
    dialog.setAttribute('aria-label', `${title.textContent}の写真`);
    const external = card.querySelector('[data-store-action="photos"]');
    more.hidden = !external;
    if (external) more.setAttribute('href', external.getAttribute('href'));
    else more.removeAttribute('href');
    showPhoto(selected);
    scroll = { x: window.scrollX, y: window.scrollY };
    const body = document.body.style;
    savedStyles = Object.fromEntries(['position', 'top', 'left', 'width'].map(key => [key, body[key]]));
    // Fixed positioning also locks background scrolling in mobile Safari.
    body.position = 'fixed';
    body.top = `-${scroll.y}px`;
    body.left = `-${scroll.x}px`;
    body.width = '100%';
    document.documentElement.classList.add('store-photo-open');
    dialog.showModal();
    dialog.scrollTop = 0;
    close.focus({ preventScroll: true });
    void loadCollections().then(collections => {
      if (!dialog.open || version !== openedVersion) return;
      const known = new Set(photos.map(photo => photo.src));
      (collections[card.id]?.photos || []).forEach(photo => {
        if (known.has(photo.src)) return;
        known.add(photo.src);
        photos.push({ src: photo.src, alt: `${title.textContent}の${photo.category === 'interior' ? '内観' : '料理'}` });
      });
      // Do not replace the current photograph or move focus when the manifest arrives.
      updatePosition();
      preloader.nearby(photos, index);
    }).catch(() => {
      if (dialog.open && version === openedVersion) position.textContent += '（追加写真を読み込めませんでした）';
    });
  }

  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (!savedStyles) return;
    Object.assign(document.body.style, savedStyles);
    document.documentElement.classList.remove('store-photo-open');
    window.scrollTo({ left: scroll.x, top: scroll.y, behavior: 'instant' });
    opener?.focus({ preventScroll: true });
    currentImage?.remove();
    if (displayedImage !== currentImage) displayedImage?.remove();
    if (displayedImage) preloader.remember(displayedSource, displayedImage);
    displayedImage = null;
    currentImage = null;
    savedStyles = null;
    photos = [];
    version++;
    touch = null;
  });
  // Require both ends of a click outside the dialog, so dragging an image cannot close it.
  let backdropPress = false;
  dialog.addEventListener('pointerdown', event => { backdropPress = event.target === dialog; });
  dialog.addEventListener('click', event => {
    if (backdropPress && event.target === dialog) dialog.close();
    backdropPress = false;
  });
  previous.addEventListener('click', () => showPhoto(index - 1));
  next.addEventListener('click', () => showPhoto(index + 1));
  dialog.addEventListener('keydown', event => {
    if (photos.length < 2 || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      showPhoto(index + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  stage.addEventListener('touchstart', event => {
    touch = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
  }, { passive: true });
  stage.addEventListener('touchend', event => {
    if (!touch || event.touches.length || !event.changedTouches.length) return;
    const dx = event.changedTouches[0].clientX - touch.x;
    const dy = event.changedTouches[0].clientY - touch.y;
    touch = null;
    if (photos.length > 1 && Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      showPhoto(index + (dx < 0 ? 1 : -1));
    }
  }, { passive: true });
  stage.addEventListener('touchcancel', () => { touch = null; });

  return function enhance(root) {
    const cards = [...root.querySelectorAll('.cafe-card'), ...root.querySelectorAll('.restaurant')];
    cards.forEach(card => {
      const images = [...card.querySelectorAll('.cafe-photos img'), ...card.querySelectorAll('.restaurant-photo img')]
        .filter(image => image.getAttribute('src'));
      if (!images.length) return; // Retain ordinary external navigation when no local photograph exists.
      const triggers = [...card.querySelectorAll('[data-store-action="photos"]'),
        ...card.querySelectorAll('.cafe-photos a'), ...card.querySelectorAll('a.restaurant-photo')];
      triggers.forEach(trigger => {
        if (bound.has(trigger)) return;
        bound.add(trigger);
        trigger.setAttribute('aria-haspopup', 'dialog');
        if (!trigger.hasAttribute('data-store-action')) {
          trigger.setAttribute('aria-label', `${(trigger.querySelector('img')?.alt || '店舗の写真')}を拡大して見る`);
        }
        trigger.addEventListener('click', event => {
          if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
            || (event.button !== undefined && event.button !== 0)) return;
          event.preventDefault();
          open(card, images, trigger, Math.max(0, images.indexOf(trigger.querySelector('img'))));
        });
      });
    });
  };
}
