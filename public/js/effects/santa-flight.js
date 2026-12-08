// Santa's sleigh crossing the night sky from the right, shaking gold dust off its back that stays
// where it fell and fades. Shared by the itinerary (sky-effects.js) and the day builder
// (day/day-meteors.js). The 7-second flight itself is CSS: .santa-sleigh.is-flying (css/sky-weather.css).
// By default it sinks a little on its way, nose down (-5deg), starting 7-16% down the sky. A page may
// give its own: route { tilt (degrees), drop (how far it goes down, a CSS length; negative goes up),
// from and spread (the start, % down the sky), gifts (now and then a present tumbles out of the
// sack and falls away, true / false) }.
export function createSantaFlight(sleigh, dust, route = {}) {
  let dustFrame = null;
  const tilt = route.tilt ?? -5;
  const from = route.from ?? 7;
  const spread = route.spread ?? 9;
  if (route.tilt != null) sleigh?.style.setProperty('--santa-tilt', `${tilt}deg`);
  if (route.drop != null) sleigh?.style.setProperty('--santa-drop', route.drop);

  // Sprinkle dust from the back of the sleigh; each grain stays put and fades.
  function startDust() {
    const flightStart = performance.now();
    let lastDrop = flightStart;
    const angle = tilt * Math.PI / 180;
    let nextGift = flightStart + 900;

    function drop(now) {
      const elapsed = now - flightStart;
      if (elapsed > 6300) {
        dustFrame = null;
        return;
      }
      dustFrame = window.requestAnimationFrame(drop);
      // Wait for the fade-in and stop before the fade-out of the 7-second flight.
      if (elapsed < 600 || now - lastDrop < 40) return;
      lastDrop = now;

      const box = sleigh.getBoundingClientRect();
      const area = dust.getBoundingClientRect();
      const width = sleigh.offsetWidth;
      const height = sleigh.offsetHeight;
      // A point of the sleigh's picture (fractions of its width and height) on the page, turned with
      // the sleigh's tilt.
      const at = (fx, fy) => {
        const localX = fx * width - width / 2;
        const localY = fy * height - height / 2;
        return [box.left + box.width / 2 + localX * Math.cos(angle) - localY * Math.sin(angle) - area.left,
          box.top + box.height / 2 + localX * Math.sin(angle) + localY * Math.cos(angle) - area.top];
      };
      // The dust comes off the tail of the sleigh.
      const [x, y] = at(.91, .8);
      if (route.gifts && now >= nextGift) {
        nextGift = now + 900 + Math.random() * 700;
        dropGift(...at(.87, .58));
      }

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
        dust.append(grain);
      }
    }

    stopDust();
    dustFrame = window.requestAnimationFrame(drop);
  }

  // A little present out of the sack (its mouth in the picture): it tumbles and falls away, fading.
  const GIFT_COLORS = ['#e2566b', '#5fae7f', '#f0c86e', '#7aa2e8'];
  function dropGift(x, y) {
    const gift = document.createElement('span');
    gift.className = 'santa-gift';
    gift.style.left = `${x}px`;
    gift.style.top = `${y}px`;
    gift.style.setProperty('--gift-color', GIFT_COLORS[Math.floor(Math.random() * GIFT_COLORS.length)]);
    gift.style.setProperty('--gift-dx', `${8 + Math.random() * 22}px`);
    gift.style.setProperty('--gift-fall', `${70 + Math.random() * 60}px`);
    gift.style.setProperty('--gift-spin', `${(Math.random() < .5 ? -1 : 1) * (200 + Math.random() * 260)}deg`);
    gift.style.setProperty('--gift-life', `${2000 + Math.random() * 900}ms`);
    gift.addEventListener('animationend', () => gift.remove());
    dust.append(gift);
  }

  function stopDust() {
    if (dustFrame !== null) window.cancelAnimationFrame(dustFrame);
    dustFrame = null;
    dust.replaceChildren();
  }

  sleigh?.addEventListener('animationend', () => sleigh.classList.remove('is-flying'));

  return {
    // Across the sky once, a little higher or lower each time.
    fly() {
      sleigh.style.setProperty('--santa-y', `${from + Math.random() * spread}%`);
      sleigh.classList.add('is-flying');
      startDust();
    },
    // Gone at once, with its dust (the page hidden, the night over).
    stop() {
      sleigh.classList.remove('is-flying');
      if (dustFrame !== null || dust.childElementCount) stopDust();
    }
  };
}
