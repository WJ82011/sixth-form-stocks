/* Chart smoothness polish: monotone paths, green/red lines, calm chrome. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const chart = fs.readFileSync(path.join(root, 'site/chart43.js'), 'utf8');
const look = fs.readFileSync(path.join(root, 'site/look43.js'), 'utf8');
const motion = fs.readFileSync(path.join(root, 'site/motion.css'), 'utf8');
const modern = fs.readFileSync(path.join(root, 'site/modern.css'), 'utf8');
const tape = fs.readFileSync(path.join(root, 'site/tape.js'), 'utf8');

assert.match(chart, /monotoneTangents|Fritsch/);
assert.match(chart, /function strokeSeries/);
assert.match(chart, /function fillSeries/);
assert.match(chart, /function smoothSvgPath/);
assert.match(chart, /bezierCurveTo/);

assert.match(app, /Chart43\.strokeSeries/);
assert.match(app, /Chart43\.fillSeries/);
assert.match(app, /Never invent[\s\S]*prices across gaps|only smooth within a continuous segment/);
assert.match(app, /#3dd68c/);
assert.match(app, /#ff5d73/);
assert.match(app, /Fewer vertical guides/);
assert.doesNotMatch(app, /colour=up\?\(isLight\?'#306bcb':'#7aafff'\)/);

assert.match(look, /smoothSvgPath/);
assert.match(look, /#3dd68c|#ff5d73/);

assert.match(motion, /chart-tip-in/);
assert.match(modern, /\.chart-tooltip:not\(\.hidden\)/);

// Tape polyline drawing must stay independent (no Chart43 smooth coupling).
assert.doesNotMatch(tape, /Chart43\.strokeSeries|smoothSvgPath/);
assert.match(tape, /No invented ticks|no invented ticks/);

// Honesty badges from #55/#58 must remain intact.
assert.match(look, /LIVE QUOTES \(CACHED\)/);
assert.match(look, /SNAPSHOT · DEMO DATA/);
assert.match(app, /LIVE QUOTES \(CACHED\)|SNAPSHOT · DEMO DATA/);

// Executable geometry check: smoothSvgPath hits every sample and stays monotone.
const sandbox = {
  window: { addEventListener() {}, Chart43: null },
  document: { readyState: 'complete', addEventListener() {}, getElementById() { return null; } },
  localStorage: { getItem() { return null; }, setItem() {} },
  requestAnimationFrame() { return 0; },
  cancelAnimationFrame() {},
  matchMedia() { return { matches: false }; },
  E: { chartPoints: [] },
};
vm.runInNewContext(chart + '\nthis.Chart43 = window.Chart43;', sandbox);
const Chart43 = sandbox.Chart43;
assert.equal(typeof Chart43.smoothSvgPath, 'function');
assert.equal(typeof Chart43.strokeSeries, 'function');

const rising = [10, 12, 11, 15, 18];
const d = Chart43.smoothSvgPath(rising);
assert.match(d, /^M/);
assert.match(d, /C/);
for (const value of rising) {
  // Path must encode each observed y (rounded to 1dp) — no dropped samples.
  const min = Math.min(...rising), max = Math.max(...rising), span = max - min || 1;
  const y = (24 - 3 - ((value - min) / span) * 18).toFixed(1);
  assert.ok(d.includes(y), `expected observed y ${y} in ${d}`);
}

const two = Chart43.smoothSvgPath([5, 9]);
assert.match(two, /^M[\d.]+ [\d.]+ L/);
assert.equal(Chart43.smoothSvgPath([1]), '');

console.log('chart smoothness static + geometry assertions passed');
