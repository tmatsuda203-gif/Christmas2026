import shutil
import tempfile
import unittest
from pathlib import Path

import site_config


class SiteConfigTest(unittest.TestCase):
    def test_config_reads_and_pages_match(self):
        config = site_config.load()
        self.assertEqual(len(config['people']), 2)
        self.assertEqual(site_config.stale_pages(), [])

    def test_marked_words_follow_the_day(self):
        words = site_config.values({'year': 2027, 'month': 1, 'day': 5, 'people': []})
        self.assertEqual(words['day'], '1/5')
        self.assertEqual(words['weekday'], '火曜日')
        page = ('<title data-site-text="{day}をつくる">12/23をつくる</title>\r\n'
                '<main aria-label="12月23日の予定" data-site-label="{dayJa}の予定">\r\n'
                '<time datetime="2026-12-23" data-site-datetime data-site-text="{dayDots}">12.23</time>')
        self.assertEqual(site_config.apply(page, words),
                         '<title data-site-text="{day}をつくる">1/5をつくる</title>\r\n'
                         '<main aria-label="1月5日の予定" data-site-label="{dayJa}の予定">\r\n'
                         '<time datetime="2027-01-05" data-site-datetime data-site-text="{dayDots}">1.5</time>')
        with self.assertRaises(ValueError):
            site_config.render('{nope}', words)

    def test_a_changed_config_marks_the_pages_stale(self):
        with tempfile.TemporaryDirectory() as folder:
            public = Path(folder)
            for relative in [site_config.CONFIG, *site_config.PAGES]:
                (public / relative).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(site_config.PUBLIC / relative, public / relative)
            config = public / site_config.CONFIG
            config.write_text(config.read_text(encoding='utf-8').replace('"day": 23', '"day": 24'), encoding='utf-8')
            self.assertEqual(sorted(site_config.stale_pages(public)), sorted(site_config.PAGES))


if __name__ == '__main__':
    unittest.main()
