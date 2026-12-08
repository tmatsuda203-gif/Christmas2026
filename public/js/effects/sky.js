import { initializeSkyEffects } from './sky-effects.js';

export function initializeSky(getActivePanel) {
  const sky = document.querySelector('.sky');
  if (!sky || !document.body.hasAttribute('data-sky-motion')) return () => {};
  const pageRoot = document.documentElement;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const areaPanels = [...document.querySelectorAll('.area-panel')];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const setNight = initializeSkyEffects(sky, reducedMotion);
  let skyFrame = null;
  let pageBackground = '';

  function syncPageBackground(sunset, night) {
    // Safari can expose the document canvas around its collapsing toolbar.
    const day = [200, 222, 238];
    const dusk = [191, 199, 227];
    const dark = [12, 21, 41];
    const channels = day.map((channel, index) => {
      const evening = channel + (dusk[index] - channel) * sunset;
      return Math.round(evening + (dark[index] - evening) * night);
    });
    const color = `#${channels.map(channel => channel.toString(16).padStart(2, '0')).join('')}`;
    if (color === pageBackground) return;
    pageBackground = color;
    // Set on the two elements that paint it: --page-bg on the root would be inherited by every
    // element of the page, so each scrolled frame would restyle the whole document.
    pageRoot.style.backgroundColor = color;
    document.body.style.backgroundColor = color;
    pageRoot.style.colorScheme = night >= .49 ? 'dark' : 'light';
    if (themeColor) themeColor.setAttribute('content', color);
  }

  // The sky layers are repainted only when the progress changes, not on every scrolled frame.
  let skyProgress = '';
  function setSkyProgress(sunset, night) {
    const progress = `${sunset} ${night}`;
    if (progress === skyProgress) return;
    skyProgress = progress;
    sky.style.setProperty('--sunset-opacity', sunset);
    sky.style.setProperty('--night-opacity', night);
  }

  function fadeBetween(value, start, end) {
    const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
    return t * t * (3 - 2 * t);
  }

  function updateSky() {
    const activePanel = getActivePanel ? getActivePanel() : areaPanels.find(panel => !panel.hidden);
    const skateGallery = activePanel?.querySelector('[data-stage="skate"]');
    const cafe = activePanel?.querySelector('[data-stage="cafe"]');
    const lights = activePanel?.querySelector('[data-stage="lights"]');
    if (!skateGallery || !cafe || !lights) {
      setSkyProgress(0, 0);
      syncPageBackground(0, 0);
      document.body.classList.remove('night');
      setNight(false);
      skyFrame = null;
      return;
    }
    const y = window.scrollY;
    const height = window.innerHeight;
    const galleryTop = y + skateGallery.getBoundingClientRect().top;
    const cafeTop = y + cafe.getBoundingClientRect().top;
    const lightsTop = y + lights.getBoundingClientRect().top;
    const sunsetStart = Math.max(48, galleryTop - height * .46);
    const sunsetEnd = Math.max(sunsetStart + 96, cafeTop - height * .48);
    const nightStart = Math.max(sunsetEnd + 36, lightsTop - height * .74);
    const nightEnd = Math.max(nightStart + 160, lightsTop - height * .16);
    let sunset = fadeBetween(y, sunsetStart, sunsetEnd);
    let night = fadeBetween(y, nightStart, nightEnd);
    if (reducedMotion.matches) {
      sunset = Number(sunset >= .5);
      night = Number(night >= .5);
    }

    setSkyProgress(sunset, night);
    syncPageBackground(sunset, night);
    document.body.classList.toggle('night', night >= .49);
    document.body.classList.add('sky-motion');
    // Meteors and Santa fly near the top, so wait until the night has risen over the whole sky.
    setNight(night >= .97);
    skyFrame = null;
  }

  function requestSkyUpdate() {
    if (skyFrame === null) skyFrame = window.requestAnimationFrame(updateSky);
  }

  window.addEventListener('scroll', requestSkyUpdate, { passive: true });
  window.addEventListener('resize', requestSkyUpdate);
  window.addEventListener('pageshow', requestSkyUpdate);
  window.addEventListener('load', requestSkyUpdate);
  window.visualViewport?.addEventListener('resize', requestSkyUpdate);
  document.querySelectorAll('.updates').forEach(panel => {
    panel.addEventListener('toggle', requestSkyUpdate);
  });
  document.querySelectorAll('.walk-map-disclosure').forEach(disclosure => {
    disclosure.addEventListener('toggle', requestSkyUpdate);
  });
  reducedMotion.addEventListener('change', requestSkyUpdate);
  updateSky();

  return requestSkyUpdate;
}
