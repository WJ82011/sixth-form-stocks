#!/usr/bin/env python3
"""Phase 4 slice 2: stock-directory / listings-index deferred until first need."""
from __future__ import annotations

import os
import threading
import time
import unittest
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'site'
PORT = 8795
BASE = f'http://127.0.0.1:{PORT}/?demo=1'


class SiteHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def log_message(self, format, *args):  # noqa: A003
        return


def _paths(page):
    return page.evaluate(
        '''() => performance.getEntriesByType('resource').map(r => {
          try { return new URL(r.name).pathname; } catch { return r.name; }
        })'''
    )


class Phase4DirectoryDeferTests(unittest.TestCase):
    def test_cold_overview_defers_directory_and_search_still_works(self):
        if sync_playwright is None:
            raise unittest.SkipTest('Playwright not installed')
        if os.environ.get('PLAYWRIGHT') == '0':
            raise unittest.SkipTest('PLAYWRIGHT=0')

        httpd = ThreadingHTTPServer(('127.0.0.1', PORT), SiteHandler)
        httpd.daemon_threads = True
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        time.sleep(0.3)
        try:
            with sync_playwright() as pw:
                launch = {'headless': True, 'args': ['--no-sandbox', '--disable-dev-shm-usage']}
                exe = os.environ.get('CHROMIUM_EXECUTABLE')
                if exe:
                    launch['executable_path'] = exe
                browser = pw.chromium.launch(**launch)
                page = browser.new_page(viewport={'width': 1400, 'height': 900})
                page.route(
                    '**/*',
                    lambda route: route.continue_()
                    if route.request.url.startswith(f'http://127.0.0.1:{PORT}/')
                    else route.abort(),
                )
                page.add_init_script('localStorage.setItem("md-guided-demo-seen","1");')
                page.goto(BASE, wait_until='domcontentloaded', timeout=120000)
                page.wait_for_function(
                    '''() => document.querySelector('.view.active')?.id === 'view-overview'
                         && typeof changeView === 'function'
                         && document.getElementById('look43-query')''',
                    timeout=90000,
                )
                page.wait_for_timeout(600)
                cold = _paths(page)
                self.assertEqual(
                    [u for u in cold if u.endswith('/stock-directory.json')],
                    [],
                    f'cold Overview fetched stock-directory: {cold}',
                )
                self.assertEqual(
                    [u for u in cold if u.endswith('/listings-index.json')],
                    [],
                    f'cold Overview fetched listings-index: {cold}',
                )
                self.assertTrue(
                    any(u.endswith('/demo/snapshot.json') for u in cold),
                    'snapshot must still load',
                )

                # First search before directory ready — known-name hit immediately.
                page.fill('#look43-query', 'NVDA')
                page.wait_for_function(
                    '''() => {
                      const box = document.getElementById('look43-suggest');
                      return box && !box.classList.contains('hidden') && box.querySelector('[data-symbol="NVDA"]');
                    }''',
                    timeout=15000,
                )
                page.wait_for_timeout(500)
                after_search = _paths(page)
                self.assertEqual(
                    after_search.count('/stock-directory.json'),
                    1,
                    after_search,
                )

                # Stock Browser explore — same shared fetch (still one).
                page.evaluate('() => changeView("markets")')
                page.wait_for_function(
                    '() => document.querySelector(".view.active")?.id === "view-markets"',
                    timeout=15000,
                )
                page.evaluate('() => switchMarketsTab("explore")')
                page.wait_for_function(
                    '''() => {
                      const count = document.getElementById('directory-count')?.textContent || '';
                      const status = document.getElementById('directory-status')?.textContent || '';
                      return /\\d+ in the directory/.test(count) || /Retry|Loading/.test(status);
                    }''',
                    timeout=15000,
                )
                page.wait_for_function(
                    '''() => {
                      const count = document.getElementById('directory-count')?.textContent || '';
                      const m = count.match(/(\\d+) in the directory/);
                      return m && Number(m[1]) >= 300;
                    }''',
                    timeout=15000,
                )
                after_browse = _paths(page)
                self.assertEqual(after_browse.count('/stock-directory.json'), 1, after_browse)

                # Markets Find-a-stock search should pull listings once on public demo.
                page.fill('#symbol-search', 'ZZZZRARE')
                page.wait_for_timeout(800)
                page.wait_for_function(
                    '''() => performance.getEntriesByType('resource')
                      .some(r => r.name.includes('listings-index.json'))''',
                    timeout=15000,
                )
                listed = _paths(page)
                self.assertEqual(listed.count('/listings-index.json'), 1, listed)
                # Second search must not re-download.
                page.fill('#symbol-search', 'AAPL')
                page.wait_for_timeout(700)
                listed2 = _paths(page)
                self.assertEqual(listed2.count('/listings-index.json'), 1, listed2)
                self.assertEqual(listed2.count('/stock-directory.json'), 1, listed2)

                browser.close()
        finally:
            httpd.shutdown()


if __name__ == '__main__':
    unittest.main()
