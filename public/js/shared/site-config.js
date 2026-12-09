// The site's own facts, in one place: the day and the two people. The pages, the server and the
// checks all read them from here.
//
// - Keep SITE_CONFIG strict JSON (double quotes, no trailing commas): scripts/site_config.py reads it.
// - After changing it, run `py -3 scripts/apply_site_config.py` to write the day into the HTML's
//   fixed words (elements marked data-site-text, data-site-label, data-site-datetime);
//   `py -3 scripts/check_site.py` fails until they match.
// - people[].key is what saved plans and checklist marks are stored under: do not change it.
//   name is shown on the pages; call is how the greetings call them.
export const SITE_CONFIG = {
  "year": 2026,
  "month": 12,
  "day": 23,
  "people": [
    { "key": "reindeer", "name": "たくや", "call": "たくやくん" },
    { "key": "snowman", "name": "あかり", "call": "あかりちゃん" }
  ]
};

const { year, month, day } = SITE_CONFIG;
const pad = value => String(value).padStart(2, '0');

export const SITE_PEOPLE = SITE_CONFIG.people;
// Which of the two this browser is, as chosen in 「12/23をつくる」 (localStorage; the list page reads
// it too, to put that person first).
export const SITE_PERSON_STORAGE_KEY = 'christmas2026-day-builder-person';
// The two people with the one looking first (key unknown: as listed above).
export const sitePeopleFirst = key => [...SITE_PEOPLE].sort((left, right) => Number(right.key === key) - Number(left.key === key));
export const SITE_YEAR = year;
// 2026-12-23, 12/23, 12月23日, 12.23, 水曜日.
export const SITE_DAY_ISO = `${year}-${pad(month)}-${pad(day)}`;
export const SITE_DAY_LABEL = `${month}/${day}`;
export const SITE_DAY_LABEL_JA = `${month}月${day}日`;
export const SITE_DAY_DOTS = `${month}.${day}`;
export const SITE_WEEKDAY = `${'日月火水木金土'[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]}曜日`;
// The day at midnight, on the device's clock (the pages count the days to it).
export const siteDay = () => new Date(year, month - 1, day);
// 6:00 on the morning after, Japan time (UTC+9): from then the site closes (server/auth/access.js).
export const SITE_MORNING_AT = Date.UTC(year, month - 1, day + 1, 6 - 9);
