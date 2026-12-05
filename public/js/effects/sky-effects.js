import { createSantaFlight } from './santa-flight.js';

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
  const santa = createSantaFlight(santaSleigh, santaDust);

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
      santa.stop();
    } else if (santaSelected && !santaPlayed && santaTimer === null) {
      // Between the first two meteors (10 and 20 seconds), Santa crosses at 15 seconds.
      santaTimer = window.setTimeout(() => {
        santaTimer = null;
        if (document.hidden || reducedMotion.matches || !starryNight || snowSelected !== true) return;
        santaPlayed = true;
        santa.fly();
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
  return night => {
    starryNight = night;
    syncSkyEffects();
  };
}
