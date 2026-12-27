/* Lazy view bundles for faster first paint on static hosts. Mac server.py serves site/ by suffix. */
(function () {
  'use strict';

  const norm = (url) => String(url).split('?', 1)[0];

  // Phase 4 slice 1: keep shell/chart/walkthrough on the critical path.
  // View-owned modules (tape replay/practice, heatmap coverage, company events)
  // load with their VIEW_BUNDLES. CSS already linked from index.html must not be
  // re-queued here with a different ?v= (that duplicated /ta-desk.css on cold load).
  const BOOT_SCRIPTS = [
    '/navigation.js',
    '/market-hours.js?v=6.11.5-p5o2',
    '/chart-research.js?v=6.11.7-1w',
    '/ta-overlays.js?v=6.9.17',
    '/shell43.js?v=6.11.1-earn1-group',
    '/look43.js?v=6.11.8-desk5',
    '/design.js?v=6.11.11-motion',
    '/desk68.js?v=6.8.0',
    '/signal.js',
    '/pro.js?v=6.9.18',
    '/terminal.js?v=6.9.6',
    '/pro-dashboard.js?v=6.11.1',
    '/movers.js?v=6.11.2',
    '/desk.js?v=6.11.8-desk8',
    '/home-market-overview.js?v=1.1.0',
    '/v3.js?v=6.11.6-portfolio',
    '/desk50.js?v=6.5.0',
    '/workspace60.js?v=6.0.0b',
    '/annotate60.js?v=6.0.2',
    '/chart43.js?v=6.11.8-desk1',
    '/ta-desk.js?v=6.11.0-chart1',
    '/move44.js?v=4.5.0r',
    '/v43.js?v=6.9.6',
    '/evidence69.js?v=6.11.0-evidence1',
  ];

  const BOOT_STYLES = [
    '/desk.css?v=6.11.1',
    '/design.css?v=4.0.2',
    '/v3.css?v=6.11.0-pnl1',
    '/v43.css?v=6.9.7',
    '/evidence69.css?v=6.11.0-evidence1',
    '/desk-edition.css?v=30',
  ];

  const BUNDLES = {
    heatmap: {
      scripts: ['/heatmap.js?v=4.6.1'],
      styles: ['/heatmap.css?v=4.6.0'],
    },
    // Separate from idle heatmap preload so cold Overview does not pull coverage JS early.
    'heatmap-coverage': {
      // Cache-bust past #107 boot URLs so returning browsers cannot reuse
      // DOMContentLoaded-only copies after lazy load.
      scripts: ['/overview60.js?v=6.11.5-p4'],
      styles: [],
      after: () => {
        if (!window.Overview60) return;
        if (typeof Overview60.mount === 'function') Overview60.mount();
        if (typeof Overview60.load === 'function') Overview60.load();
      },
    },
    screener: {
      scripts: ['/screener.js'],
      styles: ['/screener.css'],
    },
    crypto: {
      scripts: ['/crypto38.js?v=5.6.1', '/crypto57.js?v=5.7.1'],
      styles: ['/crypto38.css?v=5.7.1'],
    },
    tape: {
      // replay before practice — Practice67 optionally drives Replay43.
      scripts: ['/tape.js?v=5.5.4-lh1', '/replay43.js?v=6.11.5-p4', '/practice67.js?v=6.11.5-p4'],
      styles: ['/tape.css?v=5.4.4-lh1'],
      after: () => { if (typeof tapeSetup === 'function') tapeSetup(); },
    },
    home: {
      scripts: ['/briefing33.js?v=6.11.0-phase1'],
      styles: ['/briefing33.css?v=6.11.0-phase1'],
    },
    intelligence: {
      scripts: [
        '/analyst34.js?v=6.11.0-phase1',
        '/intelligence.js?v=6.11.8-mdi-a6',
        '/ai-research.js',
        '/ask48.js?v=6.9.3-mdi-a',
      ],
      styles: [
        '/analyst34.css?v=6.11.0-phase1',
        '/intelligence.css?v=6.11.8-mdi-a7',
        '/ai-research.css',
      ],
      after: () => {
        if (typeof MDI !== 'undefined' && typeof MDI.setup === 'function') MDI.setup();
        if (window.Ask48 && typeof Ask48.setup === 'function') Ask48.setup();
      },
    },
    alerts: {
      scripts: ['/alerts.js?v=4.9.0'],
      styles: ['/alerts.css?v=4.9.0'],
      after: () => { if (typeof PriceAlerts !== 'undefined') PriceAlerts.setup(); },
    },
    learning: {
      scripts: ['/workbench40.js?v=4.5.1'],
      styles: [],
    },
    company: {
      scripts: [
        '/financial-health.js?v=4.0.0',
        '/earnings62.js?v=6.2.0b',
        '/events42.js?v=6.11.5-p4',
      ],
      styles: ['/financial-health.css?v=4.0.0'],
    },
    comparison: {
      scripts: ['/compare.js?v=6.11.0', '/compare52.js?v=6.11.0-chart2', '/desk61.js?v=6.11.0'],
      styles: ['/desk61.css?v=6.0.0e'],
    },
    'forecast-lab': {
      scripts: ['/ta-overlays.js?v=6.9.17', '/v19-models.js?v=6.9.17', '/v19.js?v=6.11.0-chart1'],
      styles: ['/v19.css?v=6.9.17', '/research-v17.css', '/research-v18.css'],
      after: () => {
        if (typeof setupV19 === 'function') setupV19();
        if (typeof setupResearchV17 === 'function') setupResearchV17();
      },
    },
    reports: {
      scripts: ['/reports.js'],
      styles: [],
      after: () => { if (typeof reportsOnView === 'function') reportsOnView(); },
    },
    macro: {
      scripts: ['/macro.js'],
      styles: [],
      after: () => { if (typeof setupResearchV18 === 'function') setupResearchV18(); },
    },
    research: {
      scripts: [
        '/analyst34.js?v=6.11.0-phase1',
        '/projects32.js?v=3.2.1',
        '/research35.js?v=4.0.0',
        '/truth36.js?v=4.0.0',
        '/journal49.js?v=6.5.0',
        '/overnight51.js?v=5.1.0',
        '/scenario53.js?v=5.3.0b',
        '/strategy54.js?v=5.4.0',
        '/scanner55.js?v=6.0.0d',
        '/pack59.js?v=5.9.1-evidence1',
        '/stress58.js?v=5.8.0',
        '/tracker65.js?v=6.5.0',
      ],
      styles: [
        '/analyst34.css?v=6.11.0-phase1',
        '/projects32.css?v=3.2.1',
        '/research35.css?v=4.0.0',
        '/truth36.css?v=4.0.0',
      ],
    },
    settings: {
      scripts: ['/showcase61.js?v=6.11.4-p3'],
      styles: ['/desk61.css?v=6.0.0e'],
    },
    markets: {
      scripts: [],
      styles: ['/stock-directory.css'],
    },
    smoke: {
      scripts: ['/smoke431.js?v=6.8.0'],
      styles: [],
    },
  };

  const VIEW_BUNDLES = {
    home: ['home'],
    calendar: [],
    sources: [],
    overview: [],
    learning: ['learning'],
    heatmap: ['heatmap', 'heatmap-coverage'],
    crypto: ['crypto'],
    screener: ['screener'],
    intelligence: ['intelligence'],
    alerts: ['alerts'],
    markets: ['markets'],
    tape: ['tape'],
    company: ['company'],
    comparison: ['comparison'],
    macro: ['macro'],
    accuracy: ['macro'],
    indicators: ['forecast-lab'],
    valuation: ['forecast-lab'],
    portfolio: ['forecast-lab'],
    forecast: ['forecast-lab'],
    news: [],
    research: ['research', 'forecast-lab'],
    reports: ['reports', 'forecast-lab'],
    settings: ['settings'],
  };

  /** Scripts that used to ship in index.html — tests can grep this list. */
  const LEGACY_INDEX_SCRIPTS = [
    '/market-hours.js?v=6.11.5-p5o2',
    '/chart-research.js?v=6.11.7-1w',
    '/tape.js',
    '/compare.js',
    '/reports.js',
    '/macro.js',
    '/app.js',
    '/signal.js',
    '/pro.js',
    '/terminal.js',
  ];

  const loadedScripts = new Set();
  const loadedStyles = new Set();
  const bundlePromises = new Map();
  let bootPromise = null;

  function loadScript(src) {
    const key = norm(src);
    if (loadedScripts.has(key)) return Promise.resolve();
    loadedScripts.add(key);
    return new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src;
      // Dynamically inserted scripts default to async; force ordered execution so
      // bundle.after() runs only after each classic script has finished evaluating.
      el.async = false;
      el.onload = () => resolve();
      el.onerror = () => reject(new Error('Could not load ' + src));
      document.head.appendChild(el);
    });
  }

  function loadStyle(href) {
    const key = norm(href);
    if (loadedStyles.has(key)) return Promise.resolve();
    loadedStyles.add(key);
    return new Promise((resolve, reject) => {
      const el = document.createElement('link');
      el.rel = 'stylesheet';
      el.href = href;
      el.onload = () => resolve();
      el.onerror = () => reject(new Error('Could not load ' + href));
      document.head.appendChild(el);
    });
  }

  async function loadBundle(name) {
    if (bundlePromises.has(name)) return bundlePromises.get(name);
    const bundle = BUNDLES[name];
    if (!bundle) return;
    const job = (async () => {
      for (const href of bundle.styles || []) await loadStyle(href);
      for (const src of bundle.scripts || []) await loadScript(src);
      if (typeof bundle.after === 'function') bundle.after();
    })();
    bundlePromises.set(name, job);
    return job;
  }

  async function ensureView(view) {
    const names = VIEW_BUNDLES[view] || [];
  const jobs = names.map((name) => loadBundle(name));
    await Promise.all(jobs);
  }

  async function boot() {
    if (bootPromise) return bootPromise;
    bootPromise = (async () => {
      await Promise.all(BOOT_STYLES.map(loadStyle));
      for (const src of BOOT_SCRIPTS) await loadScript(src);
      if (new URLSearchParams(location.search).get('smoke') === '431') await loadBundle('smoke');
      if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(() => {
          loadBundle('heatmap').catch(() => {});
          loadBundle('markets').catch(() => {});
        }, { timeout: 4000 });
      }
    })();
    return bootPromise;
  }

  window.MarketDeskViews = {
    boot,
    ensureView,
    loadBundle,
    LEGACY_INDEX_SCRIPTS,
    BOOT_SCRIPTS,
    BUNDLES,
  };

  bootPromise = boot();
})();