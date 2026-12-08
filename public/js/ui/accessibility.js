export function initializeKeyboardFocus() {
  const pageRoot = document.documentElement;
  // Preserve panel focus for accessibility, but only draw its frame for keyboard navigation.
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab' || event.key.startsWith('Arrow') || event.key === 'Home' || event.key === 'End') {
      pageRoot.classList.add('keyboard-navigation');
    }
  }, true);
  document.addEventListener('pointerdown', () => {
    pageRoot.classList.remove('keyboard-navigation');
  }, true);
}
