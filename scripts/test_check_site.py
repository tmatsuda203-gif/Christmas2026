import contextlib
import importlib.util
import io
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

    def test_current_site_passes(self):
        status, output = self.run_check()
        self.assertEqual(status, 0, output)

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


if __name__ == '__main__':
    unittest.main()
