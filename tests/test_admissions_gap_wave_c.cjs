/* Admissions gap wave C / A18–A22 — search typeahead, watchlist sort, mobile chrome, compare unify, shortcuts. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
const appSrc = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const look43 = fs.readFileSync(path.join(root, 'site/look43.js'), 'utf8');
const lookCss = fs.readFileSync(path.join(root, 'site/look43.css'), 'utf8');
const modern = fs.readFileSync(path.join(root, 'site/modern.css'), 'utf8');
const chrome = fs.readFileSync(path.join(root, 'site/demo-chrome.css'), 'utf8');
const chart43 = fs.readFileSync(path.join(root, 'site/chart43.js'), 'utf8');
const compare = fs.readFileSync(path.join(root, 'site/compare.js'), 'utf8');
const compare52 = fs.readFileSync(path.join(root, 'site/compare52.js'), 'utf8');
const desk61 = fs.readFileSync(path.join(root, 'site/desk61.js'), 'utf8');
const v3 = fs.readFileSync(path.join(root, 'site/v3.js'), 'utf8');
const cloud = fs.readFileSync(path.join(root, 'site/cloud-host.js'), 'utf8');
const release = fs.readFileSync(path.join(root, 'site/release.js'), 'utf8');
const loader = fs.readFileSync(path.join(root, 'site/view-loader.js'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.py'), 'utf8');

// Versions
assert.match(release, /version = '6\.11\.0'/);
assert.match(server, /VERSION = '6\.11\.0'/);
assert.match(html, /Market Desk 6\.11\.0/);
assert.match(html, /app\.js\?v=6\.11\.0/);
assert.match(html, /modern\.css\?v=6\.11\.0/);
assert.match(html, /look43\.css\?v=6\.11\.3/);
assert.match(html, /demo-chrome\.css\?v=6\.11\.3/);
assert.match(html, /cloud-host\.js\?v=6\.11\.0/);
assert.match(html, /view-loader\.js\?v=6\.11\.0/);
assert.match(loader, /look43\.js\?v=6\.11\.3/);
assert.match(loader, /chart43\.js\?v=6\.11\.0/);
assert.match(loader, /v3\.js\?v=6\.11\.1/);
assert.match(loader, /compare\.js\?v=6\.11\.0/);
assert.match(loader, /desk61\.js\?v=6\.11\.0/);

// A18 — global search typeahead + empty state
assert.match(look43, /look43-suggest/);
assert.match(look43, /paintSuggest/);
assert.match(look43, /searchDirectory/);
assert.match(look43, /No directory match/);
assert.match(look43, /do not dump an unfiltered Stock Browser/);
assert.match(lookCss, /\.look43-suggest-empty/);
assert.match(lookCss, /#look43-suggest/);

// A19 — watchlist sort / headers / badge density
assert.match(appSrc, /watchSort/);
assert.match(appSrc, /watch-header-row/);
assert.match(appSrc, /data-watch-sort/);
assert.match(appSrc, /watch-head-meta/);
assert.match(appSrc, /One badge for the sheet/);
assert.match(appSrc, /class="watch-ticker">\$\{escapeHtml\(sym\)\}<\/div>/);
assert.doesNotMatch(appSrc, /class="watch-ticker">\$\{escapeHtml\(sym\)\} · <span class="quote-mode-badge/);
assert.match(modern, /\.watch-header-row/);
assert.match(modern, /\.watch-sort/);

// A20 — mobile chrome height / tap targets (Stress P2 tightened inset)
assert.match(lookCss, /#look43-query\{padding:8px 12px;min-height:40px/);
assert.match(lookCss, /#look43-feed\{display:none !important\}/);
assert.match(chrome, /body\.look43-on \.desk-ribbon \{\s*display: none !important;/);
assert.match(chrome, /padding-top: 88px !important/);
assert.match(chrome, /min-height: 48px/);
assert.match(modern, /#overview-ranges button[\s\S]*min-height:40px/);

// A21 — Compare unify
assert.match(html, /ONE COMPARE PATH/);
assert.match(v3, /v3-compare-journey/);
assert.match(v3, /ONE COMPARE PATH \/ DAILY BARS/);
assert.match(v3, /chartCompare/);
assert.match(compare, /V3\.chartCompare/);
assert.match(desk61, /desk61-mac-only/);
assert.match(desk61, /demoHost\)board\.hidden=true/);
assert.match(compare52, /Optional saved-session compare/);
assert.doesNotMatch(compare52, /end\.value='2026-05-15'/);
assert.match(cloud, /Use the full shared dailyBars window/);
assert.match(chrome, /#desk61-board\.desk61-mac-only/);
assert.match(modern, /\.compare-journey/);

// A22 — keyboard shortcuts sheet + pan readout
assert.match(html, /id="md-shortcuts-dialog"/);
assert.match(html, /Market Desk shortcuts/);
assert.match(chart43, /Viewing '\+from\+'/);
assert.match(chart43, /Home returns to the latest close/);
assert.match(chart43, /chart43-shortcuts/);
assert.match(chart43, /\? shortcuts/);
assert.match(appSrc, /md-shortcuts-dialog/);
assert.match(look43, /look43-shortcuts/);
assert.match(modern, /\.md-shortcuts-dialog/);

console.log('test_admissions_gap_wave_c: ok');
