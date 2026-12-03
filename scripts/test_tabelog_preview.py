import io
import unittest

import tabelog_preview
from tabelog_preview import failure_reason, fetch_store, normalize, parse
from urllib.error import HTTPError

PAGE = '''<html><head>
<meta property="og:image" content="https://tblg.k-img.com/resize/640x640c/restaurant/images/Rvw/1/1.jpg?token=a&amp;api=v2">
<script type="application/ld+json">{"@type":"Restaurant","name":"テスト食堂 &amp; バー","image":"https://tblg.k-img.com/x.jpg",
"address":{"addressLocality":"世田谷区","streetAddress":"玉川1-1-1"},"geo":{"latitude":35.61,"longitude":139.63},
"priceRange":"￥3,000～￥3,999","servesCuisine":"カフェ、スイーツ","aggregateRating":{"ratingValue":"3.52"},
"review":[{"reviewBody":"個人の口コミ"}]}</script>
<script type="application/ld+json">{"@type":"BreadcrumbList"}</script>
</head><body>
<p class="pr-comment-title">窓辺で&nbsp;いちごのパフェ</p>
<p class="pr-comment__body js-pr-comment-body">
<span class="pr-comment__first">季節の果物を<b>たっぷり</b>使います。<br></span><span class="js-pr-comment-more pr-comment__more-icon is-hidden">...</span>
</p>
</body></html>'''


class _Response(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False


class TabelogPreviewTests(unittest.TestCase):
    def setUp(self):
        tabelog_preview._cache.clear()

    def test_normalize_accepts_store_pages_only(self):
        base = 'https://tabelog.com/tokyo/A1317/A131708/13184730/'
        self.assertEqual(normalize(base), base)
        self.assertEqual(normalize('https://s.tabelog.com/tokyo/A1317/A131708/13184730/dtlrvwlst/?x=1'), base)
        self.assertEqual(normalize(' https://tabelog.com/tokyo/A1317/A131708/13184730 '), base)
        for url in ['http://tabelog.com/tokyo/A1317/A131708/13184730/', 'https://tabelog.com.evil.example/tokyo/A1317/A131708/13184730/',
                    'https://tabelog.com/tokyo/A1317/', 'https://example.com/?u=https://tabelog.com/tokyo/A1317/A131708/13184730/', '']:
            with self.subTest(url=url):
                self.assertIsNone(normalize(url))

    def test_parse_keeps_store_data_without_reviews_or_prices(self):
        store = parse(PAGE, 'https://tabelog.com/tokyo/A1317/A131708/1/')
        self.assertEqual(store['name'], 'テスト食堂 & バー')
        self.assertEqual(store['rating'], 3.52)
        self.assertEqual((store['lat'], store['lng']), (35.61, 139.63))
        self.assertEqual(store['address'], '世田谷区 玉川1-1-1')
        self.assertTrue(store['photo'].endswith('token=a&api=v2'), 'Prefer the link-preview image')
        self.assertEqual(store['comment'], '窓辺で いちごのパフェ 季節の果物を たっぷり 使います。')
        self.assertNotIn('個人の口コミ', str(store))
        self.assertNotIn('3,000', str(store))

    def test_parse_rejects_pages_without_store_data(self):
        with self.assertRaises(ValueError):
            parse('<html><title>x</title></html>', 'https://tabelog.com/')

    def test_fetch_reads_each_store_once_and_never_fetches_other_urls(self):
        calls = []

        def opener(request, timeout):
            calls.append(request.full_url)
            return _Response(PAGE.encode('utf-8'))

        url = 'https://s.tabelog.com/tokyo/A1317/A131708/13184730/dtlmenu/'
        self.assertEqual(fetch_store(url, opener)['name'], 'テスト食堂 & バー')
        fetch_store('https://tabelog.com/tokyo/A1317/A131708/13184730/', opener)
        self.assertEqual(calls, ['https://tabelog.com/tokyo/A1317/A131708/13184730/'])
        with self.assertRaises(ValueError):
            fetch_store('https://example.com/', opener)
        self.assertEqual(len(calls), 1)

    def test_failure_reason_names_a_refusal_by_tabelog(self):
        refused = HTTPError('https://tabelog.com/', 403, 'Forbidden', {}, None)
        self.assertEqual(failure_reason(refused), 'tabelog-403')
        self.assertEqual(failure_reason(ValueError('Not a Tabelog store page')), 'not-store-page')
        self.assertEqual(failure_reason(OSError('timed out')), 'network')


if __name__ == '__main__':
    unittest.main()
