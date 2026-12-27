"""Offline checks for the public comparison page."""
import os
from pathlib import Path
import unittest
from urllib.parse import urlsplit

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None

SITE = Path(__file__).resolve().parents[1] / 'site'


@unittest.skipUnless(sync_playwright and os.getenv('PLAYWRIGHT') != '0', 'Browser checks disabled')
class ComparisonTests(unittest.TestCase):
    def test_selection_storage_and_export(self):
        def serve(route):
            path = (SITE / urlsplit(route.request.url).path.lstrip('/')).resolve()
            if SITE in path.parents and path.is_file():
                route.fulfill(path=path)
            else:
                route.abort()

        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            page = browser.new_page(viewport={'width': 320, 'height': 720}, color_scheme='dark')
            page.route('**/*', serve)
            base = 'https://desk.test/performance.html?company='
            page.goto(base + 'UNKNOWN')
            page.wait_for_selector('form')
            self.assertTrue(page.locator('#result').is_hidden())
            self.assertIn('unavailable', page.inner_text('#status'))
            self.assertIn('company=UNKNOWN', page.get_attribute('#desk', 'href'))
            self.assertNotIn('workspace=', page.get_attribute('#desk', 'href'))
            page.goto(base + 'MSFT&demo=1&workspace=1')
            page.wait_for_selector('#result')
            page.select_option('[name=months]', '3')
            page.reload()
            page.wait_for_selector('#result')
            self.assertEqual(page.get_attribute('#desk', 'href'), 'https://desk.test/index.html?company=MSFT&demo=1&workspace=1')
            page.goto(base + 'MSFT')
            page.wait_for_selector('#result')
            self.assertEqual(page.input_value('[name=first]'), 'MSFT')
            self.assertNotEqual(page.input_value('[name=second]'), 'MSFT')
            page.select_option('[name=second]', 'NVDA')
            page.click('#save')
            page.select_option('#saved', '0')
            self.assertTrue(page.is_enabled('#remove'))
            page.select_option('[name=months]', '3')
            self.assertTrue(page.is_disabled('#remove'))
            self.assertEqual(page.inner_text('#save-status'), '')
            self.assertTrue(page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
            with page.expect_download() as download:
                page.click('#csv')
            lines = download.value.path().read_text().splitlines()
            self.assertEqual(lines[0], 'date,MSFT_close_usd,NVDA_close_usd,source')
            self.assertGreater(len(lines), 2)
            self.assertTrue(all(line.endswith(',demo_snapshot') for line in lines[1:]))
            self.assertIn('percentage point', page.inner_text('#summary'))
            browser.close()
