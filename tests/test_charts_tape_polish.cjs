/* Chart + tape polish: no blank flash helpers, RAF pan, honest labels. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const chart = fs.readFileSync(path.join(root, 'site/chart43.js'), 'utf8');
const look = fs.readFileSync(path.join(root, 'site/look43.js'), 'utf8');
const tape = fs.readFileSync(path.join(root, 'site/tape.js'), 'utf8');
const motion = fs.readFileSync(path.join(root, 'site/motion.css'), 'utf8');
const tapeCss = fs.readFileSync(path.join(root, 'site/tape.css'), 'utf8');
const cloud = fs.readFileSync(path.join(root, 'site/cloud-host.js'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.py'), 'utf8');

assert.match(app, /function setChartUpdating/);
assert.match(app, /function pulseChartSeriesSwap/);
assert.match(app, /E\.chartStale/);
assert.match(app, /Keep the previous path dimmed|Keep the last path on screen/);
assert.match(app, /Updating chart/);
assert.doesNotMatch(app, /if\(changed\)\{E\.forecastFocus=false;E\.chartPoints=\[\]/);
assert.doesNotMatch(app, /E\.range=range;E\.chartPoints=\[\];E\.chartForecast=null;E\.chartSource='Loading your chosen period'/);

assert.match(chart, /requestAnimationFrame/);
assert.match(chart, /xLatest/);
assert.match(chart, /1\.12/);
assert.match(chart, /0\.89/);

assert.match(look, /pulseChartSeriesSwap/);
assert.match(look, /LIVE QUOTES \(CACHED\)|SNAPSHOT · DEMO DATA/);

assert.match(tape, /tape-loading-row/);
assert.match(tape, /tapeMarqueeProgress/);
assert.match(tape, /animationDelay/);
assert.match(tape, /tape-marquee-empty/);
assert.match(tape, /LOADING SAVED TRADES|DEMO TAPE · LOADING/);
assert.match(tape, /No invented ticks|no invented ticks/);

assert.match(motion, /chart-series-swap/);
assert.match(motion, /\.chart-wrap\.is-updating/);
assert.match(tapeCss, /tapePillPulse/);
assert.match(tapeCss, /tapeTableFlash/);

assert.match(cloud, /tapePacket/);
assert.match(cloud, /STALE_MS/);
assert.match(server, /resolve_site_asset/);
assert.match(server, /tape\.js/);
assert.match(server, /tape\.css/);
assert.match(server, /chart43\.js|look43\.js/);

console.log('charts + tape polish static assertions passed');
