const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const chrome = fs.readFileSync(path.join(root, 'site/demo-chrome.css'), 'utf8');
const look = fs.readFileSync(path.join(root, 'site/look43.css'), 'utf8');
const proCss = fs.readFileSync(path.join(root, 'site/pro-dashboard.css'), 'utf8');
const deskCss = fs.readFileSync(path.join(root, 'site/desk.css'), 'utf8');
const lookJs = fs.readFileSync(path.join(root, 'site/look43.js'), 'utf8');
const intelJs = fs.readFileSync(path.join(root, 'site/intelligence.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
const loader = fs.readFileSync(path.join(root, 'site/view-loader.js'), 'utf8');

assert.match(look, /--look43-blue:#1d4ed8/);
assert.match(look, /--look43-surf:#101827/);
assert.match(chrome, /MLS-88/);
assert.match(chrome, /MLS-110/);
assert.match(chrome, /#view-overview \.page-title/);
assert.match(chrome, /#view-news \.news-card/);
assert.match(chrome, /#view-forecast \.forecast-banner/);
assert.match(chrome, /#view-crypto \.crypto38-panel/);
assert.match(chrome, /#mdi-local-ai/);
// Honesty chrome must remain forced under look43.
assert.match(chrome, /body\.look43-on \.desk-ribbon/);
assert.match(chrome, /\.news-mode-badge/);
assert.match(chrome, /\.quote-mode-badge/);
assert.match(proCss, /--pd-gap:/);
assert.match(proCss, /:has\(#pro-dashboard\)/);
assert.match(deskCss, /:has\(#pro-dashboard\)/);
assert.match(lookJs, /honestyFeedText/);
assert.match(lookJs, /data-look43-candle-note|look43-candle-note/);
assert.match(intelJs, /windowFrame/);
assert.match(intelJs, /RECORDED WINDOW/);
assert.match(index, /demo-chrome\.css\?v=6\.9\.19/);
assert.match(index, /pro-dashboard\.css\?v=6\.9\.19/);
assert.match(index, /look43\.css\?v=6\.9\.16/);
assert.match(index, /ta-desk\.css\?v=6\.9\.17/);
assert.match(loader, /pro-dashboard\.css\?v=6\.9\.19/);
assert.match(loader, /look43\.js\?v=6\.9\.19/);
assert.match(loader, /ta-desk\.js\?v=6\.9\.17/);
assert.match(loader, /intelligence\.js\?v=6\.9\.14/);
assert.match(proCss, /grid-template-columns:1fr/);
assert.match(chrome, /desk-ribbon-right \{\s*display: none/);

console.log('PASS visual polish admissions guards');
