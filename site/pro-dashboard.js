/* Professional Overview dashboard — real Market Desk data only; soft shell UI. */
(function () {
  'use strict';

  const byId = (id) => document.getElementById(id);
  const safe = (value) => (typeof escapeHtml === 'function' ? escapeHtml(String(value ?? '')) : String(value ?? ''));
  const money = (sym, p) =>
    p !== null && p !== undefined && Number.isFinite(Number(p)) && Number(p) > 0 && typeof fmtUnit === 'function'
      ? fmtUnit(sym, Number(p))
      : '—';
  const signed = (n) => (Number.isFinite(n) ? `${n >= 0 ? '+' : ''}${n.toFixed(2)}%` : '—');
  const cls = (n) => (n > 0 ? 'up' : n < 0 ? 'down' : 'flat');
  const deltaClass = (n) => (n > 0 ? 'pd-pos' : n < 0 ? 'pd-neg' : '');
  const stamp = (ms) =>
    Number.isFinite(Number(ms)) && Number(ms) > 0
      ? new Date(Number(ms)).toLocaleTimeString('en-GB', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
      : '—';

  function professional() {
    return document.body?.dataset?.edition === 'professional';
  }

  function honesty() {
    const demo = document.documentElement.dataset.demoMode === 'true' || window.MarketDeskHost?.demoMode || window.E?.demoMode;
    const live = window.MarketDeskHost?.quoteSource === 'live';
    const day = (String(window.MarketDeskHost?.snapshotGenerated || window.MarketDeskHost?.label || '').match(/(\d{4}-\d{2}-\d{2})/) || [])[1] || '';
    if (!demo && typeof currentMode === 'function') {
      const mode = currentMode();
      if (mode === 'live') return 'LIVE TRADES';
      if (mode === 'quotes') return 'QUOTE SNAPSHOTS';
      if (mode === 'waiting') return 'CONNECTED · AWAITING TRADE';
      if (mode === 'connecting') return 'CONNECTING';
      if (mode === 'nokey') return 'NO FINNHUB KEY';
    }
    if (!demo && window.E?.wsOpen && window.E?.verifiedAt && Date.now() - window.E.verifiedAt < 180000) return 'LIVE TRADES';
    if (live) return (window.publicQuoteSummary?.() || 'AWAITING QUOTES');
    if (day) return 'SNAPSHOT · ' + day;
    return demo ? 'SNAPSHOT · DEMO DATA' : 'QUOTES';
  }

  function quote(sym) {
    return typeof quoteFor === 'function' ? quoteFor(sym) : null;
  }

  function change(sym) {
    const row = quote(sym);
    if (row && Number.isFinite(row.change)) return row.change;
    const record = window.E?.quotes?.get?.(sym)?.quote;
    if (record && Number.isFinite(record.dp)) return record.dp;
    if (record && Number.isFinite(record.c) && Number.isFinite(record.pc) && record.pc > 0) return ((record.c - record.pc) / record.pc) * 100;
    return null;
  }

  function go(view) {
    if (typeof changeView === 'function') changeView(view);
    else document.querySelector('.nav-btn[data-view="' + view + '"]')?.click();
  }

  function select(sym) {
    if (typeof setSelected === 'function') setSelected(sym);
    else if (window.E) window.E.selected = sym;
    render();
    requestAnimationFrame(() => {
      if (typeof drawChart === 'function') drawChart();
      window.dispatchEvent(new Event('resize'));
    });
  }

  function ensureMarkup() {
    const host = byId('view-overview');
    if (!host || byId('pro-dashboard')) return;
    const root = document.createElement('section');
    root.id = 'pro-dashboard';
    root.className = 'pro-dashboard';
    root.setAttribute('aria-label', 'Professional market dashboard');
    root.innerHTML = `
      <div class="pd-shell">
        <nav class="pd-topnav" aria-label="Professional destinations">
          <button type="button" data-pd-view="overview" aria-current="page">Dashboard</button>
          <button type="button" data-pd-view="tape">Live Tape</button>
          <button type="button" data-pd-view="markets">Markets</button>
          <button type="button" data-pd-view="company">Companies</button>
          <button type="button" data-pd-view="macro">Economy</button>
          <button type="button" data-pd-view="research">Research</button>
        </nav>
        <div class="pd-layout">
          <aside class="pd-tools" aria-label="Professional tools">
            <div class="pd-tools-label">Desk tools</div>
            <button type="button" data-pd-view="overview" aria-current="page">Dashboard</button>
            <button type="button" data-pd-view="tape">Live Tape</button>
            <button type="button" data-pd-view="markets">Live Market Board</button>
            <button type="button" data-pd-scroll="pd-movers">Market Movers</button>
            <button type="button" data-pd-scroll="pd-performance">Performance Grid</button>
            <button type="button" data-pd-view="company">Company Intelligence</button>
            <button type="button" data-pd-view="macro">UK Macro &amp; Energy</button>
            <button type="button" data-pd-view="heatmap">Sector Map</button>
            <button type="button" data-pd-scroll="pd-chart-card">Interactive Charts</button>
            <button type="button" data-pd-view="intelligence">Market Desk Intelligence</button>
            <button type="button" data-pd-view="research">Research Lab</button>
            <button type="button" data-pd-view="research">Notes</button>
            <button type="button" data-pd-scroll="pd-method-card">Methodology</button>
            <div class="pd-intel">
              <strong>Market Desk Intelligence</strong>
              Ask questions grounded in saved quotes, news and research notes.
              <button type="button" data-pd-view="intelligence">Open Intelligence</button>
            </div>
          </aside>
          <div class="pd-main">
            <div class="pd-index" id="pd-index" aria-label="Watchlist pulse"></div>
            <section class="pd-hero" aria-label="Welcome">
              <div>
                <h2>Market Desk · Professional</h2>
                <p>Watchlist pulse, movers and charts — honest LIVE / DEMO labels, no invented prices.</p>
              </div>
              <span class="pd-badge" id="pd-honesty">Checking data mode…</span>
            </section>
            <div class="pd-grid-3">
              <section class="pd-card" aria-labelledby="pd-tape-title">
                <div class="pd-card-head"><h3 id="pd-tape-title">Live Tape</h3><button type="button" data-pd-view="tape">Open tape ↗</button></div>
                <p class="pd-muted" id="pd-tape-note">Recorded trades only · never a full exchange tape</p>
                <div class="pd-scroll"><table class="pd-table"><thead><tr><th>Time</th><th>Ticker</th><th>Price</th><th>Chg</th><th>Size</th></tr></thead><tbody id="pd-tape-body"></tbody></table></div>
              </section>
              <section class="pd-card" id="pd-chart-card" aria-labelledby="pd-chart-title">
                <div class="pd-card-head"><h3 id="pd-chart-title">Interactive Chart</h3><button type="button" data-pd-view="forecast">Forecast Lab ↗</button></div>
                <div id="pd-chart-mount"></div>
              </section>
              <section class="pd-card" aria-labelledby="pd-co-title">
                <div class="pd-card-head"><h3 id="pd-co-title">Company Intelligence</h3><button type="button" data-pd-view="company">Full company ↗</button></div>
                <div id="pd-company"></div>
                <div class="pd-tabs" role="group" aria-label="Company shortcuts">
                  <button type="button" data-pd-view="company" aria-pressed="true">Overview</button>
                  <button type="button" data-pd-company-tab="financials">Financials</button>
                  <button type="button" data-pd-view="comparison">Compare</button>
                  <button type="button" data-pd-view="intelligence">Ask</button>
                </div>
              </section>
            </div>
            <div class="pd-grid-3b">
              <section class="pd-card" aria-labelledby="pd-board-title">
                <div class="pd-card-head"><h3 id="pd-board-title">Live Market Board</h3><button type="button" data-pd-view="markets">Stock Browser ↗</button></div>
                <div class="pd-scroll"><table class="pd-table"><thead><tr><th>Symbol</th><th>Price</th><th>Change</th><th>% </th></tr></thead><tbody id="pd-board-body"></tbody></table></div>
              </section>
              <section class="pd-card" id="pd-performance" aria-labelledby="pd-perf-title">
                <div class="pd-card-head"><h3 id="pd-perf-title">Performance Grid</h3><button type="button" data-pd-view="heatmap">Heatmap ↗</button></div>
                <p class="pd-muted" id="pd-perf-note">Watchlist vs previous close · heatmap period when available</p>
                <div class="pd-scroll"><table class="pd-table"><thead><tr><th>Asset</th><th>Price</th><th>Day %</th><th>Heat %</th></tr></thead><tbody id="pd-perf-body"></tbody></table></div>
              </section>
              <section class="pd-card" aria-labelledby="pd-macro-title">
                <div class="pd-card-head"><h3 id="pd-macro-title">Macro &amp; Energy</h3><button type="button" data-pd-view="macro">Economy ↗</button></div>
                <p class="pd-muted">Official series when bundled or loaded — missing values stay blank.</p>
                <div class="pd-macro" id="pd-macro"></div>
              </section>
            </div>
            <div class="pd-grid-3c">
              <section class="pd-card" aria-labelledby="pd-map-title">
                <div class="pd-card-head"><h3 id="pd-map-title">Sector Map</h3><button type="button" data-pd-view="heatmap">Open heatmap ↗</button></div>
                <p class="pd-muted">Directory category averages from the heatmap shortlist — not a world map of invented regions.</p>
                <div class="pd-sectors" id="pd-sectors"></div>
              </section>
              <section class="pd-card" aria-labelledby="pd-notes-title">
                <div class="pd-card-head"><h3 id="pd-notes-title">Research &amp; Headlines</h3><button type="button" data-pd-view="news">All news ↗</button></div>
                <div class="pd-notes" id="pd-notes"></div>
              </section>
              <section class="pd-card" id="pd-method-card" aria-labelledby="pd-method-title">
                <div class="pd-card-head"><h3 id="pd-method-title">Methodology</h3><button type="button" data-pd-view="sources">Sources ↗</button></div>
                <p class="pd-muted">How Market Desk treats quotes, forecasts and research limits.</p>
                <div class="pd-method">
                  <button type="button" data-pd-view="sources"><strong>Data sources</strong><small>Finnhub · Massive · Coinbase · FRED / World Bank</small></button>
                  <button type="button" data-pd-view="forecast"><strong>Analysis</strong><small>Forecast Lab path and uncertainty</small></button>
                  <button type="button" data-pd-view="intelligence"><strong>Models</strong><small>Ask Intelligence with cited local evidence</small></button>
                  <button type="button" data-pd-view="accuracy"><strong>Limitations</strong><small>What DEMO cannot claim as LIVE</small></button>
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>`;
    const first = host.querySelector('#desk-start') || host.firstChild;
    host.insertBefore(root, first);
    root.addEventListener('click', onClick);
  }

  function onClick(event) {
    const sectorBtn = event.target.closest('[data-pd-category]');
    if (sectorBtn?.dataset?.pdCategory) {
      event.preventDefault();
      event.stopPropagation();
      const category = sectorBtn.dataset.pdCategory;
      const openHeat = () => {
        if (typeof Heatmap !== 'undefined' && typeof Heatmap.focusCategory === 'function') {
          Heatmap.focusCategory(category, { scope: 'directory', grouped: true, clearSearch: true });
        }
      };
      go('heatmap');
      // Heatmap bundle may lazy-load after the view switch.
      setTimeout(openHeat, 80);
      setTimeout(openHeat, 320);
      return;
    }
    const viewBtn = event.target.closest('[data-pd-view]');
    if (viewBtn) {
      event.preventDefault();
      event.stopPropagation();
      const view = viewBtn.dataset.pdView;
      if (view === 'accuracy' && (document.documentElement.dataset.demoMode === 'true' || window.MarketDeskHost?.demoMode)) {
        go('forecast');
        if (typeof toast === 'function') toast('Forecast Results stays Mac-shaped on this public host — opened Forecast Lab instead.');
        return;
      }
      if (view === 'sources' && (document.documentElement.dataset.demoMode === 'true' || window.MarketDeskHost?.demoMode)) {
        go('settings');
        if (typeof toast === 'function') toast('Sources & health is under All tools on the public host — opened Settings.');
        return;
      }
      go(view);
      return;
    }
    const tab = event.target.closest('[data-pd-company-tab]');
    if (tab) {
      event.preventDefault();
      event.stopPropagation();
      go('company');
      setTimeout(() => window.Shell43?.companyTab?.(tab.dataset.pdCompanyTab), 40);
      return;
    }
    const scroll = event.target.closest('[data-pd-scroll]');
    if (scroll) {
      event.preventDefault();
      event.stopPropagation();
      byId(scroll.dataset.pdScroll)?.scrollIntoView({ behavior: document.body.dataset.motion === 'off' ? 'auto' : 'smooth', block: 'start' });
      return;
    }
    const row = event.target.closest('[data-select]');
    if (row?.dataset?.select) {
      // Stay on the Professional Overview dashboard — do not bubble to openStock → Home.
      event.preventDefault();
      event.stopPropagation();
      select(row.dataset.select);
    }
  }

  function heatRows() {
    const rows = window.MarketDeskHost?.snapshot?.heatmap?.rows;
    if (Array.isArray(rows) && rows.length) return rows;
    return [];
  }

  function heatFor(sym) {
    return heatRows().find((row) => row.symbol === sym) || null;
  }

  function renderIndex() {
    const target = byId('pd-index');
    if (!target || typeof E === 'undefined') return;
    const symbols = (E.watch || []).slice(0, 8);
    target.innerHTML = symbols.length
      ? symbols
          .map((sym) => {
            const row = quote(sym);
            const ch = change(sym);
            const spark =
              typeof sparklineSVG === 'function'
                ? sparklineSVG(typeof sparkCloses === 'function' ? sparkCloses(sym, 28) : [])
                : '';
            return `<button type="button" class="pd-index-cell" data-select="${safe(sym)}" aria-label="${safe(sym)}"><span class="pd-k">${safe(sym)}</span>${spark}<span class="pd-p">${safe(money(sym, row?.p))}</span><span class="pd-c ${cls(ch)}">${safe(signed(ch))}</span></button>`;
          })
          .join('')
      : '<div class="pd-empty">Add stocks in Stock Browser to populate the index strip.</div>';
  }

  function renderTape() {
    const body = byId('pd-tape-body');
    const note = byId('pd-tape-note');
    if (!body || typeof E === 'undefined') return;
    const symbols = (E.watch || []).slice(0, 8);
    const rows = [];
    for (const sym of symbols) {
      const packet = window.MarketDeskHost?.snapshot?.tape?.[sym];
      const events = Array.isArray(packet?.events) ? packet.events.slice(-1) : [];
      for (const event of events) {
        if (!(Number(event.p) > 0) || !(Number(event.v) > 0)) continue;
        rows.push({ sym, t: event.t, p: event.p, v: event.v, ch: change(sym) });
      }
    }
    if (!rows.length && typeof T !== 'undefined' && Array.isArray(T.events)) {
      for (const event of T.events.slice(-8)) {
        if (!(Number(event.p) > 0) || !(Number(event.v) > 0)) continue;
        rows.push({ sym: T.symbol || E.selected, t: event.t, p: event.p, v: event.v, ch: change(T.symbol || E.selected) });
      }
    }
    rows.sort((a, b) => b.t - a.t);
    const shown = rows.slice(0, 8);
    if (note) {
      const demo = document.documentElement.dataset.demoMode === 'true' || window.MarketDeskHost?.demoMode;
      const live = window.MarketDeskHost?.quoteSource === 'live';
      note.innerHTML = demo
        ? `<span class="pd-demo-replay-badge">DEMO REPLAY</span> ${
            live
              ? 'Bundled snapshot prints only — prices differ from LIVE · CACHED quotes on the Market Board. Not a live tape.'
              : 'Portfolio snapshot replay · not a live WebSocket · prices are recorded DEMO prints'
          }`
        : 'Positive-size Finnhub trade events recorded on this desk';
    }
    const demoTape =
      document.documentElement.dataset.demoMode === 'true' || window.MarketDeskHost?.demoMode;
    const head = body.closest('.pd-card')?.querySelector('.pd-card-head h3');
    if (head) {
      // Reset title when leaving DEMO so live Finnhub prints are not left under DEMO REPLAY.
      head.textContent = demoTape ? 'Live Tape · DEMO REPLAY' : 'Live Tape';
    }
    body.innerHTML = shown.length
      ? shown
          .map((row) => {
            // Only stamp DEMO on remapped sample prints — never on live Finnhub trade rows.
            const demoTag = demoTape ? '<small class="pd-tape-demo-tag">DEMO</small>' : '';
            return `<tr data-select="${safe(row.sym)}"><td>${safe(stamp(row.t))}${demoTag}</td><td class="sym">${safe(row.sym)}</td><td>${safe(money(row.sym, row.p))}</td><td class="${deltaClass(row.ch)}">${safe(signed(row.ch))}</td><td>${safe(Number(row.v).toLocaleString('en-GB'))}</td></tr>`;
          })
          .join('')
      : '<tr><td colspan="5"><div class="pd-empty">No recorded trades yet. Open Live Tape for the full workspace.</div></td></tr>';
  }

  function renderBoard() {
    const body = byId('pd-board-body');
    if (!body || typeof E === 'undefined') return;
    const watch = E.watch || [];
    const symbols = watch.slice(0, Math.min(Math.max(watch.length, 16), 24));
    const head = body.closest('.pd-card')?.querySelector('.pd-card-head h3');
    if (head) head.textContent = `Live Market Board · ${symbols.length}/${watch.length}`;
    let note = body.closest('.pd-card')?.querySelector('.pd-board-note');
    if (!note && body.closest('.pd-card')) {
      note = document.createElement('p');
      note.className = 'pd-board-note';
      body.closest('.pd-scroll')?.before(note);
    }
    if (note) {
      note.textContent =
        'Professional denser watch · sparklines from snapshot/Massive daily closes · no invented ticks.';
    }
    body.innerHTML = symbols.length
      ? symbols
          .map((sym) => {
            const row = quote(sym);
            const ch = change(sym);
            const abs = row?.p && Number.isFinite(ch) ? (row.p * ch) / 100 : null;
            const spark =
              typeof sparklineSVG === 'function'
                ? sparklineSVG(typeof sparkCloses === 'function' ? sparkCloses(sym, 32) : [])
                : '';
            return `<tr data-select="${safe(sym)}" aria-current="${sym === E.selected}"><td class="sym">${safe(sym)}<span class="pd-board-spark" aria-hidden="true">${spark}</span></td><td>${safe(money(sym, row?.p))}</td><td class="${deltaClass(ch)}">${abs === null ? '—' : safe((abs >= 0 ? '+' : '') + abs.toFixed(2))}</td><td class="${deltaClass(ch)}">${safe(signed(ch))}</td></tr>`;
          })
          .join('')
      : '<tr><td colspan="4"><div class="pd-empty">Watchlist is empty.</div></td></tr>';
  }

  function renderPerf() {
    const body = byId('pd-perf-body');
    const note = byId('pd-perf-note');
    if (!body || typeof E === 'undefined') return;
    const period = window.MarketDeskHost?.snapshot?.heatmap?.period || '1D';
    const asOf = (String(window.MarketDeskHost?.snapshot?.heatmap?.asOf || window.MarketDeskHost?.snapshotGenerated || '').match(/(\d{4}-\d{2}-\d{2})/) || [])[1] || '';
    if (note) {
      note.textContent = `Day % = quote vs previous close · Heat % = snapshot heatmap ${period}${asOf ? ' · as of ' + asOf : ''} (not the same window as Day %)`;
    }
    const table = body.closest('table');
    const heatHead = table?.querySelector('thead th:last-child');
    if (heatHead) heatHead.textContent = `Heat ${period}`;
    body.innerHTML = (E.watch || [])
      .slice(0, 8)
      .map((sym) => {
        const row = quote(sym);
        const day = change(sym);
        const heat = heatFor(sym)?.change;
        return `<tr data-select="${safe(sym)}"><td class="sym">${safe(sym)}</td><td>${safe(money(sym, row?.p))}</td><td class="${deltaClass(day)}">${safe(signed(day))}</td><td class="${deltaClass(heat)}">${safe(signed(heat))}</td></tr>`;
      })
      .join('') || '<tr><td colspan="4"><div class="pd-empty">No performance rows yet.</div></td></tr>';
  }

  function renderCompany() {
    const box = byId('pd-company');
    if (!box || typeof E === 'undefined') return;
    const sym = E.selected || E.watch?.[0] || 'AAPL';
    const row = quote(sym);
    const ch = change(sym);
    const record = E.quotes.get(sym)?.quote || null;
    const heat = heatFor(sym);
    const name = E.names?.[sym] || heat?.name || sym;
    const category = heat?.category || DIRECTORY_BY_SYMBOL?.[sym]?.category || 'Listed equity';
    box.innerHTML = `
      <div><strong>${safe(name)}</strong> <span class="pd-muted">${safe(sym)}</span></div>
      <div class="pd-intel-price"><strong>${safe(money(sym, row?.p))}</strong><em class="${deltaClass(ch)}">${safe(signed(ch))}</em></div>
      <div class="pd-facts">
        <div class="pd-fact"><span>Category</span><strong>${safe(category)}</strong></div>
        <div class="pd-fact"><span>Previous close</span><strong>${safe(money(sym, record?.pc))}</strong></div>
        <div class="pd-fact"><span>Session open</span><strong>${safe(money(sym, record?.o))}</strong></div>
        <div class="pd-fact"><span>Session high / low</span><strong>${safe(money(sym, record?.h))} / ${safe(money(sym, record?.l))}</strong></div>
        <div class="pd-fact"><span>Session range note</span><strong>${safe((typeof TaDesk!=='undefined'&&TaDesk.sessionRangeNote?TaDesk.sessionRangeNote(record):'')||'Finnhub quote day high/low when present — not Linton S/R')}</strong></div>
      </div>
      <p class="pd-muted">Fundamentals open in Company Overview / Financial Health when available. Missing ratios stay blank. Quote O/H/L/C/PC are free Finnhub REST fields already on the desk.</p>`;
  }

  function renderMacro() {
    const box = byId('pd-macro');
    if (!box) return;
    const series = window.MarketDeskHost?.snapshot?.macro?.series;
    const rows = Array.isArray(series) ? series.slice(0, 5) : [];
    if (!rows.length) {
      box.innerHTML = '<div class="pd-empty">Open Economy Overview to load official UK/US series. Nothing is invented here.</div>';
      return;
    }
    box.innerHTML = rows
      .map((item) => {
        const latest = item.latest;
        const value = latest && Number.isFinite(Number(latest.value)) ? Number(latest.value).toLocaleString('en-GB', { maximumFractionDigits: 2 }) : '—';
        const unit = item.unit ? ` ${item.unit}` : '';
        const when = latest?.date || 'date unknown';
        return `<div class="pd-macro-row"><span>${safe(item.title || item.id || 'Series')}</span><strong>${safe(value)}${safe(unit)} <small class="pd-muted">· ${safe(when)}</small></strong></div>`;
      })
      .join('');
  }

  function renderSectors() {
    const box = byId('pd-sectors');
    if (!box) return;
    const rows = heatRows();
    if (!rows.length) {
      box.innerHTML = '<div class="pd-empty">Heatmap categories appear when the snapshot is ready.</div>';
      return;
    }
    const buckets = new Map();
    for (const row of rows) {
      if (!row?.category || !Number.isFinite(Number(row.change))) continue;
      const bucket = buckets.get(row.category) || { sum: 0, n: 0 };
      bucket.sum += Number(row.change);
      bucket.n += 1;
      buckets.set(row.category, bucket);
    }
    const ranked = [...buckets.entries()]
      .map(([name, bucket]) => ({ name, avg: bucket.sum / bucket.n, n: bucket.n }))
      .sort((a, b) => Math.abs(b.avg) - Math.abs(a.avg))
      .slice(0, 6);
    box.innerHTML = ranked
      .map(
        (item) =>
          `<button type="button" class="pd-sector ${cls(item.avg)}" data-pd-category="${safe(item.name)}" title="Open ${safe(item.name)} company list on the heatmap"><strong>${safe(item.name)}</strong><small>${safe(signed(item.avg))} avg · ${item.n} names · jump to list</small></button>`
      )
      .join('');
  }

  function renderNotes() {
    const box = byId('pd-notes');
    if (!box || typeof E === 'undefined') return;
    const notes = Array.isArray(E.notes) ? E.notes.slice(0, 3) : [];
    const liveNews = Array.isArray(E.news) ? E.news.slice(0, 3) : [];
    const snapNews = Array.isArray(window.MarketDeskHost?.snapshot?.news)
      ? window.MarketDeskHost.snapshot.news.slice(0, 3)
      : [];
    // Prefer live/cached Finnhub headlines when present; fall back to labelled DEMO samples.
    const news = liveNews.length ? liveNews : snapNews;
    const newsDemo = !liveNews.length && snapNews.length;
    if (notes.length) {
      box.innerHTML = notes
        .map((note) => `<article class="pd-note"><strong>${safe(note.title || 'Untitled note')}</strong><small>${safe(note.date || 'Saved locally')}</small></article>`)
        .join('');
      return;
    }
    if (news.length) {
      box.innerHTML =
        (newsDemo ? '<p class="pd-muted pd-notes-honesty">DEMO sample headlines · open Market News for LIVE · CACHED when available</p>' : '') +
        news
          .map((item) => {
            const href = typeof validHttpLink === 'function' ? validHttpLink(item.url) : item.url;
            const title = safe(item.headline || 'Headline');
            const publisher = item.source || item.publisher || 'News';
            const via = newsDemo ? 'DEMO sample' : 'via Finnhub · publisher ' + publisher;
            const meta = safe(via + (item.datetime ? ' · ' + stamp(item.datetime * 1000) : ''));
            return href
              ? `<a class="pd-note" href="${safe(href)}" target="_blank" rel="noopener noreferrer"><strong>${title}</strong><small>${meta}</small></a>`
              : `<article class="pd-note"><strong>${title}</strong><small>${meta}</small></article>`;
          })
          .join('');
      return;
    }
    box.innerHTML = '<div class="pd-empty">No local research notes yet. Headlines appear after Market News loads.</div>';
  }

  function syncNav() {
    const active = (document.querySelector('.view.active')?.id || '').replace('view-', '') || 'overview';
    document.querySelectorAll('#pro-dashboard [data-pd-view]').forEach((button) => {
      const view = button.dataset.pdView;
      const current = view === active || (active === 'overview' && view === 'overview');
      if (button.closest('.pd-topnav') || button.closest('.pd-tools')) button.toggleAttribute('aria-current', current && !button.dataset.pdScroll);
    });
  }

  function moveChart() {
    const panel = byId('main-chart-panel');
    const mount = byId('pd-chart-mount');
    if (!panel || !mount) return;
    if (professional() && (window.E?.view === 'overview' || document.querySelector('#view-overview.active'))) {
      if (panel.parentNode !== mount) {
        mount.appendChild(panel);
        window.dispatchEvent(new Event('resize'));
        if (typeof drawChart === 'function') {
          requestAnimationFrame(() => {
            drawChart();
            setTimeout(drawChart, 120);
          });
        }
      }
      window.Annotate60?.mount?.();
    }
  }

  let paintKey = '';
  function renderMovers() {
    if (!window.MoversBoard) return;
    window.MoversBoard.ensureProMount();
    window.MoversBoard.bind();
    (window.MoversBoard.refreshWithLiveHistory || window.MoversBoard.refresh)();
  }

  function render() {
    ensureMarkup();
    if (!professional() || typeof E === 'undefined') return;
    if (!(E.view === 'overview' || document.querySelector('#view-overview.active'))) return;
    const key = [E.selected, (E.watch || []).join(','), honesty(), E.news?.length || 0, E.notes?.length || 0, window.MarketDeskHost?.quoteSource || ''].join('|');
    if (key !== paintKey) {
      paintKey = key;
      const badge = byId('pd-honesty');
      if (badge) badge.textContent = honesty();
      renderIndex();
      renderMovers();
      renderTape();
      renderBoard();
      renderPerf();
      renderCompany();
      renderMacro();
      renderSectors();
      renderNotes();
      syncNav();
    }
    moveChart();
  }

  function onEdition() {
    paintKey = '';
    ensureMarkup();
    if (professional()) {
      const demo = document.documentElement.dataset.demoMode === 'true' || window.MarketDeskHost?.demoMode;
      const localPython = Boolean(window.MarketDeskPublicHost?.resolve?.(location)?.localPython);
      // Professional denser desk lives on Overview — land there on local Mac and public demo.
      if (window.E && E.view !== 'overview' && (demo || localPython)) {
        go('overview');
      }
    }
    setTimeout(() => {
      paintKey = '';
      if (professional()) {
        render();
        moveChart();
      }
      window.dispatchEvent(new Event('marketdesk:layout'));
      if (typeof drawChart === 'function') requestAnimationFrame(drawChart);
    }, 30);
  }

  function init() {
    ensureMarkup();
    window.addEventListener('marketdesk:edition-change', onEdition);
    window.addEventListener('marketdesk:ready', () => {
      paintKey = '';
      render();
    });
    window.addEventListener('marketdesk:layout', () => {
      if (professional()) moveChart();
    });
    const overview = byId('view-overview');
    if (overview) {
      new MutationObserver(() => {
        paintKey = '';
        render();
      }).observe(overview, { attributes: true, attributeFilter: ['class'] });
    }
    setInterval(() => {
      if (document.visibilityState === 'visible' && professional()) {
        paintKey = '';
        render();
      }
    }, 2200);
    onEdition();
  }

  window.MarketDeskProDashboard = Object.freeze({ refresh: () => { paintKey = ''; render(); }, moveChart });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
