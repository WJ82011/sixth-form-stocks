/* Overview / Indicators / Compare axis dates: UTC en-GB, no Pacific day-shift. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const chart43 = fs.readFileSync(path.join(root, 'site/chart43.js'), 'utf8');
const v19 = fs.readFileSync(path.join(root, 'site/v19.js'), 'utf8');
const v3 = fs.readFileSync(path.join(root, 'site/v3.js'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'site/styles.css'), 'utf8');
const modern = fs.readFileSync(path.join(root, 'site/modern.css'), 'utf8');

assert.match(app, /timeZone:'UTC'/);
assert.match(app, /const dateLabel=t=>\['1H','1D'\]\.includes\(E\.range\)/);
assert.match(app, /E\.compareSymbol\} \$\{\(cmp\.p>=0\?'\+':''\)\+cmp\.p\.toFixed\(2\)\}%/);
assert.match(app, /tip\.style\.maxWidth/);
assert.match(app, /Compare % skips TA volume\/Ichimoku chrome/);
assert.match(app, /!yIsPercent&&typeof TaDesk!=='undefined'/);
assert.match(app, /yIsPercent\?\(points\.length\?\[points\]:\[\]\):ChartResearch\.chartSegments/);
assert.match(app, /chartSegments filters p>0 for cash prices only/);

assert.match(chart43, /toLocaleDateString\('en-GB',\{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'\}\)/);
assert.match(v19, /function v19NiceDate\(ms\)\{return Number\.isFinite\(ms\)\?new Date\(ms\)\.toLocaleDateString\('en-GB',\{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'\}/);
assert.match(v3, /axisDay=day=>/);
assert.match(v3, /toLocaleDateString\('en-GB',\{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'\}/);
assert.match(v3, /text-anchor="end"/);

assert.match(styles, /max-width:min\(92%,320px\)/);
assert.match(modern, /max-width:min\(92%,320px\)/);

// Behaviour: 05:00Z daily bars must keep the UTC calendar day under Pacific.
const ms = Date.parse('2026-12-03T05:00:00Z');
const utc = new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const pacific = new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'America/Los_Angeles' });
assert.equal(utc, '3 Dec');
assert.equal(pacific, '2 Dec', 'fixture proves the old local-tz bug still exists without UTC');

console.log('chart axis date / compare tip / tooltip wrap assertions passed');
