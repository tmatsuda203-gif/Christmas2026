initializeUpdates();
initializeKeyboardFocus();
loadAreaPanels().then(() => {
  initializePublicationNotes();
  initializeRatings();
  initializeWalkMaps();
  const updateSky = initializeSky();
  const updateGalleries = initializeGalleries(updateSky);
  let updatePageTools = () => {};
  const selectArea = initializeAreaTabs(() => {
    updateSky();
    updateGalleries();
    updatePageTools();
  });
  updatePageTools = initializePageTools(selectArea);
});
