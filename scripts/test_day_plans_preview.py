import json
import unittest
from functools import partial
from http.server import ThreadingHTTPServer
import threading
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import day_plans_preview
from day_plans_preview import clean_entry, write_plan, write_store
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
        entry = clean_entry({'avatar': 'elf', 'name': 'トナカイ', 'plan': {'area': 'futakotamagawa', 'cafe': {**CAFE, 'extra': 1}, 'dinner': DINNER}})
        self.assertEqual(entry['plan']['cafe'], {**CAFE, 'scene': 'cafe'})
        self.assertEqual(entry['plan']['dinner']['url'], DINNER['url'])
        self.assertNotIn('name', entry, 'Names are no longer kept')
        self.assertEqual(clean_entry({'avatar': 'elf', 'plan': None}), {'avatar': 'elf', 'plan': None}, 'Unconfirming keeps the character')

    def test_entry_rejects_bad_values(self):
        bad = [
            {'plan': None},
            {'avatar': 'santa', 'plan': None},
            {'avatar': 'elf', 'plan': {'area': 'x', 'cafe': CAFE}},
            {'avatar': 'elf', 'plan': {'area': '../x', 'cafe': CAFE, 'dinner': DINNER}},
            {'avatar': 'elf', 'plan': {'area': 'x', 'cafe': CAFE, 'dinner': {**DINNER, 'url': 'https://evil.example/'}}},
            {'avatar': 'elf', 'plan': {'area': 'x', 'cafe': {**CAFE, 'id': 'a b'}, 'dinner': DINNER}},
        ]
        for body in bad:
            with self.subTest(body=body):
                self.assertIsNone(clean_entry(body))
        entry = clean_entry({'avatar': 'elf', 'plan': {'area': 'x', 'cafe': {**CAFE, 'photo': 'javascript:alert(1)'}, 'dinner': DINNER}})
        self.assertEqual(entry['plan']['cafe']['photo'], '')
        self.assertEqual(write_plan('santa', {'avatar': 'elf'})[0], 400)

    def test_characters_are_not_shared(self):
        self.assertEqual(write_plan('snowman', {'avatar': 'elf', 'plan': None})[0], 200)
        status, plans, _ = write_plan('reindeer', {'avatar': 'elf', 'plan': None})
        self.assertEqual((status, plans['snowman']['avatar']), (409, 'elf'), "The other person's character cannot be taken")
        self.assertEqual(write_plan('snowman', {'avatar': 'tree', 'plan': None})[0], 409, 'A slot keeps its character')
        self.assertEqual(write_plan('reindeer', {'avatar': 'tree', 'plan': None})[0], 200)

    def test_marks_are_kept_through_saves_and_cleared_by_a_reset(self):
        write_plan('snowman', {'avatar': 'elf', 'plan': None})
        self.assertEqual(day_plans_preview.mark({'op': 'mark', 'role': 'snowman', 'kind': 'likes', 'id': 'roppongi', 'on': True})[0], 200)
        day_plans_preview.mark({'op': 'mark', 'role': 'snowman', 'kind': 'reserved', 'id': DINNER['id'], 'on': True})
        day_plans_preview.mark({'op': 'mark', 'role': 'snowman', 'kind': 'walkin', 'id': 'tabelog-1', 'on': True})
        _, plans, _ = write_plan('snowman', {'avatar': 'elf', 'plan': None})
        self.assertEqual((plans['snowman']['likes'], plans['snowman']['reserved'], plans['snowman']['walkin']),
                         (['roppongi'], [DINNER['id']], ['tabelog-1']))
        _, plans, _ = day_plans_preview.mark({'op': 'mark', 'role': 'snowman', 'kind': 'likes', 'id': 'roppongi', 'on': False})
        self.assertEqual(plans['snowman']['likes'], [])
        for body in ({'role': 'snowman', 'kind': 'likes', 'id': 'a b', 'on': True},
                     {'role': 'snowman', 'kind': 'notes', 'id': 'x', 'on': True},
                     {'role': 'snowman', 'kind': 'likes', 'id': 'x', 'on': 'yes'},
                     {'role': 'santa', 'kind': 'likes', 'id': 'x', 'on': True}):
            with self.subTest(body=body):
                self.assertEqual(day_plans_preview.mark({'op': 'mark', **body})[0], 400)
        self.assertEqual(day_plans_preview.mark({'op': 'mark', 'role': 'reindeer', 'kind': 'likes', 'id': 'x', 'on': True})[0], 409)
        for index in range(25):
            day_plans_preview.mark({'op': 'mark', 'role': 'snowman', 'kind': 'likes', 'id': f's{index}', 'on': True})
        self.assertEqual(len(day_plans_preview.read_plans()['snowman']['likes']), 20)
        _, plans, _ = day_plans_preview.reset_person('snowman')
        self.assertNotIn('likes', plans['snowman'])

    def test_a_character_is_chosen_again_only_from_the_one_held(self):
        write_plan('snowman', {'avatar': 'elf', 'plan': None})
        write_plan('reindeer', {'avatar': 'tree', 'plan': None})
        day_plans_preview.mark({'op': 'mark', 'role': 'snowman', 'kind': 'likes', 'id': 'roppongi', 'on': True})
        status, plans, _ = day_plans_preview.change_avatar({'op': 'change-avatar', 'role': 'snowman', 'from': 'elf', 'avatar': 'polarbear'})
        self.assertEqual((status, plans['snowman']['avatar'], plans['snowman']['likes']), (200, 'polarbear', ['roppongi']))
        self.assertEqual(day_plans_preview.change_avatar({'role': 'snowman', 'from': 'elf', 'avatar': 'gingerbread'})[0], 409, 'Only from the one held')
        self.assertEqual(day_plans_preview.change_avatar({'role': 'snowman', 'from': 'polarbear', 'avatar': 'tree'})[0], 409, "Never the other person's")
        self.assertEqual(day_plans_preview.change_avatar({'role': 'snowman', 'from': 'polarbear', 'avatar': 'santa'})[0], 400)

    def test_reset_starts_a_person_over(self):
        write_plan('snowman', {'avatar': 'elf', 'plan': None})
        status, plans, _ = day_plans_preview.reset_person('snowman')
        self.assertEqual((status, plans['snowman']), (200, {'reset': 1, 'plan': None}))
        _, plans, _ = write_plan('snowman', {'avatar': 'tree', 'plan': None})
        self.assertEqual(plans['snowman'], {'avatar': 'tree', 'plan': None, 'reset': 1}, 'The count stays through saves')
        self.assertEqual(day_plans_preview.reset_person('snowman')[1]['snowman']['reset'], 2)
        self.assertEqual(day_plans_preview.reset_person('santa')[0], 400)

    def test_plans_saved_before_characters_hold_none(self):
        day_plans_preview._plans['snowman'] = {'name': 'ゆき', 'plan': None}
        self.assertEqual(write_plan('reindeer', {'avatar': 'snowman', 'plan': None})[0], 200)
        self.assertEqual(write_plan('snowman', {'avatar': 'tree', 'plan': None})[0], 200)

    def test_pending_plan_cannot_undo_a_reset(self):
        write_plan('snowman', {'avatar': 'elf', 'plan': None})
        day_plans_preview.reset_person('snowman')
        self.assertEqual(write_plan('snowman', {'avatar': 'elf', 'plan': None, 'expectedReset': 0})[0], 409)
        self.assertEqual(day_plans_preview.read_plans()['snowman'], {'reset': 1, 'plan': None})
        self.assertEqual(write_plan('snowman', {'avatar': 'elf', 'plan': None, 'expectedReset': 1})[0], 200)

    def test_stores_are_shared_checked_and_limited(self):
        def shop(n, scene='cafe'):
            return {'id': 'tabelog-1318{:04d}'.format(n), 'url': 'https://tabelog.com/tokyo/A1307/A130701/1318{:04d}/'.format(n),
                    'name': '店{}'.format(n), 'scene': scene, 'area': 'roppongi', 'rating': 3.5, 'review': '口コミ'}

        status, stores, _ = write_store({'op': 'add-store', 'store': shop(1)})
        self.assertEqual((status, len(stores)), (200, 1))
        self.assertNotIn('review', stores[0], 'Only known store fields are kept')
        self.assertEqual(write_store({'op': 'add-store', 'store': {**shop(2), 'url': 'https://evil.example/'}})[0], 400)
        for n in range(2, 11):
            self.assertEqual(write_store({'op': 'add-store', 'store': shop(n)})[0], 200)
        self.assertEqual(write_store({'op': 'add-store', 'store': shop(11)})[0], 409, 'At most ten in one step')
        self.assertEqual(write_store({'op': 'add-store', 'store': shop(11, 'dinner')})[0], 200)
        self.assertEqual(write_store({'op': 'move-store', 'id': shop(11)['id'], 'scene': 'cafe'})[0], 409)
        write_store({'op': 'remove-store', 'id': shop(1)['id']})
        status, stores, _ = write_store({'op': 'move-store', 'id': shop(11)['id'], 'scene': 'cafe'})
        self.assertEqual(status, 200)
        self.assertEqual(sum(1 for store in stores if store['scene'] == 'cafe'), 10)
        self.assertEqual(len(day_plans_preview.read_stores()), 10)
        self.assertEqual(write_store({'op': 'add-store', 'store': {**shop(12), 'area': 'marunouchi'}})[0], 200,
                         'The limit is per area')

    def test_listed_stores_are_added_once(self):
        def shop(n, scene='cafe'):
            return {'id': 'tabelog-1319{:04d}'.format(n), 'url': 'https://tabelog.com/tokyo/A1317/A131708/1319{:04d}/'.format(n),
                    'name': '店{}'.format(n), 'scene': scene, 'area': 'futakotamagawa'}

        listed = [shop(1), shop(2, 'dinner')]
        status, stores, _ = write_store({'op': 'seed-stores', 'stores': listed})
        self.assertEqual((status, len(stores)), (200, 2))
        self.assertEqual(day_plans_preview.read_seeded(), [shop(1)['id'], shop(2)['id']])
        write_store({'op': 'remove-store', 'id': shop(1)['id']})
        _, stores, _ = write_store({'op': 'seed-stores', 'stores': listed})
        self.assertEqual([store['id'] for store in stores], [shop(2)['id']], 'A removed listed store stays removed')
        self.assertEqual(write_store({'op': 'seed-stores', 'stores': [shop(n) for n in range(10, 21)]})[0], 400)

    def test_http_round_trip(self):
        server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(PUBLIC_DIR)))
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        url = f'http://127.0.0.1:{server.server_port}/api/day-plans'
        try:
            body = json.dumps({'role': 'snowman', 'avatar': 'polarbear', 'plan': {'area': 'futakotamagawa', 'cafe': CAFE, 'dinner': DINNER}}).encode()
            with urlopen(Request(url, data=body, headers={'Content-Type': 'application/json'}), timeout=5) as response:
                self.assertEqual(json.load(response)['plans']['snowman']['avatar'], 'polarbear')
            with urlopen(url, timeout=5) as response:
                plans = json.load(response)['plans']
            self.assertIsNone(plans['reindeer'])
            self.assertEqual(plans['snowman']['plan']['dinner']['name'], 'Arcon')
            with self.assertRaises(HTTPError) as error:
                urlopen(Request(url, data=b'{"role":"santa"}'), timeout=5)
            self.assertEqual(error.exception.code, 400)
            with self.assertRaises(HTTPError) as error:
                urlopen(Request(url, data=b'{"role":"reindeer","avatar":"polarbear"}'), timeout=5)
            self.assertEqual(error.exception.code, 409)
            self.assertEqual(json.load(error.exception)['plans']['snowman']['avatar'], 'polarbear')
            store = {**DINNER, 'scene': 'dinner'}
            body = json.dumps({'op': 'add-store', 'store': store}).encode()
            with urlopen(Request(url, data=body, headers={'Content-Type': 'application/json'}), timeout=5) as response:
                reply = json.load(response)
            self.assertEqual(reply['stores'][0]['name'], 'Arcon')
            self.assertEqual(reply['plans']['snowman']['avatar'], 'polarbear')
            with urlopen(url, timeout=5) as response:
                self.assertEqual(json.load(response)['stores'][0]['id'], DINNER['id'])
                tag = response.headers['ETag']
            with self.assertRaises(HTTPError) as error:
                urlopen(Request(url, headers={'If-None-Match': tag}), timeout=5)
            self.assertEqual(error.exception.code, 304, 'Unchanged plans send no body')
            urlopen(Request(url, data=json.dumps({'op': 'remove-store', 'id': DINNER['id']}).encode(), headers={'Content-Type': 'application/json'}), timeout=5).close()
            with urlopen(Request(url, headers={'If-None-Match': tag}), timeout=5) as response:
                self.assertEqual(json.load(response)['stores'], [], 'A change is sent again')
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=5)


if __name__ == '__main__':
    unittest.main()
