#!/usr/bin/env python3
"""Index must bump view-loader URL so a 7-day-cached old loader cannot pin old Workbench."""
from __future__ import annotations

import os
import re
import time
import unittest
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlparse

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'site'
FIXTURES = ROOT / 'tests' / 'fixtures' / 'phase5-stale-loader'
INDEX = (SITE / 'index.html').read_text()
LOADER = (SITE / 'view-loader.js').read_text()

LOADER_MATCH = re.search(r'/view-loader\.js\?v=([^"\']+)', INDEX)
assert LOADER_MATCH, 'index.html missing view-loader.js?v=…'
NEW_LOADER_QUERY = LOADER_MATCH.group(1)
NEW_LOADER_URL = f'/view-loader.js?v={NEW_LOADER_QUERY}'
OLD_LOADER_URL = '/view-loader.js?v=6.11.5-p4f'

WORKBENCH_MATCH = re.search(r"/workbench40\.js\?v=([^'\"]+)", LOADER)
assert WORKBENCH_MATCH, 'view-loader.js missing workbench40.js?v=…'
NEW_WORKBENCH_QUERY = WORKBENCH_MATCH.group(1)
NEW_WORKBENCH_URL = f'/workbench40.js?v={NEW_WORKBENCH_QUERY}'
OLD_WORKBENCH_URL = '/workbench40.js?v=4.5.0'


class StaleLoaderHandler(SimpleHTTPRequestHandler):
    """Current site/, but old exact cache keys keep pre-fix loader/Workbench bytes."""

    hits = []
    lock = __import__('threading').Lock()

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def log_message(self, format, *args):  # noqa: A003
        return

    def do_GET(self):  # noqa: N802
        parsed = urlparse(self.path)
        key = parsed.path + (('?' + parsed.query) if parsed.query else '')
        with self.lock:
            type(self).hits.append(key)
        if key == OLD_LOADER_URL:
            body = (FIXTURES / 'view-loader.js').read_bytes()
            self.send_response(200)
            self.send_header('Content-Type', 'text/javascript; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'public, max-age=604800')
            self.end_headers()
            self.wfile.write(body)
            return
        if key == OLD_WORKBENCH_URL:
            body = (FIXTURES / 'workbench40.js').read_bytes()
            self.send_response(200)
            self.send_header('Content-Type', 'text/javascript; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'public, max-age=604800')
            self.end_headers()
            self.wfile.write(body)
            return
        return super().do_GET()


@unittest.skipUnless(sync_playwright is not None, 'Playwright not installed')
@unittest.skipIf(os.environ.get('PLAYWRIGHT') == '0', 'PLAYWRIGHT=0')
class Phase5StaleLoaderTests(unittest.TestCase):
    def setUp(self):
        StaleLoaderHandler.hits = []
        self.httpd = ThreadingHTTPServer(('127.0.0.1', 0), StaleLoaderHandler)
        self.httpd.allow_reuse_address = True
        self.httpd.daemon_threads = True
        self.port = self.httpd.server_address[1]
        self.base = f'http://127.0.0.1:{self.port}/?demo=1'
        Thread(target=self.httpd.serve_forever, daemon=True).start()
        time.sleep(0.2)

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()

    def test_index_bumps_loader_past_cached_old_url(self):
        """New index must request the new loader URL; old 7-day cache key stays unused."""
        self.assertNotEqual(NEW_LOADER_URL, OLD_LOADER_URL)
        self.assertIn('workbench40.js?v=4.5.0', (FIXTURES / 'view-loader.js').read_text())
        self.assertNotIn('loadStockDirectory', (FIXTURES / 'workbench40.js').read_text())
        self.assertIn(f"workbench40.js?v={NEW_WORKBENCH_QUERY}", LOADER)
        self.assertNotEqual(NEW_WORKBENCH_URL, OLD_WORKBENCH_URL)

        launch = {'headless': True, 'args': ['--no-sandbox', '--disable-dev-shm-usage']}
        exe = os.environ.get('CHROMIUM_EXECUTABLE')
        if exe:
            launch['executable_path'] = exe
        with sync_playwright() as pw:
            browser = pw.chromium.launch(**launch)
            page = browser.new_page(viewport={'width': 1400, 'height': 900})
            origin = f'http://127.0.0.1:{self.port}/'
            page.route(
                '**/*',
                lambda route: route.continue_()
                if route.request.url.startswith(origin)
                else route.abort(),
            )
            page.add_init_script('localStorage.setItem("md-guided-demo-seen","1");')
            page.goto(self.base, wait_until='domcontentloaded', timeout=120000)
            page.wait_for_function(
                '''() => document.querySelector('.view.active')?.id === 'view-overview'
                     && typeof changeView === 'function'
                     && document.documentElement.dataset.demoMode === 'true' ''',
                timeout=90000,
            )

            # Cold Overview: no stock-directory (Phase 4).
            self.assertEqual(
                [h for h in StaleLoaderHandler.hits if h.endswith('/stock-directory.json')],
                [],
            )

            page.evaluate('async () => { await changeView("learning"); }')
            page.wait_for_function(
                '''() => {
                  const picker = document.getElementById('learning40-symbol');
                  const results = document.getElementById('learning40-results');
                  return picker && picker.options.length > 10
                    && results && /Forecast Lab/i.test(results.innerText || '');
                }''',
                timeout=45000,
            )

            hits = list(StaleLoaderHandler.hits)
            self.assertIn(NEW_LOADER_URL, hits, hits)
            self.assertNotIn(OLD_LOADER_URL, hits, hits)
            self.assertIn(NEW_WORKBENCH_URL, hits, hits)
            self.assertNotIn(OLD_WORKBENCH_URL, hits, hits)
            self.assertTrue(
                any(h.endswith('/stock-directory.json') for h in hits),
                hits,
            )
            browser.close()


if __name__ == '__main__':
    unittest.main()
