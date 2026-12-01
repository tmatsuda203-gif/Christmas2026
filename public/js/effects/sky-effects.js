export function initializeSkyEffects(sky, reducedMotion) {
  const shootingStar = sky.querySelector('.shooting-star');
  const santaSleigh = sky.querySelector('.santa-sleigh');
  const santaDust = sky.querySelector('.santa-dust');
  let starryNight = false;
  let snowSelected = null;
  let shootingStarTimer = null;
  let santaSelected = null;
  let santaPlayed = false;
  let santaTimer = null;
  let santaDustFrame = null;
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
      // Between the first two meteors (10 and 20 seconds), Santa crosses at 15 seconds.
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

    if (shootingStarTimer !== null) return;

    // A meteor every 10 seconds while the starry night lasts.
    shootingStarTimer = window.setTimeout(() => {
      shootingStarTimer = null;
      shootingStar.classList.remove('is-shooting');
      void shootingStar.offsetWidth; // restart the animation even if the last one never ended
      shootingStar.style.setProperty('--meteor-x', `${38 + Math.random() * 44}%`);
      shootingStar.style.setProperty('--meteor-y', `${6 + Math.random() * 18}%`);
      shootingStar.classList.add('is-shooting');
      syncSkyEffects();
    }, 10000);
  }


  document.addEventListener('visibilitychange', syncSkyEffects);
  reducedMotion.addEventListener('change', syncSkyEffects);
  shootingStar?.addEventListener('animationend', () => shootingStar.classList.remove('is-shooting'));
  santaSleigh?.addEventListener('animationend', () => santaSleigh.classList.remove('is-flying'));
  return night => {
    starryNight = night;
    syncSkyEffects();
  };
}
