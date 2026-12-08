#!/usr/bin/env python3
"""Cold Learning must load stock-directory via the real first-open path (Phase 4)."""
from __future__ import annotations

import os
import subprocess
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


class DirectoryProbeHandler(SimpleHTTPRequestHandler):
    """Serve site/; count stock-directory fetches."""

    directory_hits = 0
    lock = __import__('threading').Lock()

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def log_message(self, format, *args):  # noqa: A003
        return

    def do_GET(self):  # noqa: N802
        path = urlparse(self.path).path
        if path.endswith('/stock-directory.json'):
            with self.lock:
                type(self).directory_hits += 1
        return super().do_GET()


@unittest.skipUnless(sync_playwright is not None, 'Playwright not installed')
@unittest.skipIf(os.environ.get('PLAYWRIGHT') == '0', 'PLAYWRIGHT=0')
class Phase5LearningColdTests(unittest.TestCase):
    def setUp(self):
        DirectoryProbeHandler.directory_hits = 0
        self.httpd = ThreadingHTTPServer(('127.0.0.1', 0), DirectoryProbeHandler)
        self.httpd.allow_reuse_address = True
        self.httpd.daemon_threads = True
        self.port = self.httpd.server_address[1]
        self.base = f'http://127.0.0.1:{self.port}/?demo=1'
        Thread(target=self.httpd.serve_forever, daemon=True).start()
        time.sleep(0.2)

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()

    def test_cold_learning_loads_directory_without_helper_preload(self):
        """Open Learning via normal UI before Search/Stock Browser; no loadStockDirectory() helper."""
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
            page.wait_for_timeout(400)

            # Phase 4: cold Overview must not fetch stock-directory.
            paths = page.evaluate(
                '''() => performance.getEntriesByType('resource').map(r => {
                  try { return new URL(r.name).pathname; } catch { return r.name; }
                })'''
            )
            self.assertEqual(
                [p for p in paths if str(p).endswith('/stock-directory.json')],
                [],
            )
            self.assertEqual(DirectoryProbeHandler.directory_hits, 0)

            # Real navigation path (changeView → commitView → Workbench40.open).
            # Learning is soft-hidden on public demo chrome, so click the same API
            # nav buttons use — never call loadStockDirectory() from the test.
            page.evaluate('async () => { await changeView("learning"); }')
            page.wait_for_function(
                '() => document.querySelector(".view.active")?.id === "view-learning"',
                timeout=30000,
            )

            page.wait_for_function(
                '''() => {
                  const picker = document.getElementById('learning40-symbol');
                  const results = document.getElementById('learning40-results');
                  return picker && picker.options.length > 10
                    && results && /Forecast Lab/i.test(results.innerText || '');
                }''',
                timeout=45000,
            )

            state = page.evaluate(
                '''() => {
                  const picker = document.getElementById('learning40-symbol');
                  const results = document.getElementById('learning40-results');
                  return {
                    options: picker ? picker.options.length : 0,
                    value: picker ? picker.value : '',
                    results: (results && results.innerText) || '',
                    hits: typeof STOCK_DIRECTORY !== 'undefined' ? STOCK_DIRECTORY.length : 0,
                  };
                }'''
            )
            self.assertGreater(state['options'], 10, state)
            self.assertTrue(state['value'], state)
            self.assertIn('Forecast Lab', state['results'])
            self.assertGreaterEqual(DirectoryProbeHandler.directory_hits, 1)
            browser.close()

    def test_learning_directory_failure_shows_retry(self):
        """Failed directory load must leave a Retry control, not a blank silent picker."""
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
                lambda route: (
                    route.fulfill(status=503, body='unavailable')
                    if '/stock-directory.json' in route.request.url
                    else (
                        route.continue_()
                        if route.request.url.startswith(origin)
                        else route.abort()
                    )
                ),
            )
            page.add_init_script('localStorage.setItem("md-guided-demo-seen","1");')
            page.goto(self.base, wait_until='domcontentloaded', timeout=120000)
            page.wait_for_function(
                '''() => document.querySelector('.view.active')?.id === 'view-overview'
                     && typeof changeView === 'function' ''',
                timeout=90000,
            )
            page.evaluate('async () => { await changeView("learning"); }')
            page.wait_for_function(
                '''() => {
                  const msg = document.getElementById('learning40-message');
                  const retry = document.getElementById('learning40-directory-retry');
                  const picker = document.getElementById('learning40-symbol');
                  return retry && msg && /could not be loaded|Stock directory/i.test(msg.innerText || '')
                    && picker && picker.options.length === 0;
                }''',
                timeout=30000,
            )
            browser.close()


if __name__ == '__main__':
    unittest.main()
