/* Company overview next-event countdown — offline static assertions. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const events = fs.readFileSync(path.join(root, 'site/events42.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'site/shell43.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'site/shell43.css'), 'utf8');
const cloud = fs.readFileSync(path.join(root, 'site/cloud-host.js'), 'utf8');
const loader = fs.readFileSync(path.join(root, 'site/view-loader.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
const py = fs.readFileSync(path.join(root, 'events42.py'), 'utf8');

assert.match(events, /company-next-event/);
assert.match(events, /NEXT ON THE CALENDAR/);
assert.match(events, /countdownCopy/);
assert.match(events, /FAR_DAYS\s*=\s*14/);
assert.match(events, /toLocaleDateString\('en-GB'/);
assert.match(events, /LIVE · CACHED/);
assert.match(events, /honestyMeta/);
assert.match(events, /paintNext/);
assert.match(events, /No upcoming earnings or calendar date is available/);
assert.match(shell, /id="company-next-event"/);
assert.match(shell, /Events42\.open\(\)/);
assert.match(css, /\.company-next-event\{/);
assert.match(css, /border-radius:18px/);
assert.match(cloud, /nextEvent/);
assert.match(cloud, /honesty: 'DEMO'/);
assert.match(py, /def next_event\(/);
assert.match(py, /'honesty': 'SNAPSHOT'/);
assert.match(py, /'honesty': 'LIVE · CACHED'/);
assert.match(loader, /events42\.js\?v=/);
assert.match(loader, /shell43\.js\?v=/);
assert.match(index, /shell43\.css\?v=/);
assert.match(index, /cloud-host\.js\?v=/);
// Keep the earn1 shell/events cache tag when present; do not pin unrelated cloud-host bust strings.
assert.match(loader, /events42\.js\?v=6\.11\.1-earn1/);
assert.match(loader, /shell43\.js\?v=6\.11\.1-earn1/);
assert.match(index, /shell43\.css\?v=6\.11\.1-earn1/);
assert.ok(!events.includes('yahoo.com/scrape') && !cloud.includes('finance.yahoo.com/calendar'));
