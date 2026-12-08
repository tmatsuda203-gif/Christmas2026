// Bounded background work: area previews first, adjacent photographs on demand.
export function createStorePhotoPreloader({ loadCollections, createImage, schedule, cancel, canPrefetch }) {
  const cached = new Map();
  const pending = new Map();
  let queue = [], active = 0, timer, version = 0;

  function pump() {
    if (!canPrefetch()) { queue = []; return; }
    while (active < 2 && queue.length) {
      const src = queue.shift();
      if (cached.has(src) || pending.has(src)) continue;
      const image = createImage();
      active++;
      const request = { image, claimed: false };
      pending.set(src, request);
      image.fetchPriority = 'low';
      image.decoding = 'async';
      let settled = false;
      function finish(success) {
        if (settled) return;
        settled = true;
        active--;
        pending.delete(src);
        if (success && !request.claimed) {
          cached.set(src, image);
          if (cached.size > 32) cached.delete(cached.keys().next().value);
        }
        pump();
      }
      image.addEventListener('load', () => finish(true));
      image.addEventListener('error', () => finish(false));
      image.src = src;
    }
  }

  function enqueue(sources, priority = false) {
    if (!canPrefetch()) return;
    const ordered = priority ? [...sources, ...queue] : [...queue, ...sources];
    queue = [...new Set(ordered)].filter(src => src && !cached.has(src) && !pending.has(src));
    pump();
  }

  function pause() {
    version++;
    if (timer !== undefined) cancel(timer);
    timer = undefined;
    queue = [];
    // Already-started requests may finish; do not replace their src with an empty URL.
  }

  return {
    pause,
    take(src) {
      if (cached.has(src)) {
        const image = cached.get(src);
        cached.delete(src);
        return image;
      }
      const request = pending.get(src);
      if (request) {
        request.claimed = true;
        return request.image;
      }
      return null;
    },
    remember(src, image) {
      cached.delete(src);
      cached.set(src, image);
      if (cached.size > 32) cached.delete(cached.keys().next().value);
    },
    selectArea(area) {
      pause();
      if (!area || !canPrefetch()) return;
      const selectedVersion = version;
      // A quick pass through the area tabs must not download photographs for every area.
      timer = schedule(() => {
        timer = undefined;
        void loadCollections().then(collections => {
          if (selectedVersion !== version || !canPrefetch()) return;
          const previews = [];
          Object.values(collections).filter(store => store.area === area).forEach(store => {
            for (const category of ['food', 'interior']) {
              const photo = store.photos.find(item => item.category === category);
              if (photo) previews.push(photo.src);
            }
          });
          enqueue(previews.slice(0, 24));
        }).catch(() => {}); // Opening a photograph still retries metadata and keeps existing images usable.
      }, 600);
    },
    nearby(photos, index) {
      if (photos.length < 2) return;
      const at = offset => photos[(index + offset + photos.length) % photos.length].src;
      enqueue([at(1), at(-1), at(2)].filter(src => src !== photos[index].src), true);
    }
  };
}
