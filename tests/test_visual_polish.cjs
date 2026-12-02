const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const chrome = fs.readFileSync(path.join(root, 'site/demo-chrome.css'), 'utf8');
const look = fs.readFileSync(path.join(root, 'site/look43.css'), 'utf8');
const index = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');

assert.match(look, /--look43-blue:#1d4ed8/);
assert.match(look, /--look43-surf:#101827/);
assert.match(chrome, /MLS-88/);
assert.match(chrome, /#view-overview \.page-title/);
assert.match(chrome, /#view-news \.news-card/);
assert.match(chrome, /#view-forecast \.forecast-banner/);
assert.match(chrome, /#view-crypto \.crypto38-panel/);
// Honesty chrome must remain forced under look43.
assert.match(chrome, /body\.look43-on \.desk-ribbon/);
assert.match(chrome, /\.news-mode-badge/);
assert.match(chrome, /\.quote-mode-badge/);
assert.match(index, /demo-chrome\.css\?v=6\.9\.6/);
assert.match(index, /pro-dashboard\.css\?v=6\.9\.8/);
assert.match(fs.readFileSync(path.join(root, 'site/pro-dashboard.css'), 'utf8'), /--pd-gap:/);
assert.match(index, /look43\.css\?v=6\.9\.7/);

console.log('PASS visual polish admissions guards');
