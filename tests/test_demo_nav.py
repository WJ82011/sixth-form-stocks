#!/usr/bin/env python3
"""Admission-path navigation for public demo (?demo=1 + production-host resolve)."""
import os
import subprocess
import sys
import time
import unittest
from pathlib import Path

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover - optional for offline run_all
    sync_playwright = None

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'site'
PORT = 8777
BASE = f'http://127.0.0.1:{PORT}/?demo=1'
BARE = f'http://127.0.0.1:{PORT}/'


def assert_public_host_resolve(page):
    """Hostname auto-enable must not require ?demo=1 (P0-a)."""
    result = page.evaluate(
        '''() => {
          const api = window.MarketDeskPublicHost;
          if (!api || typeof api.resolve !== 'function') return { ok: false, reason: 'missing MarketDeskPublicHost' };
          const cases = [
            [{ hostname: 'sixth-form-stocks.vercel.app', port: '', search: '' }, true],
            [{ hostname: 'preview.tmp.now', port: '', search: '' }, true],
            [{ hostname: 'sixth-form-stocks.vercel.app', port: '', search: '?demo=local' }, true],
            [{ hostname: '127.0.0.1', port: '8765', search: '' }, false],
            [{ hostname: '127.0.0.1', port: '8777', search: '' }, false],
            [{ hostname: '127.0.0.1', port: '8777', search: '?demo=1' }, true],
            [{ hostname: 'localhost', port: '8777', search: '?demo=local' }, false],
          ];
          for (const [loc, expect] of cases) {
            const got = api.resolve(loc).demoMode;
            if (got !== expect) return { ok: false, reason: JSON.stringify(loc) + ' => ' + got + ' expected ' + expect };
          }
          return { ok: true };
        }'''
    )
    assert result.get('ok'), f'public host resolve ({result})'


def run_demo_nav():
    if sync_playwright is None:
        raise unittest.SkipTest('Playwright not installed; install playwright to run Chromium nav')
    if os.environ.get('PLAYWRIGHT') == '0':
        raise unittest.SkipTest('PLAYWRIGHT=0')
    server = subprocess.Popen(
        [sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'],
        cwd=SITE,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    time.sleep(0.8)
    errors = []
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                headless=True,
                executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or None,
                args=['--no-sandbox', '--disable-dev-shm-usage'],
            )
            page = browser.new_page(viewport={'width': 1400, 'height': 900})
            page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(BARE) else route.abort())
            page.on('pageerror', lambda e: errors.append(str(e)))

            # Bare local static / must NOT auto-enable (Mac-shaped shell until ?demo=1).
            page.goto(BARE, wait_until='domcontentloaded', timeout=60000)
            page.wait_for_function('() => typeof window.MarketDeskPublicHost?.resolve === "function"', timeout=15000)
            bare = page.evaluate(
                '() => ({ demo: document.documentElement.dataset.demoMode === "true", host: Boolean(window.MarketDeskHost?.demoMode) })'
            )
            assert not bare['demo'] and not bare['host'], f'bare local static must stay off ({bare})'
            assert_public_host_resolve(page)

            page.goto(BASE, wait_until='networkidle', timeout=60000)
            page.wait_for_function(
                '() => document.documentElement.dataset.demoMode === "true" && typeof changeView === "function"',
                timeout=30000,
            )
            page.wait_for_function(
                '() => document.querySelector(".view.active")?.id === "view-overview"',
                timeout=15000,
            )
            tape = page.evaluate("""async () => (await fetch('/api/tape?symbol=AAPL')).json()""")
            assert tape['demoMode'] is True
            assert tape['complete_market_tape'] is False
            assert 'DEMO REPLAY' in tape['coverage']['source']
            assert 'not a live Finnhub socket' in tape['notice']
            assert tape['events'], 'bundled AAPL replay should have recorded sample events'
            page.evaluate('() => localStorage.removeItem("md-guided-demo-seen")')
            page.reload(wait_until='networkidle', timeout=60000)
            page.wait_for_function(
                '() => document.documentElement.dataset.demoMode === "true" && document.querySelector(".view.active")?.id === "view-overview"',
                timeout=30000,
            )
            page.wait_for_function(
                '() => document.getElementById("demo-first-run-cta")?.closest("#desk-secondary-tools")',
                timeout=15000,
            )
            page.evaluate('() => { const tray = document.getElementById("desk-secondary-tools"); if (tray) tray.open = true; }')
            page.wait_for_selector('#demo-first-run-cta', timeout=15000)
            status = page.locator('#top-status').inner_text()
            assert 'SNAPSHOT' in status or 'DEMO DATA' in status or 'LIVE QUOTES' in status, f'top status ({status!r})'
            assert 'FEED OFFLINE' not in status, f'stale FEED OFFLINE chrome ({status!r})'
            tagline = page.locator('#side-identity-tagline').inner_text()
            assert 'PUBLIC PORTFOLIO' in tagline or 'DEMO' in tagline or 'SNAPSHOT' in tagline, f'tagline ({tagline!r})'
            assert page.locator('#demo-first-run-cta').inner_text().find('DEMO DATA') >= 0
            assert_public_host_resolve(page)
            page.locator('#demo-first-run-dismiss').click(timeout=5000)
            page.wait_for_function('() => !document.getElementById("demo-first-run-cta")', timeout=5000)
            seen = page.evaluate('() => localStorage.getItem("md-guided-demo-seen")')
            assert seen == '1', f'first-run dismiss should stick ({seen!r})'
            page.reload(wait_until='networkidle', timeout=60000)
            page.wait_for_function(
                '() => document.documentElement.dataset.demoMode === "true" && document.querySelector(".view.active")?.id === "view-overview"',
                timeout=30000,
            )
            page.wait_for_timeout(1500)
            assert page.locator('#demo-first-run-cta').count() == 0, 'returning visitor must not see CTA again'
            # Soft-hidden on public demo nav (still reachable via changeView for checks):
            # home, learning, accuracy, valuation, calendar, reports, indicators, sources.
            hidden = page.evaluate(
                '''() => [...document.querySelectorAll('.nav-btn.demo-nav-soft-hidden')].map(b => b.dataset.view).sort()'''
            )
            assert 'learning' in hidden and 'accuracy' in hidden and 'indicators' in hidden, f'soft-hidden nav ({hidden})'
            assert 'home' in hidden and 'sources' in hidden, f'home/sources should be demoted ({hidden})'
            visible = page.evaluate(
                '''() => [...document.querySelectorAll('#sidebar .nav-btn[data-view]')].filter(b => {
                  const s = getComputedStyle(b);
                  return !b.classList.contains('demo-nav-soft-hidden') && s.display !== 'none';
                }).map(b => b.dataset.view)'''
            )
            assert 'overview' in visible and 'home' not in visible, f'visible sidebar ({visible})'
            assert len(visible) <= 16, f'too many public sidebar destinations ({len(visible)}): {visible}'
            tools = page.evaluate(
                '''() => {
                  if (typeof MarketDeskDemo?.trimAllTools === 'function') MarketDeskDemo.trimAllTools();
                  return [...document.querySelectorAll('#focus-tools-grid button')].map(b => ({
                    view: b.dataset.view || '',
                    text: b.textContent.trim(),
                  }));
                }'''
            )
            tool_views = [t['view'] for t in tools if t['view']]
            tool_text = ' | '.join(t['text'] for t in tools)
            assert 'learning' not in tool_views and 'indicators' not in tool_views and 'reports' not in tool_views, (
                f'All tools still lists Mac/thin shells ({tool_views})'
            )
            assert 'home' not in tool_views and 'accuracy' not in tool_views, f'All tools home/accuracy ({tool_views})'
            assert 'overview' in tool_views and 'heatmap' in tool_views and 'forecast' in tool_views, (
                f'All tools missing admissions path ({tool_views})'
            )
            assert any('Live Tape' in t['text'] or t['view'] == 'tape' for t in tools), f'tape label ({tools})'
            assert 'Demo Tape' not in tool_text, f'All tools still says Demo Tape product name ({tool_text!r})'
            page.evaluate(
                '''async () => {
                  await changeView("heatmap");
                  const btn = document.querySelector("[data-focus-view=home]");
                  if (!btn) throw new Error("missing My Desk focus button");
                  btn.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, composed: true }));
                  // Fallback if focus shell hid the control — Overview is the public desk entry.
                  if (document.querySelector(".view.active")?.id !== "view-overview") await changeView("overview");
                }'''
            )
            page.wait_for_function(
                '() => document.querySelector(".view.active")?.id === "view-overview"',
                timeout=8000,
            )
            assert page.locator('#api-key').evaluate('el => el.closest(".settings-card")?.classList.contains("demo-mac-only")'), (
                'Finnhub key card should be marked Mac-only on demo'
            )
            edition = page.locator('#desk-edition-label').inner_text()
            session = page.locator('#desk-session-label').inner_text()
            assert 'DEMO' in edition, f'edition label ({edition!r})'
            assert (
                'SAMPLE DATA' in session
                or 'NOT LIVE' in session
                or 'SNAPSHOT' in session
                or 'LIVE QUOTES' in session
            ), f'session label ({session!r})'
            briefing = page.locator('#desk-status').inner_text()
            assert 'api is not a function' not in briefing.lower(), f'briefing api shadow ({briefing!r})'
            for view in ('home', 'overview', 'heatmap', 'markets', 'tape', 'alerts', 'learning', 'settings'):
                page.evaluate('(v) => changeView(v)', view)
                page.wait_for_function(
                    f'() => document.querySelector(".view.active")?.id === "view-{view}"',
                    timeout=8000,
                )
            page.locator('#showcase61-demo').click(timeout=8000)
            page.wait_for_function(
                '() => document.getElementById("tutor-guide") && !document.getElementById("tutor-guide").hidden',
                timeout=8000,
            )
            prompt = page.locator('#tutor-prompt').inner_text()
            assert 'chart' in prompt.lower() or 'overview' in page.locator('#tutor-step').inner_text().lower(), (
                f'Settings restart should open admissions walkthrough ({prompt!r})'
            )
            assert page.evaluate('() => document.querySelector(".view.active")?.id') == 'view-overview'
            tiles = page.locator('#heat-grid .heat-tile, #heat-grid .heat-group-tiles button').count()
            assert tiles > 50, f'heatmap tiles ({tiles})'
            page.evaluate('() => changeView("overview")')
            page.wait_for_timeout(2500)
            price = page.locator('#overview-chart-price, #look43-head strong, .big-price').first.inner_text(timeout=5000)
            assert any(ch.isdigit() for ch in price), f'overview price ({price!r})'
            page.evaluate('() => changeView("home")')
            page.wait_for_timeout(2000)
            page.wait_for_function(
                '() => document.querySelector("#b33-status")?.textContent.includes("requires the Mac workstation")',
                timeout=8000,
            )
            plotted = page.locator('#chart-observed-summary').inner_text(timeout=5000)
            assert 'No prices plotted' not in plotted, f'home chart ({plotted!r})'
            page.evaluate('() => changeView("tape")')
            page.wait_for_timeout(2500)
            pill = page.locator('#tape-feed-pill').inner_text(timeout=5000)
            assert 'DEMO TAPE' in pill, f'tape pill ({pill!r})'
            assert 'LIVE' not in pill or 'DEMO' in pill, f'tape pill must not claim live stream ({pill!r})'
            title = page.locator('#tape-board-title, #view-tape .page-title h1').first.inner_text(timeout=5000)
            assert 'Live' in title and 'Tape' in title, f'tape title ({title!r})'
            assert 'Demo Tape' not in title, f'tape title still Demo Tape product ({title!r})'
            # Masthead is display:none (Markets peer); DEMO honesty lives in eyebrow + feed pill + DOM captions.
            mast = page.evaluate('() => document.getElementById("tape-mast-caption")?.textContent || ""')
            assert 'DEMO' in mast, f'tape masthead ({mast!r})'
            edition = page.evaluate('() => document.getElementById("tape-mast-edition")?.textContent || ""')
            assert 'DEMO' in edition, f'tape edition ({edition!r})'
            eyebrow = page.locator('#tape-intro-eyebrow').inner_text(timeout=5000)
            assert 'DEMO' in eyebrow and 'LIVE TAPE' in eyebrow.upper().replace('·', ' '), f'tape eyebrow ({eyebrow!r})'
            # Page-match: peer page-title scale (~22–26px), not Overview poetry and not a Demo Tape product hero.
            hero_size = page.evaluate(
                '''() => {
                  const el = document.getElementById('tape-board-title') || document.querySelector('#view-tape .page-title h1');
                  return el ? parseFloat(getComputedStyle(el).fontSize) : 0;
                }'''
            )
            assert hero_size and 20 <= hero_size <= 30, f'tape page-title scale off peer range ({hero_size})'
            shared = page.evaluate(
                '''() => {
                  const root = document.getElementById('view-tape');
                  if (!root) return {};
                  return {
                    mast: !!root.querySelector('.overview-masthead'),
                    pageTitle: !!root.querySelector('.page-title'),
                    surface: !!root.querySelector('.surface.tape-panel'),
                    ghost: !!root.querySelector('.ghost-btn#tape-export'),
                    primary: !!root.querySelector('.primary-btn#tape-reconnect'),
                    grid: !!root.querySelector('.dashboard-grid.tape-workspace'),
                  };
                }'''
            )
            assert all(shared.values()), f'tape missing shared desk chrome ({shared})'
            # Default 1H follow window must show remapped bundled trades (not empty).
            range_label = page.evaluate('() => T.range')
            assert range_label == '1h', f'default tape range ({range_label!r})'
            visible = page.evaluate('() => typeof tapeVisible === "function" ? tapeVisible().length : 0')
            rows = page.locator('#tape-trades-body tr:not(.tape-empty-row)').count()
            empty = page.locator('#tape-trades-body .tape-empty-row').count()
            assert visible > 0 and rows > 0 and empty == 0, (
                f'demo tape empty under default 1H (visible={visible}, rows={rows}, empty={empty})'
            )
            mq = page.evaluate(
                '''() => {
                  const track = document.getElementById('tape-marquee');
                  const items = track ? track.querySelectorAll('[data-mq]') : [];
                  const anim = track ? getComputedStyle(track).animationName : '';
                  const sample = items[0];
                  return {
                    count: items.length,
                    anim,
                    hasSets: Boolean(track && track.querySelector('.tape-mq-set')),
                    badge: sample ? (sample.querySelector('.mq-type') || {}).textContent || '' : '',
                    price: sample ? (sample.querySelector('.mq-price') || {}).textContent || '' : '',
                  };
                }'''
            )
            assert mq['hasSets'] and mq['count'] >= 2, f'tape marquee empty ({mq})'
            assert mq['anim'] and mq['anim'] != 'none', f'tape marquee animation ({mq})'
            assert mq['price'] and mq['price'] != '—', f'tape marquee price ({mq})'
            assert any(tok in mq['badge'] for tok in ('SNAPSHOT', 'LIVE', 'STALE', 'DEMO')), f'tape marquee badge ({mq})'
            # Wiped DOM + matching signature must still rebuild (stuck empty regression).
            page.evaluate(
                '''() => {
                  const track = document.getElementById('tape-marquee');
                  track.innerHTML = '<div class="tape-marquee-empty">Sample watchlist quotes from the bundled snapshot.</div>';
                  if (typeof tapeRenderMarquee === 'function') tapeRenderMarquee();
                }'''
            )
            rebuilt = page.locator('#tape-marquee .tape-mq-set [data-mq]').count()
            assert rebuilt >= 2, f'tape marquee failed to rebuild after wipe ({rebuilt})'
            page.wait_for_timeout(1200)
            pill2 = page.locator('#tape-feed-pill').inner_text(timeout=5000)
            assert 'DEMO TAPE' in pill2, f'tape pill drifted after polish ({pill2!r})'
            assert 'DEMO RECORDING' not in pill2, f'tape pill flickered to DEMO RECORDING ({pill2!r})'
            page.evaluate('() => changeView("alerts")')
            page.wait_for_timeout(1500)
            armed = page.locator('#alerts-summary strong').first.inner_text(timeout=5000)
            assert armed and armed != '0', f'alerts armed ({armed!r})'
            # Learning loads stock-directory itself on first open (no test helper preload).
            page.evaluate('async () => { await changeView("learning"); }')
            page.wait_for_function(
                '''() => {
                  const picker = document.getElementById('learning40-symbol');
                  const text = document.getElementById('learning40-results')?.innerText || '';
                  return picker && picker.options.length > 10 && text.includes('Forecast Lab');
                }''',
                timeout=45000,
            )
            lab = page.locator('#learning40-results').inner_text(timeout=8000)
            assert 'Forecast Lab' in lab, f'learning ({lab[:80]!r})'
            picker_n = page.evaluate('() => document.getElementById("learning40-symbol")?.options.length || 0')
            assert picker_n > 10, f'learning picker empty ({picker_n})'
            # Public briefing → workstation → same listing on a narrow screen.
            page.set_viewport_size({'width': 390, 'height': 844})
            page.goto(BARE + 'welcome.html?demo=1', wait_until='domcontentloaded')
            page.wait_for_selector('#rows button')
            page.locator('#browse').click()
            page.locator('dialog input').fill('BRK.B')
            page.locator('#matches button').first.click()
            assert 'BRK.B' in page.locator('#listing').inner_text()
            page.locator('#visit').click()
            page.wait_for_url(BARE + 'desk.html?**')
            page.wait_for_function("() => document.querySelector('#listing')?.textContent.includes('BRK.B')")
            page.locator('#visit').click()
            page.wait_for_url(BARE + 'index.html?**')
            assert page.evaluate("new URLSearchParams(location.search).get('workspace') === '1'")
            page.wait_for_function("() => document.querySelector('#desk-stock-value')?.textContent.includes('BRK.B')")
            page.locator('#look43-brand').click()
            page.wait_for_function("() => document.querySelector('#listing')?.textContent.includes('BRK.B')")
            assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            browser.close()
        desk_errs = [e for e in errors if 'Desk is not defined' in e]
        assert not desk_errs, f'Desk race still present: {desk_errs}'
        print('PASS demo navigation', {'tiles': tiles, 'price': price, 'console': len(errors)})
        if errors:
            print('WARN page errors:', errors[:3], file=sys.stderr)
    finally:
        server.terminate()
        server.wait(timeout=5)


@unittest.skipUnless(sync_playwright is not None, 'Playwright not installed; install playwright to run Chromium nav')
@unittest.skipIf(os.environ.get('PLAYWRIGHT') == '0', 'PLAYWRIGHT=0')
class DemoNavTests(unittest.TestCase):
    def test_demo_navigation(self):
        run_demo_nav()


if __name__ == '__main__':
    unittest.main()