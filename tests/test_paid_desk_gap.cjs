/* Paid-desk gap close: A1–A8 (sparks, key stats, compare %, export, denser Pro watch, measure, news/calendar, honest alerts). */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const appSrc = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const cloudSrc = fs.readFileSync(path.join(root, 'site/cloud-host.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'site/modern.css'), 'utf8');
const annotateSrc = fs.readFileSync(path.join(root, 'site/annotate60.js'), 'utf8');
const v3Src = fs.readFileSync(path.join(root, 'site/v3.js'), 'utf8');
const loader = fs.readFileSync(path.join(root, 'site/view-loader.js'), 'utf8');
const alertsSrc = fs.readFileSync(path.join(root, 'site/alerts.js'), 'utf8');
const alertsCss = fs.readFileSync(path.join(root, 'site/alerts.css'), 'utf8');
const chrome = fs.readFileSync(path.join(root, 'site/demo-chrome.css'), 'utf8');
const snapshot = JSON.parse(fs.readFileSync(path.join(root, 'site/demo/snapshot.json'), 'utf8'));

assert.match(html, /id="overview-key-stats"/);
assert.match(html, /id="chart-compare-symbol"/);
assert.match(html, /id="chart-export-csv"/);
assert.match(html, /id="overview-annotate-tools"/);
assert.match(html, /id="news-filters"/);
assert.match(html, /id="news-asof"/);
assert.match(html, /id="alerts-page-intro"/);
assert.match(html, /id="alerts-host-badge"/);
assert.match(html, /id="alerts-create-note"/);
assert.match(html, /id="alerts-history-intro"/);
assert.match(html, /id="alerts-help-body"/);
assert.match(html, /ARMED VS EVALUATED/);
assert.match(html, /app\.js\?v=6\.11\.0/);
assert.match(html, /cloud-host\.js\?v=6\.11\.0/);
assert.match(html, /modern\.css\?v=6\.11\.0/);
assert.match(html, /demo-chrome\.css\?v=6\.11\.0/);
assert.match(html, /view-loader\.js\?v=6\.11\.0/);

assert.match(appSrc, /function sparkCloses/);
assert.match(appSrc, /function sparklineSVG/);
assert.match(appSrc, /function renderKeyStats/);
assert.match(appSrc, /function exportChartCsv/);
assert.match(appSrc, /function loadCompareSeries/);
assert.match(appSrc, /Compare % mode/);
assert.match(appSrc, /watchLimit/);
assert.match(appSrc, /watch-row-dense/);
assert.match(appSrc, /Math\.min\(Math\.max\(E\.watch\.length,16\),24\)/);
assert.match(appSrc, /hero-price-row/);
assert.match(appSrc, /overlapping daily window/);
assert.match(appSrc, /Annotate60\.paint/);
assert.match(appSrc, /function newsDayKey/);
assert.match(appSrc, /function filterNewsItems/);
assert.match(appSrc, /news-day-group/);
assert.match(appSrc, /newsFilter/);

const deskSrc = fs.readFileSync(path.join(root, 'site/desk.js'), 'utf8');
const deskCss = fs.readFileSync(path.join(root, 'site/desk.css'), 'utf8');
const wiring = fs.readFileSync(path.join(root, 'site/demo-wiring.js'), 'utf8');
assert.match(deskSrc, /desk-watch-spark/);
assert.match(deskSrc, /sparklineSVG/);
assert.match(deskCss, /\.desk-watch-spark/);
assert.match(wiring, /Keep Detailed workspace on demo/);
assert.match(html, /demo-wiring\.js\?v=6\.9\.8/);
assert.doesNotMatch(chrome, /html\[data-demo-mode='true'\] \[data-desk-mode='advanced'\]/);

assert.match(cloudSrc, /marketCapMillions/);
assert.match(cloudSrc, /dailyBars 52-week/);
assert.match(cloudSrc, /KEY STATS · DEMO BUNDLE|SNAPSHOT · DEMO DATA/);
assert.match(cloudSrc, /labelled sample company dates/);
assert.match(cloudSrc, /Chart annotations stay in this browser/);
assert.doesNotMatch(cloudSrc, /marketCapitalization: 1200000/);
assert.doesNotMatch(cloudSrc, /peTTM: 22\.1/);

assert.match(css, /\.sparkline/);
assert.match(css, /\.overview-key-stats/);
assert.match(css, /\.chart-compare-label/);
assert.match(css, /\.watch-row-dense/);
assert.match(css, /\.overview-annotate-tools/);
assert.match(css, /\.news-day-group/);

assert.match(annotateSrc, /overview-annotate-tools/);
assert.match(annotateSrc, /md-annotate60-v1/);
assert.match(annotateSrc, /demoLocal/);
assert.match(annotateSrc, /data-annotate="measure"/);
assert.match(annotateSrc, /data-annotate="level"/);
assert.match(loader, /annotate60\.js\?v=6\.0\.2/);
assert.match(loader, /v3\.js\?v=6\.11\.0/);

assert.match(v3Src, /calendarHonesty/);
assert.match(v3Src, /v3-event-watch/);
assert.match(v3Src, /v3-event-day/);
assert.match(v3Src, /data-select/);

const proDash = fs.readFileSync(path.join(root, 'site/pro-dashboard.js'), 'utf8');
const proCss = fs.readFileSync(path.join(root, 'site/pro-dashboard.css'), 'utf8');
assert.match(proDash, /pd-board-spark/);
assert.match(proDash, /Math\.min\(Math\.max\(watch\.length, 16\), 24\)/);
assert.match(proDash, /Annotate60\?\.mount/);
assert.match(proCss, /chart-research-toolbar/);
assert.match(proCss, /pd-board-spark/);
assert.match(cloudSrc, /Rolled forward DEMO DATA date/);
assert.match(cloudSrc, /evaluatedLive: false/);
assert.match(cloudSrc, /Armed stub · not evaluated against quotes on the public host/);
assert.match(cloudSrc, /evidence cards are bundled DEMO history, not live triggers/);
assert.doesNotMatch(cloudSrc, /triggered live/i);

assert.match(alertsSrc, /demoHost/);
assert.match(alertsSrc, /Armed · not evaluated/);
assert.match(alertsSrc, /DEMO EVIDENCE/);
assert.match(alertsSrc, /not evaluated live/);
assert.match(alertsSrc, /never invents a live trigger|not invent a live trigger|will not evaluate it against quotes/);
assert.match(alertsSrc, /The local server checks alerts while it is running/);
assert.match(loader, /alerts\.js\?v=4\.9\.0/);
assert.match(loader, /alerts\.css\?v=4\.9\.0/);
assert.match(alertsCss, /\.alert-state-stub/);
assert.match(alertsCss, /\.alert-evidence-badge/);
assert.match(chrome, /armed stubs/);

const armed = (snapshot.alerts?.alerts || []).find((a) => a.status === 'armed');
assert.ok(armed, 'demo snapshot keeps an armed stub');
assert.match(String(armed.evaluation_note || ''), /not evaluated/i);
assert.ok((snapshot.alerts?.events || []).length >= 1, 'keep DEMO evidence cards');
assert.match(String(snapshot.alerts?.notice || ''), /armed stubs|not live triggers/i);

const aapl = snapshot.screener.rows.find((r) => r.symbol === 'AAPL');
assert.ok(aapl);
assert.ok(Number.isFinite(aapl.pe));
assert.ok(Number.isFinite(aapl.marketCapMillions));
assert.ok((snapshot.dailyBars.AAPL.c || []).length >= 40);
assert.equal((snapshot.watchlist || []).length, 16);

console.log('test_paid_desk_gap: ok');
