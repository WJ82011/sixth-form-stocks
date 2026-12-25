'use strict';
/**
 * Live Horizons slice 2 — Mac Overview AAPL chart honesty (1D / 1M / 1Y).
 * Public demo + Live Tape left alone.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const site = path.join(root, 'site');
const app = fs.readFileSync(path.join(site, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
const modern = fs.readFileSync(path.join(site, 'modern.css'), 'utf8');
const tape = fs.readFileSync(path.join(site, 'tape.js'), 'utf8');

assert.match(html, /id="chart-mac-status"/);
assert.match(html, /id="chart-mac-retry"/);
assert.match(html, /id="chart-mac-range"/);
assert.match(modern, /\.chart-mac-status\[hidden\]/);
assert.match(app, /function chartMacDesk\(\)/);
assert.match(app, /function fetchMacIntradaySession\(/);
assert.match(app, /function renderChartMacStatus\(/);
assert.match(app, /function chartMacRetry\(/);
assert.match(app, /Free Finnhub \+ Massive Basic cannot supply a live 1D/);
assert.match(app, /LOCAL OBSERVATIONS · FREE FEED HAS NO LIVE 1D BARS/);
assert.match(app, /Price · \$\{fmtUnit\(E\.selected,pick\.p\)\} · Time · \$\{fmtChartStamp/);
assert.match(app, /Close · \$\{fmtUnit\(E\.selected,pick\.p\)\} · \$\{fmtChartStamp/);
assert.match(app, /chartMacDesk\(\)\s*\n?\s*\?`Price ·/);
assert.match(app, /O \$\{fmtUnit\(E\.selected,bar\.o\)\} · H \$\{fmtUnit\(E\.selected,bar\.h\)\}/);
assert.match(app, /mac1dNoProvider/);
assert.match(app, /chart-mac-retry/);
// Live Tape product path untouched in this slice.
assert.doesNotMatch(app, /tapeFreshLiveTrade/);
assert.match(tape, /function tapeFreshLiveTrade/);

function makeDom() {
  const elements = new Map();
  const cls = () => {
    const set = new Set();
    return {
      add(k) { set.add(k); },
      remove(k) { set.delete(k); },
      toggle(k, force) {
        if (force === true) set.add(k);
        else if (force === false) set.delete(k);
        else if (set.has(k)) set.delete(k);
        else set.add(k);
        return set.has(k);
      },
      contains(k) { return set.has(k); },
    };
  };
  function dom(id) {
    if (!elements.has(id)) {
      elements.set(id, {
        id,
        value: '',
        textContent: '',
        innerHTML: '',
        style: {},
        className: '',
        hidden: id === 'chart-mac-status' || id === 'chart-mac-retry',
        disabled: false,
        dataset: {},
        classList: cls(),
        options: [],
        getBoundingClientRect() {
          return id === 'overview-chart'
            ? { width: 900, height: 320, left: 0, top: 0 }
            : { width: 100, height: 40, left: 0, top: 0 };
        },
        getClientRects() {
          return id === 'overview-chart' ? [{ width: 900, height: 320 }] : [];
        },
        getContext() {
          return {
            setTransform() {},
            createLinearGradient() { return { addColorStop() {} }; },
            beginPath() {},
            moveTo() {},
            lineTo() {},
            closePath() {},
            stroke() {},
            fill() {},
            arc() {},
            fillRect() {},
            fillText() {},
            save() {},
            restore() {},
            setLineDash() {},
            roundRect() {},
          };
        },
        addEventListener() {},
        querySelectorAll() { return []; },
        querySelector() { return null; },
      });
    }
    return elements.get(id);
  }
  return {
    elements,
    document: {
      body: { dataset: { edition: 'signal' } },
      documentElement: { dataset: {} },
      getElementById: (id) => dom(id),
      querySelector: (sel) => {
        if (sel === '#overview-chart') return dom('overview-chart');
        if (sel === '#main-chart-panel .chart-wrap' || sel === '.chart-wrap') return dom('chart-wrap');
        return null;
      },
      querySelectorAll: (sel) => {
        if (sel === '#overview-ranges button') {
          return ['1D', '1M', '1Y'].map((range) => ({
            dataset: { range },
            classList: cls(),
            scrollIntoView() {},
          }));
        }
        return [];
      },
      addEventListener() {},
      createElement() { return dom('anon-' + Math.random()); },
    },
  };
}

function loadApp(apiImpl) {
  const { document, elements } = makeDom();
  const calls = [];
  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval() {},
    requestAnimationFrame: (fn) => { fn(); return 1; },
    URLSearchParams,
    Map,
    Set,
    Date,
    Math,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Error,
    parseInt,
    encodeURIComponent,
    document,
    window: {
      ChartResearch: (() => {
        const research = require(path.join(root, 'site/chart-research.js'));
        return {
          normaliseDaily: (rows) => (rows || []).map((x) => ({ t: Number(x.t), p: Number(x.p) })),
          chartSegments: (points) => (points?.length ? [points] : []),
          chartGaps: () => [],
          coverage: (points) => ({
            count: points.length,
            first: points[0]?.t || null,
            last: points.at?.(-1)?.t || null,
            days: 0,
          }),
          describeCoverage: (packet) => packet ? `${packet.freshness || 'saved'} · ${packet.source || ''}` : '',
          dailyRangeMs: research.dailyRangeMs,
          dailyChartWindow: research.dailyChartWindow,
        };
      })(),
      MarketDeskHost: undefined,
      Chart43: undefined,
      Look43: { refresh() {} },
      Desk: undefined,
      Move44: undefined,
      Annotate60: undefined,
      TaDesk: undefined,
      Replay43: undefined,
      MDI: undefined,
      devicePixelRatio: 1,
      addEventListener() {},
      dispatchEvent() {},
    },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    fetch: async () => ({ ok: false }),
    alert() {},
    location: { port: '8765', hostname: '127.0.0.1', search: '', href: 'http://127.0.0.1:8765/' },
    navigator: { userAgent: 'test' },
    performance: { now: () => Date.now() },
  };
  sandbox.window.window = sandbox.window;
  sandbox.window.document = document;
  sandbox.ChartResearch = sandbox.window.ChartResearch;
  sandbox.globalThis = sandbox;
  // Minimal stubs required before app.js evaluates side effects are deferred via DOMContentLoaded.
  const prelude = `
    var STOCK_NAMES = {AAPL:'Apple'};
    var DEFAULT_STOCKS = ['AAPL'];
    var DIRECTORY_BY_SYMBOL = {AAPL:{symbol:'AAPL',name:'Apple'}};
    var STOCK_DIRECTORY = [{symbol:'AAPL',name:'Apple'}];
    function safeSymbol(s){return String(s||'').toUpperCase()==='AAPL'?'AAPL':'';}
    function safeName(s){return STOCK_NAMES[s]||s;}
    function escapeHtml(s){return String(s||'');}
    function fmtUnit(sym,p){return '$'+Number(p).toFixed(2);}
    function fmtPct(){return '+0.00%';}
    function fmtNum(n){return String(n);}
    function fmtPrice(x){return Number(x).toFixed(2);}
    function signClass(){return 'up';}
    function quoteModeBadge(){return {text:'LIVE · CACHED',cls:'is-live'};}
    function quoteFor(){return null;}
    function toast(){}
    function api(path){ return sandboxApi(path); }
  `;
  let apiHandler = apiImpl;
  sandbox.sandboxApi = (path) => {
    calls.push(path);
    return apiHandler(path);
  };
  // Extract only the helper + loadChart-related functions by evaluating a trimmed harness.
  // Full app.js boots on DOMContentLoaded; pull the Live Horizons helpers via Function body copy.
  const helperSrc = app.slice(
    app.indexOf('const macSessionCache=new Map();'),
    app.indexOf('function resetSessionReplay()')
  );
  const loadChartStart = app.indexOf('async function loadChart(fetchHistorical=true,refreshDaily=false)');
  const loadChartEnd = app.indexOf('\nfunction drawChart(){', loadChartStart);
  const loadChartSrc = app.slice(loadChartStart, loadChartEnd);
  const historicalStart = app.indexOf('async function historicalFor(');
  const historicalEnd = app.indexOf('async function forecastHeadlines(', historicalStart);
  const historicalSrc = app.slice(historicalStart, historicalEnd);
  const fmtStart = app.indexOf('function fmtChartStamp(ms,range){');
  const fmtEnd = app.indexOf('\nfunction rangeBar52(', fmtStart);
  const fmtSrc = app.slice(fmtStart, fmtEnd);
  const coverageStart = app.indexOf('function coverageStatus(points,cutoff,end,rawCount){');
  const coverageEnd = app.indexOf('async function loadChart(', coverageStart);
  const coverageSrc = app.slice(coverageStart, coverageEnd);
  const support = `
    ${fmtSrc}
    ${prelude}
    var E = {
      demoMode:false, selected:'AAPL', range:'1Y', chartPoints:[], chartSource:'', chartDomain:null,
      savedSession:false, chartForecast:null, forecastEnabled:false, chartHover:null, chartUpdating:false,
      chartStale:false, candles:new Map(), trades:new Map(), quotes:new Map(), sessionReplay:null,
      heatmapWindow:null, massiveConfigured:true, configured:true, lastHistoryStatus:'', compareSymbol:'',
      comparePoints:[], forecastFocus:false
    };
    function $(id){return document.getElementById(id);}
    function nowMs(){return Date.now();}
    function timeWindow(range){
      const day=86400000;
      return ({'1H':day/24,'1D':day,'1M':30*day,'1Y':365*day}[range]||day);
    }
    function setChartUpdating(on,message){E.chartUpdating=Boolean(on); if(on&&message){var c=$('chart-data-coverage'); if(c)c.textContent=message;}}
    function forecastStatus(){}
    async function loadCompareSeries(){}
    function renderOverview(){}
    function drawChart(){}
    function resetSessionReplay(){E.sessionReplay=null;}
    var chartReq=0, historyRevision=0;
    var pendingHistory=new Map();
    ${helperSrc}
    ${historicalSrc}
    ${coverageSrc}
    ${loadChartSrc}
  `;
  vm.createContext(sandbox);
  vm.runInContext(support, sandbox, { timeout: 5000 });
  return {
    sandbox,
    elements,
    calls,
    setApi(fn) { apiHandler = fn; },
  };
}

(async () => {
  // Public demo: Mac status stays hidden.
  {
    const { sandbox, elements } = loadApp(async () => ({ status: 'ok', points: [] }));
    sandbox.E.demoMode = true;
    sandbox.renderChartMacStatus({ range: '1Y', source: 'DEMO', freshness: 'SNAPSHOT', gaps: '—', notice: '', canRetry: false });
    assert.equal(elements.get('chart-mac-status').hidden, true);
  }

  // Mac 1Y: provider daily bars → status visible with source/freshness.
  {
    const now = Date.now();
    const points = Array.from({ length: 40 }, (_, i) => ({ t: now - (40 - i) * 86400000, p: 100 + i }));
    const { sandbox, elements, calls } = loadApp(async (path) => {
      if (path.startsWith('/api/history')) return { points: [], coverage: null };
      if (path.includes('/api/imported-history')) return { status: 'no_data' };
      if (path.includes('/api/saved-daily') || path.includes('/api/candles')) {
        return {
          status: 'ok',
          provider: 'massive',
          cached: true,
          live: true,
          mode: 'live',
          coverage: { freshness: 'live', asOf: now, source: 'Massive EOD', complete: true, tradingGapCount: 0 },
          candles: { t: points.map((p) => Math.floor(p.t / 1000)), c: points.map((p) => p.p) },
        };
      }
      return { status: 'no_data' };
    });
    sandbox.E.demoMode = false;
    sandbox.E.range = '1Y';
    sandbox.E.selected = 'AAPL';
    // A quote refresh may finish while daily history is still in flight.
    const loading = sandbox.loadChart(true, false);
    await sandbox.loadChart(false);
    await loading;
    assert.equal(elements.get('chart-mac-status').hidden, false);
    assert.match(elements.get('chart-mac-range').textContent, /1Y/);
    assert.match(elements.get('chart-mac-source').textContent, /MASSIVE|EOD|DAILY/i);
    assert.match(elements.get('chart-mac-freshness').textContent, /LIVE|AS OF|Massive/i);
    assert.ok(sandbox.E.chartPoints.length > 10);
    assert.ok(calls.some((p) => p.includes('/api/saved-daily') || p.includes('/api/candles')));
  }

  // Mac 1D without minute bars: honest notice, no invented series, retry offered.
  {
    const { sandbox, elements } = loadApp(async (path) => {
      if (path.startsWith('/api/history')) return { points: [], coverage: null };
      if (path.includes('/api/v3/equity-session')) {
        return { status: 'unavailable', notice: 'Free Finnhub + Massive Basic cannot supply a live 1D equity candle series for this stock.', points: [] };
      }
      return { status: 'no_data' };
    });
    sandbox.E.demoMode = false;
    sandbox.E.range = '1D';
    sandbox.E.selected = 'AAPL';
    await sandbox.loadChart(true, false);
    assert.equal(elements.get('chart-mac-status').hidden, false);
    assert.match(elements.get('chart-mac-notice').textContent, /cannot supply a live 1D/i);
    assert.match(sandbox.E.chartSource, /FREE FEED HAS NO LIVE 1D|LOCAL OBSERVATIONS/i);
    assert.equal(sandbox.E.chartPoints.length, 0);
    assert.equal(elements.get('chart-mac-retry').hidden, false);
  }

  // Mac 1D with Massive session minutes: real bars + gaps left to helpers.
  {
    const dayStart = Date.parse('2026-12-10T14:30:00Z');
    const points = Array.from({ length: 20 }, (_, i) => ({ t: dayStart + i * 60000, p: 190 + i * 0.1, source: 'massive_minute' }));
    const { sandbox, elements } = loadApp(async (path) => {
      if (path.startsWith('/api/history')) return { points: [], coverage: null };
      if (path.includes('/api/v3/equity-session')) {
        return {
          status: 'ok',
          day: '2026-12-10',
          points,
          coverage: { freshness: 'saved', asOf: dayStart + 20 * 60000, source: 'Massive split-adjusted minute bars', complete: false, tradingGapCount: 2, fillsable: false },
        };
      }
      return { status: 'no_data' };
    });
    sandbox.E.demoMode = false;
    sandbox.E.range = '1D';
    sandbox.E.selected = 'AAPL';
    await sandbox.loadChart(true, false);
    assert.ok(sandbox.E.chartPoints.length >= 15);
    assert.match(sandbox.E.chartSource, /MASSIVE/);
    assert.match(elements.get('chart-mac-freshness').textContent, /SAVED|AS OF|Massive/i);
    assert.doesNotMatch(elements.get('chart-mac-notice').textContent, /cannot supply a live 1D/i);
  }

  // Range switch + failed daily recovery via chartMacRetry.
  {
    let failOnce = true;
    const now = Date.now();
    const points = Array.from({ length: 25 }, (_, i) => ({ t: now - (25 - i) * 86400000, p: 150 + i }));
    const harness = loadApp(async (path) => {
      if (path.startsWith('/api/history')) return { points: [], coverage: null };
      if (path.includes('/api/imported-history')) return { status: 'no_data' };
      if (path.includes('/api/saved-daily') || path.includes('/api/candles')) {
        if (failOnce) {
          return { status: 'error', message: 'provider timeout', candles: null, provider: 'massive' };
        }
        return {
          status: 'ok',
          provider: 'massive',
          cached: true,
          live: true,
          mode: 'live',
          coverage: { freshness: 'live', asOf: now, source: 'Massive EOD', complete: true, tradingGapCount: 0 },
          candles: { t: points.map((p) => Math.floor(p.t / 1000)), c: points.map((p) => p.p) },
        };
      }
      return { status: 'no_data' };
    });
    harness.sandbox.E.demoMode = false;
    harness.sandbox.E.range = '1M';
    harness.sandbox.E.selected = 'AAPL';
    await harness.sandbox.loadChart(true, false);
    assert.equal(harness.sandbox.E.chartPoints.length, 0);
    assert.equal(harness.elements.get('chart-mac-retry').hidden, false);
    failOnce = false;
    harness.sandbox.chartMacRetry();
    // chartMacRetry kicks loadChart async — await a tick.
    await new Promise((r) => setTimeout(r, 40));
    assert.ok(harness.sandbox.E.chartPoints.length > 10, 'retry should recover provider bars');
    harness.sandbox.E.range = '1Y';
    await harness.sandbox.loadChart(true, false);
    assert.match(harness.elements.get('chart-mac-range').textContent, /1Y/);
  }

  console.log('live horizons chart assertions passed');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
