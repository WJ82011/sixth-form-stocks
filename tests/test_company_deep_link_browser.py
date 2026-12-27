#!/usr/bin/env python3
"""Chromium smoke for public ?company= deep links (BF.B listings-only, unknown ticker notice)."""
from __future__ import annotations

import os
import subprocess
import sys
import time
import unittest
from pathlib import Path

try:
    from playwright.sync_api import sync_playwright
except ImportError:  # pragma: no cover
    sync_playwright = None

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'site'
PORT = 8778
BASE = f'http://127.0.0.1:{PORT}/?demo=1'


@unittest.skipUnless(sync_playwright is not None, 'Playwright not installed')
@unittest.skipIf(os.environ.get('PLAYWRIGHT') == '0', 'PLAYWRIGHT=0')
class CompanyDeepLinkBrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = subprocess.Popen(
            [sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'],
            cwd=SITE,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        time.sleep(0.8)

    @classmethod
    def tearDownClass(cls):
        cls.server.terminate()
        cls.server.wait(timeout=5)

    def _open_desk(self, page, query: str):
        page.route(
            '**/*',
            lambda route: route.continue_() if route.request.url.startswith(BASE.split('?')[0]) else route.abort(),
        )
        page.goto(BASE + query, wait_until='domcontentloaded', timeout=120000)
        page.wait_for_function('() => E?.initialised === true', timeout=90000)

    def test_company_bf_b_direct_link(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                headless=True,
                executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or None,
                args=['--no-sandbox', '--disable-dev-shm-usage'],
            )
            page = browser.new_page(viewport={'width': 1280, 'height': 900})
            self._open_desk(page, '&company=BF.B')
            page.wait_for_function(
                '''() => E.selected === "BF.B"
                     && document.querySelector("#desk-stock-value")?.textContent.includes("BF.B")''',
                timeout=60000,
            )
            hero = page.locator('#desk-quote-hero .desk-price, .hero-price, #overview-chart-name').first
            text = page.locator('#view-home, #view-overview').first.inner_text(timeout=5000)
            self.assertIn('BF.B', text)
            self.assertRegex(text, r'—|Unavailable|NO DATA|No saved price|Waiting', text[:500])
            page.wait_for_function(
                """() => {
                    const note = document.querySelector("#overview-chart-note, #overview-chart-source")?.innerText;
                    return note && !note.includes("Loading recorded prices");
                }""", timeout=15000,
            )
            note = page.locator('#overview-chart-note, #overview-chart-source').first.inner_text(timeout=5000)
            self.assertRegex(note, r'No recorded prices|No prices plotted|AWAITING|Unavailable', note)
            browser.close()

    def test_company_unknown_ticker_notice(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                headless=True,
                executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or None,
                args=['--no-sandbox', '--disable-dev-shm-usage'],
            )
            page = browser.new_page(viewport={'width': 1280, 'height': 900})
            self._open_desk(page, '&company=ZZZZTOP')
            page.wait_for_function(
                '''() => {
                  const banner = document.getElementById("global-alert")?.textContent || "";
                  return banner.includes("ZZZZTOP") && E.selected === "AAPL";
                }''',
                timeout=60000,
            )
            banner = page.locator('#global-alert').inner_text(timeout=5000)
            self.assertIn('ZZZZTOP', banner)
            self.assertNotEqual(page.evaluate('() => E.selected'), 'ZZZZTOP')
            browser.close()

    def test_workspace_mobile_dark_mode(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or None)
            page = browser.new_page(viewport={'width': 390, 'height': 844}, color_scheme='dark', reduced_motion='reduce')
            page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE.split('?')[0]) else r.abort())
            page.goto(BASE.split('?')[0] + 'index.html?demo=1&workspace=1&section=intelligence',
                      wait_until='domcontentloaded')
            button = page.locator('#a34-load .primary-btn')
            button.wait_for()
            for width in [390, 320]:
                page.set_viewport_size({'width': width, 'height': 844})
                self.assertEqual(page.evaluate('document.documentElement.dataset.theme'), 'dark')
                self.assertEqual(page.evaluate('document.documentElement.scrollWidth'), width)
                self.assertGreaterEqual(button.bounding_box()['height'], 44)
                self.assertEqual(button.evaluate('el => getComputedStyle(el).color'), 'rgb(255, 255, 255)')
                self.assertIn('SNAPSHOT', page.inner_text('#desk-session-label').upper())
            browser.close()

    def test_workspace_reduced_motion(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or None)
            page = browser.new_page(viewport={'width': 320, 'height': 800}, reduced_motion='reduce')
            page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE.split('?')[0]) else r.abort())
            page.goto(BASE.split('?')[0] + 'desk.html?demo=1&company=AAPL')
            page.wait_for_selector('#extremes button')
            page.click('.ranges button[value="21"]')
            self.assertEqual(page.locator('#graph').evaluate('el => el.getAnimations().length'), 0)
            page.click('#visit')
            page.wait_for_selector('#research-nav button:enabled')
            page.click('#research-more')
            self.assertEqual(page.locator('#research-extra').evaluate('el => getComputedStyle(el).animationName'), 'none')
            page.click('[data-section=research]')
            page.wait_for_selector('#view-research.active')
            self.assertEqual(page.locator('#view-research').evaluate('el => el.getAnimations().length'), 0)
            browser.close()

    def test_workspace_mobile_navigation(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or None)
            for theme in ('dark', 'light'):
                page = browser.new_page(color_scheme=theme, viewport={'width': 320, 'height': 800})
                page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE.split('?')[0]) else r.abort())
                page.goto(BASE.split('?')[0] + 'index.html?demo=1&workspace=1', wait_until='domcontentloaded')
                page.wait_for_selector('#research-more:enabled')
                for width in (320, 390, 430, 720):
                    page.set_viewport_size({'width': width, 'height': 800})
                    self.assertFalse(page.is_visible('#look43-rail'))
                    page.click('#research-more')
                    self.assertTrue(page.is_visible('#research-extra'))
                    page.wait_for_function("""() => document.documentElement.scrollWidth <= innerWidth &&
                        document.querySelector("#research-extra").offsetWidth >= innerWidth * 0.85 &&
                        [...document.querySelectorAll('#research-nav button')].every(b => {
                            const r = b.getBoundingClientRect();
                            return r.left >= 0 && r.right <= innerWidth && r.height >= 44 && b.scrollWidth <= b.clientWidth + 1;
                        })""", timeout=3000)
                    page.keyboard.press('Escape')
                page.click('#research-more')
                page.click('#research-extra button:text-is("All tools")')
                page.wait_for_selector('#focus-tools-dialog[open]')
                page.keyboard.press('Escape')
                page.close()
            browser.close()

    def test_workspace_late_module_load(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or None)
            page = browser.new_page()
            page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE.split('?')[0]) else r.abort())
            page.goto(BASE.split('?')[0] + 'index.html?demo=1&workspace=1', wait_until='domcontentloaded')
            page.wait_for_selector('[data-section=news]:enabled')
            page.evaluate("""async () => {
                const load = MarketDeskViews.ensureView.bind(MarketDeskViews);
                const delayed = new Promise(resolve => window.releaseNews = resolve);
                MarketDeskViews.ensureView = async id => {
                    if (id === 'news') await delayed;
                    return load(id);
                };
                const open = id => document.querySelector('[data-section='+id+']').onclick();
                const news = open('news');
                await open('portfolio');
                releaseNews();
                await news;
            }""")
            self.assertTrue(page.is_visible('#view-portfolio.active'))
            self.assertIn('section=portfolio', page.url)
            browser.close()

    def test_workspace_interrupted_news(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or None)
            page = browser.new_page(viewport={'width': 390, 'height': 844})
            root = BASE.split('?')[0]
            page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(root) else r.abort())
            # Hold only the first News transition after commit, without timing sleeps.
            delay = """
                const originalPage = AppDesign.page;
                AppDesign.page = async (name, commit) => {
                    const done = originalPage(name, commit);
                    if (name === 'news' && !window.finishNews)
                        await new Promise(resolve => window.finishNews = resolve);
                    return done;
                };
            """
            page.route(root + 'design.js*', lambda r: r.fulfill(content_type='application/javascript',
                       body=(SITE / 'design.js').read_text(encoding='utf-8') + '\n' + delay))
            page.goto(root + 'index.html?demo=1&workspace=1&company=MSFT&section=news',
                      wait_until='domcontentloaded')
            page.wait_for_function("!!window.finishNews && E.view==='news'")
            self.assertTrue(page.is_visible('#research-nav'))
            self.assertFalse(page.is_visible('#look43-rail'))
            page.wait_for_selector('.lead-story')
            page.evaluate("window.scrollTo({top: 350, behavior: 'instant'})")
            page.wait_for_function('scrollY === 350')
            page.click('[data-section=overview]')
            page.wait_for_function("!location.search.includes('section=')")
            page.evaluate('finishNews()')
            page.click('#desk-stock-trigger')
            page.click('#desk-stock-list [data-symbol=AAPL]')
            page.wait_for_function("location.search.includes('company=AAPL')")
            page.go_back()
            page.wait_for_selector('#view-news.active')
            self.assertEqual(page.evaluate('E.selected'), 'MSFT')
            self.assertIn('company=MSFT', page.url)
            page.wait_for_function('scrollY === 350')
            page.go_forward()
            page.wait_for_selector('#view-overview.active')
            self.assertEqual(page.evaluate('E.selected'), 'AAPL')
            browser.close()

    def test_workspace_navigation(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or None)
            page = browser.new_page(viewport={'width': 320, 'height': 800})
            page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE.split('?')[0]) else r.abort())
            page.goto(BASE.split('?')[0] + 'index.html?demo=1&workspace=1&company=MSFT&section=news',
                      wait_until='domcontentloaded')
            page.wait_for_selector('#view-news.active')
            page.press('#research-more', 'Enter')
            page.wait_for_selector('#research-extra')
            page.keyboard.press('Escape')
            self.assertTrue(page.evaluate("document.activeElement.id === 'research-more'"))
            page.click('[data-section=overview]')
            page.wait_for_function("!location.search.includes('section=')")
            ranges = page.locator('#overview-ranges')
            for label in ('1hr', '24hrs'):
                button = ranges.get_by_role('button', name=label, exact=True)
                button.wait_for(state='visible')
                self.assertIn('desk-range-status-', button.get_attribute('aria-describedby'))
            page.click('#desk-stock-trigger')
            page.click('#desk-stock-list [data-symbol=AAPL]')
            page.wait_for_function("location.search.includes('company=AAPL')")
            page.go_back()
            page.wait_for_selector('#view-news.active')
            page.wait_for_function("E.selected==='MSFT'")
            page.go_forward()
            page.wait_for_selector('#view-overview.active')
            page.wait_for_function("E.selected==='AAPL'")
            page.click('#research-more')
            page.click('[data-section=company]')
            page.wait_for_function("location.search.includes('section=company')")
            page.reload(wait_until='domcontentloaded')
            page.wait_for_selector('#view-company.active')
            page.wait_for_selector('.company43-tabs[role="group"]')
            self.assertIsNone(page.get_attribute('body', 'aria-pressed'))
            self.assertEqual(page.locator('button[data-desk-mode][aria-pressed="true"]').count(), 1)
            self.assertEqual(page.get_attribute('#desk-movers', 'role'), 'group')
            self.assertEqual(page.evaluate('document.documentElement.scrollWidth'), 320)
            page.click('.look43-mast>a:last-of-type')
            self.assertIn('desk.html?company=AAPL', page.url)
            browser.close()

    def test_workspace_stories(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or None)
            page = browser.new_page(viewport={'width': 320, 'height': 800})
            page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE.split('?')[0]) else r.abort())
            page.goto(BASE.split('?')[0] + 'index.html?demo=1&workspace=1', wait_until='domcontentloaded')
            page.click('[data-section=news]')
            page.wait_for_selector('.lead-story')
            cards = page.locator('#news-content .news-card:visible')
            total = cards.count()
            self.assertGreater(total, 0)
            self.assertEqual(page.evaluate('document.documentElement.scrollWidth'), 320)
            page.fill('.news-toolbar input', 'no-match-for-this-text')
            self.assertEqual(cards.count(), 0)
            page.fill('.news-toolbar input', '')
            page.click('[data-news-filter=live]')
            self.assertEqual(cards.count(), 0)
            page.click('[data-news-filter=demo]')
            page.wait_for_selector('.lead-story')
            self.assertEqual(cards.count(), total)
            self.assertEqual(page.locator('.story-photo').count(), 1)
            browser.close()

    def test_news_reading_position(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or None)
            page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
            page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE.split('?')[0]) else r.abort())
            page.goto(BASE.split('?')[0] + 'index.html?demo=1&workspace=1&section=news',
                      wait_until='domcontentloaded')
            page.wait_for_selector('.lead-story')
            page.wait_for_function('() => history.state?.newsEntry')
            page.evaluate('window.scrollTo({top:550,behavior:"instant"})')
            page.wait_for_function('scrollY === 550')
            page.tap('#research-more')
            page.tap('[data-section=research]')
            page.wait_for_function("location.search.includes('section=research') && scrollY === 0")
            for attempt in range(2):
                if attempt:
                    page.go_forward()
                    page.wait_for_selector('#view-research.active')
                    page.wait_for_function('scrollY === 0')
                page.go_back()
                page.wait_for_selector('#view-news.active')
                page.wait_for_function('scrollY === 550')
            browser.close()

    def test_workspace_portfolio(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or None)
            page = browser.new_page(viewport={'width': 320, 'height': 800})
            page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE.split('?')[0]) else r.abort())
            page.goto(BASE.split('?')[0] + 'index.html?demo=1&workspace=1', wait_until='domcontentloaded')
            page.click('[data-section=portfolio]')
            page.wait_for_selector('.account-bar')
            page.click('.bar-head button[value=valueUSD]')
            self.assertEqual(page.locator('.account-bar').count(), page.locator('#v3-p-holdings tbody tr').count())
            self.assertEqual(page.evaluate('document.documentElement.scrollWidth'), 320)
            page.evaluate("""renderWorkspacePortfolio({holdings:[], complete:true, cashUSD:0, totalValueUSD:0},
                {}, [{date:'2025-02-01',equityUSD:123},{date:'2025-01-01',equityUSD:100}])""")
            self.assertIn('Start with a deposit', page.inner_text('.account-empty'))
            page.press('.balance-history input', 'Home')
            self.assertIn('$100.00', page.inner_text('.balance-history output'))
            page.evaluate("renderWorkspacePortfolio({holdings:[],complete:false},{},[])")
            self.assertIn('Holdings unavailable', page.inner_text('.account-empty'))
            self.assertFalse(page.locator('.balance-history').count())
            browser.close()

    def test_company_desk_responsive(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or None)
            root = BASE.split('?')[0]
            for theme in ('light', 'dark'):
                page = browser.new_page(color_scheme=theme, viewport={'width': 320, 'height': 800})
                page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(root) else r.abort())
                page.goto(root + 'desk.html?demo=1&company=AAPL', wait_until='domcontentloaded')
                page.wait_for_selector('#graph')
                page.wait_for_function("document.querySelector('#campus img')?.naturalWidth > 0")
                self.assertIn('/compact/', page.locator('#campus img').evaluate('img => img.currentSrc'))
                page.keyboard.press('Tab')
                self.assertTrue(page.is_visible('.skip-company:focus'))
                page.keyboard.press('Enter')
                self.assertTrue(page.is_visible('#company-content:focus'))
                for width in (320, 375, 390, 430, 768, 800, 801, 1024, 1440):
                    with self.subTest(theme=theme, width=width):
                        page.set_viewport_size({'width': width, 'height': 840})
                        page.wait_for_function("""() => document.documentElement.scrollWidth <= innerWidth &&
                            ['#name','#visit','#graph','#campus img','.ranges'].every(selector => {
                                const r = document.querySelector(selector).getBoundingClientRect();
                                return r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1;
                            })""", timeout=4000)
                        self.assertEqual(page.locator('html').get_attribute('data-theme'), theme)
                page.close()
            browser.close()

    def test_desk_price_shortcuts(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or None)
            page = browser.new_page(viewport={'width': 320, 'height': 800})
            page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE.split('?')[0]) else r.abort())
            page.goto(BASE.split('?')[0] + 'desk.html?demo=1&company=AAPL')
            page.wait_for_selector('#extremes button')
            for period in page.locator('.ranges button').all():
                period.click()
                jumps = page.locator('#extremes button')
                self.assertEqual(jumps.count(), 3)
                for jump in jumps.all():
                    jump.click()
                    self.assertIn(jump.inner_text().split()[-1], page.inner_text('#point'))
                for key, endpoint in [('Home', 0), ('End', 1)]:
                    page.press('#graph', key)
                    date = page.locator('#extent span').nth(endpoint).inner_text()
                    self.assertIn(date, page.inner_text('#point'))
            browser.close()

    def test_welcome_bf_b_keeps_snapshot(self):
        """Front page ?company=BF.B must keep the snapshot and say BF.B has no saved prices."""
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                headless=True,
                executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or None,
                args=['--no-sandbox', '--disable-dev-shm-usage'],
            )
            page = browser.new_page(viewport={'width': 1280, 'height': 900})
            page.route(
                '**/*',
                lambda route: route.continue_() if route.request.url.startswith(BASE.split('?')[0]) else route.abort(),
            )
            page.goto(
                BASE.split('?')[0] + 'welcome.html?demo=1&company=BF.B',
                wait_until='domcontentloaded',
                timeout=120000,
            )
            page.wait_for_function(
                '''() => {
                  const date = document.getElementById("date")?.textContent || "";
                  const story = document.getElementById("story")?.textContent || "";
                  const name = document.getElementById("name")?.textContent || "";
                  return date && date !== "Snapshot unavailable" && date !== "Saved edition"
                    && /BF\\.B/.test(name) && /not in this USD demo snapshot/i.test(story);
                }''',
                timeout=60000,
            )
            self.assertNotEqual(page.locator('#date').inner_text().upper(), 'SNAPSHOT UNAVAILABLE')
            self.assertIn('BF.B', page.locator('#name').inner_text())
            self.assertRegex(page.locator('#listing').inner_text(), r'(?i)not in this demo snapshot')
            self.assertRegex(page.locator('#price').inner_text(), r'(?i)unavailable')
            self.assertRegex(page.locator('#story').inner_text(), r'BF\.B is not in this USD demo snapshot')
            visit = page.locator('#visit').get_attribute('href') or ''
            self.assertIn('company=BF.B', visit)
            self.assertFalse(page.locator('#board').is_hidden())
            browser.close()


if __name__ == '__main__':
    unittest.main()
