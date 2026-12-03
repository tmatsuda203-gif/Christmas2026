"""Serve public/ locally with reliable MIME types for native ES modules on Windows."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import day_plans_preview
from tabelog_preview import fetch_store, normalize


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
            return self.send_json(200, {'ok': True, 'plans': day_plans_preview.read_plans()})
        return super().do_GET()

    # Prototype only: the two people's confirmed plans, kept in memory while this server runs.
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
        plans = day_plans_preview.write_plan(body.get('role') if isinstance(body, dict) else None, body)
        if plans is None:
            return self.send_json(400, {'ok': False, 'error': '送信内容が正しくありません'})
        return self.send_json(200, {'ok': True, 'plans': plans})

    # Prototype only (public/lab/day-builder.html): one Tabelog store page per pasted link.
    def send_tabelog(self):
        url = parse_qs(urlsplit(self.path).query).get('url', [''])[0]
        if not normalize(url):
            return self.send_json(400, {'ok': False, 'error': '食べログのお店のURLではありません'})
        try:
            store = fetch_store(url)
        except Exception:  # noqa: BLE001 - any network or parse failure is reported the same way
            return self.send_json(502, {'ok': False, 'error': 'お店の情報を読めませんでした'})
        return self.send_json(200, {'ok': True, 'store': store})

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
