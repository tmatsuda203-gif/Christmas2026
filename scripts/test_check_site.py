import contextlib
import importlib.util
import io
import json
from pathlib import Path
import re
import shutil
import tempfile
import unittest


SCRIPT_DIR = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('check_site', SCRIPT_DIR / 'check_site.py')
validator = importlib.util.module_from_spec(spec)
spec.loader.exec_module(validator)


class SiteValidationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory(prefix='christmas-check-tests-')
        cls.temp_path = Path(cls.temp.name).resolve()
        assert cls.temp_path.parent == Path(tempfile.gettempdir()).resolve()
        cls.public = cls.temp_path / 'public'
        shutil.copytree(SCRIPT_DIR.parent / 'public', cls.public)

    @classmethod
    def tearDownClass(cls):
        assert cls.temp_path.parent == Path(tempfile.gettempdir()).resolve()
        assert cls.temp_path.name.startswith('christmas-check-tests-')
        cls.temp.cleanup()

    def run_check(self):
        output = io.StringIO()
        with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
            status = validator.check(self.public)
        return status, output.getvalue()

    def rejects(self, file, mutate, expected):
        target = self.public / file
        original = target.read_bytes()
        text = original.decode('utf-8')
        changed = mutate(text)
        self.assertNotEqual(text, changed, 'Mutation did not change the fixture')
        try:
            target.write_text(changed, encoding='utf-8')
            status, output = self.run_check()
            self.assertEqual(status, 1, output)
            self.assertIn(expected, output)
        finally:
            target.write_bytes(original)

    def test_overview_requires_source_time(self):
        self.rejects('content/futakotamagawa.html',
                     lambda s: s.replace('datetime="2026-12-23T15:00:00+09:00"', '', 1),
                     'Plan overview requires a time with datetime beside its heading')

    def test_transfer_heading_fits_schedule_name(self):
        self.rejects('content/jingugaien.html',
                     lambda s: s.replace('>表参道へ</h2>', '>表参道のキャットストリートへ歩く</h2>', 1),
                     'Transfer headings become schedule names')

    def test_planned_area_is_schedule_area(self):
        self.rejects('js/shared/checklist-rules.js',
                     lambda s: s.replace("'jingugaien', ", '', 1),
                     'Add the area ID to CHECKLIST_AREAS')

    def test_comparison_requires_course_status(self):
        self.rejects('content/futakotamagawa.html',
                     lambda s: s.replace('class="xmas-status"', 'class="missing-course-status"', 1),
                     'Dinner comparison requires the existing course/booking status')

    def test_current_site_passes(self):
        status, output = self.run_check()
        self.assertEqual(status, 0, output)

    def test_missing_store_photo_dialog(self):
        self.rejects('index.html', lambda s: s.replace('class="store-photo-viewer"', 'class="missing-viewer"'),
                     'Use one labelled native dialog')

    def test_missing_store_photo_close(self):
        self.rejects('index.html', lambda s: s.replace('data-photo-close', 'data-missing-close'),
                     'Store photo viewer requires one data-photo-close control')

    def test_missing_store_photo_collection(self):
        self.rejects('content/store-photos.json', lambda s: json.dumps({}),
                     'Store photo manifest must cover every store card ID')

    def test_insufficient_store_photo_category(self):
        def remove_interiors(text):
            data = json.loads(text)
            store = next(iter(data.values()))
            store['photos'] = [p for p in store['photos'] if p['category'] != 'interior']
            return json.dumps(data)
        self.rejects('content/store-photos.json', remove_interiors,
                     'requires at least 5 food and 5 interior photos')

    def test_missing_collection_photo(self):
        self.rejects('content/store-photos.json', lambda s: s.replace('/food-01.webp', '/not-found.webp', 1),
                     'Missing local file')

    def test_missing_module_dependency(self):
        self.rejects('js/checklist/checklist-controller.js', lambda s: s.replace('./checklist-model.js', './missing-module.js'), 'Missing local module')

    def test_module_outside_public(self):
        self.rejects('js/checklist/checklist-controller.js', lambda s: s.replace('./checklist-model.js', '../../../worker.js'), 'Module import escapes public/')

    def test_missing_module_export(self):
        self.rejects('js/checklist/checklist-controller.js', lambda s: s.replace('{ projectChecklist }', '{ missingProjection }'), 'Missing module export')

    def test_stylesheet_image_resolves_from_css_directory(self):
        self.rejects('css/updates.css', lambda s: s.replace('../media/characters/snowman.svg', 'media/characters/snowman.svg'),
                     'Missing local file: media/characters/snowman.svg')

    def test_stylesheet_image_outside_public(self):
        self.rejects('css/updates.css', lambda s: s.replace('../media/characters/snowman.svg', '../../README.md'),
                     'Local path escapes public/')

    def test_duplicate_id(self):
        self.rejects('index.html', lambda s: s.replace('id="tab-roppongi"', 'id="updates-title"'), 'Duplicate ID')

    def test_missing_image(self):
        self.rejects('content/roppongi.html', lambda s: s.replace('media/galleria.webp', 'media/not-found.webp'), 'Missing local file')

    def test_reference_to_missing_heading(self):
        self.rejects('content/roppongi.html', lambda s: s.replace('aria-labelledby="roppongi-cafe-title"', 'aria-labelledby="missing-heading"'), 'aria-labelledby refers to missing ID')

    def test_missing_cafe_source(self):
        self.rejects('content/roppongi.html', lambda s: s.replace('class="cafe-photo-source"', 'class="source-typo"', 1), 'Cafe missing cafe-photo-source')

    def test_missing_cafe_body(self):
        self.rejects('content/roppongi.html', lambda s: s.replace('class="cafe-card-body"', 'class="body-typo"', 1), 'Cafe requires header, gallery and body')

    def test_mismatched_gallery_count(self):
        self.rejects('content/roppongi.html', lambda s: re.sub(r'<figure class="skate-slide">.*?</figure>', '', s, count=1), 'Slide and thumbnail counts must match')

    def test_mismatched_rating_explanation(self):
        self.rejects('content/roppongi.html', lambda s: s.replace('data-rating-note="rental"', 'data-rating-note="unknown"'), 'matching explanation')

    def test_invalid_rating_score(self):
        self.rejects('content/roppongi.html', lambda s: s.replace('data-score="4"', 'data-score="6"', 1), 'data-score must be an integer')

    def test_missing_stage(self):
        self.rejects('content/roppongi.html', lambda s: s.replace(' data-stage="lights"', ''), 'exactly one skate, cafe and lights')

    def test_full_document_as_fragment(self):
        self.rejects('content/marunouchi.html', lambda s: '<html><head></head><body>' + s + '</body></html>', 'must be a fragment')

    def test_path_outside_public(self):
        self.rejects('content/roppongi.html', lambda s: s.replace('media/galleria.webp', '../README.md'), 'Local path escapes public/')

    def test_area_scene_order(self):
        self.rejects('content/jingugaien.html', lambda s: s.replace('scene scene-day', 'scene scene-night', 1),
                     'requires day, sunset and night scenes')

    def test_area_scene_wrapper(self):
        self.rejects('content/jingugaien.html', lambda s: s.replace('class="scene-inner"', 'class="wrapper-typo"', 1),
                     'exactly one scene-inner wrapper')

    def test_skate_shared_order(self):
        self.rejects('content/jingugaien.html', lambda s: s.replace('class="gallery-stage"', 'class="stage-typo"', 1),
                     'Skate requires rating, layout, stage, thumbnails and actions')

    def test_cafe_header_order(self):
        self.rejects('content/jingugaien.html', lambda s: re.sub(
            r'(<header class="stop-header" data-stage="cafe">\s*)(<time[^>]*>.*?</time>)(\s*)(<h2[^>]*>.*?</h2>)',
            r'\1\4\3\2', s, count=1), 'Cafe heading requires time then h2')

    def test_cafe_body_order(self):
        self.rejects('content/jingugaien.html', lambda s: re.sub(
            r'(<p class="cafe-recommendation">.*?</p>)(\s*)(<dl class="cafe-facts">.*?</dl>)',
            r'\3\2\1', s, count=1, flags=re.S), 'Cafe body requires recommendation, facts and actions')

    def test_restaurant_photo_wrapper(self):
        self.rejects('content/jingugaien.html', lambda s: s.replace('class="restaurant-photo"', 'class="photo-typo"', 1),
                     'Restaurant requires photo link then restaurant-copy')

    def test_restaurant_heading_level(self):
        self.rejects('content/jingugaien.html', lambda s: re.sub(r'<h4>(.*?)</h4>', r'<h3>\1</h3>', s, count=1),
                     'Restaurant copy requires meta, h4, recommendation, course and actions')

    def test_light_photo_minimum(self):
        self.rejects('content/jingugaien.html', lambda s: re.sub(
            r'<figure class="gallery-slide">.*?</figure>', '', s, count=2, flags=re.S),
            'Light event requires 5 or 6 photos')

    def test_light_photo_duplicates(self):
        self.rejects('content/jingugaien.html', lambda s: s.replace('illum-omotesando-02.webp', 'illum-omotesando-01.webp'),
                     'Light event photos must be distinct')

    def test_light_photo_source(self):
        self.rejects('content/jingugaien.html', lambda s: s.replace('class="gallery-source"', 'class="source-typo"', 1),
                     'Light event requires a linked photo source')

    def test_light_photo_caption(self):
        self.rejects('content/jingugaien.html', lambda s: re.sub(r'<figcaption><span>.*?</figcaption>', '', s, count=1),
                     'Light photo requires image then caption')

    def test_light_layout_reference(self):
        self.rejects('content/jingugaien.html', lambda s: s.replace(
            '<summary aria-controls="jingugaien-omotesando-lights-photos">',
            '<summary aria-controls="jingugaien-skate-photos">'),
            'Gallery layout must control its own photo track')

    def test_missing_walk_map(self):
        self.rejects('content/jingugaien.html', lambda s: s.replace('class="walk-map"', 'class="map-typo"', 1),
                     'one independent walk-map')

    def test_walk_map_before_skate(self):
        self.rejects('content/jingugaien.html', lambda s: re.sub(
            r'(    <section class="walk-map".*?^    </section>\r?\n)(.*?^    </article>\r?\n)',
            r'\2\1', s, count=1, flags=re.S | re.M), 'between meeting and skate')

    def test_walk_map_initially_closed(self):
        self.rejects('content/jingugaien.html', lambda s: s.replace(
            '<details class="walk-map-disclosure">', '<details class="walk-map-disclosure" open>', 1),
            'Walking map must be collapsed by default')

    def test_store_action_order(self):
        self.rejects('content/jingugaien.html', lambda s: s.replace('data-store-action="menu"', 'data-store-action="info"', 1),
                     'Store actions require info, menu, booking and photos')

    def test_footer_is_sources_only(self):
        self.rejects('content/jingugaien.html', lambda s: s.replace('<footer data-publication>', '<footer data-publication><p>custom notice</p>', 1),
                     'Footer contains only the area source list')

    def test_map_shop_unknown_place(self):
        self.rejects('content/roppongi.html', lambda s: s.replace('data-map-place="midtown"', 'data-map-place="nowhere"', 1),
                     'data-map-place is not defined in walk-maps.js')

    def test_map_shop_without_position(self):
        self.rejects('content/roppongi.html', lambda s: s.replace('data-map-lat="35.66280"', 'data-map-lat=""', 1),
                     'Map shop requires data-map-place or data-map-lat/lng')

    def test_update_entry_without_date(self):
        self.rejects('index.html', lambda s: re.sub(r'<li><time datetime="[^"]*">[^<]*</time>', '<li>', s, count=1),
                     'Update entry must start with')

    def test_update_entries_out_of_order(self):
        self.rejects('index.html', lambda s: s.replace('<time datetime="2026-11-29">', '<time datetime="2026-11-30">', 1)
                     .replace('<time datetime="2026-11-30">', '<time datetime="2026-11-29">', 1),
                     'newest first')

    def test_invalid_drink_score(self):
        self.rejects('content/roppongi.html', lambda s: s.replace('data-drink-score="5"', 'data-drink-score="6"', 1),
                     'data-drink-score must be an integer')

    def test_drink_glasses_left_empty(self):
        self.rejects('content/roppongi.html', lambda s: s.replace('<span class="drink-meter-glasses"></span>',
                                                                   '<span class="drink-meter-glasses">🍷🍷</span>', 1),
                     'leave the span empty')

    def test_missing_drink_meter(self):
        self.rejects('content/jingugaien.html', lambda s: re.sub(r'\s*<div class="drink-meter"[^\n]*</div>', '', s, count=1),
                     'Restaurant requires exactly one drink meter')

    def test_drink_meter_position(self):
        self.rejects('content/roppongi.html', lambda s: re.sub(
            r'(<p class="recommendation">[^\n]*</p>)(\s*)(<div class="drink-meter".*?</div>)',
            r'\3\2\1', s, count=1), 'Drink meter belongs between')

    def test_invalid_update_date(self):
        self.rejects('index.html', lambda s: re.sub(r'data-site-updated datetime="\d{4}-\d{2}-\d{2}"', 'data-site-updated datetime="2026-02-30"', s),
                     'valid data-site-updated date')

    def test_text_phase_requires_explicit_marker(self):
        with self.text_phase_fixture():
            self.rejects('index.html', lambda s: s.replace(' data-content-phase="text"', '', 1),
                         'Gallery requires track, thumbnails and layout control')

    def test_unknown_content_phase(self):
        self.rejects('index.html', lambda s: s.replace('data-content="content/tatsumi-odaiba.html"',
                     'data-content="content/tatsumi-odaiba.html" data-content-phase="unknown"', 1),
                     'Unknown data-content-phase')

    def test_text_phase_still_checks_scene_order(self):
        with self.text_phase_fixture():
            self.rejects('content/tatsumi-odaiba.html', lambda s: s.replace('scene scene-day', 'scene scene-night', 1),
                         'requires day, sunset and night scenes')

    def test_text_phase_still_checks_cafe_body(self):
        with self.text_phase_fixture():
            self.rejects('content/tatsumi-odaiba.html', lambda s: s.replace('class="cafe-card-body"', 'class="body-typo"', 1),
                         'Cafe requires header, gallery and body')

    def test_text_phase_still_checks_drink_meter(self):
        with self.text_phase_fixture():
            self.rejects('content/tatsumi-odaiba.html', lambda s: re.sub(r'\s*<div class="drink-meter"[^\n]*</div>', '', s, count=1),
                         'Restaurant requires exactly one drink meter')

    def test_text_phase_still_checks_event(self):
        with self.text_phase_fixture():
            self.rejects('content/tatsumi-odaiba.html', lambda s: s.replace('class="light-gallery-header"', 'class="header-typo"', 1),
                         'Text light event requires header, note and actions')

    def test_text_phase_rejects_partial_gallery(self):
        with self.text_phase_fixture():
            self.rejects('content/tatsumi-odaiba.html', lambda s: s.replace(
                '<header class="light-gallery-header">', '<details class="gallery-layout"></details><header class="light-gallery-header">', 1),
                'Gallery requires track, thumbnails and layout control')

    def test_text_phase_photo_requires_store_collection(self):
        with self.text_phase_fixture():
            self.rejects('content/store-photos.json', lambda s: json.dumps(
                {key: value for key, value in json.loads(s).items() if key != 'tatsumi-odaiba-cafe-1'}),
                'Store photo manifest must cover every store card ID exactly once')

    @contextlib.contextmanager
    def text_phase_fixture(self):
        index = self.public / 'index.html'
        area = self.public / 'content/tatsumi-odaiba.html'
        original_index, original_area = index.read_bytes(), area.read_bytes()
        try:
            index.write_text(original_index.decode('utf-8').replace(
                'data-content="content/tatsumi-odaiba.html"',
                'data-content="content/tatsumi-odaiba.html" data-content-phase="text"', 1), encoding='utf-8')
            # Exercise a text-first event independently of the published photo collection.
            text_event, removed = re.subn(r'        <details class="gallery-layout">.*?</p>\r?\n', '',
                                         original_area.decode('utf-8'), count=1, flags=re.S)
            self.assertEqual(removed, 1, 'Text fixture must remove the complete photo gallery')
            area.write_text(text_event, encoding='utf-8')
            status, output = self.run_check()
            self.assertEqual(status, 0, output)
            yield
        finally:
            index.write_bytes(original_index)
            area.write_bytes(original_area)

    def test_unrated_score_must_be_explicit(self):
        self.rejects('content/tatsumi-odaiba.html', lambda s: s.replace('data-score="unrated"', 'data-score=""', 1),
                     'data-score must be an integer from 1 to 5 or unrated')


if __name__ == '__main__':
    unittest.main()
