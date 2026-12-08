// The guide star (day-builder.html: .lodestar): one star in the night from the first paint, before
// any script runs, that waits while the page is read and then goes ahead to where the page opens:
// into the room's window, where it becomes the advent star, or down onto the top of the tree, which
// lights up as it lands. Leaving the room, the advent star becomes it again. Only its boxes move
// (transform and opacity), so nothing is drawn again; while it waits it only breathes (CSS:
// lodestar-breathe).

// After this long waiting for the page to be read, a word under the star says so.
const SLOW_MS = 3000;
const SLOW_TEXT = 'ちょっと時間がかかってるみたい…';
// The way to a place: a wide arc, out to one side first and round onto it.
const FLIGHT_MS = 650;

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
// The end of its moves, or their time (and a little): the timer goes on even when animation frames
// are held back (a background tab), so what waits on the star is never left waiting.
const ended = (moves, ms) => Promise.race([Promise.all(moves.map(move => move.finished)).catch(() => {}), pause(ms + 100)]);

export function createLodestar(star, note, reduceMotion) {
  const fall = star.firstElementChild;
  // When it came to rest (performance.now): the first paint, then each rest after.
  let shownAt = 0;
  let reading = false;
  let timer = 0;
  let moves = [];

  const resting = () => star.classList.contains('is-resting');
  function say(text) {
    note.textContent = text;
    note.classList.toggle('is-shown', Boolean(text));
  }
  // The slow word shows only while the star is waiting for the page, with nothing over it (not
  // while it is in the room's window, nor while a question it is not waiting for is asked).
  function watch() {
    clearTimeout(timer);
    if (reading && resting()) timer = setTimeout(() => say(SLOW_TEXT), SLOW_MS);
    else if (note.textContent === SLOW_TEXT) say('');
  }
  function stop() {
    moves.forEach(move => move.cancel());
    moves = [];
  }
  function hide() {
    stop();
    star.classList.remove('is-resting', 'is-dawning');
    star.classList.add('is-gone');
    watch();
  }

  return {
    get shown() { return !star.classList.contains('is-gone'); },
    // The page is being read (on), or has been (off).
    reading(on) {
      reading = on;
      watch();
    },
    // A word under the star in place of the page (it could not be read).
    say(text) {
      reading = false;
      watch();
      say(text);
    },
    // At rest: at a point of the screen with a size ({ x, y, size }, its middle and width), or by
    // default at its own place in the sky.
    rest(at = null) {
      stop();
      for (const [name, value] of [['--lx', at?.x], ['--ly', at?.y], ['--ls', at?.size]]) {
        if (value == null) star.style.removeProperty(name);
        else star.style.setProperty(name, `${value}px`);
      }
      star.classList.remove('is-gone', 'is-dawning');
      star.classList.add('is-resting');
      shownAt = performance.now();
      watch();
    },
    // Once it has been seen for at least ms: it does not hurry away the moment it shows.
    async held(ms) {
      const left = shownAt + ms - performance.now();
      if (left > 0) await pause(left);
    },
    // Goes to the middle of a box on the screen, growing or shrinking to size (its width), in a wide
    // arc. Resolves on arrival; with less motion asked for, at once without moving.
    async goTo(box, size) {
      if (!this.shown) return;
      star.classList.remove('is-resting');
      watch();
      if (reduceMotion.matches) return;
      const at = star.getBoundingClientRect();
      const dx = box.left + box.width / 2 - (at.left + at.width / 2);
      const dy = box.top + box.height / 2 - (at.top + at.height / 2);
      // Out the other way first, so even a place straight below is reached round a curve. Across
      // eases out to the turn and in again from it; down runs on under it: the two make the arc.
      const swing = (dx > 0 ? -1 : 1) * Math.min(64, innerWidth * .14);
      const across = star.animate([
        { translate: '0 0', easing: 'cubic-bezier(.2, .6, .4, 1)' },
        { translate: `${swing}px 0`, offset: .38, easing: 'cubic-bezier(.45, 0, .3, 1)' },
        { translate: `${dx}px 0` }
      ], { duration: FLIGHT_MS, fill: 'forwards' });
      const down = fall.animate([
        { translate: '0 0', scale: 1 },
        { translate: `0 ${dy}px`, scale: size / at.width }
      ], { duration: FLIGHT_MS, easing: 'cubic-bezier(.45, 0, .35, 1)', fill: 'forwards' });
      moves.push(across, down);
      await ended([across, down], FLIGHT_MS);
    },
    // Fades where it is, into what it has become (the tree's star, the window's), and is gone.
    async fade(ms = 320) {
      if (!this.shown) return;
      const out = star.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
      moves.push(out);
      await ended([out], ms);
      // Unless it was called to rest somewhere meanwhile.
      if (moves.includes(out)) hide();
    },
    hide
  };
}
