/* Market Desk · multi-window movers board (pure math + thin render helpers).
   Free Finnhub / Massive / bundled snapshot only. Never invents prices.
   CommonJS-exportable for Node tests; browser attaches window.MoversMath / MoversBoard. */
const MoversMath = (() => {
  'use strict';
  const HOUR = 3600000;
  const DAY = 86400000;
  const WINDOWS = {
    '1h': { key: '1h', label: '1 hour', ms: HOUR },
    '1d': { key: '1d', label: '1 day', ms: DAY },
    '1m': { key: '1m', label: '1 month', ms: 30 * DAY },
    '1y': { key: '1y', label: '1 year', ms: 365 * DAY },
  };
  const finite = (x) => typeof x === 'number' && Number.isFinite(x);
  const positive = (x) => finite(x) && x > 0 && x <= 1e9;

  function stampMs(value) {
    if (!finite(value)) return null;
    return value > 1e12 ? value : value * 1000;
  }

  function pctChange(start, end) {
    if (!positive(start) || !positive(end)) return null;
    return ((end / start) - 1) * 100;
  }

  function normalizeBars(bars) {
    if (!bars || !Array.isArray(bars.t) || !Array.isArray(bars.c)) return [];
    const out = [];
    const n = Math.min(bars.t.length, bars.c.length);
    for (let i = 0; i < n; i += 1) {
      const t = stampMs(bars.t[i]);
      const c = Number(bars.c[i]);
      if (!finite(t) || !positive(c)) continue;
      out.push({ t, c });
    }
    return out.sort((a, b) => a.t - b.t);
  }

  /** Close-to-close % inside a calendar window from daily (or finer) bars.
   *  When the newest bar is more than two days behind wall-clock now (typical
   *  bundled snapshot), the window is anchored to that last close so DEMO/SNAPSHOT
   *  movers stay useful without pretending the series is live. */
  function changeFromBars(bars, windowMs, now = Date.now()) {
    const points = normalizeBars(bars);
    if (points.length < 2 || !finite(windowMs) || windowMs <= 0) {
      return { usable: false, reason: 'Needs at least two recorded closes in range' };
    }
    const newest = points[points.length - 1].t;
    const staleBundle = now - newest > 2 * DAY;
    const end = staleBundle ? newest : Math.min(now, newest);
    const start = end - windowMs;
    let series = points.filter((p) => p.t >= start && p.t <= end);
    if (series.length < 2) {
      const before = [...points].reverse().find((p) => p.t < start);
      if (before && series.length) series = [before, ...series];
    }
    if (series.length < 2) return { usable: false, reason: 'Not enough closes in this window' };
    const first = series[0];
    const last = series[series.length - 1];
    const change = pctChange(first.c, last.c);
    if (change === null) return { usable: false, reason: 'Invalid close pair' };
    return {
      usable: true,
      change,
      startPrice: first.c,
      endPrice: last.c,
      startTime: first.t,
      endTime: last.t,
      points: series.length,
      anchoredToLastClose: staleBundle,
    };
  }

  /** Session % from Finnhub-style quote (c vs pc) — honest 1D basis. */
  function changeFromQuote(quote, now = Date.now()) {
    const c = Number(quote?.c ?? quote?.price);
    const pc = Number(quote?.pc ?? quote?.previousClose);
    const t = stampMs(quote?.t ?? quote?.quoteTime);
    if (!positive(c) || !positive(pc)) return { usable: false, reason: 'Needs price and previous close' };
    if (finite(t) && (t > now || now - t > 3 * DAY)) return { usable: false, reason: 'Quote too old or dated in the future' };
    const change = finite(quote?.dp) ? Number(quote.dp) : pctChange(pc, c);
    if (change === null) return { usable: false, reason: 'Invalid quote change' };
    return {
      usable: true,
      change,
      startPrice: pc,
      endPrice: c,
      startTime: null,
      endTime: finite(t) ? t : null,
      points: 2,
    };
  }

  /** Detect the synthetic open stamped by snapshotQuoteItem (c-0.3 / h=c+1.5 / l=c-1.6). */
  function isFabricatedSnapshotOpen(quote) {
    const c = Number(quote?.c ?? quote?.price);
    const o = Number(quote?.o ?? quote?.open);
    const h = Number(quote?.h);
    const l = Number(quote?.l);
    if (!positive(c) || !positive(o)) return false;
    return (
      Math.abs(o - (c - 0.3)) < 1e-9 &&
      Math.abs(h - (c + 1.5)) < 1e-9 &&
      Math.abs(l - (c - 1.6)) < 1e-9
    );
  }

  /** Intraday session % from Finnhub-style quote (c vs session open).
   *  Honest stand-in when true 1h candles are unavailable — never claim LIVE 1h. */
  function changeFromSession(quote, now = Date.now(), opts = {}) {
    const requireLive = Boolean(opts.requireLive);
    if (requireLive) {
      if (quote?.demoMode === true || quote?.live === false || quote?.mode === 'snapshot') {
        return { usable: false, reason: 'Session open only from live quotes' };
      }
    }
    if (isFabricatedSnapshotOpen(quote)) {
      return { usable: false, reason: 'Synthetic snapshot open rejected' };
    }
    const c = Number(quote?.c ?? quote?.price);
    const o = Number(quote?.o ?? quote?.open);
    const t = stampMs(quote?.t ?? quote?.quoteTime);
    if (!positive(c) || !positive(o)) return { usable: false, reason: 'Needs price and session open' };
    if (finite(t) && (t > now || now - t > 3 * DAY)) return { usable: false, reason: 'Quote too old or dated in the future' };
    const change = pctChange(o, c);
    if (change === null) return { usable: false, reason: 'Invalid session change' };
    return {
      usable: true,
      change,
      startPrice: o,
      endPrice: c,
      startTime: null,
      endTime: finite(t) ? t : null,
      points: 2,
      basis: 'session_open',
    };
  }

  /** Short-window % from tape / trade prints (best available 1H source). */
  function changeFromTape(events, windowMs = HOUR, now = Date.now()) {
    const list = (Array.isArray(events) ? events : [])
      .map((e) => ({ t: stampMs(e?.t), p: Number(e?.p ?? e?.price) }))
      .filter((e) => finite(e.t) && positive(e.p) && e.t <= now && e.t >= now - windowMs)
      .sort((a, b) => a.t - b.t);
    if (list.length < 2) return { usable: false, reason: 'Needs at least two prints in the hour' };
    const first = list[0];
    const last = list[list.length - 1];
    const change = pctChange(first.p, last.p);
    if (change === null) return { usable: false, reason: 'Invalid tape pair' };
    return {
      usable: true,
      change,
      startPrice: first.p,
      endPrice: last.p,
      startTime: first.t,
      endTime: last.t,
      points: list.length,
    };
  }

  function rankMovers(rows, limit = 5) {
    const usable = (Array.isArray(rows) ? rows : []).filter((r) => r && r.usable && finite(r.change));
    const gainers = [...usable].filter((r) => r.change > 0).sort((a, b) => b.change - a.change).slice(0, limit);
    const losers = [...usable].filter((r) => r.change < 0).sort((a, b) => a.change - b.change).slice(0, limit);
    return {
      gainers,
      losers,
      available: usable.length,
      up: usable.filter((r) => r.change > 0).length,
      down: usable.filter((r) => r.change < 0).length,
      flat: usable.filter((r) => r.change === 0).length,
    };
  }

  /**
   * Build the four-window board from already-resolved per-symbol moves.
   * input.windows[windowKey] = { label, sourceLabel, mode, rows:[{symbol,name,change,usable,...}] }
   */
  function board(input = {}) {
    const limit = Math.max(1, Math.min(12, Number(input.limit) || 5));
    const out = {};
    for (const key of Object.keys(WINDOWS)) {
      const pack = input.windows?.[key] || {};
      const ranked = rankMovers(pack.rows || [], limit);
      out[key] = {
        key,
        label: pack.label || WINDOWS[key].label,
        sourceLabel: pack.sourceLabel || 'SNAPSHOT',
        mode: pack.mode || 'snapshot',
        notice: pack.notice || '',
        ...ranked,
      };
    }
    return { windows: out, asOf: input.asOf || null, universe: Number(input.universe) || 0 };
  }

  function honestyMode(flags = {}) {
    if (flags.trades) return { mode: 'live', sourceLabel: flags.sourceLabel || 'LIVE TRADES' };
    if (flags.session) return { mode: 'session', sourceLabel: flags.sourceLabel || 'SESSION · LIVE' };
    if (flags.live) return { mode: 'live', sourceLabel: flags.sourceLabel || 'LIVE · CACHED' };
    if (flags.demoTape) return { mode: 'demo', sourceLabel: flags.sourceLabel || 'DEMO TAPE' };
    return { mode: 'snapshot', sourceLabel: flags.sourceLabel || 'SNAPSHOT · DEMO DATA' };
  }

  /**
   * Resolve one symbol’s 1h-slot move with honest priority:
   * live multi-prints → session vs open (live only) → remapped DEMO tape.
   */
  function resolveHourMove(input = {}, now = Date.now()) {
    const windowMs = finite(input.windowMs) && input.windowMs > 0 ? input.windowMs : HOUR;
    const liveEvents = Array.isArray(input.liveEvents) ? input.liveEvents : [];
    if (liveEvents.length >= 2) {
      const tradeMove = changeFromTape(liveEvents, windowMs, now);
      if (tradeMove.usable) return { ...tradeMove, hourSource: 'trades' };
    }
    if (input.liveQuotes) {
      const sessionMove = changeFromSession(input.quote, now, { requireLive: true });
      if (sessionMove.usable) return { ...sessionMove, hourSource: 'session' };
    }
    const demoEvents = Array.isArray(input.demoEvents) ? input.demoEvents : [];
    if (demoEvents.length >= 2) {
      const tapeMove = changeFromTape(demoEvents, windowMs, now);
      if (tapeMove.usable) return { ...tapeMove, hourSource: 'demo' };
    }
    return { usable: false, reason: input.reason || 'No hour prints or session open', hourSource: null };
  }

  /** Board-level honesty for the 1h window from per-row hourSource counts. */
  function hourHonesty(counts = {}) {
    const trades = Number(counts.trades) || 0;
    const session = Number(counts.session) || 0;
    const demo = Number(counts.demo) || 0;
    if (trades > 0 && session === 0 && demo === 0) {
      return {
        ...honestyMode({ trades: true, sourceLabel: 'LIVE TRADES · recorded prints' }),
        notice: 'Hour move uses verified trade prints recorded while Market Desk was running on this Mac.',
      };
    }
    if (session > 0) {
      return {
        ...honestyMode({
          session: true,
          sourceLabel: 'SESSION · LIVE · vs open',
        }),
        notice:
          'Not a true 1-hour candle window — free Finnhub equity candles are daily-only on the public host. ' +
          `Session change uses live Finnhub REST quotes versus today’s open for ${session} name${session === 1 ? '' : 's'}. ` +
          'DEMO tape is not mixed in while live opens are available.',
      };
    }
    if (demo > 0) {
      return {
        ...honestyMode({ demoTape: true, sourceLabel: 'DEMO TAPE · remapped samples' }),
        notice:
          'Hour move uses remapped DEMO tape samples for symbols that carry a partial tape in the bundle — not a live Finnhub socket, and not every directory name.',
      };
    }
    return {
      ...honestyMode({ sourceLabel: 'UNAVAILABLE · no hour or session prints' }),
      notice:
        'No honest short-window equity prints are available on this host yet. Public Finnhub candles are daily-only; session movers need live quotes with a real open.',
    };
  }

  return {
    WINDOWS,
    stampMs,
    pctChange,
    normalizeBars,
    changeFromBars,
    changeFromQuote,
    changeFromSession,
    isFabricatedSnapshotOpen,
    changeFromTape,
    resolveHourMove,
    hourHonesty,
    rankMovers,
    board,
    honestyMode,
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = MoversMath;

const MoversBoard = (() => {
  'use strict';
  if (typeof document === 'undefined') return {};
  const $ = (id) => document.getElementById(id);
  const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const signed = (n) => (Number.isFinite(n) ? `${n >= 0 ? '+' : ''}${n.toFixed(2)}%` : '—');
  const tone = (n) => (n > 0 ? 'desk-up' : n < 0 ? 'desk-down' : 'desk-flat');
  let activeWindow = '1d';
  let lastBoard = null;
  let bound = false;
  let liveWatchBound = false;
  let lastLiveFlag = null;
  /** LIVE · CACHED 1m/1y pack from /api/movers (Massive grouped). Null until fetched. */
  let liveHistoryPack = null;
  let liveHistoryPromise = null;
  let liveHistoryFetchedAt = 0;
  let dayQuoteExpandPromise = null;
  let dayQuoteExpandAt = 0;

  /** True once the public host has upgraded to LIVE · CACHED quotes (not DEMO tape). */
  function hostLiveQuotes() {
    if (window.MarketDeskHost?.quoteSource === 'live') return true;
    if (document.documentElement?.dataset?.quoteSource === 'live') return true;
    const marks = window.MarketDeskHost?.liveMarks;
    return Boolean(marks && Object.keys(marks).length > 0);
  }

  function quoteMap() {
    const map = new Map();
    if (typeof E !== 'undefined' && E.quotes) {
      for (const [sym, packet] of E.quotes.entries()) {
        const q = packet?.quote || packet;
        if (!q) continue;
        map.set(String(sym).toUpperCase(), {
          ...q,
          live: packet?.live,
          demoMode: packet?.demoMode,
          mode: packet?.mode,
        });
      }
    }
    const snapQuotes = window.MarketDeskHost?.snapshot?.quotes || {};
    for (const [sym, q] of Object.entries(snapQuotes)) {
      const key = String(sym).toUpperCase();
      if (!map.has(key) && q) {
        map.set(key, { ...q, live: false, demoMode: true, mode: 'snapshot' });
      }
    }
    const liveMarks = window.MarketDeskHost?.liveMarks || {};
    for (const [sym, mark] of Object.entries(liveMarks)) {
      const key = String(sym).toUpperCase();
      if (mark && Number.isFinite(mark.c)) {
        map.set(key, {
          ...map.get(key),
          ...mark,
          live: true,
          demoMode: false,
          mode: mark.mode === 'stale' ? 'stale' : 'live',
        });
      }
    }
    return map;
  }

  /** True only for genuine live Finnhub marks — never bundled snapshot quotes. */
  function isLiveQuote(q) {
    if (!q) return false;
    if (q.demoMode === true || q.live === false || q.mode === 'snapshot') return false;
    return Number.isFinite(Number(q.c)) && Number(q.c) > 0 && Number.isFinite(Number(q.pc)) && Number(q.pc) > 0;
  }

  function remapDemoTape(events, now) {
    const list = Array.isArray(events) ? events : [];
    if (!list.length) return [];
    const lastT = list[list.length - 1]?.t;
    const STALE_MS = 60 * 1000;
    if (!Number.isFinite(lastT) || now - lastT <= STALE_MS) return list;
    const span = Math.max(1000, lastT - list[0].t);
    // Match cloud-host DEMO replay: up to 24H of remapped sample history.
    const anchor = now - Math.min(span, 24 * 3600000);
    const origin = list[0].t;
    return list.map((e, index) => {
      const t = anchor + (e.t - origin);
      return { ...e, t, receivedAt: t + 12, id: index + 1 };
    });
  }

  function namesFor(sym) {
    if (typeof E !== 'undefined' && E.names?.[sym]) return E.names[sym];
    if (typeof safeName === 'function') return safeName(sym);
    const heat = window.MarketDeskHost?.snapshot?.heatmap?.rows?.find((r) => r.symbol === sym);
    return heat?.name || sym;
  }

  function universeSymbols() {
    const bars = window.MarketDeskHost?.snapshot?.dailyBars || {};
    const fromBars = Object.keys(bars);
    if (fromBars.length >= 20) return fromBars.map((s) => String(s).toUpperCase());
    const heat = window.MarketDeskHost?.snapshot?.heatmap?.rows || [];
    if (heat.length >= 20) return heat.map((r) => String(r.symbol).toUpperCase());
    if (typeof E !== 'undefined' && Array.isArray(E.watch) && E.watch.length) return E.watch.map((s) => String(s).toUpperCase());
    return ['AAPL', 'MSFT', 'NVDA', 'GOOGL', 'AMZN'];
  }

  /** Prefer heatmap end / bundle generated day so SNAPSHOT is never “unknown date”. */
  function snapshotAsOfDay() {
    const snap = window.MarketDeskHost?.snapshot;
    if (snap?.heatmap?.end && /^\d{4}-\d{2}-\d{2}$/.test(String(snap.heatmap.end))) return String(snap.heatmap.end);
    if (snap?.generated && /^\d{4}-\d{2}-\d{2}/.test(String(snap.generated))) return String(snap.generated).slice(0, 10);
    const bars = snap?.dailyBars || {};
    let max = 0;
    for (const series of Object.values(bars)) {
      const t = series?.t?.[series.t.length - 1];
      if (!Number.isFinite(Number(t))) continue;
      const ms = Number(t) > 1e12 ? Number(t) : Number(t) * 1000;
      if (ms > max) max = ms;
    }
    return max ? new Date(max).toISOString().slice(0, 10) : null;
  }

  function applyLiveHistoryWindows(windows) {
    const pack = liveHistoryPack;
    if (!pack?.windows) return;
    for (const key of ['1m', '1y']) {
      const remote = pack.windows[key];
      if (!remote) continue;
      windows[key] = {
        label: remote.label || (key === '1m' ? '1 month' : '1 year'),
        mode: remote.mode || (pack.live ? 'live' : 'snapshot'),
        sourceLabel: remote.sourceLabel || (pack.live ? 'LIVE · CACHED' : 'SNAPSHOT · DEMO DATA'),
        notice: remote.notice || pack.notice || '',
        rows: Array.isArray(remote.rows) ? remote.rows : [],
      };
    }
  }

  async function ensureLiveHistory(force = false) {
    const TTL = 6 * 3600_000;
    if (!force && liveHistoryPack && Date.now() - liveHistoryFetchedAt < TTL) return liveHistoryPack;
    if (liveHistoryPromise && !force) return liveHistoryPromise;
    liveHistoryPromise = (async () => {
      try {
        const res = await fetch('/api/movers?limit=5', { credentials: 'same-origin' });
        if (!res || !res.ok) return liveHistoryPack;
        const data = await res.json();
        if (!data?.windows?.['1m'] || !data?.windows?.['1y']) return liveHistoryPack;
        liveHistoryPack = data;
        liveHistoryFetchedAt = Date.now();
        if (window.MarketDeskHost) {
          window.MarketDeskHost.moversHistorySource = data.live ? 'live' : 'snapshot';
          window.MarketDeskHost.moversHistoryAsOf = data.asOf || null;
        }
        return data;
      } catch {
        return liveHistoryPack;
      } finally {
        liveHistoryPromise = null;
      }
    })();
    return liveHistoryPromise;
  }

  function collectWindows() {
    const now = Date.now();
    const symbols = universeSymbols();
    const quotes = quoteMap();
    const dailyBars = window.MarketDeskHost?.snapshot?.dailyBars || {};
    const tape = window.MarketDeskHost?.snapshot?.tape || {};
    const liveQuotes = hostLiveQuotes();
    const snapAsOf = snapshotAsOfDay();
    const snapAsOfLabel = snapAsOf ? ` as of ${snapAsOf}` : '';
    const windows = {};

    // 1D — LIVE only ranks symbols with real Finnhub marks (never mix bundled quotes under a LIVE badge).
    {
      const liveRows = [];
      const snapRows = [];
      for (const symbol of symbols) {
        const q = quotes.get(symbol);
        const move = MoversMath.changeFromQuote(q, now);
        const row = { symbol, name: namesFor(symbol), ...move };
        if (liveQuotes && isLiveQuote(q)) liveRows.push(row);
        else snapRows.push(row);
      }
      const useLiveDay = liveQuotes && liveRows.length >= 5;
      const honesty = MoversMath.honestyMode({
        live: useLiveDay,
        sourceLabel: useLiveDay
          ? `LIVE · CACHED · vs previous close · ${liveRows.length} marks`
          : `SNAPSHOT · vs previous close${snapAsOfLabel}`,
      });
      windows['1d'] = {
        label: '1 day',
        ...honesty,
        notice: useLiveDay
          ? `Day move ranks ${liveRows.length} Finnhub REST marks vs previous close (allowlist grows in the background). Bundled snapshot quotes are not mixed under this LIVE badge — not a WebSocket tick feed.`
          : `Day move uses bundled snapshot quotes vs previous close${snapAsOfLabel}. Missing quotes stay missing.`,
        rows: useLiveDay ? liveRows : snapRows,
      };
    }

    // 1M / 1Y — prefer LIVE · CACHED Massive grouped board; else honest SNAPSHOT with as-of.
    for (const [key, ms] of [['1m', 30 * 86400000], ['1y', 365 * 86400000]]) {
      const rows = symbols.map((symbol) => {
        const move = MoversMath.changeFromBars(dailyBars[symbol], ms, now);
        return { symbol, name: namesFor(symbol), ...move };
      });
      windows[key] = {
        label: key === '1m' ? '1 month' : '1 year',
        ...MoversMath.honestyMode({
          sourceLabel: `SNAPSHOT · DEMO DATA · daily closes${snapAsOfLabel}`,
        }),
        notice:
          key === '1m'
            ? `Month move uses bundled daily closes${snapAsOfLabel || ' across ~30 calendar days'}. Trying LIVE Massive grouped summary first when the public host has MASSIVE_API_KEY.`
            : `Year move uses bundled daily closes${snapAsOfLabel || ' across ~365 calendar days'}. Trying LIVE Massive grouped summary first when the public host has MASSIVE_API_KEY.`,
        rows,
      };
    }
    applyLiveHistoryWindows(windows);

    // 1H — Mac live trades → SESSION · LIVE (c vs open) → remapped DEMO tape fallback.
    {
      const rows = [];
      const counts = { trades: 0, session: 0, demo: 0 };
      for (const symbol of symbols) {
        const liveTrade = typeof E !== 'undefined' ? E.trades?.get?.(symbol) : null;
        const liveList = [];
        if (liveTrade && Number.isFinite(liveTrade.t) && Number.isFinite(liveTrade.p)) {
          liveList.push(liveTrade);
        }
        // DEMO tape is whole-window fallback only — never mix remapped samples under SESSION · LIVE.
        const demoEvents = liveQuotes
          ? []
          : remapDemoTape(tape[symbol]?.events || [], now).map((e) => ({
              ...e,
              s: symbol,
            }));
        const move = MoversMath.resolveHourMove(
          {
            liveEvents: liveList,
            liveQuotes,
            quote: quotes.get(symbol),
            demoEvents,
          },
          now
        );
        if (move.hourSource && counts[move.hourSource] !== undefined) counts[move.hourSource] += 1;
        rows.push({ symbol, name: namesFor(symbol), ...move });
      }
      const honesty = MoversMath.hourHonesty(counts);
      windows['1h'] = {
        label: '1 hour',
        mode: honesty.mode,
        sourceLabel: honesty.sourceLabel,
        notice: honesty.notice,
        rows,
      };
    }

    return MoversMath.board({ windows, asOf: now, universe: symbols.length, limit: 5 });
  }

  function listHTML(items, emptyLabel) {
    if (!items.length) {
      return `<div class="movers-empty">${esc(emptyLabel)}</div>`;
    }
    return `<ol class="movers-list">${items
      .map(
        (item, index) =>
          `<li><button type="button" class="movers-row ${tone(item.change)}" data-desk-stock="${esc(item.symbol)}" data-select="${esc(item.symbol)}"><span class="movers-rank">${index + 1}</span><span class="movers-meta"><strong>${esc(item.symbol)}</strong><small>${esc(item.name)}</small></span><b>${esc(signed(item.change))}</b></button></li>`
      )
      .join('')}</ol>`;
  }

  function paint(targetIds) {
    const board = lastBoard || collectWindows();
    lastBoard = board;
    const pack = board.windows[activeWindow] || board.windows['1d'];
    const targets = (targetIds || ['desk-movers', 'pd-movers']).map($).filter(Boolean);
    if (!targets.length) return board;

    const tabs = Object.keys(MoversMath.WINDOWS)
      .map((key) => {
        const w = board.windows[key];
        const pressed = key === activeWindow;
        return `<button type="button" class="movers-tab" data-movers-window="${key}" aria-pressed="${pressed}">${esc(w.label)}</button>`;
      })
      .join('');

    const html = `<div class="movers-board" data-movers-mode="${esc(pack.mode)}">
      <div class="movers-head">
        <div>
          <p class="desk-eyebrow">MARKET MOVERS</p>
          <h3 class="movers-title">Biggest rises and falls</h3>
          <p class="movers-sub">Major increases and decreases across ${esc(String(board.universe))} listed names — one window at a time.</p>
        </div>
        <span class="movers-badge movers-badge-${esc(pack.mode)}">${esc(pack.sourceLabel)}</span>
      </div>
      <div class="movers-tabs" role="tablist" aria-label="Movers timeframe">${tabs}</div>
      <p class="movers-note">${esc(pack.notice)}</p>
      <div class="movers-columns">
        <section class="movers-col" aria-label="Biggest increases">
          <h4>Major increases <span>${esc(pack.label)}</span></h4>
          ${listHTML(pack.gainers, 'No rises in this window with usable data.')}
        </section>
        <section class="movers-col" aria-label="Biggest decreases">
          <h4>Major decreases <span>${esc(pack.label)}</span></h4>
          ${listHTML(pack.losers, 'No falls in this window with usable data.')}
        </section>
      </div>
    </div>`;

    for (const node of targets) node.innerHTML = html;
    return board;
  }

  function refresh() {
    lastBoard = null;
    lastLiveFlag = hostLiveQuotes();
    return paint();
  }

  /** Symbols already known off the public live allowlist for this session (avoid 400 spam). */
  const dayQuoteRejected = new Set();

  /**
   * Progressively widen LIVE 1d coverage via /api/quotes (16 symbols / call, free Finnhub budget).
   * Each successful chunk merges into MarketDeskHost.liveMarks through cloud-host markQuoteSource.
   * Stops when a chunk is fully rejected / HTTP 400 so directory walks do not flood the console.
   */
  async function expandLiveDayQuotes(force = false) {
    if (!hostLiveQuotes()) return null;
    const TTL = 10 * 60_000;
    if (!force && dayQuoteExpandPromise) return dayQuoteExpandPromise;
    if (!force && Date.now() - dayQuoteExpandAt < TTL) return null;
    dayQuoteExpandPromise = (async () => {
      try {
        const watch =
          typeof E !== 'undefined' && Array.isArray(E.watch)
            ? E.watch.map((s) => String(s).toUpperCase())
            : [];
        const symbols = [...new Set([...watch, ...universeSymbols()])];
        const have = () => new Set(Object.keys(window.MarketDeskHost?.liveMarks || {}));
        const missing = () =>
          symbols.filter((sym) => !have().has(sym) && !dayQuoteRejected.has(sym));
        let pending = missing();
        // Cap background expansion so one desk open does not burn the whole free Finnhub minute.
        const maxChunks = 4;
        for (let chunkIndex = 0; chunkIndex < maxChunks && pending.length; chunkIndex += 1) {
          const chunk = pending.slice(0, 16);
          const before = have().size;
          try {
            const res = await fetch('/api/quotes?symbols=' + encodeURIComponent(chunk.join(',')), {
              credentials: 'same-origin',
            });
            let data = null;
            try {
              data = await res.json();
            } catch {
              data = null;
            }
            for (const item of data?.items || []) {
              if (item?.kind === 'not_allowlisted' && item.symbol) {
                dayQuoteRejected.add(String(item.symbol).toUpperCase());
              }
            }
            // Whole-batch reject (thin allowlist / unknown tickers) — do not keep walking the directory.
            if (res.status === 400 || (data?.error && /allowlist/i.test(String(data.error)))) {
              for (const sym of chunk) dayQuoteRejected.add(sym);
              break;
            }
            if (!res.ok) break;
          } catch {
            break;
          }
          refresh();
          // No new LIVE marks from this chunk → further alphabetical directory rows will not help.
          if (have().size <= before) {
            for (const sym of chunk) {
              if (!have().has(sym)) dayQuoteRejected.add(sym);
            }
            break;
          }
          pending = missing();
          if (pending.length && chunkIndex < maxChunks - 1) {
            await new Promise((resolve) => setTimeout(resolve, 1200));
          }
        }
        dayQuoteExpandAt = Date.now();
        return have().size;
      } finally {
        dayQuoteExpandPromise = null;
      }
    })();
    return dayQuoteExpandPromise;
  }

  /** Kick LIVE Massive 1m/1y + widen Finnhub 1d marks, then repaint as packs land. */
  function refreshWithLiveHistory(force = false) {
    const painted = refresh();
    ensureLiveHistory(force).then((pack) => {
      if (!pack) return;
      refresh();
    });
    expandLiveDayQuotes(force).then((count) => {
      if (!count) return;
      refresh();
    });
    return painted;
  }

  function onClick(event) {
    const tab = event.target.closest('[data-movers-window]');
    if (tab) {
      activeWindow = tab.dataset.moversWindow || '1d';
      // Always recollect — never paint a board frozen before LIVE quotes landed.
      refresh();
      return;
    }
    const row = event.target.closest('[data-desk-stock],[data-select]');
    if (!row) return;
    const sym = row.dataset.deskStock || row.dataset.select;
    if (!sym) return;
    if (typeof setSelected === 'function') setSelected(sym);
    else if (typeof openStock === 'function') openStock(sym);
  }

  function onHostQuotesChanged() {
    const live = hostLiveQuotes();
    const becameLive = live && live !== lastLiveFlag;
    if (live === lastLiveFlag && lastBoard) return;
    refresh();
    // Widen 1d LIVE marks only after the host has actually upgraded to live quotes.
    if (becameLive) expandLiveDayQuotes(false);
  }

  function bindLiveWatch() {
    if (liveWatchBound) return;
    liveWatchBound = true;
    window.addEventListener('marketdesk:quotes-live', onHostQuotesChanged);
    // Cover late LIVE upgrades when Standard desk does not re-render the briefing.
    setInterval(() => {
      if (!document.getElementById('desk-movers') && !document.getElementById('pd-movers')) return;
      const live = hostLiveQuotes();
      if (live === lastLiveFlag) return;
      const becameLive = live && live !== lastLiveFlag;
      refresh();
      if (becameLive) expandLiveDayQuotes(false);
    }, 2500);
  }

  function bind() {
    if (bound) return;
    bound = true;
    document.addEventListener('click', (event) => {
      if (!event.target.closest('#desk-movers, #pd-movers')) return;
      onClick(event);
    });
    bindLiveWatch();
  }

  function ensureProMount() {
    if ($('pd-movers')) return;
    const hero = document.querySelector('#pro-dashboard .pd-hero');
    if (!hero || !hero.parentElement) return;
    const section = document.createElement('section');
    section.className = 'pd-card pd-movers-card';
    section.id = 'pd-movers';
    section.setAttribute('aria-label', 'Market movers');
    hero.insertAdjacentElement('afterend', section);
  }

  return {
    refresh,
    refreshWithLiveHistory,
    paint,
    collectWindows,
    ensureLiveHistory,
    ensureProMount,
    bind,
    get activeWindow() { return activeWindow; },
    get liveHistoryPack() { return liveHistoryPack; },
  };
})();

if (typeof window !== 'undefined') {
  window.MoversMath = MoversMath;
  window.MoversBoard = MoversBoard;
}
