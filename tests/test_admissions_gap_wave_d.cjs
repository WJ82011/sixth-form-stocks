/* Admissions gap wave D / A23 A24 A27 regression checks. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const appSrc = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const macro = fs.readFileSync(path.join(root, 'site/macro.js'), 'utf8');
const desk = fs.readFileSync(path.join(root, 'site/desk.js'), 'utf8');
const chrome = fs.readFileSync(path.join(root, 'site/demo-chrome.css'), 'utf8');
const release = fs.readFileSync(path.join(root, 'site/release.js'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.py'), 'utf8');

// Version bump for Wave D.
assert.match(release, /version = '6\.11\.0'/);
assert.match(server, /VERSION = '6\.11\.0'/);

// A23 — company overview has price/change + honesty badge surface.
assert.match(appSrc, /company-hero-quote/);
assert.match(appSrc, /quote-mode-badge \$\{badge\.cls\}/);
assert.match(appSrc, /Market cap \(provider\)/);

// Remove orphan "Price above" phrasing in desk copy.
assert.doesNotMatch(desk, /Price above:/);
assert.match(desk, /Latest recorded/);

// A24 — mobile look43 top inset leaves room for fixed chrome (Stress P2 compact).
assert.match(chrome, /padding-top: 88px !important/);

// A27 — guard picker sync call so accuracy view doesn't crash when compare script is absent.
assert.match(macro, /if\(typeof researchUpdatePickers==='function'\)researchUpdatePickers\(\)/);

console.log('test_admissions_gap_wave_d: ok');
