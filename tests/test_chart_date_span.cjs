/* Chart source date stays on the last plotted close; short 10Y shows the real span. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const designJs = fs.readFileSync(path.join(root, 'site/design.js'), 'utf8');
const polishJs = fs.readFileSync(path.join(root, 'site/demo-polish.js'), 'utf8');
const appJs = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const welcome = fs.readFileSync(path.join(root, 'site/welcome.html'), 'utf8');

assert.match(designJs, /Cached closes/);
assert.match(designJs, /Demo closes/);
assert.match(designJs, /lastPlottedCloseIso/);
assert.match(designJs, /desk-chart-span/);
assert.match(polishJs, /E\.chartPoints/);
assert.match(appJs, /plottedCloseIso/);
assert.doesNotMatch(welcome, /desk-chart-span/);
assert.doesNotMatch(welcome, /Cached closes/);

const nodes = new Map();
function node(id) {
  if (nodes.has(id)) return nodes.get(id);
  const n = {
    id,
    dataset: {},
    style: { setProperty() {}, removeProperty() {} },
    classList: { contains() { return false; }, add() {}, remove() {}, toggle() {} },
    textContent: '',
    hidden: false,
    parentNode: null,
    children: [],
    addEventListener() {},
    setAttribute() {},
    append() {},
    prepend() {},
    after() {},
    before() {},
    querySelector() { return null; },
  };
  nodes.set(id, n);
  return n;
}
node('html');
node('body');
node('chart-data-coverage').textContent = '500 recorded prices · 27 Dec 2024 – 24 Dec 2026 · filtered for 10Y · Partial 10Y history';
const document = {
  documentElement: node('html'),
  body: node('body'),
  readyState: 'loading',
  hidden: false,
  getElementById: node,
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: (tag) => node('created-' + tag + '-' + nodes.size),
  addEventListener() {},
};
const context = {
  document,
  window: {
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {},
    ChartResearch: {
      dailyRangeMs(range) {
        return ({ '1Y': 365, '10Y': 3653 }[range] || 1) * 86400000;
      },
    },
  },
  localStorage: { getItem() { return null; }, setItem() {} },
  requestAnimationFrame: () => 1,
  cancelAnimationFrame() {},
  innerWidth: 320,
  innerHeight: 720,
  devicePixelRatio: 1,
  Event: class {},
  MutationObserver: class { observe() {} },
  console,
  E: {
    view: 'overview',
    range: '10Y',
    chartPoints: [
      { t: Date.parse('2024-12-27T00:00:00Z'), p: 250 },
      { t: Date.parse('2026-12-24T00:00:00Z'), p: 258 },
    ],
  },
};
context.window.window = context.window;
vm.createContext(context);
vm.runInContext(designJs, context);

assert.equal(context.lastPlottedCloseIso(), '2026-12-24');
assert.equal(context.firstPlottedCloseIso(), '2024-12-27');
assert.equal(
  context.shortChartSource('CHART · LIVE CACHED EOD CLOSES'),
  'Cached closes · 24 Dec 2026'
);
assert.equal(
  context.shortChartSource('CHART · LIVE CACHED EOD CLOSES · AS OF 2026-12-26'),
  'Cached closes · 24 Dec 2026',
  'short line uses the last plotted close, not a later desk-check date'
);
assert.equal(
  context.shortChartSource('CHART · BUNDLED DEMO DAILY CLOSES'),
  'Demo closes · 24 Dec 2026'
);
assert.equal(context.shortChartSource('AWAITING DATA'), 'Unavailable');
assert.equal(
  context.chartSourceWithAsOf('CHART · LIVE CACHED EOD CLOSES', '2026-12-24'),
  'CHART · LIVE CACHED EOD CLOSES · AS OF 2026-12-24'
);
assert.equal(context.plottedHistorySpan(), '27 Dec 2024 – 24 Dec 2026');
assert.equal(context.historyShorterThanRange(), true);

context.E.range = '1Y';
context.E.chartPoints = [
  { t: Date.parse('2025-12-24T00:00:00Z'), p: 250 },
  { t: Date.parse('2026-12-24T00:00:00Z'), p: 258 },
];
node('chart-data-coverage').textContent = '252 recorded prices · 24 Dec 2025 – 24 Dec 2026 · filtered for 1Y';
assert.equal(context.historyShorterThanRange(), false);
assert.equal(context.lastPlottedCloseIso(), '2026-12-24');

console.log('chart date span helpers PASS');
