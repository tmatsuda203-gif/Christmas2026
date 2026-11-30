initializeUpdates();
initializeKeyboardFocus();
const effectsPreference = initializeEffectsPreference();
loadAreaPanels().then(() => {
  initializePublicationNotes();
  initializeRatings();
  const updateSky = initializeSky(effectsPreference);
  const updateGalleries = initializeGalleries(updateSky);
  let updatePageTools = () => {};
  const selectArea = initializeAreaTabs(() => {
    updateSky();
    updateGalleries();
    updatePageTools();
  });
  updatePageTools = initializePageTools(selectArea, effectsPreference);
});
