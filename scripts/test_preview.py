from functools import partial
from http.server import ThreadingHTTPServer
import mimetypes
import threading
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from preview import PreviewHandler, PUBLIC_DIR


class QuietPreviewHandler(PreviewHandler):
    def log_message(self, *_args):
        pass


class PreviewTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        mimetypes.init()
        cls.server = ThreadingHTTPServer(('127.0.0.1', 0),
                                        partial(QuietPreviewHandler, directory=str(PUBLIC_DIR)))
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.url = f'http://127.0.0.1:{cls.server.server_port}'

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=5)

    def test_module_mime_ignores_windows_registry_mapping(self):
        with patch.dict(mimetypes.types_map, {'.js': 'text/plain'}):
            for module in sorted(PUBLIC_DIR.rglob('*.js')):
                name = module.relative_to(PUBLIC_DIR).as_posix()
                with self.subTest(module=name), urlopen(f'{self.url}/{name}', timeout=5) as response:
                    self.assertEqual(response.status, 200)
                    self.assertEqual(response.headers.get_content_type(), 'text/javascript')

    def test_conditional_reload_refreshes_previously_wrong_mime(self):
        request = Request(f'{self.url}/js/app.js', headers={
            'If-Modified-Since': 'Fri, 01 Jan 2100 00:00:00 GMT',
            'If-None-Match': 'previous-version',
        })
        with urlopen(request, timeout=5) as response:
            self.assertEqual(response.status, 200, 'Do not retain an old text/plain response via 304')
            self.assertEqual(response.headers.get_content_type(), 'text/javascript')
            self.assertIn('no-store', response.headers['Cache-Control'])

    def test_public_root_and_styles(self):
        with urlopen(f'{self.url}/', timeout=5) as response:
            self.assertIn('type="module" src="js/app.js"', response.read().decode('utf-8'))
        for style in sorted((PUBLIC_DIR / 'css').glob('*.css')):
            with self.subTest(style=style.name), urlopen(f'{self.url}/css/{style.name}', timeout=5) as response:
                self.assertEqual(response.headers.get_content_type(), 'text/css')
        with self.assertRaises(HTTPError) as error:
            urlopen(f'{self.url}/server/checklist/checklist-http.js', timeout=5)
        self.assertEqual(error.exception.code, 404, 'Only public/ is served')


if __name__ == '__main__':
    unittest.main()
