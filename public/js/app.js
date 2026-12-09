import { initializeUpdates } from './ui/updates.js';
import { initializeChecklist } from './checklist/checklist.js';
import { SITE_PERSON_STORAGE_KEY } from './shared/site-config.js';
import { createChecklistCache, createChecklistGateway } from './checklist/checklist-adapters.js';
import { createAreaState } from './areas/area-state.js';
import { initializeKeyboardFocus } from './ui/accessibility.js';
import { loadAreaPanels } from './areas/area-content.js';
import { initializePublicationNotes } from './ui/publication.js';
import { initializeRatings } from './ui/ratings.js';
import { initializePlanOverview } from './ui/plan-overview.js';
import { createScheduleController } from './schedule/schedule-controller.js';
import { createScheduleCache, createScheduleGateway } from './schedule/schedule-adapters.js';
import { initializeWalkMaps } from './walk-map/walk-map.js';
import { initializeSky } from './effects/sky.js';
import { initializeGalleries } from './ui/galleries.js';
import { initializeAreaTabs } from './areas/area-tabs.js';
import { initializePageTools } from './ui/page-tools.js';
import { initializeStorePhotos, createStorePhotoLoader } from './ui/store-photos.js';

// Composition root: concrete browser services are supplied at the edge of the application.
const areas = createAreaState(document.querySelector('.area-tabs [aria-selected="true"]')?.getAttribute('aria-controls'));
const activePanel = () => document.getElementById(areas.get());
const gateway = createChecklistGateway((...args) => fetch(...args));
const cache = createChecklistCache(() => window.localStorage);
// Which of the two this browser is (chosen in 「12/23をつくる」): their name comes first in the checklist.
const person = () => { try { return window.localStorage.getItem(SITE_PERSON_STORAGE_KEY); } catch { return null; } };
initializeUpdates((panel, list, refresh) => initializeChecklist(panel, list, refresh, { gateway, cache, areas, person }));
const schedule = createScheduleController({
  gateway: createScheduleGateway((...args) => fetch(...args)),
  cache: createScheduleCache(() => window.localStorage)
});
// Pick up the other person's schedule changes when the page comes back.
void schedule.pull();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void schedule.pull(); });
window.addEventListener('online', () => void schedule.pull());
initializeKeyboardFocus();
const storePhotos = initializeStorePhotos(createStorePhotoLoader((...args) => fetch(...args)), areas);
const updateSky = initializeSky(activePanel);
// Schedule edits and the editor change the page height that the sky follows.
schedule.subscribe(updateSky);
const galleries = new Map();
let updatePageTools = () => {};
// A reload starts at the top of the page; links and the timeline still jump to sections.
const reloaded = globalThis.performance?.getEntriesByType?.('navigation')?.[0]?.type === 'reload';
const selectArea = initializeAreaTabs(area => {
  areas.set(area);
  updateSky();
  galleries.get(area)?.();
  updatePageTools();
}, { reloaded });
updatePageTools = initializePageTools(selectArea, activePanel);

// One slow or failed area does not delay the tabs, tools, or another area's content.
void loadAreaPanels((panel, loaded) => {
  if (loaded) {
    initializePlanOverview(panel, schedule);
    initializePublicationNotes(panel);
    storePhotos(panel);
    initializeRatings(panel);
    initializeWalkMaps(panel);
    galleries.set(panel.id, initializeGalleries(updateSky, panel));
    panel.querySelectorAll('.walk-map-disclosure').forEach(disclosure => disclosure.addEventListener('toggle', updateSky));
    panel.querySelectorAll('.dinner-comparison').forEach(disclosure => disclosure.addEventListener('toggle', updateSky));
    panel.querySelectorAll('[data-plan-edit]').forEach(control => control.addEventListener('click', updateSky));
    selectArea?.syncHash(panel);
  }
  updateSky();
  updatePageTools();
});
