/* Paid-desk gap close: sparklines, key stats, compare %, chart CSV export. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const appSrc = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const cloudSrc = fs.readFileSync(path.join(root, 'site/cloud-host.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'site/modern.css'), 'utf8');
const snapshot = JSON.parse(fs.readFileSync(path.join(root, 'site/demo/snapshot.json'), 'utf8'));

assert.match(html, /id="overview-key-stats"/);
assert.match(html, /id="chart-compare-symbol"/);
assert.match(html, /id="chart-export-csv"/);
assert.match(html, /app\.js\?v=6\.9\.20/);
assert.match(html, /cloud-host\.js\?v=6\.9\.16/);
assert.match(html, /modern\.css\?v=6\.9\.25/);

assert.match(appSrc, /function sparkCloses/);
assert.match(appSrc, /function sparklineSVG/);
assert.match(appSrc, /function renderKeyStats/);
assert.match(appSrc, /function exportChartCsv/);
assert.match(appSrc, /function loadCompareSeries/);
assert.match(appSrc, /Compare % mode/);
assert.match(appSrc, /watchLimit/);
assert.match(appSrc, /hero-price-row/);
assert.match(appSrc, /overlapping daily window/);

const deskSrc = fs.readFileSync(path.join(root, 'site/desk.js'), 'utf8');
const deskCss = fs.readFileSync(path.join(root, 'site/desk.css'), 'utf8');
const wiring = fs.readFileSync(path.join(root, 'site/demo-wiring.js'), 'utf8');
assert.match(deskSrc, /desk-watch-spark/);
assert.match(deskSrc, /sparklineSVG/);
assert.match(deskCss, /\.desk-watch-spark/);
assert.match(wiring, /Keep Detailed workspace on demo/);
assert.match(html, /demo-wiring\.js\?v=6\.9\.8/);
assert.match(html, /demo-chrome\.css\?v=6\.9\.16/);
const chrome = fs.readFileSync(path.join(root, 'site/demo-chrome.css'), 'utf8');
assert.doesNotMatch(chrome, /html\[data-demo-mode='true'\] \[data-desk-mode='advanced'\]/);

assert.match(cloudSrc, /marketCapMillions/);
assert.match(cloudSrc, /dailyBars 52-week/);
assert.match(cloudSrc, /SNAPSHOT · DEMO DATA/);
assert.doesNotMatch(cloudSrc, /marketCapitalization: 1200000/);
assert.doesNotMatch(cloudSrc, /peTTM: 22\.1/);

assert.match(css, /\.sparkline/);
assert.match(css, /\.overview-key-stats/);
assert.match(css, /\.chart-compare-label/);

const aapl = snapshot.screener.rows.find((r) => r.symbol === 'AAPL');
assert.ok(aapl);
assert.ok(Number.isFinite(aapl.pe));
assert.ok(Number.isFinite(aapl.marketCapMillions));
assert.ok((snapshot.dailyBars.AAPL.c || []).length >= 40);

console.log('test_paid_desk_gap: ok');
