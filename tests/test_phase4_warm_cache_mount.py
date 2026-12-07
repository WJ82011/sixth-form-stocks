#!/usr/bin/env python3
"""Warm-cache regression: #107 bytes only on old exact URLs; Phase 4 tags must mount."""
from __future__ import annotations

import os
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
FIXTURES = ROOT / 'tests' / 'fixtures' / 'phase4-warm-cache-pr107'
PORT = 8788
BASE = f'http://127.0.0.1:{PORT}/?demo=1'

# Exact #107 / pre-Phase-4 boot query strings that must NOT be reused by the loader.
OLD_EXACT = {
    '/replay43.js?v=6.7.0': 'replay43.js',
    '/practice67.js?v=6.7.0': 'practice67.js',
    '/overview60.js?v=6.0.0b': 'overview60.js',
    '/events42.js?v=6.11.1-earn1': 'events42.js',
}
NEW_URLS = [
    '/replay43.js?v=6.11.5-p4',
    '/practice67.js?v=6.11.5-p4',
    '/overview60.js?v=6.11.5-p4',
    '/events42.js?v=6.11.5-p4',
]


class WarmCacheHandler(SimpleHTTPRequestHandler):
    """Serve current site/, but old exact URLs get frozen #107 DOMContentLoaded-only bytes."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def log_message(self, format, *args):  # noqa: A003
        return

    def do_GET(self):  # noqa: N802
        parsed = urlparse(self.path)
        key = parsed.path + (('?' + parsed.query) if parsed.query else '')
        if key in OLD_EXACT:
            body = (FIXTURES / OLD_EXACT[key]).read_bytes()
            self.send_response(200)
            self.send_header('Content-Type', 'text/javascript; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(body)
            return
        return super().do_GET()


def _path_query(url: str) -> str:
    full = urlparse(url)
    return full.path + (('?' + full.query) if full.query else '')


def _script_hits(page):
    return page.evaluate(
        '''() => performance.getEntriesByType('resource')
          .map(r => { try { return new URL(r.name).pathname + new URL(r.name).search; } catch { return r.name; } })
          .filter(u => /\\/(replay43|practice67|overview60|events42)\\.js/.test(u))'''
    )


class Phase4WarmCacheMountTests(unittest.TestCase):
    def test_new_tags_mount_despite_old_url_bytes(self):
        if sync_playwright is None:
            raise unittest.SkipTest('Playwright not installed')
        if os.environ.get('PLAYWRIGHT') == '0':
            raise unittest.SkipTest('PLAYWRIGHT=0')
        for name in OLD_EXACT.values():
            self.assertTrue((FIXTURES / name).is_file(), f'missing fixture {name}')
            text = (FIXTURES / name).read_text()
            self.assertIn('DOMContentLoaded', text)
            self.assertNotIn('function ready(', text)

        httpd = ThreadingHTTPServer(('127.0.0.1', PORT), WarmCacheHandler)
        httpd.daemon_threads = True
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        time.sleep(0.4)
        try:
            with sync_playwright() as pw:
                launch = {
                    'headless': True,
                    'args': ['--no-sandbox', '--disable-dev-shm-usage'],
                }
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
                page.goto(BASE, wait_until='networkidle', timeout=120000)
                page.wait_for_function(
                    '() => document.documentElement.dataset.demoMode === "true" && typeof changeView === "function"',
                    timeout=60000,
                )
                page.wait_for_timeout(800)

                # Cold Overview: deferred assets absent.
                cold = page.evaluate(
                    '''() => ({
                      practice: Boolean(window.Practice67),
                      replay: Boolean(window.Replay43),
                      overview60: Boolean(window.Overview60),
                      events: Boolean(window.Events42),
                      hits: performance.getEntriesByType('resource')
                        .map(r => { try { return new URL(r.name).pathname + new URL(r.name).search; } catch { return ''; } })
                        .filter(u => /\\/(replay43|practice67|overview60|events42)\\.js/.test(u))
                    })'''
                )
                self.assertFalse(
                    cold['practice'] or cold['replay'] or cold['overview60'] or cold['events'],
                    cold,
                )
                self.assertEqual(cold['hits'], [], f'cold Overview loaded deferred scripts: {cold["hits"]}')

                # Prove old exact URLs still map to #107 (DOMContentLoaded-only) bytes.
                for old_url, fixture in OLD_EXACT.items():
                    probe = page.evaluate(
                        '''async (url) => {
                          const res = await fetch(url);
                          const buf = new Uint8Array(await res.arrayBuffer());
                          const text = new TextDecoder('utf-8').decode(buf);
                          return {
                            ok: res.ok,
                            hasReady: text.includes('function ready('),
                            hasDom: text.includes('DOMContentLoaded'),
                            bytes: buf.byteLength,
                          };
                        }''',
                        old_url,
                    )
                    self.assertTrue(probe['ok'], old_url)
                    self.assertTrue(probe['hasDom'], old_url)
                    self.assertFalse(probe['hasReady'], f'{old_url} should serve #107 bytes: {probe}')
                    self.assertEqual(probe['bytes'], (FIXTURES / fixture).stat().st_size)

                # Clear performance buffer noise from probe fetches before view navigation checks
                # by recording a baseline count of old URLs (probes only).
                after_probe = _script_hits(page)
                for old in OLD_EXACT:
                    self.assertGreaterEqual(after_probe.count(old), 1, 'probe should have hit old URL')

                # First Tape visit: Replay + Practice must mount with NEW tags.
                page.evaluate('() => changeView("tape")')
                page.wait_for_function(
                    '() => document.querySelector(".view.active")?.id === "view-tape" && window.Replay43 && window.Practice67',
                    timeout=20000,
                )
                page.wait_for_function(
                    '() => document.getElementById("replay43") && document.getElementById("practice67")',
                    timeout=10000,
                )
                hits = _script_hits(page)
                self.assertEqual(hits.count('/replay43.js?v=6.11.5-p4'), 1, hits)
                self.assertEqual(hits.count('/practice67.js?v=6.11.5-p4'), 1, hits)

                # Second tape visit must not reload (loadedScripts dedupe).
                page.evaluate('() => changeView("overview")')
                page.evaluate('() => changeView("tape")')
                page.wait_for_timeout(400)
                hits2 = _script_hits(page)
                self.assertEqual(hits2.count('/replay43.js?v=6.11.5-p4'), 1, hits2)
                self.assertEqual(hits2.count('/practice67.js?v=6.11.5-p4'), 1, hits2)

                # Heatmap coverage
                page.evaluate('() => changeView("heatmap")')
                page.wait_for_function(
                    '() => document.querySelector(".view.active")?.id === "view-heatmap" && window.Overview60',
                    timeout=20000,
                )
                page.wait_for_function('() => Boolean(document.getElementById("overview60"))', timeout=10000)
                hits3 = _script_hits(page)
                self.assertEqual(hits3.count('/overview60.js?v=6.11.5-p4'), 1, hits3)
                page.evaluate('() => changeView("overview")')
                page.evaluate('() => changeView("heatmap")')
                page.wait_for_timeout(300)
                self.assertEqual(_script_hits(page).count('/overview60.js?v=6.11.5-p4'), 1)

                # Company events
                page.evaluate('() => changeView("company")')
                page.wait_for_function(
                    '() => document.querySelector(".view.active")?.id === "view-company" && window.Events42',
                    timeout=20000,
                )
                page.evaluate('() => Events42.open && Events42.open()')
                page.wait_for_timeout(400)
                self.assertTrue(page.evaluate('() => typeof Events42.open === "function"'))
                hits4 = _script_hits(page)
                self.assertEqual(hits4.count('/events42.js?v=6.11.5-p4'), 1, hits4)
                page.evaluate('() => changeView("overview")')
                page.evaluate('() => changeView("company")')
                page.wait_for_timeout(300)
                self.assertEqual(_script_hits(page).count('/events42.js?v=6.11.5-p4'), 1)

                # Navigation must use only new tags for these four modules (old counts stay at probe-only).
                final = _script_hits(page)
                for new in NEW_URLS:
                    self.assertEqual(final.count(new), 1, f'{new} should load once: {final}')
                for old in OLD_EXACT:
                    # Only the explicit probe fetch — never a second load from the view loader.
                    self.assertEqual(final.count(old), 1, f'{old} should only be the probe fetch: {final}')

                browser.close()
        finally:
            httpd.shutdown()


if __name__ == '__main__':
    unittest.main()
