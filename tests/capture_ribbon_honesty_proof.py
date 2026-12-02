#!/usr/bin/env python3
"""Capture after-fix ribbon honesty proof (simulated LIVE quoteSource on static demo)."""
import subprocess
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'site'
PORT = 8791
BASE = f'http://127.0.0.1:{PORT}/?demo=1'
OUT = Path(
    '/cursor/stores/bc-bff6f4ba-24a1-4ba0-8755-05bd880ac775/media/ribbon-honesty-sync'
)


def arm_live_chrome(page):
    page.evaluate(
        '''() => {
          window.MarketDeskHost = window.MarketDeskHost || {};
          window.MarketDeskHost.demoMode = true;
          window.MarketDeskHost.quoteSource = 'live';
          window.MarketDeskHost.quoteProbeDone = true;
          document.documentElement.dataset.demoMode = 'true';
          document.documentElement.dataset.quoteSource = 'live';
          window.MarketDeskDemo?.assertDemoChrome?.();
        }'''
    )


def ribbon_pair(page):
    return page.evaluate(
        '''() => {
          const left = document.querySelector('.desk-ribbon-left')?.innerText?.replace(/\\s+/g, ' ').trim() || '';
          const right = document.querySelector('.desk-ribbon-right')?.innerText?.replace(/\\s+/g, ' ').trim() || '';
          const edition = document.getElementById('desk-edition-label')?.innerText?.trim() || '';
          return { left, right, edition };
        }'''
    )


def assert_live_agreement(pair, context):
    assert 'LIVE' in pair['edition'] or 'LIVE' in pair['left'], f'{context}: edition ({pair["edition"]!r})'
    assert 'DEMO ·' not in pair['edition'], f'{context}: DEMO drift on edition ({pair["edition"]!r})'
    assert 'LIVE' in pair['right'], f'{context}: right ({pair["right"]!r})'


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    server = subprocess.Popen(
        [sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'],
        cwd=SITE,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    time.sleep(0.6)
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])
            page = browser.new_page(viewport={'width': 1400, 'height': 900})
            page.goto(BASE, wait_until='networkidle', timeout=60000)
            page.wait_for_function(
                '() => document.documentElement.dataset.demoMode === "true" && typeof changeView === "function"',
                timeout=30000,
            )
            arm_live_chrome(page)
            # Before-fix drift (reproduce v43 DEMO · edition overwrite on live chrome).
            page.evaluate(
                '''() => {
                  const label = document.getElementById('desk-edition-label');
                  if (label) label.textContent = 'DEMO · STANDARD';
                  changeView('heatmap');
                }'''
            )
            page.wait_for_function(
                '() => document.querySelector(".view.active")?.id === "view-heatmap"',
                timeout=8000,
            )
            page.screenshot(path=str(OUT / 'before-heatmap-drift.png'), full_page=False)
            arm_live_chrome(page)
            page.evaluate('() => changeView("overview")')

            for view, slug in [
                ('overview', 'after-overview-live'),
                ('heatmap', 'after-heatmap-live'),
                ('news', 'after-news-live'),
            ]:
                page.evaluate('(v) => changeView(v)', view)
                page.wait_for_function(
                    f'() => document.querySelector(".view.active")?.id === "view-{view}"',
                    timeout=8000,
                )
                arm_live_chrome(page)
                pair = ribbon_pair(page)
                assert_live_agreement(pair, view)
                page.screenshot(path=str(OUT / f'{slug}.png'), full_page=False)

            page.evaluate(
                '''() => {
                  const btn = document.querySelector('[data-v43-edition="professional"]');
                  btn?.click();
                }'''
            )
            page.wait_for_timeout(400)
            arm_live_chrome(page)
            pair = ribbon_pair(page)
            assert_live_agreement(pair, 'professional toggle')
            page.screenshot(path=str(OUT / 'after-professional-live.png'), full_page=False)
            browser.close()
        print('Proof OK →', OUT)
    finally:
        server.terminate()
        server.wait(timeout=5)


if __name__ == '__main__':
    main()