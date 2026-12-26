'use strict';
/**
 * Phase 5 slice 1 — honesty-critical offline regressions.
 * Gaps vs prior suites: visible quote labels (fresh / stale / snapshot / missing),
 * public Tape DEMO REPLAY vs Mac recorded pathway, Forecast Lab withheld UI
 * (no purple path when verified daily closes are missing).
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const site = path.join(root, 'site');

function makeDom() {
  const elements = new Map();
  const cls = () => {
    const set = new Set();
    return {
      add(k) {
        set.add(k);
      },
      remove(k) {
        set.delete(k);
      },
      toggle(k, force) {
        if (force === true) set.add(k);
        else if (force === false) set.delete(k);
        else if (set.has(k)) set.delete(k);
        else set.add(k);
        return set.has(k);
      },
      contains(k) {
        return set.has(k);
      },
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
        width: 0,
        height: 0,
        hidden: false,
        dataset: {},
        classList: cls(),
        events: {},
        options: [],
        setAttribute(k, v) {
          this[k] = v;
          if (String(k).startsWith('data-')) this.dataset[String(k).slice(5)] = v;
        },
        removeAttribute(k) {
          delete this[k];
        },
        getAttribute(k) {
          return this[k];
        },
        addEventListener(k, cb) {
          this.events[k] = cb;
        },
        querySelectorAll(sel) {
          if (sel === '[data-symbol]') return [];
          return [];
        },
        querySelector(sel) {
          if (sel === '.forecast-withheld-reason') {
            const m = String(this.innerHTML || '').match(
              /<p class="forecast-withheld-reason"[^>]*>([\s\S]*?)<\/p>/
            );
            return m ? { textContent: m[1].replace(/<[^>]+>/g, '') } : null;
          }
          if (sel === '.forecast-tiles') {
            const m = String(this.innerHTML || '').match(
              /<div class="forecast-tiles">([\s\S]*?)<\/div>/
            );
            return m ? { innerHTML: m[1], textContent: m[1].replace(/<[^>]+>/g, ' ') } : null;
          }
          if (sel === 'h2') {
            const m = String(this.innerHTML || '').match(/<h2>([\s\S]*?)<\/h2>/);
            return m ? { textContent: m[1].replace(/<[^>]+>/g, '') } : null;
          }
          return null;
        },
        getBoundingClientRect() {
          return id === 'tape-canvas' || id === 'overview-chart'
            ? { width: 900, height: 320, left: 0, top: 0 }
            : { width: 100, height: 40, left: 0, top: 0 };
        },
        getClientRects() {
          return [{ width: 900, height: 320 }];
        },
        getContext() {
          return {
            setTransform() {},
            clearRect() {},
            beginPath() {},
            moveTo() {},
            lineTo() {},
            stroke() {},
            fillText() {},
            fillRect() {},
            fill() {},
            save() {},
            restore() {},
            closePath() {},
            arc() {},
            setLineDash() {},
            createLinearGradient() {
              return { addColorStop() {} };
            },
          };
        },
        blur() {},
        setPointerCapture() {},
      });
    }
    return elements.get(id);
  }
  return { elements, dom };
}

function loadApp(opts = {}) {
  const { dom } = makeDom();
  const body = Object.assign(dom('body'), { dataset: { edition: 'signal' } });
  const host = opts.host || { demoMode: false };
  const chartWrap = Object.assign(dom('chart-wrap'), {
    classList: dom('chart-wrap').classList,
    dataset: {},
    setAttribute() {},
  });
  const context = {
    Date,
    Math,
    Number,
    JSON,
    Object,
    Array,
    Set,
    Map,
    RegExp,
    String,
    Promise,
    Intl,
    console,
    URL,
    Blob,
    window: {
      devicePixelRatio: 1,
      addEventListener() {},
      dispatchEvent() {},
      scrollTo() {},
      WebSocket: { OPEN: 1 },
      MarketDeskHost: host,
    },
    document: {
      readyState: 'loading',
      body,
      documentElement: { dataset: {} },
      getElementById: dom,
      addEventListener() {},
      createElement: () => dom('new'),
      querySelectorAll() {
        return [];
      },
      querySelector(sel) {
        if (String(sel).includes('chart-wrap')) return chartWrap;
        return null;
      },
    },
    localStorage: {
      getItem() {
        return null;
      },
      setItem() {},
    },
    navigator: { onLine: true },
    requestAnimationFrame(fn) {
      fn();
      return 1;
    },
    setTimeout() {
      return 1;
    },
    clearTimeout() {},
    setInterval() {
      return 2;
    },
    clearInterval() {},
    fetch: async () => ({ ok: true, json: async () => ({}) }),
  };
  if (opts.chartResearch !== false) {
    context.ChartResearch = require(path.join(site, 'chart-research.js'));
  }
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(site, 'market-hours.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(site, 'app.js'), 'utf8'), context);
  if (opts.tape) {
    vm.runInContext(fs.readFileSync(path.join(site, 'tape.js'), 'utf8'), context);
  }
  return { context, dom, run: (code) => vm.runInContext(code, context) };
}

module.exports = (async () => {
  let checks = 0;
  function ok(cond, label) {
    assert.ok(cond, label);
    checks += 1;
  }

  // --- 1) Quotes: fresh / stale / snapshot / missing — visible labels + no invented price ---
  {
    const { run } = loadApp({
      host: { demoMode: true, quoteSource: 'live' },
    });
    const nowSec = Math.floor(Date.now() / 1000);

    run(`E.demoMode=true;E.configured=true;E.watch=['AAPL','MSFT','NVDA','ZZZZ'];`);

    // Fresh LIVE · CACHED (public host with live quoteSource).
    run(
      `E.quotes.set('AAPL',{quote:{c:190.25,pc:188,o:189,h:191,l:187.5,t:${nowSec},dp:1.2},receivedAt:Date.now(),demoMode:false,live:true,mode:'live',stale:false});`
    );
    let badge = run(`quoteModeBadge('AAPL')`);
    ok(badge.text === 'LIVE · CACHED', 'fresh public quote badge is LIVE · CACHED');
    ok(badge.cls === 'is-live', 'fresh public quote badge class is-live');
    let fresh = run(`freshnessInfo('AAPL')`);
    ok(/LIVE · CACHED/.test(fresh.label), 'freshness label names LIVE · CACHED');
    ok(/not a recorded trade tape|latest print/i.test(fresh.label), 'freshness denies tick-tape reading');
    ok(/Recorded /.test(fresh.recorded) && /\d/.test(fresh.recorded), 'freshness includes recorded timestamp');
    let q = run(`quoteFor('AAPL')`);
    ok(q && q.p === 190.25 && q.stale !== true && q.type === 'quote', 'quoteFor keeps live cached close');
    ok(/LIVE · CACHED FINNHUB QUOTE/.test(q.source), 'quoteFor source is LIVE · CACHED, not live trade');
    ok(!/VERIFIED FINNHUB TRADE/.test(q.source), 'cached close must not appear as verified live trade');

    const heroLive = run(`heroHTML('AAPL')`);
    ok(/LIVE · CACHED/.test(heroLive), 'hero card shows LIVE · CACHED badge');
    ok(/190\.25|190\.3/.test(heroLive), 'hero shows real last');
    ok(!/NO DATA/.test(heroLive), 'hero does not say NO DATA when priced');

    // Stale while session-open / stale flag.
    run(
      `E.quotes.set('MSFT',{quote:{c:400,pc:402,o:401,h:403,l:399,t:${nowSec - 3600},dp:-0.5},receivedAt:Date.now(),demoMode:false,live:true,mode:'stale',stale:true});`
    );
    badge = run(`quoteModeBadge('MSFT')`);
    ok(badge.text === 'STALE', 'stale quote badge is STALE');
    fresh = run(`freshnessInfo('MSFT')`);
    ok(/STALE/.test(fresh.label) && /not a live tick/i.test(fresh.label), 'stale freshness denies live tick');
    q = run(`quoteFor('MSFT')`);
    ok(q && q.stale === true && q.type === 'stale', 'quoteFor marks stale');
    ok(/STALE FINNHUB QUOTE/.test(q.source), 'stale source label');
    const heroStale = run(`heroHTML('MSFT')`);
    ok(/>STALE</.test(heroStale) || /quote-mode-badge is-stale/.test(heroStale), 'hero shows STALE badge');

    // Snapshot / bundled close must not look live.
    run(
      `E.quotes.set('NVDA',{quote:{c:120,pc:118,t:${nowSec},dp:1.7},receivedAt:Date.now(),demoMode:true,live:false,mode:'snapshot'});`
    );
    badge = run(`quoteModeBadge('NVDA')`);
    ok(badge.text === 'SNAPSHOT' || badge.text === 'DEMO', 'snapshot quote is SNAPSHOT/DEMO');
    ok(badge.cls === 'is-snapshot', 'snapshot badge class');
    fresh = run(`freshnessInfo('NVDA')`);
    ok(/SNAPSHOT|DEMO/.test(fresh.label), 'snapshot freshness label');
    ok(!/LIVE · CACHED/.test(fresh.label), 'snapshot freshness is not LIVE · CACHED');
    q = run(`quoteFor('NVDA')`);
    ok(q && q.p === 120, 'snapshot still exposes bundled close');
    ok(/SNAPSHOT/.test(q.source) && !/FINNHUB|LIVE/.test(q.source), 'snapshot source identifies demo data');
    const heroSnap = run(`heroHTML('NVDA')`);
    ok(/SNAPSHOT|DEMO/.test(heroSnap), 'hero snapshot badge');
    ok(!/LIVE · CACHED/.test(heroSnap), 'hero does not stamp LIVE · CACHED on snapshot');

    // Missing quote — never invent a price or OHLC range.
    run(`E.quotes.delete('ZZZZ');E.trades.delete('ZZZZ');`);
    badge = run(`quoteModeBadge('ZZZZ')`);
    ok(badge.text === 'NO DATA', 'missing quote badge is NO DATA');
    fresh = run(`freshnessInfo('ZZZZ')`);
    ok(fresh.q == null && /No price received/.test(fresh.label), 'missing freshness has no price');
    ok(run(`quoteFor('ZZZZ')`) == null, 'quoteFor returns null when missing');
    const heroMiss = run(`heroHTML('ZZZZ')`);
    ok(/class="hero-price">—</.test(heroMiss), 'missing hero price is em dash');
    ok(/NO DATA/.test(heroMiss), 'missing hero age says NO DATA');
    ok(/Waiting for a price/.test(heroMiss), 'missing hero change copy');
    ok(!/class="hero-price">\$/.test(heroMiss), 'missing hero invents no $ price');
    ok(!/\bO\s+\$|\bH\s+\$|\bL\s+\$/.test(heroMiss), 'missing hero invents no OHLC range');

    // Close-only payload: o/h/l absent → null fields, not decorative invented range in quoteFor.
    run(
      `E.quotes.set('AAPL',{quote:{c:55.5,pc:55,t:${nowSec},dp:0.9},receivedAt:Date.now(),demoMode:false,live:true,mode:'live'});`
    );
    q = run(`quoteFor('AAPL')`);
    ok(q.o == null && q.h == null && q.l == null, 'missing OHLC fields stay null (no invented range)');
    ok(q.p === 55.5 && q.pc === 55, 'close + previous close still pass through');
  }

  // --- 2) Public Tape DEMO REPLAY vs Mac recorded pathway ---
  {
    const pub = loadApp({
      host: { demoMode: true, quoteSource: 'live' },
      tape: true,
    });
    pub.run(
      `E.watch=['AAPL'];E.configured=false;E.view='tape';E.demoMode=true;E.quotes.set('AAPL',{quote:{c:100,pc:99,o:98,h:101,l:97,t:Math.floor(Date.now()/1000),dp:1},receivedAt:Date.now(),demoMode:false,live:true,mode:'live'});`
    );
    pub.run('tapeSetup();');
    const t = Date.now();
    pub.run(
      `T.events=[{t:${t - 20000},p:100.5,v:100,id:1},{t:${t - 5000},p:100.2,v:50,id:2}];tapeRender();`
    );
    ok(
      /DEMO REPLAY/i.test(pub.dom('tape-trades-eyebrow').textContent),
      'public tape eyebrow is DEMO REPLAY'
    );
    ok(
      /DEMO REPLAY/i.test(pub.dom('tape-trades-mode-badge').textContent),
      'public tape badge is DEMO REPLAY'
    );
    ok(
      /LAST DEMO REPLAY PRINT/i.test(pub.dom('tape-metric-price-label').textContent),
      'public metric label is DEMO REPLAY print'
    );
    ok(
      /DEMO REPLAY/.test(pub.dom('tape-trades-body').innerHTML),
      'public trade rows labelled DEMO REPLAY'
    );
    ok(
      /TRADES · DEMO REPLAY/.test(pub.dom('tape-cadence').innerHTML),
      'public cadence chip is DEMO REPLAY'
    );
    ok(pub.dom('tape-trades-banner').hidden === false, 'public DEMO banner visible');

    const mac = loadApp({ host: { demoMode: false }, tape: true });
    mac.run(
      `E.watch=['AAPL'];E.configured=true;E.wsOpen=true;E.subscribed=new Set(['AAPL']);E.view='tape';E.demoMode=false;E.quotes.set('AAPL',{quote:{c:100,pc:99,o:98,h:101,l:97,t:Math.floor(Date.now()/1000),dp:1},receivedAt:Date.now(),demoMode:false,live:true,mode:'live'});`
    );
    mac.run('tapeSetup();');
    mac.run(
      `T.events=[{t:${t - 20000},p:100.5,v:100,id:1},{t:${t - 5000},p:100.2,v:50,id:2}];tapeRender();`
    );
    ok(
      !/DEMO REPLAY/i.test(mac.dom('tape-trades-eyebrow').textContent),
      'Mac tape eyebrow is not DEMO REPLAY'
    );
    ok(
      /RECENT TRADES/i.test(mac.dom('tape-trades-eyebrow').textContent),
      'Mac tape eyebrow is RECENT TRADES'
    );
    ok(
      /LAST CONFIRMED TRADE/i.test(mac.dom('tape-metric-price-label').textContent),
      'Mac metric label is LAST CONFIRMED TRADE'
    );
    ok(
      !/DEMO REPLAY/.test(mac.dom('tape-trades-body').innerHTML),
      'Mac trade rows are not DEMO REPLAY'
    );
    ok(/● TRADE/.test(mac.dom('tape-trades-body').innerHTML), 'Mac rows use TRADE feed label');
    ok(
      /TRADES · RECORDED \/ WS/.test(mac.dom('tape-cadence').innerHTML),
      'Mac cadence chip is RECORDED / WS'
    );
    ok(
      mac.dom('tape-trades-banner').hidden === true ||
        !/DEMO REPLAY/.test(String(mac.dom('tape-trades-banner').textContent || '')),
      'Mac DEMO banner hidden / not DEMO REPLAY'
    );
    ok(
      !/DEMO REPLAY/i.test(mac.dom('tape-metric-price-note').textContent || ''),
      'Mac metric note is not DEMO REPLAY'
    );
  }

  // --- 3) Forecast Lab: missing verified daily closes → withheld copy, no purple path ---
  {
    const { run, dom, context } = loadApp({ host: { demoMode: true } });
    run(`E.demoMode=true;E.selected='AMD';`);
    dom('forecast-select').value = 'AMD';
    dom('forecast-content').innerHTML = '';

    const withheldNotice =
      'Verified daily closes are too thin for AMD. Missing evidence stays missing — no purple path is drawn.';
    context.api = async (p) => {
      if (String(p).includes('/api/v3/forecast61')) {
        return {
          status: 'withheld',
          symbol: 'AMD',
          method: 'forecast61',
          notice: withheldNotice,
          observations: 3,
          rows: [],
          horizons: [
            { horizon: 5, status: 'withheld', modelErrorPP: null, baselineErrorPP: null, testCases: 0 },
          ],
          inputs: 'Saved daily closes only.',
          trainingNote: 'Need denser verified closes.',
          first: '—',
          anchorDate: '',
          issuedCount: 0,
          interpolation: [],
        };
      }
      return { items: [], available: false, live: false };
    };
    run(`forecastHeadlines=async()=>({items:[],available:false,live:false,message:'none'});`);

    await run(`runForecast()`);

    const html = dom('forecast-content').innerHTML;
    ok(/Learned path withheld/.test(html), 'Forecast Lab heading is withheld');
    ok(/forecast-withheld-reason/.test(html), 'withheld reason element present');
    ok(
      html.includes(withheldNotice) || /Verified daily closes are too thin/.test(html),
      'withheld explanation shown'
    );
    ok(/No purple forecast is drawn/.test(html), 'copy states no purple forecast is drawn');
    ok(!/EVALUATED/.test(html), 'no evaluated horizon tiles when withheld');
    ok(/Withheld/.test(html), 'learned path tile says Withheld');
    ok(!/\$\d/.test(html.match(/<div class="forecast-tiles">[\s\S]*?<\/div>/)?.[0] || ''), 'no priced forecast tiles when withheld');
  }

  // --- 3b) Overview loadChart(): same symbol learned → withheld via real forecast request ---
  {
    const { run, dom, context } = loadApp({ host: { demoMode: false } });
    const now = Date.now();
    const DAY = 86400000;
    const candleT = [];
    const candleC = [];
    for (let i = 90; i >= 0; i -= 1) {
      candleT.push(Math.floor((now - i * DAY) / 1000));
      candleC.push(100 + (90 - i) * 0.05);
    }
    const learnedPacket = {
      status: 'learned',
      symbol: 'AMD',
      method: 'forecast61',
      notice: 'Learned path beat an unchanged price on later tests.',
      anchorDate: '2026-12-01',
      observations: 90,
      rows: [
        { day: 0, price: 104.5, low: 103, high: 106 },
        { day: 5, price: 105.2, low: 103.5, high: 107 },
        { day: 10, price: 106.1, low: 104, high: 108.5 },
      ],
      horizons: [{ horizon: 5, status: 'learned', modelErrorPP: 1.1, baselineErrorPP: 2.2, testCases: 8 }],
      inputs: 'Saved daily closes only.',
      trainingNote: 'Fixture learned path.',
      first: '2026-09-01',
      issuedCount: 0,
      interpolation: [],
    };
    const withheldNotice =
      'Verified daily closes are too thin for AMD. Missing evidence stays missing — no purple path is drawn.';
    const withheldPacket = {
      status: 'withheld',
      symbol: 'AMD',
      method: 'forecast61',
      notice: withheldNotice,
      observations: 3,
      rows: [],
      horizons: [
        { horizon: 5, status: 'withheld', modelErrorPP: null, baselineErrorPP: null, testCases: 0 },
      ],
      inputs: 'Saved daily closes only.',
      trainingNote: 'Need denser verified closes.',
      first: '—',
      anchorDate: '',
      issuedCount: 0,
      interpolation: [],
    };

    let forecastMode = 'learned';
    const forecastCalls = [];
    context.api = async (p) => {
      const path = String(p);
      if (path.includes('/api/history')) return { points: [] };
      if (path.includes('/api/imported-history')) return { status: 'no_data' };
      if (path.includes('/api/saved-daily') || path.includes('/api/candles')) {
        return {
          status: 'ok',
          provider: 'massive',
          source: 'Massive · split-adjusted US daily closes (EOD)',
          cached: true,
          live: false,
          mode: 'snapshot',
          candles: { t: candleT, c: candleC },
        };
      }
      if (path.includes('/api/v3/forecast61')) {
        forecastCalls.push(path);
        return forecastMode === 'learned' ? learnedPacket : withheldPacket;
      }
      return {};
    };

    // Keep forecastStatus + loadChart real; quiet unrelated Overview chrome.
    run(`
      renderOverview=()=>{};
      drawChart=()=>{};
      window.Look43=undefined;
      window.Desk=undefined;
      window.MDI=undefined;
      E.demoMode=false;
      E.configured=true;
      E.massiveConfigured=true;
      E.selected='AMD';
      E.range='1Y';
      E.forecastEnabled=true;
      E.compareSymbol='';
      E.candles.clear();
      E.chartForecast=null;
    `);

    forecastCalls.length = 0;
    await run(`loadChart()`);
    ok(
      forecastCalls.some((p) => /\/api\/v3\/forecast61\?symbol=AMD/.test(p)),
      'loadChart requested forecast61 for AMD (learned)'
    );
    ok(run(`E.chartForecast && E.chartForecast.status === 'learned'`), 'learned forecast is attached for Overview');
    ok(run(`Array.isArray(E.chartForecast.rows) && E.chartForecast.rows.length > 1`), 'learned path has multiple rows to draw');
    ok(
      /Learned path beat an unchanged price/.test(dom('chart-forecast-legend').textContent) &&
        dom('chart-forecast-legend').classList.contains('active'),
      'Overview legend shows learned forecast as active'
    );

    // Same symbol: withheld response must remove the purple path via production loadChart logic.
    forecastMode = 'withheld';
    forecastCalls.length = 0;
    run(`E.candles.clear();`);
    await run(`loadChart()`);
    ok(
      forecastCalls.some((p) => /\/api\/v3\/forecast61\?symbol=AMD/.test(p)),
      'loadChart requested forecast61 for AMD (withheld)'
    );
    ok(run(`E.chartForecast`) == null, 'withheld forecast clears Overview chartForecast via loadChart');
    ok(
      dom('chart-forecast-legend').textContent.includes(withheldNotice) ||
        /Verified daily closes are too thin|No purple line is drawn/.test(
          dom('chart-forecast-legend').textContent
        ),
      'Overview legend shows withheld reason'
    );
    ok(
      !dom('chart-forecast-legend').classList.contains('active'),
      'Overview legend is not active when forecast is withheld'
    );
  }

  // Static guard: Phase 4 lazy directory load still present (do not regress).
  {
    const app = fs.readFileSync(path.join(site, 'app.js'), 'utf8');
    const cloud = fs.readFileSync(path.join(site, 'cloud-host.js'), 'utf8');
    ok(/stockDirectoryReady/.test(app) && /stockDirectoryError/.test(app), 'Phase 4 directory load state preserved');
    ok(/Stock directory was empty/.test(app), 'Phase 4 empty-directory error preserved');
    ok(/function ensureListingsIndex/.test(cloud) && /listingsReady = null/.test(cloud), 'Phase 4 listings retry preserved');
  }

  console.log('PASS phase5 reliability honesty: ' + checks + ' checks');
  return checks;
})();

if (require.main === module) {
  module.exports.catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
