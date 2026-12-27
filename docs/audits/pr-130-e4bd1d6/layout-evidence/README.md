# Market Desk layout comparison

This is an external Chromium test for PR #130. It is separate from the GitHub Actions smoke suite. The test is read-only with respect to the checkout. It serves the local site on a temporary loopback port and blocks external requests.

## Reproduce

Use a clean checkout of WJ82011/sixth-form-stocks at e4bd1d61ec81c6f611a06c3de75867d040194524 with the history for 47b1519a7f34359430b3965385340406386ad29e available. Extract this folder outside the checkout. From the repository root, use Python 3.12 and run the following commands, adjusting the path to the extracted directory.

    python3 -m pip install playwright==1.62.0
    python3 -m playwright install chromium
    python3 ../layout-evidence/run.py > rerun.csv

To select a locally installed Chromium, set CHROMIUM_EXECUTABLE to its absolute path. The recorded run used /usr/bin/chromium. See run.log for the browser version. An incomplete run or any measured difference produces a nonzero exit code. Compare the diffs column, since element counts can vary with browser versions or timing.

## What the rows mean

The matrix uses AAPL demo data, reduced motion, light and dark themes, and four viewport widths (320, 390, 768, 1280 CSS pixels) at height 850. Six workspace sections per edition (Overview, Financials, News, Portfolio, Research, Compare) give 48 Standard and 48 Professional cases. The legacy interface adds 24 cases across Stock, Briefing and Advanced.

Each row compares the checked-out page against the same DOM with every loaded copy of desk-edition.css replaced in place by the 47b1519 version. The runner checks the selected edition and theme. A negative control on the first case hides the body to ensure the comparison detects a change. The rendered column counts elements with client rectangles in the current layout. The diffs column records the first mismatch per property, with the element ID or tag and old and new values. An empty object means no measured difference. See compare.js for the properties and rectangle measurements.

These are stylesheet comparisons on the same application code. They do not compare two complete builds or pixel screenshots. They cannot certify native Safari, touch behaviour, animations, browser history, canvas contents, pseudo-elements or unvisited UI states.

## Earlier evidence

The original folder preserves the earlier ad hoc scripts and logs. std5 and pro5 each contain 48 rows from the cleanup before the last primary-button correction. leg6 contains 24 legacy cases after that correction. Each row ends with the number of loaded stylesheet copies and a difference map. The historical scripts used temporary paths and a separate local server. Use run.py and compare.js for a repeatable check of the final commit.
