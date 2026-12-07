'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const wiring = fs.readFileSync(path.join(root, 'site/demo-wiring.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const showcase = fs.readFileSync(path.join(root, 'site/showcase61.js'), 'utf8');
const chrome = fs.readFileSync(path.join(root, 'site/demo-chrome.css'), 'utf8');

assert.match(wiring, /function startAdmissionsWalkthrough/);
assert.match(wiring, /MarketDeskTutor\?\.start/);
assert.doesNotMatch(wiring, /changeView\('settings'\)/);
assert.match(wiring, /Next: start the guided demo/);
assert.match(wiring, /Settings keeps a restart entry/);
assert.match(wiring, /syncTutorEntry/);
assert.match(wiring, /revealStart/);
assert.match(chrome, /demo-has-first-run-cta/);
assert.match(chrome, /:focus-visible/);
assert.match(chrome, /scroll-margin-top:\s*148px/);
assert.match(chrome, /#tutor-start:not\(\[hidden\]\)/);

assert.match(app, /tutorStepsAdmissions/);
assert.match(app, /view:'heatmap'/);
assert.match(app, /view:'markets'/);
assert.match(app, /view:'forecast'/);
assert.match(app, /never invents a forecast/);
assert.match(app, /forecast-withheld-reason/);
assert.match(app, /hydrateDemoForecast\('AMD'\)/);
assert.match(app, /packet\.status==='learned'\?\(packet\.rows/);
assert.match(app, /function revealDemoTutorStart/);
assert.match(app, /revealStart:/);

assert.match(showcase, /MarketDeskTutor\?\.start/);
assert.match(showcase, /MarketDeskTutor\?\.close/);

console.log('PASS phase3 admissions walkthrough: direct Overview start, Settings restart, withheld copy');
