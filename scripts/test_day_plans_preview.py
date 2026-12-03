import json
import unittest
from functools import partial
from http.server import ThreadingHTTPServer
import threading
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import day_plans_preview
from day_plans_preview import clean_entry, write_plan
from preview import PreviewHandler, PUBLIC_DIR

CAFE = {'id': 'futakotamagawa-cafe-1', 'name': 'HARBS 二子玉川店', 'area': 'futakotamagawa', 'photo': 'media/futako-harbs.webp'}
DINNER = {'id': 'tabelog-13274556', 'name': 'Arcon', 'area': 'futakotamagawa',
          'photo': 'https://tblg.k-img.com/x.jpg', 'url': 'https://tabelog.com/tokyo/A1317/A131708/13274556/'}


class Quiet(PreviewHandler):
    def log_message(self, *_args):
        pass


class DayPlansTests(unittest.TestCase):
    def setUp(self):
        day_plans_preview.clear()

    def test_entry_keeps_snapshots_and_drops_unknown_fields(self):
        entry = clean_entry({'name': 'トナカイ', 'plan': {'area': 'futakotamagawa', 'cafe': {**CAFE, 'extra': 1}, 'dinner': DINNER}})
        self.assertEqual(entry['plan']['cafe'], {**CAFE, 'scene': 'cafe'})
        self.assertEqual(entry['plan']['dinner']['url'], DINNER['url'])
        self.assertIsNone(clean_entry({'name': 'x', 'plan': None})['plan'], 'Unconfirming keeps the name')

    def test_entry_rejects_bad_values(self):
        bad = [
            {'plan': {'area': 'x', 'cafe': CAFE}},
            {'plan': {'area': '../x', 'cafe': CAFE, 'dinner': DINNER}},
            {'plan': {'area': 'x', 'cafe': CAFE, 'dinner': {**DINNER, 'url': 'https://evil.example/'}}},
            {'plan': {'area': 'x', 'cafe': {**CAFE, 'id': 'a b'}, 'dinner': DINNER}},
        ]
        for body in bad:
            with self.subTest(body=body):
                self.assertIsNone(clean_entry(body))
        entry = clean_entry({'plan': {'area': 'x', 'cafe': {**CAFE, 'photo': 'javascript:alert(1)'}, 'dinner': DINNER}})
        self.assertEqual(entry['plan']['cafe']['photo'], '')
        self.assertIsNone(write_plan('santa', {'name': 'x'}))

    def test_http_round_trip(self):
        server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(PUBLIC_DIR)))
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        url = f'http://127.0.0.1:{server.server_port}/api/day-plans'
        try:
            body = json.dumps({'role': 'snowman', 'name': 'ゆき', 'plan': {'area': 'futakotamagawa', 'cafe': CAFE, 'dinner': DINNER}}).encode()
            with urlopen(Request(url, data=body, headers={'Content-Type': 'application/json'}), timeout=5) as response:
                self.assertEqual(json.load(response)['plans']['snowman']['name'], 'ゆき')
            with urlopen(url, timeout=5) as response:
                plans = json.load(response)['plans']
            self.assertIsNone(plans['reindeer'])
            self.assertEqual(plans['snowman']['plan']['dinner']['name'], 'Arcon')
            with self.assertRaises(HTTPError) as error:
                urlopen(Request(url, data=b'{"role":"santa"}'), timeout=5)
            self.assertEqual(error.exception.code, 400)
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=5)


if __name__ == '__main__':
    unittest.main()
