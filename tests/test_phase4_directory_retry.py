#!/usr/bin/env python3
"""Phase 4 slice 2 follow-ups: listings 503 retry, Look43 Escape, empty-directory loop."""
from __future__ import annotations

import json
import os
import tempfile
import threading
import time
import unittest
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'site'
LISTINGS = (SITE / 'listings-index.json').read_bytes()
DIRECTORY_ROWS = json.loads((SITE / 'stock-directory.json').read_text())
# Probe ticker present only in the delayed directory payload (not STOCK_NAMES / snapshot names).
PROBE_SYMBOL = 'ZZYX'
DIRECTORY_WITH_PROBE = json.dumps(
    DIRECTORY_ROWS
    + [
        {
            'symbol': PROBE_SYMBOL,
            'name': 'Zyzyx Probe Corp',
            'listingName': 'Zyzyx Probe Corp',
            'category': 'Test',
            'exchange': 'NASDAQ',
            'currency': 'USD',
        }
    ]
).encode('utf-8')
DIRECTORY = DIRECTORY_WITH_PROBE
EMPTY_DIRECTORY = b'[]'
# Portable timing output — no /opt/cursor hard-code.
ARTIFACT_DIR = Path(
    os.environ['PHASE4_ARTIFACT_DIR']
    if os.environ.get('PHASE4_ARTIFACT_DIR')
    else tempfile.mkdtemp(prefix='phase4-directory-')
)


class RetryProbeHandler(SimpleHTTPRequestHandler):
    """Serve site/; optional 503 for listings; delay / empty[] for stock-directory."""

    listings_hits = 0
    listings_fail_left = 0
    directory_delay_ms = 0
    directory_hits = 0
    directory_empty_left = 0
    lock = threading.Lock()

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def log_message(self, format, *args):  # noqa: A003
        return

    def do_GET(self):  # noqa: N802
        path = urlparse(self.path).path
        if path.endswith('/listings-index.json'):
            with self.lock:
                type(self).listings_hits += 1
                fail = type(self).listings_fail_left > 0
                if fail:
                    type(self).listings_fail_left -= 1
            if fail:
                body = b'{"error":"unavailable"}'
                self.send_response(503)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Length', str(len(body)))
                self.send_header('Cache-Control', 'no-store')
                self.end_headers()
                self.wfile.write(body)
                return
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(LISTINGS)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(LISTINGS)
            return
        if path.endswith('/stock-directory.json'):
            with self.lock:
                type(self).directory_hits += 1
                delay = type(self).directory_delay_ms
                empty = type(self).directory_empty_left > 0
                if empty:
                    type(self).directory_empty_left -= 1
            if delay:
                time.sleep(delay / 1000.0)
            body = EMPTY_DIRECTORY if empty else DIRECTORY
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(body)
            return
        return super().do_GET()


def _launch(pw):
    launch = {'headless': True, 'args': ['--no-sandbox', '--disable-dev-shm-usage']}
    exe = os.environ.get('CHROMIUM_EXECUTABLE')
    if exe:
        launch['executable_path'] = exe
    return pw.chromium.launch(**launch)


class Phase4DirectoryRetryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if sync_playwright is None:
            raise unittest.SkipTest('Playwright not installed')
        if os.environ.get('PLAYWRIGHT') == '0':
            raise unittest.SkipTest('PLAYWRIGHT=0')
        ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

    def setUp(self):
        RetryProbeHandler.listings_hits = 0
        RetryProbeHandler.listings_fail_left = 0
        RetryProbeHandler.directory_delay_ms = 0
        RetryProbeHandler.directory_hits = 0
        RetryProbeHandler.directory_empty_left = 0
        self.httpd = ThreadingHTTPServer(('127.0.0.1', 0), RetryProbeHandler)
        self.httpd.allow_reuse_address = True
        self.httpd.daemon_threads = True
        self.port = self.httpd.server_address[1]
        self.base = f'http://127.0.0.1:{self.port}/?demo=1'
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        time.sleep(0.2)

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()

    def _open(self, browser):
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
                 && document.getElementById('look43-query')
                 && window.MarketDeskHost
                 && typeof window.MarketDeskHost.ensureListingsIndex === 'function' ''',
            timeout=90000,
        )
        page.wait_for_timeout(400)
        return page

    def test_listings_503_clears_promise_and_retries_once(self):
        RetryProbeHandler.listings_fail_left = 1
        with sync_playwright() as pw:
            browser = _launch(pw)
            page = self._open(browser)
            self.assertEqual(RetryProbeHandler.listings_hits, 0)

            result = page.evaluate(
                '''async () => {
                  const a = MarketDeskHost.ensureListingsIndex();
                  const b = MarketDeskHost.ensureListingsIndex();
                  const [ra, rb] = await Promise.all([a, b]);
                  return {
                    samePromise: a === b,
                    raNull: ra == null,
                    rbNull: rb == null,
                  };
                }'''
            )
            self.assertTrue(result['samePromise'], 'concurrent callers must share one in-flight promise')
            self.assertTrue(result['raNull'] and result['rbNull'])
            self.assertEqual(RetryProbeHandler.listings_hits, 1, '503 should consume one request')

            recovered = page.evaluate(
                '''async () => {
                  const data = await MarketDeskHost.ensureListingsIndex();
                  const again = await MarketDeskHost.ensureListingsIndex();
                  return {
                    rows: Array.isArray(data?.rows) ? data.rows.length : 0,
                    sameObject: data === again,
                  };
                }'''
            )
            self.assertGreater(recovered['rows'], 1000)
            self.assertTrue(recovered['sameObject'], 'successful load must cache the payload')
            self.assertEqual(RetryProbeHandler.listings_hits, 2, 'retry after 503 then cache')
            browser.close()

    def test_v3_mac_fallback_clears_failed_promise(self):
        """Mac fallback (no ensureListingsIndex) must not cache a null promise after 503."""
        RetryProbeHandler.listings_fail_left = 1
        with sync_playwright() as pw:
            browser = _launch(pw)
            page = browser.new_page(viewport={'width': 1400, 'height': 900})
            origin = f'http://127.0.0.1:{self.port}/'
            page.route(
                '**/*',
                lambda route: route.continue_()
                if route.request.url.startswith(origin)
                else route.abort(),
            )
            page.goto(origin, wait_until='domcontentloaded', timeout=120000)
            page.wait_for_function('() => typeof changeView === "function"', timeout=90000)
            page.wait_for_timeout(500)
            outcome = page.evaluate(
                '''async () => {
                  let listingIndex = null;
                  let listingIndexPromise = null;
                  async function listingIndexData() {
                    if (listingIndex) return listingIndex;
                    if (!listingIndexPromise) {
                      listingIndexPromise = fetch('/listings-index.json', { cache: 'force-cache' })
                        .then((r) => {
                          if (!r.ok) throw new Error('Listings index unavailable (' + r.status + ')');
                          return r.json();
                        })
                        .then((d) => {
                          if (!d) { listingIndexPromise = null; return null; }
                          listingIndex = d;
                          return d;
                        })
                        .catch(() => { listingIndexPromise = null; return null; });
                    }
                    return listingIndexPromise;
                  }
                  const first = await listingIndexData();
                  const second = await listingIndexData();
                  return {
                    firstNull: first == null,
                    secondRows: Array.isArray(second?.rows) ? second.rows.length : 0,
                  };
                }'''
            )
            self.assertTrue(outcome['firstNull'])
            self.assertGreater(outcome['secondRows'], 1000)
            self.assertEqual(RetryProbeHandler.listings_hits, 2)
            browser.close()

    def test_look43_escape_keeps_suggest_closed_after_late_directory(self):
        RetryProbeHandler.directory_delay_ms = 900
        with sync_playwright() as pw:
            browser = _launch(pw)
            page = self._open(browser)
            page.fill('#look43-query', 'NVDA')
            page.wait_for_function(
                '''() => {
                  const box = document.getElementById('look43-suggest');
                  return box && !box.classList.contains('hidden') && box.querySelector('[data-symbol="NVDA"]');
                }''',
                timeout=10000,
            )
            page.keyboard.press('Escape')
            page.wait_for_function(
                '''() => document.getElementById('look43-suggest')?.classList.contains('hidden')''',
                timeout=5000,
            )
            page.wait_for_timeout(1200)
            self.assertGreaterEqual(RetryProbeHandler.directory_hits, 1)
            closed = page.evaluate(
                '''() => {
                  const box = document.getElementById('look43-suggest');
                  return {
                    hidden: box.classList.contains('hidden'),
                    empty: box.innerHTML.trim() === '',
                    query: document.getElementById('look43-query').value,
                  };
                }'''
            )
            self.assertTrue(closed['hidden'], closed)
            self.assertTrue(closed['empty'], closed)
            self.assertEqual(closed['query'], 'NVDA')
            browser.close()

    def test_look43_open_search_refreshes_when_directory_arrives(self):
        """Directory-only probe ticker refreshes suggestions while the panel stays open."""
        RetryProbeHandler.directory_delay_ms = 800
        with sync_playwright() as pw:
            browser = _launch(pw)
            page = self._open(browser)
            t0 = time.perf_counter()
            page.fill('#look43-query', PROBE_SYMBOL)
            page.wait_for_function(
                '''() => {
                  const box = document.getElementById('look43-suggest');
                  return box && !box.classList.contains('hidden');
                }''',
                timeout=5000,
            )
            before = page.evaluate(
                f'''() => Boolean(document.querySelector('#look43-suggest [data-symbol="{PROBE_SYMBOL}"]'))'''
            )
            self.assertFalse(before, f'{PROBE_SYMBOL} must wait for stock-directory.json')
            page.wait_for_function(
                f'''() => document.querySelector('#look43-suggest [data-symbol="{PROBE_SYMBOL}"]')''',
                timeout=15000,
            )
            probe_ms = int((time.perf_counter() - t0) * 1000)
            open_state = page.evaluate(
                '''() => !document.getElementById('look43-suggest').classList.contains('hidden')'''
            )
            self.assertTrue(open_state)
            self.assertGreaterEqual(RetryProbeHandler.directory_hits, 1)
            browser.close()

            RetryProbeHandler.directory_delay_ms = 0
            RetryProbeHandler.directory_hits = 0
            browser2 = _launch(pw)
            page2 = self._open(browser2)
            t_sony = time.perf_counter()
            page2.fill('#look43-query', 'SONY')
            page2.wait_for_function(
                '''() => document.querySelector('#look43-suggest [data-symbol="SONY"]')''',
                timeout=15000,
            )
            sony_ms = int((time.perf_counter() - t_sony) * 1000)
            (ARTIFACT_DIR / 'non-builtin-first-search.json').write_text(
                json.dumps(
                    {
                        'sony': {
                            'ticker': 'SONY',
                            'first_search_ms': sony_ms,
                            'in_stock_names': False,
                            'note': 'Not in STOCK_NAMES; may resolve via snapshot workspace names before directory',
                        },
                        'directory_only_probe': {
                            'ticker': PROBE_SYMBOL,
                            'first_search_ms': probe_ms,
                            'in_stock_names': False,
                            'requires_directory': True,
                        },
                        'artifact_dir': str(ARTIFACT_DIR),
                    },
                    indent=2,
                )
            )
            browser2.close()

    def test_empty_directory_no_loop_then_retry_loads(self):
        """HTTP 200 + [] must not loop Look43; Retry then valid bytes without reload."""
        RetryProbeHandler.directory_empty_left = 1
        with sync_playwright() as pw:
            browser = _launch(pw)
            page = self._open(browser)
            page.fill('#look43-query', 'NVDA')
            page.wait_for_function(
                '''() => document.querySelector('#look43-suggest [data-symbol="NVDA"]')''',
                timeout=10000,
            )
            # Wait for empty directory response to settle; page must stay responsive.
            page.wait_for_function(
                '''() => Boolean(stockDirectoryError) || Boolean(document.getElementById('directory-retry'))''',
                timeout=10000,
            )
            page.wait_for_timeout(400)
            hits_after_empty = RetryProbeHandler.directory_hits
            self.assertEqual(hits_after_empty, 1, 'empty [] must not re-fetch in a loop')
            # Built-in search still works.
            still = page.evaluate(
                '''() => Boolean(document.querySelector('#look43-suggest [data-symbol="NVDA"]'))'''
            )
            self.assertTrue(still)
            # Type again — must not spam directory fetches.
            page.fill('#look43-query', 'AAPL')
            page.wait_for_function(
                '''() => document.querySelector('#look43-suggest [data-symbol="AAPL"]')''',
                timeout=5000,
            )
            page.wait_for_timeout(300)
            self.assertEqual(RetryProbeHandler.directory_hits, hits_after_empty)

            # Explore Retry → valid directory without reload.
            page.evaluate('() => changeView("markets")')
            page.wait_for_function(
                '() => document.querySelector(".view.active")?.id === "view-markets"',
                timeout=15000,
            )
            page.evaluate('() => switchMarketsTab("explore")')
            page.wait_for_function(
                '''() => document.getElementById('directory-retry')''',
                timeout=10000,
            )
            page.click('#directory-retry')
            page.wait_for_function(
                '''() => {
                  const count = document.getElementById('directory-count')?.textContent || '';
                  const m = count.match(/(\\d+) in the directory/);
                  return m && Number(m[1]) >= 300;
                }''',
                timeout=15000,
            )
            self.assertEqual(RetryProbeHandler.directory_hits, hits_after_empty + 1)
            # Same document — no navigation/reload.
            self.assertTrue(
                page.evaluate('() => location.search.includes("demo=1") && !performance.navigation?.type')
            )
            browser.close()

    def test_cold_overview_still_skips_both_json(self):
        with sync_playwright() as pw:
            browser = _launch(pw)
            page = self._open(browser)
            paths = page.evaluate(
                '''() => performance.getEntriesByType('resource').map(r => {
                  try { return new URL(r.name).pathname; } catch { return r.name; }
                })'''
            )
            self.assertEqual([p for p in paths if p.endswith('/stock-directory.json')], [])
            self.assertEqual([p for p in paths if p.endswith('/listings-index.json')], [])
            self.assertTrue(any(p.endswith('/demo/snapshot.json') for p in paths))
            self.assertEqual(RetryProbeHandler.directory_hits, 0)
            self.assertEqual(RetryProbeHandler.listings_hits, 0)
            browser.close()


if __name__ == '__main__':
    unittest.main()
