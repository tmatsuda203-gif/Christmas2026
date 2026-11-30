function initializeStory() {
  const sky = document.querySelector('.sky');
  const shootingStar = sky.querySelector('.shooting-star');
  const santaSleigh = sky.querySelector('.santa-sleigh');
  const santaDust = sky.querySelector('.santa-dust');
  const pageRoot = document.documentElement;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  // Preserve panel focus for accessibility, but only draw its frame for keyboard navigation.
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab' || event.key.startsWith('Arrow') || event.key === 'Home' || event.key === 'End') {
      pageRoot.classList.add('keyboard-navigation');
    }
  }, true);
  document.addEventListener('pointerdown', () => {
    pageRoot.classList.remove('keyboard-navigation');
  }, true);
  const skateGalleries = [...document.querySelectorAll('.skate-gallery')].map(gallery => ({
    gallery,
    layout: gallery.querySelector('.skate-layout'),
    track: gallery.querySelector('.skate-track'),
    thumbnails: gallery.querySelector('.gallery-thumbnails'),
    buttons: [...gallery.querySelectorAll('.gallery-thumbnails button')]
  }));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const areaTablist = document.querySelector('.area-tabs');
  const areaTabs = [...areaTablist.querySelectorAll('[role="tab"]')];
  const areaPanels = [...document.querySelectorAll('.area-panel')];
  let skyFrame = null;
  let starryNight = false;
  let snowSelected = null;
  let shootingStarPlayed = false;
  let shootingStarTimer = null;
  let santaSelected = null;
  let santaPlayed = false;
  let santaTimer = null;
  let santaDustFrame = null;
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
    pageRoot.style.setProperty('--page-bg', color);
    pageRoot.style.colorScheme = night >= .49 ? 'dark' : 'light';
    if (themeColor) themeColor.setAttribute('content', color);
  }

  // Sprinkle dust from the back of the sleigh; each grain stays put and fades.
  function startSantaDust() {
    const flightStart = performance.now();
    let lastDrop = flightStart;
    const angle = -5 * Math.PI / 180;

    function drop(now) {
      const elapsed = now - flightStart;
      if (elapsed > 6300) {
        santaDustFrame = null;
        return;
      }
      santaDustFrame = window.requestAnimationFrame(drop);
      // Wait for the fade-in and stop before the fade-out of the 7-second flight.
      if (elapsed < 600 || now - lastDrop < 40) return;
      lastDrop = now;

      const box = santaSleigh.getBoundingClientRect();
      const area = santaDust.getBoundingClientRect();
      const width = santaSleigh.offsetWidth;
      const height = santaSleigh.offsetHeight;
      // The tail of the sleigh in the SVG, rotated with the sleigh's -5deg tilt.
      const localX = .91 * width - width / 2;
      const localY = .8 * height - height / 2;
      const x = box.left + box.width / 2 + localX * Math.cos(angle) - localY * Math.sin(angle) - area.left;
      const y = box.top + box.height / 2 + localX * Math.sin(angle) + localY * Math.cos(angle) - area.top;

      const count = Math.random() < .4 ? 2 : 1;
      for (let i = 0; i < count; i += 1) {
        const grain = document.createElement('span');
        grain.style.left = `${x + (Math.random() - .5) * 10}px`;
        grain.style.top = `${y + (Math.random() - .5) * 10}px`;
        grain.style.setProperty('--dust-size', `${1.2 + Math.random() * 1.8}px`);
        grain.style.setProperty('--dust-opacity', (.55 + Math.random() * .4).toFixed(2));
        grain.style.setProperty('--dust-life', `${1600 + Math.random() * 1800}ms`);
        grain.style.setProperty('--dust-dx', `${(Math.random() - .5) * 12}px`);
        grain.style.setProperty('--dust-fall', `${10 + Math.random() * 22}px`);
        grain.addEventListener('animationend', () => grain.remove());
        santaDust.append(grain);
      }
    }

    stopSantaDust();
    santaDustFrame = window.requestAnimationFrame(drop);
  }

  function stopSantaDust() {
    if (santaDustFrame !== null) window.cancelAnimationFrame(santaDustFrame);
    santaDustFrame = null;
    santaDust.replaceChildren();
  }

  function syncSkyEffects() {
    const paused = reducedMotion.matches || document.hidden;
    document.body.classList.toggle('sky-paused', paused);
    // Keep the same one-in-three snow choice for this page view.
    if (!paused && starryNight && snowSelected === null) snowSelected = Math.random() < 1 / 3;
    document.body.classList.toggle('snowing', !paused && starryNight && snowSelected === true);

    // Draw once per page view, only after a snowy night has been selected.
    if (!paused && starryNight && snowSelected === true && santaSelected === null) {
      santaSelected = Math.random() < 1 / 10;
    }
    if (paused || !starryNight || snowSelected !== true) {
      window.clearTimeout(santaTimer);
      santaTimer = null;
      santaSleigh.classList.remove('is-flying');
      if (santaDustFrame !== null || santaDust.childElementCount) stopSantaDust();
    } else if (santaSelected && !santaPlayed && santaTimer === null) {
      // The meteor finishes at 11.5 seconds; Santa follows at 15 seconds.
      santaTimer = window.setTimeout(() => {
        santaTimer = null;
        if (document.hidden || reducedMotion.matches || !starryNight || snowSelected !== true) return;
        santaPlayed = true;
        santaSleigh.style.setProperty('--santa-y', `${7 + Math.random() * 9}%`);
        santaSleigh.classList.add('is-flying');
        startSantaDust();
      }, 15000);
    }

    if (paused || !starryNight) {
      window.clearTimeout(shootingStarTimer);
      shootingStarTimer = null;
      shootingStar.classList.remove('is-shooting');
      return;
    }

    if (shootingStarPlayed || shootingStarTimer !== null) return;

    shootingStarTimer = window.setTimeout(() => {
      shootingStarTimer = null;
      shootingStarPlayed = true;
      shootingStar.style.setProperty('--meteor-x', `${38 + Math.random() * 44}%`);
      shootingStar.style.setProperty('--meteor-y', `${6 + Math.random() * 18}%`);
      shootingStar.classList.add('is-shooting');
    }, 10000);
  }

  function fadeBetween(value, start, end) {
    const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
    return t * t * (3 - 2 * t);
  }

  function updateSky() {
    const activePanel = areaPanels.find(panel => !panel.hidden);
    const skateGallery = activePanel?.querySelector('[data-stage="skate"]');
    const cafe = activePanel?.querySelector('[data-stage="cafe"]');
    const lights = activePanel?.querySelector('[data-stage="lights"]');
    if (!skateGallery || !cafe || !lights) {
      sky.style.setProperty('--sunset-opacity', 0);
      sky.style.setProperty('--night-opacity', 0);
      syncPageBackground(0, 0);
      document.body.classList.remove('night');
      starryNight = false;
      syncSkyEffects();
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

    sky.style.setProperty('--sunset-opacity', sunset);
    sky.style.setProperty('--night-opacity', night);
    syncPageBackground(sunset, night);
    document.body.classList.toggle('night', night >= .49);
    document.body.classList.add('sky-motion');
    starryNight = night >= .85;
    syncSkyEffects();
    skyFrame = null;
  }

  function requestSkyUpdate() {
    if (skyFrame === null) skyFrame = window.requestAnimationFrame(updateSky);
  }

  if (document.body.hasAttribute('data-sky-motion')) {
    window.addEventListener('scroll', requestSkyUpdate, { passive: true });
    window.addEventListener('resize', requestSkyUpdate);
    window.addEventListener('pageshow', requestSkyUpdate);
    window.addEventListener('load', requestSkyUpdate);
    window.visualViewport?.addEventListener('resize', requestSkyUpdate);
    document.querySelector('.updates')?.addEventListener('toggle', requestSkyUpdate);
    document.addEventListener('visibilitychange', syncSkyEffects);
    reducedMotion.addEventListener('change', requestSkyUpdate);
    shootingStar.addEventListener('animationend', () => shootingStar.classList.remove('is-shooting'));
    santaSleigh.addEventListener('animationend', () => santaSleigh.classList.remove('is-flying'));
    updateSky();
  }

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
    thumbnails.hidden = false;
    layout.addEventListener('toggle', () => {
      if (!layout.open && gallery.getBoundingClientRect().top < 0) {
        gallery.scrollIntoView({ block: 'start' });
      }
      updateSkateThumbnails();
      if (document.body.hasAttribute('data-sky-motion')) requestSkyUpdate();
    });
    track.addEventListener('scroll', updateSkateThumbnails, { passive: true });
  });
  window.addEventListener('resize', updateSkateThumbnails);
  updateSkateThumbnails();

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
    updateSky();
    updateSkateThumbnails();
  }

  function selectAreaFromHash() {
    const target = document.getElementById(window.location.hash.slice(1));
    const panel = target?.closest('.area-panel');
    const tab = areaTabs.find(button => button.getAttribute('aria-controls') === panel?.id);
    if (tab) selectArea(tab);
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
}
