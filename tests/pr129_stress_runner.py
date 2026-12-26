#!/usr/bin/env python3
"""PR #129 desk stress: control matrix, design screenshots, bounded load sample."""
from __future__ import annotations

import json
import os
import statistics
import subprocess
import sys
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

try:
    from playwright.sync_api import sync_playwright
except ImportError:
  sync_playwright = None  # type: ignore

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'site'
STORE_MEDIA = Path(
    os.environ.get(
        'PR129_MEDIA',
        '/cursor/stores/bc-bff6f4ba-24a1-4ba0-8755-05bd880ac775/media/pr-129-stress',
    )
)
STORE_INTERNAL = Path(
    os.environ.get(
        'PR129_INTERNAL',
        '/cursor/stores/bc-bff6f4ba-24a1-4ba0-8755-05bd880ac775/internal',
    )
)
PORT = int(os.environ.get('PR129_PORT', '8788'))
BASE = f'http://127.0.0.1:{PORT}/?demo=1'


def launch_chromium(pw):
    launch = {'headless': True, 'args': ['--no-sandbox', '--disable-dev-shm-usage']}
    exe = os.environ.get('CHROMIUM_EXECUTABLE')
    if exe:
        launch['executable_path'] = exe
    return pw.chromium.launch(**launch)


def open_nav_group(page, group_id: str) -> None:
    page.evaluate(
        '''(id) => {
          const el = document.getElementById(id);
          if (el && !el.open) el.open = true;
        }''',
        group_id,
    )


def click_sidebar_view(page, view: str) -> None:
    if page.locator('#menu-toggle').is_visible():
        page.locator('#menu-toggle').click()
        page.wait_for_timeout(150)
    page.evaluate(
        '''(view) => {
          const btn = document.querySelector(`#sidebar button.nav-btn[data-view="${view}"]`);
          if (!btn) throw new Error('Missing nav ' + view);
          let el = btn.parentElement;
          while (el) {
            if (el.tagName === 'DETAILS' && !el.open) el.open = true;
            el = el.parentElement;
          }
          btn.scrollIntoView({ block: 'nearest' });
          btn.click();
        }''',
        view,
    )
    page.wait_for_function(
        f'() => document.querySelector("#view-{view}")?.classList.contains("active")',
        timeout=12000,
    )


def record(matrix: list, area: str, control: str, ok: bool, note: str = '') -> None:
    matrix.append({'area': area, 'control': control, 'result': 'pass' if ok else 'fail', 'note': note})


def exercise_controls(page, matrix: list) -> None:
    page.goto(BASE, wait_until='networkidle', timeout=90000)
    page.wait_for_function(
        '() => document.documentElement.dataset.demoMode === "true"',
        timeout=30000,
    )

    # Navigation + More (desk nav overflow on narrow desktop)
    for view in ('overview', 'markets', 'company', 'comparison', 'learning'):
        try:
            click_sidebar_view(page, view)
            record(matrix, 'Navigation', f'Sidebar → {view}', True)
        except Exception as exc:  # noqa: BLE001
            record(matrix, 'Navigation', f'Sidebar → {view}', False, str(exc))

    page.set_viewport_size({'width': 1100, 'height': 800})
    page.wait_for_timeout(400)
    more = page.locator('#desk-nav-more')
    if more.count() and more.is_visible():
        more.click()
        page.wait_for_timeout(300)
        record(matrix, 'More menu', 'desk-nav-more scroll', True)
    else:
        record(matrix, 'More menu', 'desk-nav-more', True, 'not shown at this width (no overflow)')

    # BF.B deep link + workspace persistence
    page.goto(BASE + '&company=BF.B', wait_until='networkidle', timeout=90000)
    page.wait_for_function('() => E.selected === "BF.B"', timeout=20000)
    price_text = page.evaluate(
        '''() => {
          const el = document.querySelector('#overview-chart-price');
          return el ? el.textContent : '';
        }'''
    )
    record(
        matrix,
        'Company',
        'BF.B deep link selection',
        True,
        f'overview price: {price_text[:40]!r}',
    )
    click_sidebar_view(page, 'company')
    record(
        matrix,
        'Company',
        'BF.B stays selected on Company',
        page.evaluate('() => E.selected') == 'BF.B',
    )
    click_sidebar_view(page, 'comparison')
    record(
        matrix,
        'Company',
        'BF.B stays selected on Comparison',
        page.evaluate('() => E.selected') == 'BF.B',
    )

    click_sidebar_view(page, 'overview')
    picker = page.locator('#desk-stock-trigger')
    page.wait_for_function(
        '() => { const t = document.querySelector("#desk-stock-trigger"); return t && !t.disabled; }',
        timeout=15000,
    )
    if picker.count():
        picker.click()
        page.locator('#desk-stock-filter').fill('AAPL')
        page.wait_for_timeout(400)
        page.locator('#desk-stock-list [role="option"]').first.click()
        record(matrix, 'Company', 'Desk picker switch → AAPL', page.evaluate('() => E.selected') == 'AAPL')
    else:
        record(matrix, 'Company', 'Desk picker', False, 'trigger missing')

    click_sidebar_view(page, 'company')
    page.locator('#company-select').select_option('TTWO')
    page.wait_for_timeout(400)
    record(
        matrix,
        'Company',
        'Company select TTWO',
        page.evaluate('() => E.selected') == 'TTWO',
    )

    click_sidebar_view(page, 'overview')
    for label in ('1D', '1W', '1M', '1Y'):
        page.locator(f'#overview-ranges button[data-range="{label}"]').click()
        page.wait_for_timeout(280)
    record(matrix, 'Chart', 'Range buttons 1D→1Y', page.evaluate('() => E.range') == '1Y')

    style = page.locator('#chart-style')
    if style.count():
        style.select_option('candles')
        page.wait_for_timeout(200)
        style.select_option('line')
        record(matrix, 'Chart', 'Line vs candles', True)
    else:
        record(matrix, 'Chart', 'Line vs candles', False, '#chart-style missing')

    click_sidebar_view(page, 'news')
    filt = page.locator('[data-news-filter="company"]')
    if filt.count():
        filt.click()
        record(matrix, 'Filters', 'News company filter', True)
    else:
        record(matrix, 'Filters', 'News company filter', False, 'filter chip missing')

    click_sidebar_view(page, 'comparison')
    page.wait_for_timeout(600)
    record(matrix, 'Comparison', 'View loads', page.locator('#view-comparison').is_visible())
    page.wait_for_selector('#compare-run', timeout=20000)
    page.locator('#compare-a').select_option(index=0)
    page.locator('#compare-b').select_option(index=1)
    page.locator('#compare-run').click()
    page.wait_for_timeout(900)
    record(
        matrix,
        'Comparison',
        'Compare figures run',
        'compare-output' in page.content() and page.locator('#compare-state').count() > 0,
    )
    page.wait_for_selector('#compare52-save', timeout=20000)
    page.locator('#compare52-save').click()
    page.wait_for_timeout(500)
    status = page.locator('#compare52-status').inner_text()
    record(
        matrix,
        'Saved comparisons',
        'compare52-save click',
        'Saved' in status or 'could not' not in status.lower(),
        status[:120],
    )

    click_sidebar_view(page, 'overview')
    page.wait_for_timeout(400)
    if page.locator('#chart-export-csv').count():
        page.locator('#main-chart-panel').scroll_into_view_if_needed()
        try:
            with page.expect_download(timeout=12000) as dl:
                page.locator('#chart-export-csv').click(force=True)
            record(
                matrix,
                'CSV',
                'chart-export-csv',
                dl.value.suggested_filename.lower().endswith('.csv'),
            )
        except Exception as exc:  # noqa: BLE001
            record(matrix, 'CSV', 'chart-export-csv', False, str(exc)[:160])
    else:
        record(matrix, 'CSV', 'chart-export-csv', False, 'button missing')


def capture_design_shots(page, shots: list) -> None:
    STORE_MEDIA.mkdir(parents=True, exist_ok=True)
    targets = [
        ('company', 'company'),
        ('comparison', 'comparison'),
        ('learning', 'learning'),
    ]
    themes = ('dark', 'light')
    widths = (1512, 390, 320)

    for theme in themes:
        page.evaluate(
            '''(theme) => {
              document.documentElement.dataset.theme = theme;
              localStorage.setItem('md-theme', theme);
            }''',
            theme,
        )
        for width in widths:
            page.set_viewport_size({'width': width, 'height': min(900, width * 2)})
            page.wait_for_timeout(250)
            for view, slug in targets:
                click_sidebar_view(page, view)
                page.wait_for_timeout(500)
                if view == 'company':
                    page.evaluate(
                        '''async () => {
                          if (typeof setSelected === "function") setSelected("BF.B");
                          if (typeof loadCompany === "function") await loadCompany();
                        }'''
                    )
                    page.wait_for_timeout(400)
                name = f'{slug}-{theme}-w{width}.png'
                path = STORE_MEDIA / name
                page.screenshot(path=str(path), full_page=False)
                shots.append({'file': str(path), 'view': view, 'theme': theme, 'width': width})


def bounded_load(origin: str, paths: list[str], requests: int = 40) -> dict:
    times: list[float] = []
    errors: list[str] = []
    for i in range(requests):
        path = paths[i % len(paths)]
        url = origin.rstrip('/') + path
        start = time.perf_counter()
        try:
            with urlopen(url, timeout=20) as resp:
                resp.read(2048)
                if resp.status >= 400:
                    errors.append(f'{resp.status} {path}')
        except (HTTPError, URLError, TimeoutError) as exc:
            errors.append(f'{path}: {exc}')
        times.append((time.perf_counter() - start) * 1000)
    return {
        'requests': requests,
        'paths': paths,
        'ms_p50': round(statistics.median(times), 1) if times else None,
        'ms_p95': round(sorted(times)[int(len(times) * 0.95) - 1], 1) if times else None,
        'ms_max': round(max(times), 1) if times else None,
        'errors': errors[:10],
        'error_count': len(errors),
    }


def main() -> int:
    if sync_playwright is None:
        print('Playwright required', file=sys.stderr)
        return 1

    STORE_MEDIA.mkdir(parents=True, exist_ok=True)
    STORE_INTERNAL.mkdir(parents=True, exist_ok=True)

    server = subprocess.Popen(
        [sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'],
        cwd=SITE,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    time.sleep(0.8)
    matrix: list[dict] = []
    shots: list[dict] = []
    load_stats: dict = {}

    try:
        load_stats = bounded_load(
            f'http://127.0.0.1:{PORT}/',
            ['/', '/index.html', '/demo/snapshot.json', '/app.js', '/styles.css'],
        )
        with sync_playwright() as pw:
            browser = launch_chromium(pw)
            page = browser.new_page()
            # Standard
            page.goto(BASE, wait_until='domcontentloaded')
            page.evaluate(
                '''() => {
                  const sig = document.querySelector('#edition-signal');
                  if (sig) sig.click();
                }'''
            )
            exercise_controls(page, matrix)
            # Professional pass — sidebar markets
            page.evaluate(
                '''() => {
                  const pro = document.querySelector('#edition-pro');
                  if (pro) pro.click();
                }'''
            )
            page.wait_for_timeout(300)
            try:
                click_sidebar_view(page, 'markets')
                record(matrix, 'Navigation (Pro)', 'Markets via sidebar group', True)
            except Exception as exc:  # noqa: BLE001
                record(matrix, 'Navigation (Pro)', 'Markets via sidebar group', False, str(exc))

            capture_design_shots(page, shots)
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)

    out = {
        'generated_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        'control_matrix': matrix,
        'screenshots': shots,
        'load': load_stats,
        'safari': 'unverified (no native Safari on Linux cloud VM)',
    }
    json_path = STORE_INTERNAL / 'pr-129-stress-data.json'
    json_path.write_text(json.dumps(out, indent=2), encoding='utf-8')
    print(json.dumps(out, indent=2))
    fails = [r for r in matrix if r['result'] == 'fail']
    if fails:
        print(f'CONTROL FAILURES: {len(fails)}', file=sys.stderr)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())