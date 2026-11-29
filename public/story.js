const sky = document.querySelector('.sky');
const cafe = document.querySelector('.break');
const lights = document.querySelector('#lights');
const skateGallery = document.querySelector('.skate-gallery');
const skateLayout = document.querySelector('.skate-layout');
const skateTrack = document.querySelector('.skate-track');
const skateThumbnails = document.querySelector('.gallery-thumbnails');
const skateButtons = [...skateThumbnails.querySelectorAll('button')];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let skyFrame = null;

function fadeBetween(value, start, end) {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

function updateSky() {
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
  document.body.classList.toggle('night', night >= .49);
  document.body.classList.add('sky-motion');
  skyFrame = null;
}

function requestSkyUpdate() {
  if (skyFrame === null) skyFrame = window.requestAnimationFrame(updateSky);
}

if (document.body.hasAttribute('data-sky-motion')) {
  window.addEventListener('scroll', requestSkyUpdate, { passive: true });
  window.addEventListener('resize', requestSkyUpdate);
  window.addEventListener('pageshow', requestSkyUpdate);
  reducedMotion.addEventListener('change', requestSkyUpdate);
  updateSky();
}

function updateSkateThumbnails() {
  const active = Math.min(skateButtons.length - 1, Math.round(skateTrack.scrollLeft / skateTrack.clientWidth));
  skateButtons.forEach((button, index) => {
    if (index === active) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  });
}

skateButtons.forEach((button, index) => {
  button.addEventListener('click', () => {
    skateTrack.scrollTo({ left: index * skateTrack.clientWidth, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  });
});
skateThumbnails.hidden = false;
skateLayout.addEventListener('toggle', () => {
  if (!skateLayout.open && skateGallery.getBoundingClientRect().top < 0) {
    skateGallery.scrollIntoView({ block: 'start' });
  }
  updateSkateThumbnails();
  if (document.body.hasAttribute('data-sky-motion')) requestSkyUpdate();
});
skateTrack.addEventListener('scroll', updateSkateThumbnails, { passive: true });
window.addEventListener('resize', updateSkateThumbnails);
updateSkateThumbnails();
