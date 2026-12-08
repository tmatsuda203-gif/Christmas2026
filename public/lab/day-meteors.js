// The night's shooting stars, one turn every ten seconds: mostly one star down the middle of the
// sky (as before); one turn in sixty (about every ten minutes) Santa's sleigh crosses instead (the
// itinerary's sleigh and gold dust, js/effects/santa-flight.js, but here climbing from the right up
// to the top left), and one in a hundred and twenty (about every twenty minutes) a meteor shower.
// To see one now, open the page with ?sky=santa or ?sky=shower: every turn is that one, the first
// two seconds after opening.
// Each turn only moves layers for a moment (the star 1.5 s, the sleigh 7 s, the shower about 4 s)
// and the page draws nothing in between; nothing at all while the page is hidden, while motion is
// reduced, or while something covers the night (the room on a new device).
import { createSantaFlight } from '../js/effects/santa-flight.js';

const EVERY = 10000;
const SHOWER = 1 / 120;
const SANTA = 1 / 60;
// The shower: the whole sky full of stars for a few seconds, long and short, quick and slow,
// falling at their own moments.
const SHOWER_STARS = 60;
const SHOWER_SPAN = 4200;
// Santa here: in from the right a third of the way down, rising to the top left, nose up, now and
// then a present tumbling out of the sack (and galloping and waving: media/santa-sleigh-flying.svg).
const SANTA_ROUTE = { tilt: 8, drop: '-30vh', from: 30, spread: 10, gifts: true };
const TRY = new URLSearchParams(location.search).get('sky');

export function startMeteors(layer, { reducedMotion, covered }) {
  const star = layer.querySelector('.shooting-star');
  const santa = createSantaFlight(layer.querySelector('.santa-sleigh'), layer.querySelector('.santa-dust'), SANTA_ROUTE);
  star.addEventListener('animationend', () => star.classList.remove('is-shooting'));

  const shootOne = () => {
    star.classList.remove('is-shooting');
    void star.offsetWidth; // start again even if the last one never ended
    star.classList.add('is-shooting');
  };

  // Stars of their own all over the sky (from past the left edge to past the right, from the top
  // to over half way down), each its own length, speed and moment, gone once they have fallen.
  const shower = () => {
    for (let i = 0; i < SHOWER_STARS; i += 1) {
      const meteor = document.createElement('span');
      meteor.className = 'shooting-star is-shooting';
      const size = .45 + Math.random() * .75;
      meteor.style.setProperty('--meteor-x', `${2 + Math.random() * 108}%`);
      meteor.style.setProperty('--meteor-y', `${-4 + Math.random() * 60}%`);
      meteor.style.setProperty('--meteor-travel', `${(9 + Math.random() * 14).toFixed(1)}rem`);
      meteor.style.width = `${(3 + size * 6).toFixed(1)}rem`;
      meteor.style.animationDuration = `${(1 + Math.random() * .9).toFixed(2)}s`;
      meteor.style.animationDelay = `${Math.round(Math.random() * SHOWER_SPAN)}ms`;
      meteor.addEventListener('animationend', () => meteor.remove());
      layer.append(meteor);
    }
  };

  const turn = () => {
    setTimeout(turn, EVERY);
    if (document.hidden || reducedMotion.matches || covered()) return;
    const roll = TRY === 'shower' ? 0 : TRY === 'santa' ? SHOWER : Math.random();
    if (roll < SHOWER) shower();
    else if (roll < SHOWER + SANTA) santa.fly();
    else shootOne();
  };
  setTimeout(turn, TRY === 'santa' || TRY === 'shower' ? 2000 : EVERY);

  // A sleigh half way across when the page is hidden does not wait there for its return.
  document.addEventListener('visibilitychange', () => { if (document.hidden) santa.stop(); });
}
