'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const index = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const cloud = fs.readFileSync(path.join(root, 'site/cloud-host.js'), 'utf8');
const look = fs.readFileSync(path.join(root, 'site/look43.js'), 'utf8');
const v3 = fs.readFileSync(path.join(root, 'site/v3.js'), 'utf8');

// Snapshot preload stays; stock-directory must not preload on cold Overview.
assert.match(index, /rel="preload"[^>]*href="\/demo\/snapshot\.json"/);
assert.doesNotMatch(index, /rel="preload"[^>]*href="\/stock-directory\.json"/);
assert.doesNotMatch(index, /rel="preload"[^>]*href="\/listings-index\.json"/);

// init must not block Overview on the directory fetch.
assert.doesNotMatch(app, /whenSnapshotReady\(\);await loadStockDirectory\(\)/);
assert.match(app, /function loadStockDirectory\(/);
assert.match(app, /stockDirectoryReady/);
assert.match(app, /directory-retry/);
assert.match(app, /refreshStockDirectoryUi/);
assert.match(index, /id="directory-status"/);

// Search paints known-name matches before directory arrives; shares one in-flight fetch.
assert.match(app, /Immediate results from known names/);
assert.match(app, /const dirP=loadStockDirectory\(\)/);
assert.match(look, /localStockMatches/);
assert.match(look, /loadStockDirectory/);
assert.match(look, /suggestOpen/);
assert.match(look, /if\(!suggestOpen\)return/);
assert.match(look, /stockDirectoryLoaded/);
assert.match(look, /stockDirectoryError/);
assert.match(app, /Stock directory was empty/);
assert.match(app, /Stock directory response was malformed/);

// listings-index deferred on public host; shared with v3; failed promises cleared for retry.
assert.match(cloud, /function ensureListingsIndex\(/);
assert.doesNotMatch(cloud, /const listingsReady = fetch\('\/listings-index\.json'/);
assert.match(cloud, /ensureListingsIndex,/);
assert.match(cloud, /if \(pathOnly === '\/api\/search'\) await ensureListingsIndex\(\)/);
assert.match(cloud, /Listings index unavailable/);
assert.match(cloud, /listingsReady = null/);
assert.match(v3, /MarketDeskHost\.ensureListingsIndex/);
assert.match(v3, /listingIndexPromise=null/);
assert.match(v3, /Listings index unavailable/);

console.log('PASS phase4 directory defer: no cold preload, shared fetches, search-before-ready, retry UI');
