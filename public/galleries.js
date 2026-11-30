function initializeGalleries(onLayoutChange = () => {}) {
  const skateGalleries = [...document.querySelectorAll('.skate-gallery')].map(gallery => ({
    gallery,
    layout: gallery.querySelector('.skate-layout'),
    track: gallery.querySelector('.skate-track'),
    thumbnails: gallery.querySelector('.gallery-thumbnails'),
    buttons: [...gallery.querySelectorAll('.gallery-thumbnails button')]
  })).filter(({ layout, track, thumbnails, buttons }) => layout && track && thumbnails && buttons.length);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function updateSkateThumbnails() {
    skateGalleries.forEach(({ track, buttons }) => {
      if (!track.clientWidth) return;
      const active = Math.min(buttons.length - 1, Math.round(track.scrollLeft / track.clientWidth));
      buttons.forEach((button, index) => {
        if (index === active) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
      });
    });
  }

  skateGalleries.forEach(({ gallery, layout, track, thumbnails, buttons }) => {
    buttons.forEach((button, index) => {
      button.addEventListener('click', () => {
        track.scrollTo({ left: index * track.clientWidth, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
      });
    });
    gallery.style.setProperty('--gallery-count', buttons.length);
    thumbnails.hidden = false;
    layout.addEventListener('toggle', () => {
      if (!layout.open && gallery.getBoundingClientRect().top < 0) {
        gallery.scrollIntoView({ block: 'start' });
      }
      updateSkateThumbnails();
      onLayoutChange();
    });
    track.addEventListener('scroll', updateSkateThumbnails, { passive: true });
  });
  window.addEventListener('resize', updateSkateThumbnails);
  updateSkateThumbnails();

  return updateSkateThumbnails;
}
