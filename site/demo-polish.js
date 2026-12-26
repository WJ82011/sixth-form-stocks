/* Public demo: replace contradictory Mac/local copy and tune peripheral chrome. */
(function () {
  'use strict';

  function isDemo() {
    if (document.documentElement.dataset.demoMode === 'true') return true;
    if (window.MarketDeskHost?.demoMode) return true;
    return Boolean(window.MarketDeskPublicHost?.resolve?.(location)?.demoMode);
  }

  function liveQuotes() {
    return window.MarketDeskHost?.quoteSource === 'live';
  }

  // null = computed in polishTextRoots (LIVE vs SNAPSHOT).
  const EXACT = new Map([
    ['.desk-local', null],
    ['#preferences-state', 'DEMO · BROWSER ONLY'],
    ['#v3-global-status', null],
    ['#overview-chart-source', null],
    ['#view-learning .page-title > div > p', 'Sample training results from the bundle. Live collection needs server.py on your Mac.'],
    // Markets eyebrow is owned by demo-wiring assertDemoChrome (LIVE vs SNAPSHOT).
    ['#view-markets .page-title .eyebrow', null],
    ['#view-tape #tape-mast-caption', 'PUBLIC PORTFOLIO · DEMO · CACHED QUOTES + DEMO REPLAY'],
    ['#view-tape #tape-mast-edition', 'DEMO'],
    ['#view-tape #tape-intro-eyebrow', 'MARKET DESK / LIVE TAPE · DEMO'],
    // Keep peer page title "Live Tape" — DEMO honesty lives in masthead / edition / feed pill / DEMO REPLAY.
    ['#view-tape #tape-board-title', null],
    ['#view-forecast .page-title .eyebrow', 'PRICE ESTIMATES / DEMO DATA'],
    ['#view-forecast .forecast-banner p', 'Bundled daily closes only on this host. Calculate shows a labelled learned or withheld path, then links DEMO or LIVE headlines as student evidence — never silent inputs that nudge the purple line.'],
    ['#view-reports .page-title .eyebrow', 'INVESTMENT RESEARCH / DEMO BROWSER'],
    ['#view-research .page-title .eyebrow', 'YOUR RESEARCH / PUBLIC PORTFOLIO'],
    ['#view-portfolio .page-title .eyebrow', 'PRACTICE / PUBLIC PORTFOLIO'],
    ['#view-comparison .page-title .eyebrow', 'COMPARE / DEMO DATA'],
    [
      '#view-comparison .page-title > div > p',
      'Compare labelled bundled closes side by side. Missing SEC figures stay blank — DEMO DATA only.',
    ],
    ['#view-calendar .desk-eyebrow', 'COMPANY DATES / DEMO DATA'],
    ['#view-screener .v3-card .desk-eyebrow', 'DEMO TTM RATIOS / ACCOUNTS SAMPLE'],
    ['#view-intelligence .ai-heading p', 'Sample assistant chrome on this host. Full local AI runs with server.py on your Mac.'],
    // Intelligence eyebrow/body owned below (LIVE vs DEMO honesty).
    ['#view-intelligence .page-title .eyebrow', null],
    ['#view-intelligence .page-title > div > p', null],
    ['#mdi-assistant .mdi-assistant-head p', null],
  ]);

  const SUBTREE_PHRASES = [
    ['Private workspace · saved on this Mac', 'Public portfolio · labelled snapshot'],
    ['Private research workspace ·', 'Public portfolio ·'],
    [
      'Private research projects · saved on this Mac and included in your full research backup.',
      'Demo sample research · labelled synthetic project in this browser.',
    ],
    ['Private research projects · saved on this Mac', 'Demo sample research · labelled synthetic'],
    [
      'Your saved V3 records are ready. All trades are hypothetical.',
      'Demo sample ledger ready. All trades are hypothetical · labelled synthetic.',
    ],
    ['Opening or rereading this view only reads local snapshots.', 'Opening or rereading this view only reads the public portfolio snapshot.'],
    ['Alerts are stored in the private price database on this Mac', 'Alerts on this public host stay in your browser only'],
    ['Drafts remain on this Mac, with a private local backup.', 'Drafts on this public host stay in your browser only.'],
    ['Practice trades are saved on this Mac and included in your private research backup.', 'Practice trades on this public host stay in your browser only.'],
    ['Excerpts stay on this Mac and are used as unverified source material', 'Excerpts stay in this browser on the public host'],
    ['A real language model running on your Mac', 'Sample assistant chrome on this public host'],
    ['Answered from saved records on this Mac.', 'Answered from the DEMO DATA bundle on this public host.'],
    ['This question is outside the calculations saved on this Mac.', 'This question is outside the DEMO DATA calculations on this public host.'],
    ['Reading saved records.', 'Reading DEMO DATA records.'],
    ['saved on this Mac', 'in this demo bundle'],
    ['on this Mac', 'on the public portfolio host'],
    ['this Mac has saved', 'the demo bundle includes'],
    ['Saved data stays on this Mac.', 'Saved data on the public portfolio stays in your browser only.'],
    ['while the Mac is awake', 'while server.py runs on your Mac'],
    ['Enable Background at Login.command in the Mac folder.', 'On your Mac, use Enable Background at Login.command for overnight collection.'],
    ['Nothing is collected while this Mac is off.', 'This public host does not run overnight collectors.'],
    ['Nothing is collected while your Mac is off.', 'This public host does not run overnight collectors.'],
    ['No data is collected while your Mac is off.', 'This public host does not run overnight collectors.'],
    ['Files saved on this Mac', 'Files in the full Mac workspace'],
    ['BACKED UP LOCALLY', 'DEMO · BROWSER ONLY'],
    ['Settings are saved automatically on this Mac.', 'Settings are saved in your browser on this demo.'],
    ['backed up on this Mac', 'saved in your browser on this demo'],
    ['LOCAL RESEARCH TERMINAL', 'PUBLIC PORTFOLIO'],
    ['LOCAL WORKSTATION', 'PUBLIC PORTFOLIO'],
    ['FEED OFFLINE', 'SNAPSHOT · DEMO DATA'],
    ['LIVE TERMINAL / FINNHUB', 'PUBLIC PORTFOLIO / BUNDLED QUOTES'],
    ['LOCALLY RECORDED FINNHUB OBSERVATIONS', 'BUNDLED DEMO OBSERVATIONS'],
    ['RECORDED FINNHUB OBSERVATIONS', 'BUNDLED DEMO OBSERVATIONS'],
    ['RECORDED FINNHUB TRADES', 'BUNDLED DEMO TRADES'],
    ['Add a Massive key for US daily history on Stocks Basic. Finnhub history depends on your plan.', 'Bundled daily closes only on this host. Try TTWO for a shown path or AMD for a withheld example.'],
    ['Check your Massive plan and request limit in Settings.', 'No provider key is used here — pick TTWO or AMD from the demo bundle.'],
    ['See the trades Finnhub sends to your app.', 'Replay labelled sample trades from the demo bundle.'],
    ['Trade times come from Finnhub.', 'These times are remapped DEMO sample clocks.'],
    ['RECENT TRADES', 'DEMO REPLAY · NOT LIVE PRINTS'],
    ['Recent recorded trades', 'Demo replay trades'],
    ['LAST CONFIRMED TRADE', 'LAST DEMO REPLAY PRINT'],
    ['Waiting for confirmed trades…', 'Waiting for DEMO replay rows…'],
    ['Waiting for Finnhub trades. Prices are never made up.', 'No DEMO replay rows in this window. LIVE · CACHED quotes may still appear above.'],
    ['Uses data saved on this Mac.', 'Uses the labelled demo snapshot on this host.'],
    ['SAVED ON YOUR MAC', 'SAVED IN THIS BROWSER'],
    ['PRIVATE & LOCAL', 'DEMO · BROWSER ONLY'],
    ['Connecting to Finnhub…', 'Sample watchlist quotes from the bundled snapshot'],
    ['Finnhub market feed', 'Public portfolio · bundled snapshot · not a live Finnhub feed'],
    ['Waiting for Finnhub trades. Prices are never made up.', 'Bundled demo trades · not a live Finnhub socket.'],
    ['Watchlist prices will appear here when Finnhub supplies them.', 'Sample watchlist quotes from the bundled snapshot.'],
    ['search for a stock on Finnhub', 'search the curated shortlist and Nasdaq listings index'],
    ['FINNHUB SEARCH', 'LISTINGS · CURATED + DISCOVERY'],
    ['LISTINGS SEARCH', 'LISTINGS · CURATED + DISCOVERY'],
    ['with the same Finnhub data and research tools', 'with the same bundled demo tools'],
    ['Your browser needs this key to receive Finnhub’s live feed.', 'Provider keys are not used on this public portfolio host.'],
    [
      'Compare figures for up to three companies. Sources are shown and missing figures stay blank.',
      'Compare labelled DEMO DATA closes for up to four companies. Missing SEC figures stay blank.',
    ],
    [
      'Choose two, three or four companies. Use the SEC accounts comparison below for dated financial statements, or Compare provider figures for the existing Finnhub ratios. Figures are requested only when you ask.',
      'Choose two to four watchlist companies. Compare saved records draws a rebased DEMO DATA chart from the bundled closes. SEC cards stay blank on this host.',
    ],
    ['Compare provider figures ↗', 'Compare provider sample ↗'],
    ['The provider-ratio section uses Finnhub.', 'The provider-ratio section needs your Mac. The rebased chart above uses bundled DEMO DATA closes.'],
    ['Dates are never generated by AI.', 'Dates are DEMO DATA samples or dates you add yourself — never invented by AI.'],
  ];

  const LEARNING_CARD =
    'Background collection is part of the Mac install. This public demo shows bundled prices and charts only — no overnight collector runs here.';

  let v3StatusStamp = '';
  let polishing = false;
  let polishTimer = 0;

  function replaceInTextNode(node) {
    let text = node.textContent;
    let changed = false;
    for (const [from, to] of SUBTREE_PHRASES) {
      if (text.includes(from)) {
        text = text.split(from).join(to);
        changed = true;
      }
    }
    if (changed) node.textContent = text;
  }

  function polishTextRoots() {
    const live = liveQuotes();
    for (const [selector, value] of EXACT) {
      const el = document.querySelector(selector);
      if (!el) continue;
      if (value !== null) {
        if (el.textContent !== value) el.textContent = value;
        continue;
      }
      if (selector === '.desk-local') {
        const next = live
          ? 'Public portfolio · live quotes (cached)'
          : 'Public portfolio · labelled snapshot';
        if (el.textContent !== next) el.textContent = next;
        continue;
      }
      if (selector === '#overview-chart-source') {
        // Honour the series loadChart already named. Live quotes upgrade the mark, not a fake path.
        // Prefix CHART · so tutors do not read the badge as labelling the large quote price.
        const series =
          (typeof E !== 'undefined' && E.chartSource) || el.textContent || '';
        const lastPt=(typeof E !== 'undefined' && E.chartPoints?.at) ? E.chartPoints.at(-1) : null;
        const plotted=lastPt&&Number.isFinite(Number(lastPt.t))
          ? new Date(Number(lastPt.t)<1e12?Number(lastPt.t)*1000:Number(lastPt.t)).toISOString().slice(0,10)
          : '';
        const asOf=plotted||(String(series).match(/AS OF\s+(\d{4}-\d{2}-\d{2})/i)||[])[1]||'';
        const asOfBit=asOf?(' · AS OF '+asOf):'';
        const liveDaily = /CHART · LIVE CACHED EOD|LIVE (FINNHUB|MASSIVE).*DAILY CLOSES|LIVE · CACHED DAILY CLOSES/i.test(series);
        const daily = liveDaily || /DAILY CLOSES|BUNDLED DEMO DAILY/i.test(series);
        const bundled =
          daily ||
          /BUNDLED DEMO OBSERVATIONS|demo_tape|demo_daily|demo_fixture/i.test(series) ||
          (typeof E !== 'undefined' && ['1H', '1D'].includes(E.range));
        let next;
        if (liveDaily) next = 'CHART · LIVE CACHED EOD CLOSES'+asOfBit;
        else if (daily) next = (live ? 'CHART · LIVE QUOTE · DEMO DAILY CLOSES' : 'CHART · BUNDLED DEMO DAILY CLOSES')+asOfBit;
        else if (bundled)
          next = (live ? 'CHART · LIVE QUOTE · DEMO OBSERVATIONS' : 'CHART · BUNDLED DEMO OBSERVATIONS')+asOfBit;
        else next = live ? 'CHART · LIVE QUOTES (CACHED)'+asOfBit : 'CHART · BUNDLED DEMO OBSERVATIONS'+asOfBit;
        if (el.textContent !== next) el.textContent = next;
        continue;
      }
      if (selector === '#view-markets .page-title .eyebrow') {
        const next = live
          ? 'PUBLIC PORTFOLIO / LIVE QUOTES (CACHED)'
          : 'PUBLIC PORTFOLIO / SNAPSHOT QUOTES';
        if (el.textContent !== next) el.textContent = next;
        continue;
      }
      if (selector === '#view-intelligence .page-title .eyebrow') {
        const next = live
          ? 'STOCK MARKET PERSONAL ASSISTANT / LIVE QUOTES (CACHED)'
          : 'STOCK MARKET PERSONAL ASSISTANT / DEMO DATA';
        if (el.textContent !== next) el.textContent = next;
        continue;
      }
      if (selector === '#view-intelligence .page-title > div > p') {
        const next = live
          ? 'Ask free-form questions about stocks, charts, comparisons and labelled estimates. Chart history stays bundled; quotes may be LIVE cached — estimates are never promises or personal advice.'
          : 'Ask free-form questions about stocks, charts, comparisons and labelled estimates. Answers use DEMO DATA from the portfolio snapshot — not live promises or personal advice.';
        if (el.textContent !== next) el.textContent = next;
        continue;
      }
      if (selector === '#mdi-assistant .mdi-assistant-head p') {
        const next = live
          ? 'Compare companies, analyse a chart move, request a labelled next-close estimate, or read LIVE/DEMO news context. Suggestions help; free-form questions work too.'
          : 'Compare companies, analyse a chart move, request a labelled next-close estimate, or read DEMO news context. Suggestions help; free-form questions work too.';
        if (el.textContent !== next) el.textContent = next;
        continue;
      }
      if (
        selector === '#v3-global-status' &&
        (el.textContent.startsWith('Private research workspace') || el.textContent.startsWith('Portfolio demo'))
      ) {
        const date = new Date().toLocaleDateString('en-GB', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        });
        const next = 'Public portfolio · ' + date + ' · source dates stay visible.';
        if (el.textContent !== next) el.textContent = next;
      }
    }
    const learningCard = document.querySelector('#view-learning article.v3-card');
    if (learningCard) {
      const paras = learningCard.querySelectorAll('p');
      if (paras[0] && !paras[0].dataset.demoPolish) {
        paras[0].dataset.demoPolish = '1';
        paras[0].textContent = LEARNING_CARD;
      }
    }
    const roots = document.querySelectorAll(
      '#view-overview, #view-home, #view-learning, #view-settings, #view-alerts, #view-reports, #view-markets, #view-tape, #view-intelligence, #view-news, #view-sources, #view-research, #view-portfolio, #view-forecast, #view-screener, #p32-projects, #v3-portfolio'
    );
    for (const root of roots) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        if (!n.textContent.trim() || n.parentElement?.closest('script, style')) continue;
        if (n.parentElement?.closest('#showcase61-stage, #showcase61-log, #diag-message')) continue;
        replaceInTextNode(n);
      }
    }
  }

  function polishTapeChrome() {
    // Page-match: shared Overview masthead + page-title. Keep H1 "Live Tape"; DEMO honesty in chrome labels.
    const caption = document.getElementById('tape-mast-caption');
    if (caption) {
      caption.textContent = liveQuotes()
        ? 'PUBLIC PORTFOLIO · DEMO · LIVE · CACHED QUOTES + DEMO REPLAY'
        : 'PUBLIC PORTFOLIO · DEMO · CACHED QUOTES + DEMO REPLAY';
    }
    const edition = document.getElementById('tape-mast-edition');
    if (edition) edition.textContent = 'DEMO';
    const eyebrow = document.getElementById('tape-intro-eyebrow');
    if (eyebrow) eyebrow.textContent = 'MARKET DESK / LIVE TAPE · DEMO';
    const lead = document.getElementById('tape-intro-lead');
    if (lead) {
      lead.textContent = liveQuotes()
        ? 'Demo quotes can show LIVE · CACHED when the public host refreshes Finnhub — trade rows stay DEMO REPLAY.'
        : 'Bundled snapshot quotes and remapped DEMO REPLAY trades — not a live tick tape.';
    }
    // Keep peer page title — do not rename H1 to "Demo Tape" (separate-product energy).
    const title = document.getElementById('tape-board-title') || document.querySelector('#view-tape .page-title h1');
    if (title) {
      const plain = title.textContent.replace(/\s+/g, ' ').trim();
      if (/^demo\s*tape\.?$/i.test(plain)) title.innerHTML = 'Live <span class="accent">Tape.</span>';
    }
    // Breadcrumb stays Live Tape; DEMO is already in masthead / feed pill.
    // Do not overwrite #tape-feed-pill — tapeRenderHealth owns the honest DEMO TAPE label.
    const reco = document.getElementById('tape-reconnect');
    if (reco && !reco.dataset.demoPolish) {
      reco.dataset.demoPolish = '1';
      reco.title = 'Replay bundled demo trades (not a live Finnhub socket).';
      reco.setAttribute('aria-label', 'Reload bundled demo tape replay');
    }
  }

  function deskStub() {
    const stub = {
      open() {},
      selected() {},
      memory() {},
      reload() {},
      historyChanged() {},
      chartMount() {
        return document.getElementById('desk-chart-mount');
      },
      revealSelected() {},
    };
    if (typeof window.Desk === 'undefined') {
      window.Desk = stub;
      return;
    }
    for (const key of Object.keys(stub)) {
      if (typeof window.Desk[key] !== 'function') window.Desk[key] = stub[key];
    }
  }

  function polishTapeNav() {
    // Keep nav label aligned with the peer page title; DEMO honesty is in badges / masthead.
    document.querySelectorAll('.nav-btn[data-view="tape"] span:nth-child(2)').forEach((el) => {
      if (el.textContent.trim() === 'Demo Tape') el.textContent = 'Live Tape';
    });
  }

  function onViewChange() {
    if (!isDemo() || polishing) return;
    polishing = true;
    try {
      polishTextRoots();
      polishTapeChrome();
      polishTapeNav();
    } finally {
      polishing = false;
    }
  }

  function schedulePolish() {
    if (!isDemo() || polishing) return;
    clearTimeout(polishTimer);
    polishTimer = setTimeout(onViewChange, 80);
  }

  function watchDynamicCopy() {
    const status = document.getElementById('v3-global-status');
    if (!status) return;
    new MutationObserver(() => {
      if (polishing || status.textContent === v3StatusStamp) return;
      v3StatusStamp = status.textContent;
      schedulePolish();
    }).observe(status, { childList: true, characterData: true, subtree: true });
  }

  function bindNav() {
    document.getElementById('nav')?.addEventListener('click', () => setTimeout(schedulePolish, 120));
    window.addEventListener('marketdesk:ready', () => {
      deskStub();
      onViewChange();
      watchDynamicCopy();
    });
    // Only react to view class toggles — never to our own text rewrites.
    new MutationObserver((records) => {
      if (polishing) return;
      const relevant = records.some(
        (r) =>
          r.type === 'attributes' &&
          r.attributeName === 'class' &&
          (r.target.classList?.contains('view') || r.target.classList?.contains('nav-btn'))
      );
      if (relevant) schedulePolish();
    }).observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ['class'],
    });
  }

  function boot() {
    if (!isDemo()) return;
    document.documentElement.dataset.demoMode = 'true';
    deskStub();
    polishTextRoots();
    bindNav();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.MarketDeskDemoPolish = { refresh: onViewChange };
})();
