// A row flicked sideways to say where it stands (the bookings ticket's rows, the checklist's items):
// the target follows the finger on its track, and past `reach` px it holds (the row is "armed").
// Let go armed, onFlick(1) to the right or onFlick(-1) to the left. While it is pulled the row has
// is-swiping, is-pull-right / is-pull-left, is-armed and --pull (0 to 1), for the stamp it would get
// to show from under it. onSwiped runs when a sideways pull ends, so the click that follows can be
// ignored.
//
// A finger is followed by touch events: Safari on the iPhone can take a finger that starts sideways
// for a scroll of its own and cancel its pointer events (so a flick could only start to the right),
// but touch events go on, and a sideways one is kept from moving the page. Up or down stays the
// page's to scroll. A mouse or pen is followed by pointer events.
export function addFlick(target, row, { reach = 64, onFlick, onSwiped = () => {} }) {
  let flick = null;
  const begin = (x, y) => { flick = { x, y, pull: 0, swiping: false, armed: false }; };
  const follow = (x, y) => {
    if (!flick) return;
    const dx = x - flick.x;
    const dy = y - flick.y;
    if (!flick.swiping) {
      // Up or down first: the page scrolls, and this is not a flick.
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        flick = null;
        return;
      }
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
      flick.swiping = true;
      row.classList.add('is-swiping');
    }
    // Past the point where it holds, it gives only a little more.
    const pull = Math.abs(dx) > reach ? Math.sign(dx) * (reach + (Math.abs(dx) - reach) * .3) : dx;
    flick.pull = pull;
    target.style.transform = `translateX(${pull}px)`;
    row.style.setProperty('--pull', Math.min(1, Math.abs(pull) / reach).toFixed(3));
    row.classList.toggle('is-pull-right', pull > 0);
    row.classList.toggle('is-pull-left', pull < 0);
    const over = Math.abs(pull) >= reach;
    if (over !== flick.armed) {
      flick.armed = over;
      row.classList.toggle('is-armed', over);
      if (over) navigator.vibrate?.(8);
    }
  };
  const finish = commit => {
    const ended = flick;
    flick = null;
    if (!ended?.swiping) return;
    onSwiped();
    row.classList.remove('is-swiping', 'is-armed');
    target.style.transform = '';
    row.style.setProperty('--pull', '0');
    if (commit && ended.armed) onFlick(Math.sign(ended.pull));
  };
  target.addEventListener('touchstart', event => {
    if (event.touches.length !== 1) {
      finish(false);
      return;
    }
    begin(event.touches[0].clientX, event.touches[0].clientY);
  }, { passive: true });
  target.addEventListener('touchmove', event => {
    if (!flick) return;
    const touch = event.touches[0];
    if (flick.swiping || Math.abs(touch.clientX - flick.x) > Math.abs(touch.clientY - flick.y)) event.preventDefault();
    follow(touch.clientX, touch.clientY);
  }, { passive: false });
  target.addEventListener('touchend', () => finish(true));
  target.addEventListener('touchcancel', () => finish(false));
  target.addEventListener('pointerdown', down => {
    if (down.pointerType === 'touch' || down.button > 0) return;
    begin(down.clientX, down.clientY);
    target.setPointerCapture(down.pointerId);
    const listening = new AbortController();
    const done = commit => ended => {
      if (ended.pointerId !== down.pointerId) return;
      listening.abort();
      finish(commit);
    };
    window.addEventListener('pointermove', moved => {
      if (moved.pointerId === down.pointerId) follow(moved.clientX, moved.clientY);
    }, { signal: listening.signal });
    window.addEventListener('pointerup', done(true), { signal: listening.signal });
    window.addEventListener('pointercancel', done(false), { signal: listening.signal });
  });
}
