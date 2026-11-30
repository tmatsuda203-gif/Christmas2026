initializeUpdates();
initializeKeyboardFocus();
loadAreaPanels().then(() => {
  initializeRatings();
  const updateSky = initializeSky();
  const updateGalleries = initializeGalleries(updateSky);
  initializeAreaTabs(() => {
    updateSky();
    updateGalleries();
  });
});
