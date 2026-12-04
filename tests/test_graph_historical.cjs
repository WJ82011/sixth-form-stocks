/* Graph historical coverage: Overview 5D/YTD ranges, deeper Massive fetch, DEMO 24H tape. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const appSrc = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const cloudSrc = fs.readFileSync(path.join(root, 'site/cloud-host.js'), 'utf8');
const moversSrc = fs.readFileSync(path.join(root, 'site/movers.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
const exportSrc = fs.readFileSync(path.join(root, 'tools/export-demo-snapshot.py'), 'utf8');
const sourcesSrc = fs.readFileSync(path.join(root, 'tools/demo_data_sources.py'), 'utf8');
const candlesSrc = fs.readFileSync(path.join(root, 'lib/candles-api.js'), 'utf8');
const C = require(path.join(root, 'site/chart-research.js'));
const snapshot = JSON.parse(fs.readFileSync(path.join(root, 'site/demo/snapshot.json'), 'utf8'));

assert.match(html, /data-range="5D"/);
assert.match(html, /data-range="YTD"/);
assert.match(html, /data-range="1Y" class="active"/);
assert.match(html, /app\.js\?v=6\.9\.20/);
assert.match(html, /cloud-host\.js\?v=6\.9\.16/);

assert.match(appSrc, /range:'1Y'/);
assert.match(appSrc, /function ytdWindowMs/);
assert.match(appSrc, /'5D':7/);
assert.match(appSrc, /years===1\?750/);
assert.ok(appSrc.includes("'5D','1W','1M','3M','6M','YTD','1Y'"));

assert.match(candlesSrc, /750 \* 86400/);
assert.match(sourcesSrc, /days: int = 750/);
assert.match(exportSrc, /window_ms: int = 24 \* 3600000/);
assert.match(exportSrc, /n=360/);
assert.match(cloudSrc, /DEMO_TAPE_REPLAY_MS = 24 \* 3600000/);
assert.match(moversSrc, /24 \* 3600000/);

assert.ok(snapshot.tape.AAPL.events.length >= 300);
assert.ok((snapshot.dailyBars.AAPL.t || []).length >= 400);

const nodes = new Map();
const el = (id) => {
  if (!nodes.has(id)) nodes.set(id, { textContent: '', classList: { toggle() {}, add() {}, remove() {} } });
  return nodes.get(id);
};
const ctx = vm.createContext({
  document: {
    getElementById: el,
    readyState: 'loading',
    addEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
  },
  console,
  URL,
  ChartResearch: C,
  Date,
  Math,
});
vm.runInContext(appSrc, ctx);
ctx.$ = el;
const run = (s) => vm.runInContext(s, ctx);
const DAY = 86400000;
const now = Date.now();

assert.equal(run("timeWindow('5D')"), 7 * DAY);
assert.ok(Math.abs(run('ytdWindowMs(' + now + ')') - (now - Date.UTC(new Date(now).getUTCFullYear(), 0, 1))) < 2);
assert.ok(run("timeWindow('YTD')") >= DAY);
assert.equal(run("forecastHorizon('5D')"), 3);
assert.equal(run("forecastHorizon('YTD')"), 60);

assert.match(
  fs.readFileSync(path.join(root, 'site/chart-research.js'), 'utf8'),
  /'5D':2\.5\*DAY/
);
assert.match(
  fs.readFileSync(path.join(root, 'site/chart-research.js'), 'utf8'),
  /'YTD':10\*DAY/
);
assert.equal(C.chartSegments([{ t: now - 4 * DAY, p: 1 }, { t: now, p: 2 }], '5D').length, 2);

(async () => {
  const calls = [];
  ctx.api = async (p) => {
    calls.push(p);
    if (p.startsWith('/api/imported-history')) return { status: 'no_data' };
    if (p.startsWith('/api/candles') || p.startsWith('/api/saved-daily')) {
      return {
        status: 'ok',
        provider: 'massive',
        live: true,
        mode: 'live',
        candles: {
          s: 'ok',
          t: [Math.floor(now / 1000) - 400 * 86400, Math.floor(now / 1000)],
          c: [100, 110],
          o: [100, 110],
          h: [101, 111],
          l: [99, 109],
          v: [1, 1],
        },
      };
    }
    return { status: 'no_data' };
  };
  run("E.configured=true;E.massiveConfigured=true;E.demoMode=true;E.candles.clear()");
  await run("historicalFor('AAPL','1Y')");
  const candleCall = calls.find((p) => p.startsWith('/api/candles'));
  assert.ok(candleCall, 'demo path prefers /api/candles for live Massive/Finnhub EOD');
  const req = new URL('http://local' + candleCall);
  const span = Number(req.searchParams.get('to')) - Number(req.searchParams.get('from'));
  assert.ok(span >= 700 * 86400, '1Y chart requests Massive Basic-sized EOD window');
  console.log('Graph historical coverage: 5D/YTD ranges, Massive depth, DEMO 24H tape assertions passed');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
