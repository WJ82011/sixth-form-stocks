/* MLS-111 — TA depth overlays from daily Massive/Finnhub bars. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const overlays = require(path.join(root, 'site/ta-overlays.js'));
const models = require(path.join(root, 'site/v19-models.js'));
const app = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const look = fs.readFileSync(path.join(root, 'site/look43.js'), 'utf8');
const desk = fs.readFileSync(path.join(root, 'site/ta-desk.js'), 'utf8');
const v19 = fs.readFileSync(path.join(root, 'site/v19.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
const loader = fs.readFileSync(path.join(root, 'site/view-loader.js'), 'utf8');

assert.match(loader, /ta-overlays\.js/);
assert.match(loader, /ta-desk\.js/);
assert.match(loader, /ta-desk\.css/);
assert.match(index, /ta-desk\.css/);
assert.match(index, /data-indicator="ema12"/);
assert.match(index, /data-indicator="ichimoku"/);
assert.match(index, /not Updata|educational/i);

assert.match(app, /TaDesk\.paint/);
assert.match(app, /TaDesk\.expandScale/);
assert.match(app, /volPad/);
assert.match(app, /volGap/);
assert.match(app, /forwardMs/);
assert.match(app, /Price scale/);
assert.match(app, /AS OF/);
assert.match(app, /points\[0\]\.t/);
assert.match(look, /barsSymbol/);
assert.match(look, /TaDesk\.refresh/);
assert.match(desk, /Educational overlays from daily/);
assert.match(desk, /not Updata/);
assert.match(desk, /Ichimoku/);
assert.match(desk, /Volume/);
assert.match(desk, /in this range/);
assert.match(desk, /chartUpdating|chartStale/);
assert.match(desk, /Overlays paused while the chart updates/);
assert.match(desk, /chromeVisible|price-first|forwardMs|5ec8b0/);
assert.match(app, /chartUpdating\|\|E\.chartStale/);
assert.match(v19, /ema12/);
assert.match(v19, /ichimoku/);
assert.match(v19, /senkouA|cloudPts|\+26/);
assert.match(v19, /Look43/);
assert.doesNotMatch(v19, /selected\.includes\('ichimoku'\)\?\['tenkan','kijun','spanA','spanB'\]/);
const proCss = fs.readFileSync(path.join(root, 'site/pro-dashboard.css'), 'utf8');
assert.match(proCss, /:not\(#ta-desk-bar\)/);
assert.match(proCss, /#pd-chart-mount #ta-desk-bar/);
assert.match(proCss, /height:320px/);

// Honesty: do not invent live ticks or claim Updata parity.
assert.doesNotMatch(desk, /Linton Price Target|TradingView paid|live tick/i);
assert.match(desk, /1H \/ 24H stay DEMO\/SNAPSHOT/);

const DAY = 86400000;
const now = Date.now();
const closes = Array.from({ length: 100 }, (_, i) => ({ t: now - (99 - i) * DAY, p: 100 + i }));
const viaModels = models.indicators(closes);
assert.equal(viaModels.length, 100);
assert.equal(viaModels[19].sma20, 109.5);
assert.ok(Number.isFinite(viaModels.at(-1).ema12));
assert.ok(Number.isFinite(viaModels.at(-1).ema26));

const ohlc = Array.from({ length: 120 }, (_, i) => ({
  t: now - (119 - i) * DAY,
  o: 100 + i,
  h: 103 + i,
  l: 98 + i,
  c: 101 + i,
  v: 5000 + i,
}));
const pack = overlays.compute(ohlc);
assert.equal(pack.meta.hasVolume, true);
assert.equal(pack.meta.readyIchimoku, true);
assert.ok(pack.rows.at(-1).tenkan != null);
assert.ok(pack.cloud.some((c) => c.senkouA != null && c.senkouB != null));
assert.ok(pack.meta.forwardMs > 0);
assert.ok(pack.cloud.some((c) => c.forward && c.t > pack.rows.at(-1).t));
// Price-first expandScale keeps distant SMA200 from crushing a tight window.
const deskSrc = fs.readFileSync(path.join(root, 'site/ta-desk.js'), 'utf8');
assert.match(deskSrc, /priceSpan \* 0\.7|reach = priceSpan/);
assert.match(deskSrc, /chromeVisible/);
assert.match(deskSrc, /ctx\.clip\(\)/);

// Close-only path still works and flags honesty.
const closeOnly = overlays.compute(closes);
assert.equal(closeOnly.meta.closeOnly, true);
assert.match(closeOnly.meta.notice, /closes only|Educational/i);

// Executable TaDesk mount in a sandbox.
const nodes = new Map();
function el(id) {
  if (nodes.has(id)) return nodes.get(id);
  const node = {
    id,
    dataset: {},
    hidden: false,
    textContent: '',
    innerHTML: '',
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute() {},
    getAttribute() { return null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    append() {},
    after(child) { this._after = child; },
    addEventListener() {},
    closest() { return null; },
  };
  nodes.set(id, node);
  return node;
}
const toolbar = {
  after(child) { this._after = child; },
  addEventListener() {},
};
const sandbox = {
  window: { addEventListener() {}, Look43: null, Chart43: null, TaOverlays: overlays },
  document: {
    readyState: 'complete',
    body: { dataset: { edition: 'signal' } },
    addEventListener() {},
    getElementById(id) { return el(id); },
    querySelector(sel) { return sel.includes('chart-research-toolbar') ? toolbar : null; },
    querySelectorAll() { return []; },
    createElement(tag) {
      return {
        tagName: tag,
        id: '',
        className: '',
        hidden: false,
        innerHTML: '',
        textContent: '',
        dataset: {},
        style: {},
        setAttribute(k, v) { this[k] = v; },
        addEventListener() {},
        querySelectorAll() { return []; },
      };
    },
  },
  localStorage: { store: {}, getItem(k) { return this.store[k] || null; }, setItem(k, v) { this.store[k] = String(v); } },
  E: { selected: 'AAPL', range: '1M', chartPoints: closes },
  drawChart() {},
  TaOverlays: overlays,
  console,
};
vm.runInNewContext(desk + '\nthis.TaDesk = window.TaDesk || TaDesk;', sandbox);
assert.equal(typeof sandbox.TaDesk.mount, 'function');
sandbox.TaDesk.mount();
assert.ok(toolbar._after, 'TA bar mounted after chart toolbar');
assert.match(String(toolbar._after.innerHTML || ''), /SMA 20|Ichimoku|Volume/);

console.log('PASS ta-depth overlays, chrome wiring, and honesty guards');
