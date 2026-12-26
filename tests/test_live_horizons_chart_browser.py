#!/usr/bin/env python3
"""Live Horizons slice 2 — Chromium Mac chart ranges / reload / retry / gaps + public tip parity."""
from __future__ import annotations

import json
import os
import threading
import time
import unittest
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'site'

def _fixture_now_ms() -> int:
    return int(time.time() * 1000)


def _daily_points(now_ms: int):
    # Dense closes ending at "now" so EOD-anchored 1W/1M/1Y windows (dailyChartWindow)
    # keep authentic fixtures after reload — last stamp must not sit outside the window.
    return [
        {'t': now_ms - (39 - i) * 86_400_000, 'p': 180.0 + i * 0.8}
        for i in range(40)
    ]


def _gapped_minutes(now_ms: int):
    # Completed-session style minutes ending near "now", with a 20-minute hole
    # (1D gap threshold is 5 minutes).
    day0 = now_ms - 3 * 60 * 60 * 1000
    left = [{'t': day0 + i * 60_000, 'p': 190.0 + i * 0.05} for i in range(8)]
    right = [{'t': day0 + (8 + 20 + i) * 60_000, 'p': 191.0 + i * 0.05} for i in range(8)]
    return left + right


class ChartProbeHandler(SimpleHTTPRequestHandler):
    """Serve site/ as a Mac-shaped local desk (no ?demo=1) with fixture chart APIs."""

    lock = threading.Lock()
    daily_blocked = False
    daily_hits = 0
    session_hits = 0
    history_hits = 0

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def log_message(self, format, *args):  # noqa: A003
        return

    def _json(self, code: int, payload: dict):
        body = json.dumps(payload, allow_nan=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):  # noqa: N802
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)
        now_ms = _fixture_now_ms()

        if path == '/api/status':
            return self._json(200, {
                'configured': True,
                'massive_configured': True,
                'api_used_last_60s': 0,
                'api_budget': 60,
                'backgroundCollector': False,
                'version': '6.11.0',
            })
        if path in ('/api/quotes', '/api/quote'):
            return self._json(200, {
                'items': [{
                    'symbol': 'AAPL', 'c': 200.5, 'pc': 199.0, 't': int(now_ms / 1000),
                    'o': 199.5, 'h': 201.0, 'l': 198.5,
                }],
                'live': True,
                'mode': 'live',
                'label': 'LIVE · CACHED',
            })
        if path == '/api/history':
            with self.lock:
                type(self).history_hits += 1
            return self._json(200, {'points': [], 'coverage': None})
        if path == '/api/imported-history':
            return self._json(200, {'status': 'no_data'})
        if path in ('/api/saved-daily', '/api/candles'):
            with self.lock:
                type(self).daily_hits += 1
                blocked = type(self).daily_blocked
            if blocked:
                return self._json(200, {
                    'status': 'error',
                    'message': 'fixture provider timeout',
                    'provider': 'massive',
                    'candles': None,
                })
            points = _daily_points(now_ms)
            candles = {
                't': [int(p['t'] / 1000) for p in points],
                'c': [p['p'] for p in points],
            }
            return self._json(200, {
                'status': 'ok',
                'provider': 'massive',
                'cached': True,
                'live': True,
                'mode': 'live',
                'candles': candles,
                'coverage': {
                    'freshness': 'live',
                    'asOf': now_ms,
                    'source': 'Massive EOD fixture',
                    'complete': True,
                    'tradingGapCount': 0,
                },
            })
        if path == '/api/v3/equity-session':
            with self.lock:
                type(self).session_hits += 1
            minutes = _gapped_minutes(now_ms)
            day = time.strftime('%Y-%m-%d', time.gmtime(minutes[0]['t'] / 1000))
            return self._json(200, {
                'status': 'ok',
                'symbol': 'AAPL',
                'day': day,
                'points': minutes,
                'coverage': {
                    'freshness': 'saved',
                    'asOf': minutes[-1]['t'],
                    'source': 'Massive split-adjusted minute bars',
                    'complete': False,
                    'tradingGapCount': 1,
                    'fillsable': False,
                },
            })
        if path.startswith('/api/'):
            # Quiet stubs so Overview boot does not throw on optional routes.
            if path == '/api/news':
                return self._json(200, {'items': [], 'live': False, 'demoMode': False})
            if path == '/api/workspace':
                return self._json(200, {'ok': True, 'workspace': {}})
            if path == '/api/v3/forecast61':
                return self._json(200, {'status': 'withheld', 'notice': 'Fixture withheld.', 'rows': []})
            if 'company' in path or path.endswith('/profile'):
                return self._json(200, {'profile': {}, 'metrics': {}})
            return self._json(200, {'ok': True, 'status': 'no_data', 'items': [], 'points': []})

        return super().do_GET()

    def do_POST(self):  # noqa: N802
        length = int(self.headers.get('Content-Length') or 0)
        if length:
            self.rfile.read(length)
        parsed = urlparse(self.path)
        if parsed.path.startswith('/api/'):
            return self._json(200, {'ok': True, 'cursor': 0, 'epoch': 'fixture', 'events': []})
        self.send_error(404)


def _launch(pw):
    launch = {'headless': True, 'args': ['--no-sandbox', '--disable-dev-shm-usage']}
    exe = os.environ.get('CHROMIUM_EXECUTABLE')
    if exe:
        launch['executable_path'] = exe
    return pw.chromium.launch(**launch)


def _poll(page, js: str, timeout_ms: int = 60000, interval: float = 0.25):
    """Poll page.evaluate — avoids CSP string predicates on some hosts."""
    deadline = time.time() + timeout_ms / 1000
    last = None
    while time.time() < deadline:
        last = page.evaluate(js)
        if last:
            return last
        time.sleep(interval)
    raise AssertionError(f'timed out waiting for condition; last={last!r}\njs={js}')


@unittest.skipUnless(sync_playwright is not None, 'Playwright not installed')
@unittest.skipIf(os.environ.get('PLAYWRIGHT') == '0', 'PLAYWRIGHT=0')
class LiveHorizonsChartBrowserTests(unittest.TestCase):
    def setUp(self):
        ChartProbeHandler.daily_blocked = False
        ChartProbeHandler.daily_hits = 0
        ChartProbeHandler.session_hits = 0
        ChartProbeHandler.history_hits = 0
        self.httpd = ThreadingHTTPServer(('127.0.0.1', 0), ChartProbeHandler)
        self.httpd.allow_reuse_address = True
        self.httpd.daemon_threads = True
        self.port = self.httpd.server_address[1]
        self.origin = f'http://127.0.0.1:{self.port}/'
        self.mac = self.origin  # no ?demo=1 → Mac-shaped shell
        self.demo = self.origin + '?demo=1'
        Thread = __import__('threading').Thread
        Thread(target=self.httpd.serve_forever, daemon=True).start()
        time.sleep(0.15)

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()

    def _open_mac(self, page):
        page.route(
            '**/*',
            lambda route: route.continue_()
            if route.request.url.startswith(self.origin)
            else route.abort(),
        )
        page.add_init_script(
            '''() => {
              localStorage.setItem("md-guided-demo-seen","1");
              localStorage.setItem("md-reborn-design-v28", JSON.stringify({enabled:false}));
              // Line series keeps 1D available (candles / Professional bump 1D→1M).
              localStorage.setItem("md-look-series","line");
            }'''
        )
        # Signal Home is the Mac desk surface: Look43 owns the visible 1D/1M/1Y
        # controls and remounts #main-chart-panel (with #chart-mac-status) there.
        page.goto(self.mac + '?edition=signal', wait_until='domcontentloaded', timeout=120000)
        _poll(
            page,
            '''() => typeof changeView === "function"
                 && typeof setChartRange === "function"
                 && typeof openStock === "function"
                 && typeof ChartResearch !== "undefined"
                 && typeof MarketDeskChartProbe !== "undefined"
                 && document.documentElement.dataset.demoMode !== "true"''',
            timeout_ms=90000,
        )
        page.evaluate(
            '''() => {
              if (typeof E !== "undefined") E.forecastEnabled = false;
              const cb = document.getElementById("chart-show-forecast");
              if (cb) cb.checked = false;
              // Same path as clicking a watch row on the Mac desk.
              if (typeof openStock === "function") openStock("AAPL");
              else { setSelected("AAPL"); changeView("home"); }
            }'''
        )
        _poll(
            page,
            '''() => {
              const home = document.querySelector(".view.active")?.id === "view-home"
                || document.getElementById("home43-chart")?.contains(document.getElementById("main-chart-panel"));
              const look = document.querySelector('.look43-ranges button[data-look-range="1D"]');
              const panel = document.getElementById("chart-mac-status");
              return home && panel && !panel.hidden
                && look && look.getClientRects().length > 0;
            }''',
            timeout_ms=60000,
        )
        # Wait for the first chart load to finish so range clicks are not ignored mid-flight.
        _poll(
            page,
            '''() => {
              const probe = window.MarketDeskChartProbe?.state?.() || {};
              const panel = document.getElementById("chart-mac-status");
              return panel && !panel.hidden
                && probe.points > 2
                && probe.chartSource
                && !/^Loading/i.test(probe.chartSource)
                && !document.querySelector(".chart-wrap.is-updating");
            }''',
            timeout_ms=90000,
        )

    def _click_range(self, page, rng: str):
        # Playwright .click() on a visible control — fails if an overlay intercepts.
        look = page.locator(f'.look43-ranges button[data-look-range="{rng}"]')
        classic = page.locator(f'#overview-ranges button[data-range="{rng}"]')
        target = None
        if look.count() and look.first.is_visible():
            target = look.first
        elif classic.count() and classic.first.is_visible():
            target = classic.first
        self.assertIsNotNone(target, f'no visible range button for {rng}')
        target.scroll_into_view_if_needed()
        target.click(timeout=15000)
        _poll(
            page,
            f'''() => {{
              const panel = document.getElementById("chart-mac-status");
              const rangeEl = document.getElementById("chart-mac-range");
              const src = document.getElementById("chart-mac-source");
              const updating = !!document.querySelector(".chart-wrap.is-updating");
              const probe = window.MarketDeskChartProbe?.state?.() || {{}};
              return panel && !panel.hidden
                && rangeEl && rangeEl.textContent === "{rng}"
                && src && src.textContent && !/^Loading/i.test(src.textContent)
                && !updating
                && probe.range === "{rng}";
            }}''',
            timeout_ms=60000,
        )

    def _chart_state(self, page):
        return page.evaluate(
            '''() => {
              const probe = window.MarketDeskChartProbe?.state?.() || {};
              return {
                demo: probe.demo ?? (document.documentElement.dataset.demoMode === "true"),
                range: probe.range || "",
                chartSource: probe.chartSource || "",
                points: probe.points || 0,
                segments: probe.segments || 0,
                gaps: probe.gaps || 0,
                macHidden: document.getElementById("chart-mac-status")?.hidden ?? null,
                macRange: document.getElementById("chart-mac-range")?.textContent || "",
                macSource: document.getElementById("chart-mac-source")?.textContent || "",
                macFresh: document.getElementById("chart-mac-freshness")?.textContent || "",
                macGaps: document.getElementById("chart-mac-gaps")?.textContent || "",
                macNotice: document.getElementById("chart-mac-notice")?.textContent || "",
                retryHidden: document.getElementById("chart-mac-retry")?.hidden ?? null,
                overviewSource: document.getElementById("overview-chart-source")?.textContent || "",
              };
            }'''
        )

    def test_mac_aapl_range_switch_reload_retry_and_gap(self):
        """Fixture Mac desk: 1D→1M→1Y, reload parity, Retry after one fail, 1D gap not joined."""
        with sync_playwright() as pw:
            browser = _launch(pw)
            page = browser.new_page(viewport={'width': 1400, 'height': 900})
            self._open_mac(page)

            # 1D first — gapped Massive session minutes (fixture).
            self._click_range(page, '1D')
            state = self._chart_state(page)
            self.assertFalse(state['demo'])
            self.assertFalse(state['macHidden'])
            self.assertEqual(state['macRange'], '1D')
            self.assertIn('MASSIVE', state['macSource'])
            self.assertGreaterEqual(state['points'], 10)
            self.assertGreaterEqual(state['segments'], 2, state)
            self.assertGreaterEqual(state['gaps'], 1, state)
            self.assertRegex(state['macGaps'], r'gap', state)
            # Chart must not treat the hole as one continuous segment.
            self.assertNotEqual(state['segments'], 1, 'gapped 1D must not draw as one segment')

            self._click_range(page, '1M')
            state = self._chart_state(page)
            self.assertEqual(state['macRange'], '1M')
            self.assertRegex(state['macSource'], r'MASSIVE|EOD|DAILY', state)
            self.assertGreater(state['points'], 5)
            self.assertIn(state['macSource'].split(' ·')[0].strip()[:20], state['chartSource'] or state['macSource'])

            self._click_range(page, '1Y')
            before = self._chart_state(page)
            self.assertEqual(before['macRange'], '1Y')
            self.assertRegex(before['macSource'], r'MASSIVE|EOD|DAILY', before)
            self.assertTrue(before['chartSource'])
            # Source label on panel agrees with series source.
            self.assertIn(
                before['macSource'].replace(' · AS OF', '').split(' ·')[0][:12],
                before['chartSource'] + before['macSource'],
            )

            nav_before = page.evaluate('() => performance.getEntriesByType("navigation").length')
            page.reload(wait_until='domcontentloaded', timeout=120000)
            _poll(
                page,
                '''() => typeof openStock === "function"
                     && typeof setChartRange === "function"
                     && document.documentElement.dataset.demoMode !== "true"''',
                timeout_ms=90000,
            )
            page.evaluate(
                '''() => {
                  if (typeof E !== "undefined") {
                    E.forecastEnabled = false;
                    // Drop any boot-time empty/error candle cache so 1Y reloads Massive fixtures.
                    if (E.candles && typeof E.candles.clear === "function") E.candles.clear();
                    if (typeof historyRevision === "number") historyRevision++;
                  }
                  const cb = document.getElementById("chart-show-forecast");
                  if (cb) cb.checked = false;
                  if (typeof openStock === "function") openStock("AAPL");
                  else { setSelected("AAPL"); changeView("home"); }
                }'''
            )
            _poll(
                page,
                '''() => {
                  const look = document.querySelector('.look43-ranges button[data-look-range="1Y"]');
                  const panel = document.getElementById("chart-mac-status");
                  const probe = window.MarketDeskChartProbe?.state?.() || {};
                  return panel && !panel.hidden && look && look.getClientRects().length > 0
                    && probe.points > 2
                    && probe.chartSource
                    && !/^Loading/i.test(probe.chartSource)
                    && !document.querySelector(".chart-wrap.is-updating");
                }''',
                timeout_ms=90000,
            )
            self._click_range(page, '1Y')
            try:
                _poll(
                    page,
                    '''() => {
                      const probe = window.MarketDeskChartProbe?.state?.() || {};
                      const src = document.getElementById("chart-mac-source")?.textContent || "";
                      return probe.range === "1Y" && probe.points > 5
                        && /MASSIVE|EOD|DAILY/i.test(src);
                    }''',
                    timeout_ms=90000,
                )
            except AssertionError as err:
                raise AssertionError(f'{err}\nstate={self._chart_state(page)!r}') from err
            after = self._chart_state(page)
            self.assertEqual(after['macRange'], '1Y')
            self.assertRegex(after['macSource'], r'MASSIVE|EOD|DAILY', after)
            self.assertGreater(after['points'], 5)
            self.assertEqual(
                after['macSource'].split('·')[0].strip(),
                before['macSource'].split('·')[0].strip(),
            )

            # Block daily history, then Retry without reload once the fixture unblocks.
            ChartProbeHandler.daily_blocked = True
            page.evaluate('() => chartMacRetry()')
            _poll(
                page,
                '''() => {
                  const retry = document.getElementById("chart-mac-retry");
                  const rangeEl = document.getElementById("chart-mac-range");
                  const probe = window.MarketDeskChartProbe?.state?.() || {};
                  return rangeEl && rangeEl.textContent === "1Y"
                    && retry && !retry.hidden
                    && probe.points === 0;
                }''',
                timeout_ms=60000,
            )
            nav_mid = page.evaluate('() => performance.getEntriesByType("navigation").length')
            ChartProbeHandler.daily_blocked = False
            # Real Playwright click — fails if Retry is covered or still display-hidden.
            retry = page.locator('#chart-mac-retry')
            retry.scroll_into_view_if_needed()
            self.assertTrue(retry.is_visible(), 'Retry chart load must be visible before click')
            retry.click(timeout=15000)
            _poll(
                page,
                '''() => {
                  const retry = document.getElementById("chart-mac-retry");
                  const probe = window.MarketDeskChartProbe?.state?.() || {};
                  return probe.points > 5
                    && document.getElementById("chart-mac-range")?.textContent === "1Y"
                    && (!retry || retry.hidden)
                    && /MASSIVE|EOD|DAILY/i.test(document.getElementById("chart-mac-source")?.textContent || "");
                }''',
                timeout_ms=60000,
            )
            nav_after = page.evaluate('() => performance.getEntriesByType("navigation").length')
            self.assertEqual(nav_after, nav_mid, 'Retry must not reload the page')
            self.assertGreaterEqual(nav_mid, nav_before)
            recovered = self._chart_state(page)
            self.assertGreater(recovered['points'], 5, recovered)
            self.assertTrue(recovered['retryHidden'], recovered)
            browser.close()

    def test_public_demo_chart_tip_matches_main_wording(self):
        """Public ?demo=1 keeps main Close tip wording; Mac panel stays hidden."""
        with sync_playwright() as pw:
            browser = _launch(pw)
            page = browser.new_page(viewport={'width': 1400, 'height': 900})
            page.route(
                '**/*',
                lambda route: route.continue_()
                if route.request.url.startswith(self.origin)
                else route.abort(),
            )
            page.add_init_script(
                '''() => {
                  localStorage.setItem("md-guided-demo-seen","1");
                  localStorage.setItem("md-reborn-design-v28", JSON.stringify({enabled:false}));
                }'''
            )
            page.goto(self.demo, wait_until='domcontentloaded', timeout=120000)
            _poll(
                page,
                '''() => document.documentElement.dataset.demoMode === "true"
                     && typeof setChartRange === "function"
                     && typeof ChartResearch !== "undefined"''',
                timeout_ms=90000,
            )
            page.evaluate(
                '''() => {
                  if (typeof E !== "undefined") E.forecastEnabled = false;
                  const cb = document.getElementById("chart-show-forecast");
                  if (cb) cb.checked = false;
                  return changeView("overview");
                }'''
            )
            _poll(
                page,
                '''() => document.querySelector(".view.active")?.id === "view-overview"''',
                timeout_ms=30000,
            )
            # Public demo uses bundled snapshot via cloud-host — force 1Y and wait for points.
            page.evaluate(
                '''async () => {
                  if (window.MarketDeskHost?.whenSnapshotReady) await MarketDeskHost.whenSnapshotReady();
                  return setChartRange("1Y");
                }'''
            )
            # Desk chrome may remount the panel (overview → home → desk-chart-mount).
            # Wait until the canvas has a real on-screen box before hovering.
            _poll(
                page,
                '''() => {
                  const probe = window.MarketDeskChartProbe?.state?.() || {};
                  const canvas = document.getElementById("overview-chart");
                  if (!canvas || !(probe.demo === true && probe.points > 2)) return false;
                  if (document.querySelector(".chart-wrap.is-updating")) return false;
                  const rect = canvas.getBoundingClientRect();
                  return rect.width > 40 && rect.height > 40;
                }''',
                timeout_ms=90000,
            )
            state = self._chart_state(page)
            self.assertTrue(state['demo'])
            self.assertTrue(state['macHidden'], 'Mac status panel must stay hidden on public demo')

            # drawChart uses bare Chart43?.… — ensure a declared global so tip paint cannot throw.
            page.evaluate(
                '''() => {
                  if (typeof window.Chart43 === "undefined") window.Chart43 = null;
                }'''
            )
            canvas = page.locator('#overview-chart')
            canvas.scroll_into_view_if_needed()
            self.assertTrue(canvas.is_visible(), 'overview chart canvas must be visible for crosshair')
            box = canvas.bounding_box()
            self.assertTrue(box and box['width'] > 40 and box['height'] > 40, box)
            # Hover the left price pane (not a forecast gutter) with a real Playwright pointer.
            canvas.hover(position={'x': min(120, box['width'] * 0.18), 'y': box['height'] * 0.4})
            tip_state = _poll(
                page,
                '''() => {
                  const tip = document.getElementById("overview-tooltip");
                  if (!tip || tip.classList.contains("hidden")) return null;
                  const text = (tip.textContent || "").trim();
                  return text ? { text, hidden: false } : null;
                }''',
                timeout_ms=15000,
            )
            text = tip_state.get('text') or ''
            self.assertTrue(text, 'crosshair tooltip must appear on public demo chart')
            self.assertRegex(text, r'Close ·|O .* · H .* · L .* · C ', tip_state)
            self.assertNotRegex(text, r'^Price · .* · Time ·', tip_state)
            # Source chrome must not expose Mac-only free-feed 1D wording on demo 1Y.
            self.assertNotRegex(
                (state['overviewSource'] or '') + (state['macNotice'] or ''),
                r'FREE FEED HAS NO LIVE 1D',
            )
            visible_mac = page.evaluate(
                '() => { const el = document.getElementById("chart-mac-status"); return Boolean(el && !el.hidden); }'
            )
            self.assertFalse(visible_mac)
            browser.close()


if __name__ == '__main__':
    unittest.main()
