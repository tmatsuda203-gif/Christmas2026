// Selection is application state; consumers do not observe each other's DOM attributes.
export function createAreaState(initial) {
  let selected = initial;
  const listeners = new Set();
  return {
    get: () => selected,
    set(value) {
      if (selected === value) return;
      selected = value;
      listeners.forEach(listener => listener(value));
    },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }
  };
}
