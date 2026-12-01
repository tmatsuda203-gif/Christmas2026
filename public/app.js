import { initializeUpdates } from './updates.js';
import { initializeChecklist } from './checklist.js';
import { createChecklistCache, createChecklistGateway } from './checklist-adapters.js';
import { createAreaState } from './area-state.js';
import { initializeKeyboardFocus } from './accessibility.js';
import { loadAreaPanels } from './area-content.js';
import { initializePublicationNotes } from './publication.js';
import { initializeRatings } from './ratings.js';
import { initializeWalkMaps } from './walk-map.js';
import { initializeSky } from './sky.js';
import { initializeGalleries } from './galleries.js';
import { initializeAreaTabs } from './area-tabs.js';
import { initializePageTools } from './page-tools.js';

// Composition root: concrete browser services are supplied at the edge of the application.
const areas = createAreaState(document.querySelector('.area-tabs [aria-selected="true"]')?.getAttribute('aria-controls'));
const activePanel = () => document.getElementById(areas.get());
const gateway = createChecklistGateway((...args) => fetch(...args));
const cache = createChecklistCache(() => window.localStorage);
initializeUpdates((panel, list, refresh) => initializeChecklist(panel, list, refresh, { gateway, cache, areas }));
initializeKeyboardFocus();
const updateSky = initializeSky(activePanel);
const galleries = new Map();
let updatePageTools = () => {};
const selectArea = initializeAreaTabs(area => {
  areas.set(area);
  updateSky();
  galleries.get(area)?.();
  updatePageTools();
});
updatePageTools = initializePageTools(selectArea, activePanel);

// One slow or failed area does not delay the tabs, tools, or another area's content.
void loadAreaPanels((panel, loaded) => {
  if (loaded) {
    initializePublicationNotes(panel);
    initializeRatings(panel);
    initializeWalkMaps(panel);
    galleries.set(panel.id, initializeGalleries(updateSky, panel));
    panel.querySelectorAll('.walk-map-disclosure').forEach(disclosure => disclosure.addEventListener('toggle', updateSky));
    selectArea?.syncHash(panel);
  }
  updateSky();
  updatePageTools();
});
