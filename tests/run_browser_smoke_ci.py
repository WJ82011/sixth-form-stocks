#!/usr/bin/env python3
"""CI-only Chromium smoke runner for browser tests.

Fails the process if Playwright/Chromium is missing, if PLAYWRIGHT=0, or if any
selected test fails, errors, or skips. Not used by PLAYWRIGHT=0 run_all.
"""
from __future__ import annotations

import os
import pathlib
import sys
import unittest


TARGET_PATTERNS = (
    'test_demo_nav.py',
    'test_phase3_mobile_restart.py',
    'test_phase5_learning_cold.py',
    'test_phase5_stale_loader.py',
    'test_live_horizons_chart_browser.py',
    'test_performance_browser.py',
    'test_company_deep_link_browser.py',
)
MIN_SMOKE_TESTS = 11


def main() -> int:
    if os.environ.get('PLAYWRIGHT') == '0':
        print('ERROR: PLAYWRIGHT=0 is not allowed for browser smoke CI.', file=sys.stderr)
        return 1
    try:
        from playwright.sync_api import sync_playwright  # noqa: F401
    except ImportError:
        print('ERROR: Playwright is not installed; browser smoke cannot look green.', file=sys.stderr)
        return 1

    tests_dir = pathlib.Path(__file__).resolve().parent
    root = tests_dir.parent
    if str(root) not in sys.path:
        sys.path.insert(0, str(root))

    loader = unittest.TestLoader()
    suite = unittest.TestSuite()
    for pattern in TARGET_PATTERNS:
        found = loader.discover(str(tests_dir), pattern=pattern)
        count = found.countTestCases()
        if count < 1:
            print(f'ERROR: no tests discovered for {pattern}', file=sys.stderr)
            return 1
        suite.addTests(found)

    result = unittest.TextTestRunner(verbosity=2).run(suite)
    skipped = list(getattr(result, 'skipped', []) or [])
    print(
        'Browser smoke summary: '
        f'run={result.testsRun} failures={len(result.failures)} '
        f'errors={len(result.errors)} skipped={len(skipped)}'
    )
    if result.failures or result.errors:
        return 1
    if skipped:
        print('ERROR: browser smoke tests must not skip in CI.', file=sys.stderr)
        for test, reason in skipped:
            print(f'  skipped: {test.id()} · {reason}', file=sys.stderr)
        return 1
    if result.testsRun < MIN_SMOKE_TESTS:
        print(
            f'ERROR: expected at least {MIN_SMOKE_TESTS} browser smoke tests, '
            f'ran {result.testsRun}.',
            file=sys.stderr,
        )
        return 1
    print(
        f'PASS browser smoke CI · {result.testsRun} Chromium tests executed'
    )
    return 0


if __name__ == '__main__':
    raise SystemExit(main())