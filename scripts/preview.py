"""Serve public/ locally with reliable MIME types for native ES modules on Windows."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import zlib
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import day_plans_preview
from tabelog_preview import failure_reason, fetch_store, normalize


PUBLIC_DIR = Path(__file__).resolve().parents[1] / 'public'


class PreviewHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        '.js': 'text/javascript',
        '.mjs': 'text/javascript',
        '.css': 'text/css',
        '.svg': 'image/svg+xml',
        '.webp': 'image/webp',
    }

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == '/api/tabelog':
            return self.send_tabelog()
        if path == '/api/day-plans':
            return self.send_plans()
        return super().do_GET()

    # The day builder only: the two people's confirmed plans and shared stores, kept in memory while
    # this server runs. A body with "op" changes the stores ("seed-stores" adds the area pages'
    # listed stores once each), a person's marks ("mark"), their character ("change-avatar") or
    # starts them over ("reset-person"); any other sets a plan. The rules: day_plans_preview.py.
    def do_POST(self):
        if urlsplit(self.path).path != '/api/day-plans':
            return self.send_json(404, {'ok': False, 'error': 'Not found'})
        length = int(self.headers.get('Content-Length') or 0)
        if length <= 0 or length > day_plans_preview.MAX_BODY:
            return self.send_json(413 if length else 400, {'ok': False, 'error': '送信内容が大きすぎるか空です'})
        try:
            body = json.loads(self.rfile.read(length).decode('utf-8'))
        except ValueError:
            return self.send_json(400, {'ok': False, 'error': '送信内容を読めませんでした'})
        if isinstance(body, dict) and body.get('op') in ('reset-person', 'mark', 'change-avatar'):
            handlers = {'reset-person': lambda: day_plans_preview.reset_person(body.get('role')),
                        'mark': lambda: day_plans_preview.mark(body), 'change-avatar': lambda: day_plans_preview.change_avatar(body)}
            status, plans, error = handlers[body['op']]()
            reply = {'ok': status == 200, 'plans': plans, 'stores': day_plans_preview.read_stores(),
                     'seeded': day_plans_preview.read_seeded()}
            return self.send_json(status, {**reply, 'error': error} if error else reply)
        if isinstance(body, dict) and body.get('op'):
            status, stores, error = day_plans_preview.write_store(body)
            reply = {'ok': status == 200, 'plans': day_plans_preview.read_plans(), 'stores': stores,
                     'seeded': day_plans_preview.read_seeded()}
            return self.send_json(status, {**reply, 'error': error} if error else reply)
        status, plans, error = day_plans_preview.write_plan(body.get('role') if isinstance(body, dict) else None, body)
        reply = {'ok': status == 200, 'plans': plans, 'stores': day_plans_preview.read_stores(),
                 'seeded': day_plans_preview.read_seeded()}
        return self.send_json(status, {**reply, 'error': error} if error else reply)

    # The day builder only (public/day/day-builder.html): one Tabelog store page per pasted link.
    def send_tabelog(self):
        url = parse_qs(urlsplit(self.path).query).get('url', [''])[0]
        if not normalize(url):
            return self.send_json(400, {'ok': False, 'error': '食べログのお店のURLではありません'})
        try:
            store = fetch_store(url)
        except Exception as error:  # noqa: BLE001 - any network or parse failure is reported the same way
            return self.send_json(502, {'ok': False, 'error': 'お店の情報を読めませんでした', 'reason': failure_reason(error)})
        return self.send_json(200, {'ok': True, 'store': store})

    # The plans with a tag (same idea as server/day-plans): the same tag back gets 304 and no body.
    def send_plans(self):
        body = json.dumps({'ok': True, 'plans': day_plans_preview.read_plans(), 'stores': day_plans_preview.read_stores(),
                           'seeded': day_plans_preview.read_seeded()}, ensure_ascii=False).encode('utf-8')
        tag = '"%08x-%x"' % (zlib.crc32(body), len(body))
        if self.headers.get('If-None-Match') == tag:
            self.send_response(304)
            self.send_header('ETag', tag)
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            return
        self.send_response(200)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('ETag', tag)
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_head(self):
        # Always refresh development assets, including a previously cached wrong MIME type.
        for header in ('If-Modified-Since', 'If-None-Match'):
            if header in self.headers:
                del self.headers[header]
        return super().send_head()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        super().end_headers()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8000)
    args = parser.parse_args()
    handler = partial(PreviewHandler, directory=str(PUBLIC_DIR))
    with ThreadingHTTPServer(('127.0.0.1', args.port), handler) as server:
        print(f'Preview: http://127.0.0.1:{server.server_port}/', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
