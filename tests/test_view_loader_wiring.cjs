/* Phase 1 B8 — analyst34 / briefing33 must stay wired in view-loader bundles. */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const loader = fs.readFileSync(path.join(root, 'site/view-loader.js'), 'utf8');

assert.match(loader, /\/briefing33\.js/, 'home bundle must load briefing33.js');
assert.match(loader, /\/briefing33\.css/, 'home bundle must load briefing33.css');
assert.match(loader, /\/analyst34\.js/, 'intelligence/research must load analyst34.js');
assert.match(loader, /\/analyst34\.css/, 'intelligence/research must load analyst34.css');
assert.match(loader, /home:\s*\[['"]home['"]\]|home:\s*\[\s*['"]home['"]\s*\]/, 'VIEW_BUNDLES.home includes home bundle');
assert.ok(fs.existsSync(path.join(root, 'site/briefing33.js')));
assert.ok(fs.existsSync(path.join(root, 'site/briefing33.css')));
assert.ok(fs.existsSync(path.join(root, 'site/analyst34.js')));
assert.ok(fs.existsSync(path.join(root, 'site/analyst34.css')));

console.log('PASS view-loader wiring for briefing33/analyst34');
