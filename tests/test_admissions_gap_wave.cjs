/* Admissions gap wave B / A9–A17 — tape unmount, chart header %, Pro honesty, mobile Pro, readout, footer/sources, ribbon, key stats, quotes partial. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
const appSrc = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const tapeCss = fs.readFileSync(path.join(root, 'site/tape.css'), 'utf8');
const proCss = fs.readFileSync(path.join(root, 'site/pro-dashboard.css'), 'utf8');
const proJs = fs.readFileSync(path.join(root, 'site/pro-dashboard.js'), 'utf8');
const modern = fs.readFileSync(path.join(root, 'site/modern.css'), 'utf8');
const chrome = fs.readFileSync(path.join(root, 'site/demo-chrome.css'), 'utf8');
const annotate = fs.readFileSync(path.join(root, 'site/annotate60.js'), 'utf8');
const cloud = fs.readFileSync(path.join(root, 'site/cloud-host.js'), 'utf8');
const v3 = fs.readFileSync(path.join(root, 'site/v3.js'), 'utf8');
const quotesApi = fs.readFileSync(path.join(root, 'lib/quotes-api.js'), 'utf8');
const release = fs.readFileSync(path.join(root, 'site/release.js'), 'utf8');
const loader = fs.readFileSync(path.join(root, 'site/view-loader.js'), 'utf8');

// Versions (Wave D bumped product to 6.11.0; Wave B behaviours still required)
assert.match(release, /version = '6\.11\.0'/);
assert.match(html, /Market Desk 6\.11\.0/);
assert.match(html, /app\.js\?v=6\.11\./);
assert.match(html, /modern\.css\?v=6\.11\./);
assert.match(html, /cloud-host\.js\?v=6\.11\./);
assert.match(html, /pro-dashboard\.css\?v=6\.11\./);
assert.match(html, /demo-chrome\.css\?v=6\.11\./);
assert.match(html, /view-loader\.js\?v=6\.11\./);
assert.match(loader, /tape\.css\?v=5\.4\.4-lh1/);
assert.match(loader, /annotate60\.js\?v=6\.0\.2/);
assert.match(loader, /v3\.js\?v=6\.11\./);
assert.match(loader, /pro-dashboard\.js\?v=6\.11\.1/);
assert.match(loader, /movers\.js\?v=6\.11\.2/);

// A9 — Live Tape unmount
assert.match(tapeCss, /#view-tape:not\(\.active\)\{display:none!important\}/);
assert.match(tapeCss, /#view-tape\.active\{/);
assert.doesNotMatch(tapeCss, /#view-tape\{[^}]*display:flex/);

// A10 — chart header price + %
assert.match(appSrc, /chart-price-main/);
assert.match(appSrc, /chart-price-change/);
assert.match(appSrc, /chart-price-block/);
assert.match(modern, /\.chart-price-block/);

// A11 — Pro honesty (DEMO row tags must be gated — never stamp live Finnhub prints)
assert.match(proJs, /DEMO REPLAY/);
assert.match(proJs, /pd-demo-replay-badge/);
assert.match(proJs, /Heat % = snapshot heatmap/);
assert.match(proJs, /via Finnhub · publisher/);
assert.match(proJs, /const demoTag = demoTape \? '<small class="pd-tape-demo-tag">DEMO<\/small>' : ''/);
assert.match(proCss, /\.pd-demo-replay-badge/);

// A12 — mobile Pro single column (#62)
assert.match(proCss, /body\.look43-on\[data-edition="professional"\] #pro-dashboard \.pd-layout\{\s*grid-template-columns:1fr/);

// A13 — chart readout + Level clip
assert.match(appSrc, /function fmtChartStamp/);
assert.match(appSrc, /Price · /);
assert.match(appSrc, /Close · /);
assert.match(appSrc, /Time · \$\{fmtChartStamp/);
assert.match(appSrc, /chartMacDesk\(\)/);
assert.match(appSrc, /O \$\{fmtUnit/);
assert.match(annotate, /Keep Level text inside the plot/);
assert.match(annotate, /labelX=Math\.max\(54/);

// A14 — footer + sources matrix
assert.match(html, /id="md-site-footer"/);
assert.match(html, /not investment advice/i);
assert.match(modern, /\.md-site-footer/);
assert.match(modern, /\.sources-matrix/);
assert.match(v3, /sources-matrix/);
assert.match(v3, /Source matrix/);
assert.match(cloud, /matrix:/);
assert.match(cloud, /Publisher names on headlines are via Finnhub/);
assert.match(appSrc, /via Finnhub · publisher/);

// A15 — ribbon de-dupe
assert.match(chrome, /desk-ribbon-right \{\s*display: none/);

// A16 — key stats (honesty stays in as-of chip per #82; range bar + currency from Wave B)
assert.match(appSrc, /function rangeBar52/);
assert.match(appSrc, /overview-range52/);
assert.match(appSrc, /overview-key-stats-asof/);
assert.match(appSrc, /KEY STATS · DEMO BUNDLE/);
assert.match(appSrc, /prefix=code==='USD'\?'\$'/);
assert.match(appSrc, /market cap is provider-reported/);
assert.match(modern, /\.overview-range52/);

// A17 — quotes partial allowlist (+ remote snapshot enrich when lambda pack is thin)
assert.match(quotesApi, /workSymbols/);
assert.match(quotesApi, /rejectItems/);
assert.match(quotesApi, /None of the requested symbols are on the public allowlist/);
assert.match(quotesApi, /skipped_not_allowlisted/);
assert.match(quotesApi, /loadSnapshotAsync/);
assert.match(quotesApi, /forceRemote:\s*true/);
assert.match(quotesApi, /resolveSnapshot/);

console.log('test_admissions_gap_wave: ok');
