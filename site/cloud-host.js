/* Public portfolio demo: intercept /api/* with bundled snapshot when not on local server.py */
(function () {
  'use strict';
  const resolve =
    (typeof window !== 'undefined' && window.MarketDeskPublicHost?.resolve) ||
    null;
  const mode = resolve
    ? resolve(location)
    : {
        // Fallback if public-host-mode.js failed to load — keep production safe.
        demoMode:
          (location.search.includes('demo=1') ||
            location.search.includes('demo=cloud') ||
            /\.vercel\.app$|\.tmp\.now$|\.now\.sh$/i.test(location.hostname) ||
            /sixth-form-stocks/i.test(location.hostname)) &&
          !((location.hostname === 'localhost' || location.hostname === '127.0.0.1') && location.port === '8765') &&
          !(location.search.includes('demo=local') && (location.hostname === 'localhost' || location.hostname === '127.0.0.1')),
        publicHost: /\.vercel\.app$|\.tmp\.now$|\.now\.sh$/i.test(location.hostname) || /sixth-form-stocks/i.test(location.hostname),
      };
  if (!mode.demoMode) return;

  // Mark demo before later head scripts / DOMContentLoaded so wiring + polish can detect it.
  document.documentElement.dataset.demoMode = 'true';
  document.documentElement.dataset.publicPortfolio = mode.publicHost ? 'true' : 'force';

  window.Desk =
    window.Desk ||
    {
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

  let snapshot = null;
  let listingsIndex = null;
  let listingsReady = null;
  // Lazy: ~445 KB listings index is not needed for cold Overview — load on first search / V3 listings.
  // Failed responses (e.g. HTTP 503) must clear listingsReady so a later call can retry.
  function ensureListingsIndex() {
    if (listingsIndex) return Promise.resolve(listingsIndex);
    if (!listingsReady) {
      listingsReady = fetch('/listings-index.json', { credentials: 'same-origin', cache: 'force-cache' })
        .then((res) => {
          if (!res.ok) throw new Error('Listings index unavailable (' + res.status + ')');
          return res.json();
        })
        .then((data) => {
          if (!data) {
            listingsReady = null;
            return null;
          }
          listingsIndex = data;
          return data;
        })
        .catch(() => {
          listingsReady = null;
          return null;
        });
    }
    return listingsReady;
  }
  const snapshotReady = fetch('/demo/snapshot.json', { credentials: 'same-origin' })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      snapshot = data;
      if (window.MarketDeskHost) {
        window.MarketDeskHost.snapshotReady = Boolean(snapshot);
        window.MarketDeskHost.snapshot = snapshot;
        if (data?.generated) window.MarketDeskHost.snapshotGenerated = data.generated;
        else if (data?.heatmap?.end) window.MarketDeskHost.snapshotGenerated = data.heatmap.end;
        if (data?.label && window.MarketDeskHost.quoteSource !== 'live') {
          // Keep honesty label from markQuoteSource/applyChrome; retain bundle label separately.
          window.MarketDeskHost.bundleLabel = data.label;
        }
      }
      // Seed before any awaiter of whenSnapshotReady continues, so V3/init
      // never hydrates an empty ledger ahead of the bundled practice portfolio.
      seedDemoWorkflow(data);
      // Refresh SNAPSHOT chrome with generated date once the bundle is in memory.
      if (typeof applyChrome === 'function') applyChrome();
      return snapshot;
    })
    .catch((error) => {
      console.warn('Demo snapshot could not be loaded:', error);
      return null;
    });

  const start = Date.now();
  const sec = Math.floor(start / 1000);

  function quote(sym) {
    const hit = snapshot?.quotes?.[sym];
    if (hit && Number.isFinite(hit.c) && Number.isFinite(hit.pc) && hit.pc > 0) return hit;
    const row = snapshot?.heatmap?.rows?.find((r) => r.symbol === sym);
    if (row && Number.isFinite(row.price) && row.price > 0 && Number.isFinite(row.change)) {
      const c = row.price;
      const pc = c / (1 + row.change / 100);
      if (Number.isFinite(pc) && pc > 0) return { c, pc };
    }
    const screener = snapshot?.screener?.rows?.find((r) => r.symbol === sym);
    if (screener && Number.isFinite(screener.price) && Number.isFinite(screener.previousClose) && screener.previousClose > 0) {
      return { c: screener.price, pc: screener.previousClose };
    }
    // Missing from bundle — never invent a constant print.
    return null;
  }

  function quoteItems(symbols) {
    return symbols
      .filter(Boolean)
      .map((sym) => {
        const q = quote(sym);
        if (!q) {
          return {
            symbol: sym,
            quote: null,
            source: 'Portfolio demo bundle',
            status: 'unavailable',
            cached: true,
            demoMode: true,
            error: 'Symbol not in bundled snapshot.',
          };
        }
        // Close-only when only c/pc are known — no decorative OHLC range.
        return {
          symbol: sym,
          quote: { c: q.c, t: sec, pc: q.pc, o: q.c, h: q.c, l: q.c, dp: ((q.c - q.pc) / q.pc) * 100 },
          source: 'Portfolio demo bundle',
          status: 'ok',
          cached: true,
          demoMode: true,
          syntheticOhlc: true,
        };
      });
  }

  function clone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }

  function emptyV3State() {
    return {
      version: 3,
      ledger: [],
      marks: [],
      checkpoints: [],
      events: [],
      manualStatements: [],
      home: { order: ['watchlist', 'portfolio', 'events', 'economy', 'research'], hidden: [] },
      benchmark: 'SPY',
      researchFocus: '',
      analyst: { snapshots: [] },
      briefing: { checkpoints: [] },
      research: { version: 1, initialised: false, projects: [], watchlists: [] },
    };
  }

  function defaultV3State() {
    const seeded = snapshot?.workspace?.v3;
    return seeded ? clone(seeded) : emptyV3State();
  }

  function demoLedgerIds(state) {
    return (state?.ledger || []).map((row) => row?.id).filter(Boolean).join('|');
  }

  function concentrationFromInsights(insights, portfolio, shockPct) {
    const pct = Number.isFinite(shockPct) ? shockPct : -10;
    const rows = Array.isArray(insights?.holdings) ? insights.holdings : [];
    const priced = rows.filter((row) => Number.isFinite(row?.valueUSD));
    const base = {
      status: 'withheld',
      shockPct: pct,
      label: 'HYPOTHETICAL',
      cashUnchanged: true,
      notice:
        'Need a saved mark (within seven days) for at least one open holding before this concentration scenario can run. Missing prices stay missing.',
    };
    if (!priced.length) return base;
    const largest = priced
      .slice()
      .sort((a, b) => b.valueUSD - a.valueUSD || String(a.symbol).localeCompare(String(b.symbol)))[0];
    const impact = largest.valueUSD * pct / 100;
    const total = Number.isFinite(insights?.recordedValueUSD)
      ? insights.recordedValueUSD
      : Number.isFinite(portfolio?.totalValueUSD)
        ? portfolio.totalValueUSD
        : null;
    const complete = Boolean((insights?.complete ?? portfolio?.complete) && Number.isFinite(total) && total > 0);
    return {
      status: complete ? 'ok' : 'partial',
      shockPct: pct,
      label: 'HYPOTHETICAL',
      cashUnchanged: true,
      symbol: largest.symbol,
      holdingValueUSD: largest.valueUSD,
      weightPct: Number.isFinite(largest.sharePct) ? largest.sharePct : null,
      impactUSD: impact,
      portfolioImpactPct: complete ? (impact / total) * 100 : null,
      stressedTotalUSD: complete ? total + impact : null,
      priceDate: largest.priceDate || null,
      priceNote: largest.priceNote || '',
      notice: complete
        ? 'Hypothetical only · DEMO labelled marks · not a forecast. Applies ' +
          pct +
          '% to the largest marked holding. Cash unchanged.'
        : 'Hypothetical only · DEMO labelled marks · not a forecast. Portfolio % impact withheld until every open holding has a usable mark.',
    };
  }

  function pnlStoryFromPortfolio(portfolio, insights) {
    const p = portfolio && typeof portfolio === 'object' ? portfolio : {};
    const compare = insights?.comparison || {};
    const complete = Boolean(p.complete ?? insights?.complete);
    const realised = Number.isFinite(p.realisedUSD) ? p.realisedUSD : Number.isFinite(insights?.realisedUSD) ? insights.realisedUSD : 0;
    const unrealised = complete
      ? (Number.isFinite(p.knownUnrealisedUSD) ? p.knownUnrealisedUSD : Number.isFinite(insights?.unrealisedUSD) ? insights.unrealisedUSD : null)
      : null;
    let totalPnL = complete && Number.isFinite(p.gainAfterCashFlowsUSD) ? p.gainAfterCashFlowsUSD : null;
    if (totalPnL == null && complete && Number.isFinite(unrealised)) totalPnL = realised + unrealised;
    const totalReturnPct =
      compare.status === 'ok' && Number.isFinite(compare.modifiedDietzPct) ? compare.modifiedDietzPct : null;
    const asOf = p.asOf || insights?.asOf || null;
    const day = {
      status: 'withheld',
      date: asOf,
      priorDate: null,
      pnlUSD: null,
      returnPct: null,
      notice:
        'Day P&L needs complete marked valuations on consecutive calendar days. The demo sample uses a single mark date, so day P&L stays — until you save a prior-day mark on your Mac.',
    };
    let notice =
      'Hypothetical practice P&L · DEMO labelled marks · deposits are recorded cash, not return. Realised comes from closed lots; unrealised uses dated marks. Total % uses Modified Dietz only when marked history supports it; otherwise —.';
    if (!complete) {
      notice += ' Unrealised and total P&L stay withheld while any open holding lacks a usable mark.';
    }
    if (totalReturnPct == null) {
      notice += ' Total return % is unavailable on this sample until two supported marked valuations exist.';
    }
    return {
      status: complete ? 'ok' : 'partial',
      label: 'HYPOTHETICAL',
      asOf,
      depositsUSD: Number.isFinite(p.depositsUSD) ? p.depositsUSD : 0,
      withdrawalsUSD: Number.isFinite(p.withdrawalsUSD) ? p.withdrawalsUSD : 0,
      netContributionsUSD: Number.isFinite(p.netContributionsUSD) ? p.netContributionsUSD : 0,
      realisedUSD: realised,
      unrealisedUSD: unrealised,
      totalPnLUSD: totalPnL,
      totalReturnPct,
      totalReturnMethod: totalReturnPct == null ? null : 'modifiedDietz',
      day,
      notice,
    };
  }

  function enrichInsights(insights, portfolio) {
    const next = insights && typeof insights === 'object' ? clone(insights) : { openCostUSD: 0, holdings: [], companies: [], sectors: [] };
    if (!next.concentration || next.concentration.status == null) {
      next.concentration = concentrationFromInsights(next, portfolio, -10);
    }
    if (!next.pnlStory || next.pnlStory.status == null) {
      next.pnlStory = pnlStoryFromPortfolio(portfolio, next);
    }
    return next;
  }

  function v3Calculate(body) {
    const incoming = body?.state && typeof body.state === 'object' ? body.state : null;
    const state = incoming ? clone(incoming) : defaultV3State();
    const calc = snapshot?.workspace?.v3Calc;
    const seedIds = demoLedgerIds(snapshot?.workspace?.v3);
    const useSeeded = Boolean(calc?.portfolio) && demoLedgerIds(state) === seedIds && seedIds.length > 0;
    if (useSeeded) {
      const portfolio = {
        ...clone(calc.portfolio),
        notice:
          calc.notice ||
          'Portfolio demo · labelled synthetic holdings · practice ledger only.',
      };
      return {
        state,
        portfolio,
        insights: enrichInsights(clone(calc.insights) || { openCostUSD: 0, holdings: [], companies: [], sectors: [] }, portfolio),
        performance: clone(calc.performance) || {
          status: 'insufficient',
          notice: 'Demo sample ledger · checkpoints stay on your Mac.',
        },
        demoMode: true,
      };
    }
    // Edited demo ledgers keep cash/holdings honest without inventing marks.
    const cash = (state.ledger || [])
      .filter((e) => e.kind === 'DEPOSIT')
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    return {
      state,
      portfolio: {
        complete: !(state.ledger || []).some((e) => e.kind === 'BUY' || e.kind === 'SELL'),
        cashUSD: cash || 0,
        totalValueUSD: cash || 0,
        realisedUSD: 0,
        knownUnrealisedUSD: 0,
        holdings: [],
        notice:
          'Practice ledger stays in this browser on the public demo. Seeded sample marks apply only to the bundled demo ledger.',
      },
      insights: enrichInsights({ openCostUSD: 0, holdings: [], companies: [], sectors: [], notice: 'Open the Mac app for full allocation charts after edits.' }, { complete: true, totalValueUSD: cash || 0 }),
      performance: {
        status: 'insufficient',
        notice: 'Save dated marks on your Mac to measure performance.',
      },
      demoMode: true,
    };
  }

  function barCloses(sym) {
    const bars = snapshot?.dailyBars?.[String(sym || '').toUpperCase()];
    if (!bars?.t?.length || !bars?.c?.length) return {};
    const out = {};
    const n = Math.min(bars.t.length, bars.c.length);
    for (let i = 0; i < n; i++) {
      const price = Number(bars.c[i]);
      if (!Number.isFinite(price) || price <= 0) continue;
      const day = new Date(Number(bars.t[i]) * 1000).toISOString().slice(0, 10);
      out[day] = price;
    }
    return out;
  }

  function parseCompareSymbols(raw, minCount, maxCount) {
    const parts = String(raw || '')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    const chosen = [];
    for (const sym of parts) {
      if (!chosen.includes(sym)) chosen.push(sym);
    }
    if (chosen.length < minCount || chosen.length > maxCount) {
      return { error: `Choose ${minCount} to ${maxCount} different companies.` };
    }
    return { symbols: chosen };
  }

  function buildChartCompare(raw) {
    const parsed = parseCompareSymbols(raw, 2, 3);
    if (parsed.error) return { status: 'insufficient', notice: parsed.error, demoMode: true };
    const series = parsed.symbols.map((sym) => ({ symbol: sym, closes: barCloses(sym) }));
    const sets = series.map((row) => new Set(Object.keys(row.closes)));
    let shared = [...sets[0]].filter((day) => sets.every((set) => set.has(day)));
    shared.sort();
    shared = shared.slice(-500);
    if (shared.length < 2) {
      return {
        status: 'insufficient',
        notice:
          'At least two shared bundled daily-close dates are needed. DEMO DATA only — no prices are invented.',
        demoMode: true,
      };
    }
    return {
      status: 'ok',
      dates: shared,
      rows: series.map((row) => {
        const base = row.closes[shared[0]];
        return {
          symbol: row.symbol,
          points: shared.map((day) => ({
            date: day,
            price: row.closes[day],
            index: (row.closes[day] / base) * 100,
          })),
        };
      }),
      notice:
        'DEMO DATA · split-adjusted bundled closes rebased to 100 on the same starting date. Shared observed dates only · not live market data.',
      demoMode: true,
    };
  }

  function buildCompare52(rawSymbols, startDay, endDay) {
    const parsed = parseCompareSymbols(rawSymbols, 2, 4);
    if (parsed.error) {
      return {
        status: 'insufficient',
        symbols: [],
        dates: [],
        rows: [],
        events: [],
        financials: {
          aligned: false,
          basis: 'No SEC accounts on the public demo host.',
          rows: [],
          notice: 'SEC statement packs stay on your Mac.',
        },
        notice: parsed.error,
        demoMode: true,
      };
    }
    const series = Object.fromEntries(parsed.symbols.map((sym) => [sym, barCloses(sym)]));
    let shared = null;
    for (const sym of parsed.symbols) {
      const days = new Set(Object.keys(series[sym]));
      shared = shared ? new Set([...shared].filter((day) => days.has(day))) : days;
    }
    let dates = [...(shared || [])].sort();
    if (startDay) dates = dates.filter((day) => day >= String(startDay).slice(0, 10));
    if (endDay) dates = dates.filter((day) => day <= String(endDay).slice(0, 10));
    const latest = Object.fromEntries(
      parsed.symbols.map((sym) => {
        const keys = Object.keys(series[sym]).sort();
        return [sym, keys.at(-1) || ''];
      })
    );
    if (dates.length < 2) {
      return {
        status: 'insufficient',
        symbols: parsed.symbols,
        dates,
        rows: parsed.symbols.map((sym) => ({
          symbol: sym,
          latestDate: latest[sym],
          currency: 'USD',
          savedCloses: Object.keys(series[sym]).length,
        })),
        events: [],
        financials: {
          aligned: false,
          basis: 'No SEC accounts on the public demo host. Bundled closes only.',
          rows: parsed.symbols.map((sym) => ({
            symbol: sym,
            name: snapshot?.workspace?.names?.[sym] || sym,
            available: false,
            currency: 'USD',
            revenueGrowthPct: null,
            netMarginPct: null,
            operatingMarginNote: 'SEC accounts are not bundled on this public host.',
            cash: null,
            debt: null,
          })),
          notice: 'DEMO DATA · financial cards stay blank without inventing filings.',
        },
        notice:
          'At least two completed sessions saved for every company are needed. DEMO DATA only — missing dates stay missing.',
        demoMode: true,
      };
    }
    const first = dates[0];
    const last = dates.at(-1);
    const rows = parsed.symbols.map((sym) => {
      const points = series[sym];
      const base = points[first];
      const plotted = dates.map((day) => ({
        date: day,
        price: points[day],
        index: (points[day] / base) * 100,
      }));
      return {
        symbol: sym,
        name: snapshot?.workspace?.names?.[sym] || sym,
        currency: 'USD',
        latestDate: latest[sym],
        latestPrice: points[latest[sym]],
        source: 'Portfolio demo bundle · labelled synthetic closes · not live Finnhub',
        adjusted: true,
        adjustment: 'Bundled demo closes',
        startPrice: base,
        endPrice: points[last],
        indexEnd: plotted.at(-1).index,
        returnPct: (points[last] / base - 1) * 100,
        missing: [],
        missingCount: 0,
        splitNote: '',
        points: plotted,
      };
    });
    const calendar = demoCalendarEvents().filter(
      (event) =>
        parsed.symbols.includes(String(event.symbol || '').toUpperCase()) &&
        event.date >= first &&
        event.date <= last
    );
    return {
      status: 'ok',
      symbols: parsed.symbols,
      start: first,
      end: last,
      dates,
      rows,
      events: calendar.map((event) => ({
        symbol: event.symbol,
        title: event.title,
        date: event.date,
        kindLabel: event.status === 'estimated' ? 'Estimate' : 'Demo event',
        publishedAt: event.fetchedAt || null,
        timeLabel: event.window || event.date,
        timing: 'date',
        source: event.source,
        timingNote: 'DEMO DATA · date-only mark from the bundled portfolio calendar.',
      })),
      financials: {
        aligned: false,
        basis:
          'SEC annual packs are not bundled on this public host. Price paths use labelled DEMO DATA closes only.',
        rows: parsed.symbols.map((sym) => ({
          symbol: sym,
          name: snapshot?.workspace?.names?.[sym] || sym,
          start: '',
          end: '',
          currency: 'USD',
          revenueGrowthPct: null,
          netMarginPct: null,
          operatingMarginPct: null,
          operatingMarginNote: 'Operating income is not in the demo bundle.',
          cash: null,
          debt: null,
          debtScope: '',
          filing: '',
          available: false,
        })),
        notice: 'DEMO DATA · no invented SEC figures.',
      },
      notice:
        'DEMO DATA · each company starts at 100 on ' +
        first +
        '. Only shared bundled closes are plotted · not live market data and not a total-return chart.',
      demoMode: true,
    };
  }

  const ASK48_ALIASES = {
    apple: 'AAPL',
    nvidia: 'NVDA',
    microsoft: 'MSFT',
    google: 'GOOGL',
    alphabet: 'GOOGL',
    amazon: 'AMZN',
    meta: 'META',
    facebook: 'META',
    tesla: 'TSLA',
    amd: 'AMD',
    'take-two': 'TTWO',
    netflix: 'NFLX',
    disney: 'DIS',
    boeing: 'BA',
    jpmorgan: 'JPM',
    'coca-cola': 'KO',
  };
  const ASK48_ESTIMATE =
    'This is a labelled model estimate from saved daily closes, not a promise, tip or personal advice. Markets can move differently from any past test.';

  function ask48Mentioned(question) {
    const text = String(question || '');
    const upper = text.toUpperCase();
    const lower = text.toLowerCase();
    const names = snapshot?.workspace?.names || {};
    const found = [];
    for (const [alias, sym] of Object.entries(ASK48_ALIASES).sort((a, b) => b[0].length - a[0].length)) {
      if (found.includes(sym)) continue;
      if (new RegExp('\\b' + alias.replace(/-/g, '\\-') + '\\b', 'i').test(lower)) found.push(sym);
    }
    for (const sym of Object.keys(names).sort((a, b) => b.length - a.length)) {
      if (found.includes(sym) || sym.length < 2) continue;
      if (new RegExp('\\b' + sym + '\\b').test(upper)) {
        found.push(sym);
        continue;
      }
      const name = String(names[sym] || '').toLowerCase();
      if (name.length > 4 && lower.includes(name)) found.push(sym);
    }
    return found;
  }

  function ask48Move(sym, startDay, endDay) {
    const closes = barCloses(sym);
    let dates = Object.keys(closes).sort();
    if (startDay) dates = dates.filter((day) => day >= String(startDay).slice(0, 10));
    if (endDay) dates = dates.filter((day) => day <= String(endDay).slice(0, 10));
    if (dates.length < 2) {
      dates = Object.keys(closes).sort().slice(-21);
    }
    if (dates.length < 2) {
      return {
        status: 'insufficient',
        reason: 'At least two bundled closes are needed for ' + sym + '. DEMO DATA only — missing stays missing.',
      };
    }
    const start = dates[0];
    const end = dates.at(-1);
    const startPrice = closes[start];
    const endPrice = closes[end];
    const returnPct = (endPrice / startPrice - 1) * 100;
    return { status: 'ready', symbol: sym, start, end, startPrice, endPrice, returnPct };
  }

  function answerAsk48(question, context) {
    const text = String(question || '').trim();
    const ctx = context || {};
    const live = window.MarketDeskHost?.quoteSource === 'live';
    const mode = live
      ? {
          demoMode: false,
          live: true,
          mode: 'live',
          label: 'LIVE QUOTES (CACHED)',
          honesty: 'Answers use bundled chart history plus LIVE cached quotes when available. Estimates stay labelled — never promises.',
        }
      : {
          demoMode: true,
          live: false,
          mode: 'snapshot',
          label: 'DEMO DATA',
          honesty: 'Answers use labelled DEMO DATA from the portfolio snapshot. Not live market data and not personal advice.',
        };
    if (!text) {
      return { error: 'Enter a question.', ...mode };
    }
    const mentioned = ask48Mentioned(text);
    const peers = mentioned.filter((sym) => sym !== 'SPY');
    let symbol = String(ctx.symbol || peers[0] || 'AAPL')
      .trim()
      .toUpperCase();
    const lower = text.toLowerCase();
    let kind = 'unsupported';
    let compareSymbols = String(ctx.compareSymbols || '');
    if (/\b(should i buy|should i sell|buy now|sell now|guaranteed)\b/i.test(lower)) kind = 'advice';
    else if (peers.length >= 2 && /(compare|versus| vs |against|better|best|which company|outperform)/i.test(lower)) {
      kind = 'best';
      compareSymbols = peers.join(',');
      symbol = peers[0];
    } else if (/(accurate|accuracy|scorecard|beaten its baseline|forecast chosen)/i.test(lower)) kind = 'forecast';
    else if (/(predict|prediction|estimate|tomorrow|next close|next day|will it|going to|price target|what happens next|\bforecast\b)/i.test(lower))
      kind = 'estimate';
    else if (/(announcement|headline|news|filing)/i.test(lower)) kind = 'announcements';
    else if (/\bspy\b|s&p|benchmark/i.test(lower) || (/(compare|versus| vs )/i.test(lower) && !peers.length)) kind = 'compare';
    else if (/(move|moved|change|return|week|month|price|chart|graph|analys|trend|happened|show)/i.test(lower)) kind = 'move';
    // A company named in the question wins over the STOCK field for desk answers.
    if (peers.length >= 1 && ['estimate', 'move', 'announcements', 'forecast', 'compare'].includes(kind)) {
      symbol = peers[0];
    }
    const packet = {
      question: text,
      kind,
      offline: true,
      supported: kind !== 'unsupported' && kind !== 'advice',
      context: {
        symbol,
        range: ctx.range || '',
        start: ctx.start || '',
        end: ctx.end || '',
        kind,
        compareSymbols,
      },
      supportedQuestions: [
        'Compare Apple to Nvidia',
        'What does the chart show for this stock?',
        'Estimate the next close for this stock',
        'How did it compare with SPY?',
        'What announcements were published during this move?',
      ],
      ...mode,
    };
    if (kind === 'advice') {
      packet.answer =
        'Market Desk does not give personal buy or sell advice. Ask about a chart move, a company comparison, a labelled estimate, or DEMO/LIVE news context instead.';
      packet.evidence = { gaps: ['Personal trade recommendations are outside this assistant.'], qualification: ASK48_ESTIMATE };
      return packet;
    }
    if (kind === 'best') {
      const built = buildCompare52(compareSymbols || symbol, ctx.start || '', ctx.end || '');
      if (built.status !== 'ok') {
        packet.answer = built.notice || 'Comparison could not be calculated from the DEMO bundle.';
        packet.evidence = { sampleSize: 0, gaps: [packet.answer], qualification: mode.honesty };
        return packet;
      }
      const ranked = [...built.rows].sort((a, b) => b.indexEnd - a.indexEnd);
      const leader = ranked[0];
      packet.answer =
        leader.symbol +
        ' finished highest at ' +
        leader.indexEnd.toFixed(2) +
        ' from ' +
        built.start +
        ' to ' +
        built.end +
        ', a saved-close change of ' +
        leader.returnPct.toFixed(2) +
        '%. Every company uses the same ' +
        built.dates.length +
        ' completed sessions, starting at 100. ' +
        mode.honesty;
      packet.context.start = built.start;
      packet.context.end = built.end;
      packet.context.symbol = leader.symbol;
      packet.evidence = {
        sampleSize: built.dates.length,
        start: built.start,
        end: built.end,
        startPrice: 100,
        endPrice: leader.indexEnd,
        symbols: built.symbols,
        qualification: built.notice,
        source: 'Portfolio demo bundle · labelled synthetic closes',
        figures: ranked.slice(0, 4).map((row) => ({
          label: row.symbol,
          value: Number(row.returnPct.toFixed(2)),
          unit: 'percent',
        })),
      };
      return packet;
    }
    if (kind === 'estimate' || kind === 'forecast') {
      const forecast = snapshot?.forecasts?.[symbol] || snapshot?.forecasts?.TTWO;
      const status = forecast?.status || 'withheld';
      if (kind === 'estimate' && status === 'learned') {
        const horizons = (forecast.horizons || forecast.rows || []).filter((row) => row.status === 'learned' || row.kind === 'evaluated');
        const bits = horizons.slice(0, 3).map((row) => {
          const horizon = row.horizon || row.day;
          const change = row.returnPct;
          if (Number.isFinite(change)) {
            return `After ${horizon} sessions the labelled estimate is ${change >= 0 ? '+' : ''}${Number(change).toFixed(2)}%.`;
          }
          return `A ${horizon}-session labelled estimate is drawn when later tests keep it ahead of an unchanged price.`;
        });
        packet.answer = `${symbol}: Forecast Lab kept a learned path. ${bits.join(' ')} ${ASK48_ESTIMATE} ${mode.honesty}`;
        packet.evidence = {
          kind: 'model output',
          sampleSize: forecast.observations || 0,
          status,
          qualification: ASK48_ESTIMATE,
          source: 'Bundled Forecast Lab packet · DEMO or LIVE chrome above',
          figures: [{ label: 'Status', value: status, unit: '' }],
        };
        return packet;
      }
      packet.answer =
        `${symbol}: no next-close estimate is shown (${status}). ` +
        (forecast?.notice || 'An unchanged price stays the working method when the learned path is withheld.') +
        ` ${ASK48_ESTIMATE} ${mode.honesty}`;
      packet.evidence = {
        kind: 'model output',
        sampleSize: forecast?.observations || 0,
        status,
        gaps: [forecast?.notice || 'Learned path withheld.'],
        qualification: ASK48_ESTIMATE,
        source: 'Bundled Forecast Lab packet',
      };
      return packet;
    }
    if (kind === 'announcements') {
      const items = newsItems(symbol).slice(0, 6);
      packet.answer = items.length
        ? `${items.length} labelled headline${items.length === 1 ? '' : 's'} are available for ${symbol}. Headlines are contextual evidence only — they do not prove why a price moved. ${mode.honesty}`
        : `No bundled headlines are saved for ${symbol}. ${mode.honesty}`;
      packet.evidence = {
        sampleSize: items.length,
        items: items.map((item) => ({
          title: item.headline || item.title,
          source: item.url || item.source,
          kindLabel: mode.label,
          timeLabel: item.datetime ? new Date(item.datetime * 1000).toISOString().slice(0, 10) : '',
        })),
        qualification: 'A headline is not a cause.',
        source: mode.label,
      };
      return packet;
    }
    if (kind === 'move' || kind === 'compare') {
      const review = ask48Move(symbol, ctx.start, ctx.end);
      if (review.status !== 'ready') {
        packet.answer = review.reason;
        packet.evidence = { gaps: [review.reason], sampleSize: 0 };
        return packet;
      }
      let answer = `${review.symbol} moved ${review.returnPct.toFixed(2)}% from ${review.startPrice} on ${review.start} to ${review.endPrice} on ${review.end}.`;
      if (kind === 'compare') {
        const spy = ask48Move('SPY', review.start, review.end);
        if (spy.status === 'ready') {
          const diff = review.returnPct - spy.returnPct;
          answer += ` SPY moved ${spy.returnPct.toFixed(2)}% over the same dates. The difference is ${diff.toFixed(2)} percentage points.`;
        } else {
          answer += ' SPY comparison is unavailable in this DEMO bundle window.';
        }
      }
      answer += ` This is the change between two saved closes. It does not show why the price moved. ${mode.honesty}`;
      packet.context.start = review.start;
      packet.context.end = review.end;
      packet.evidence = {
        startPrice: review.startPrice,
        endPrice: review.endPrice,
        start: review.start,
        end: review.end,
        returnPct: review.returnPct,
        sampleSize: 2,
        qualification: 'Saved-close change only · not a causal explanation.',
        source: 'Portfolio demo bundle · labelled synthetic closes',
        figures: [
          { label: 'Start', value: review.startPrice, unit: 'close' },
          { label: 'End', value: review.endPrice, unit: 'close' },
          { label: 'Change', value: Number(review.returnPct.toFixed(2)), unit: 'percent' },
        ],
      };
      packet.answer = answer;
      return packet;
    }
    packet.answer =
      'This question needs information Market Desk does not calculate here. Try comparing two companies (for example Apple and Nvidia), asking what the chart shows, requesting a labelled next-close estimate, or reading DEMO/LIVE news context.';
    packet.evidence = { gaps: ['No price, event or forecast calculation was run for this wording.'] };
    return packet;
  }

  function demoCalendarEvents() {
    const bundled =
      snapshot?.calendar?.events ||
      snapshot?.workspace?.calendar?.events ||
      snapshot?.workspace?.v3?.events;
    const today = new Date(start).toISOString().slice(0, 10);
    const inDays = (n) => {
      const d = new Date(start);
      d.setUTCDate(d.getUTCDate() + n);
      return d.toISOString().slice(0, 10);
    };
    const fallback = [
      {
        id: 'demo-cal-ttwo-earn',
        title: 'Take-Two earnings window (demo estimate)',
        date: inDays(18),
        status: 'estimated',
        symbol: 'TTWO',
        source: 'Portfolio demo calendar · labelled synthetic · not a live IR feed',
        note: 'DEMO DATA sample for admissions. Replace with a sourced date on your Mac.',
        origin: 'portfolio demo',
        zone: 'America/New_York',
        window: 'Date only · demo estimate',
        fetchedAt: start,
        history: [],
      },
      {
        id: 'demo-cal-aapl-event',
        title: 'Apple product event window (demo sample)',
        date: inDays(-40),
        status: 'confirmed',
        symbol: 'AAPL',
        source: 'Portfolio demo calendar · labelled synthetic',
        note: 'Bundled sample only — not scraped from Apple.',
        origin: 'portfolio demo',
        zone: 'America/New_York',
        window: 'Date only · demo sample',
        fetchedAt: start,
        history: [],
      },
      {
        id: 'demo-cal-nvda-report',
        title: 'NVIDIA results window (demo estimate)',
        date: inDays(32),
        status: 'estimated',
        symbol: 'NVDA',
        source: 'Portfolio demo calendar · labelled synthetic',
        note: 'Future-dated DEMO DATA row so Upcoming is not empty on first open.',
        origin: 'portfolio demo',
        zone: 'America/New_York',
        window: 'Date only · demo estimate',
        fetchedAt: start,
        history: [],
      },
    ];
    const events = Array.isArray(bundled) && bundled.length ? clone(bundled) : fallback;
    // Keep Upcoming non-empty on the public demo even when the snapshot dates age out.
    if (!events.some((event) => event?.date >= today && event?.status !== 'completed')) {
      events.push({
        id: 'demo-cal-upcoming-watch',
        title: 'Watchlist results window (demo estimate)',
        date: inDays(21),
        status: 'estimated',
        symbol: (snapshot?.watchlist || ['AAPL'])[0] || 'AAPL',
        source: 'Portfolio demo calendar · labelled synthetic · not a live IR feed',
        note: 'Rolled forward DEMO DATA date so Upcoming stays populated. Not a live IR feed.',
        origin: 'portfolio demo',
        zone: 'America/New_York',
        window: 'Date only · demo estimate',
        label: 'DEMO DATA',
        demoMode: true,
        fetchedAt: start,
        history: [],
      });
    }
    return events;
  }

  function heatmapPacket(period) {
    if (!snapshot?.heatmap) return { rows: [], error: 'Demo snapshot missing heatmap data.' };
    const scale = period === '3D' ? 1.7 : period === '1W' ? 2.4 : 1;
    const liveMarks = window.MarketDeskHost?.liveMarks || {};
    const useLive = period === '1D' && window.MarketDeskHost?.quoteSource === 'live';
    let liveCount = 0;
    const rows = snapshot.heatmap.rows.map((row) => {
      let change = row.change === null ? null : +(row.change * scale).toFixed(2);
      let price = row.price;
      let liveMark = false;
      if (useLive) {
        const mark = liveMarks[row.symbol];
        if (mark && Number.isFinite(mark.c) && Number.isFinite(mark.pc) && mark.pc > 0) {
          change = Number.isFinite(mark.dp)
            ? +Number(mark.dp).toFixed(2)
            : +(((mark.c - mark.pc) / mark.pc) * 100).toFixed(2);
          price = mark.c;
          liveMark = true;
          liveCount += 1;
        }
      }
      return { ...row, period, change, price, liveMark };
    });
    const generated = snapshot?.generated || snapshot?.heatmap?.end || '';
    return {
      ...snapshot.heatmap,
      period,
      rows,
      cloudDemo: true,
      liveMarks: liveCount,
      quoteSource: window.MarketDeskHost?.quoteSource || 'snapshot',
      notice: liveCount
        ? 'Live marks (cached REST quotes) on ' +
          liveCount +
          ' allowlisted symbols · not a WebSocket tick feed · directory listings stay on the bundled snapshot.'
        : 'Bundled snapshot' +
          (generated ? ' · refreshed ' + String(generated).slice(0, 10) : '') +
          ' · not live Massive downloads. Grey tiles mean missing period data in the bundle.',
    };
  }

  function catalogNames() {
    return snapshot?.workspace?.names || {};
  }

  function screenerPacket() {
    const base =
      snapshot?.screener || {
        asOf: snapshot?.heatmap?.asOf || start,
        directoryCount: snapshot?.heatmap?.rows?.length || 0,
        rows: [],
        notice: 'Demo screener bundle missing.',
      };
    const quoteMs = start - 45 * 60000;
    return {
      ...base,
      asOf: start,
      rows: (base.rows || []).map((r) => ({
        ...r,
        quoteTime: quoteMs,
        quoteFetchedAt: start,
        financialsFetchedAt: start,
        profileFetchedAt: start,
      })),
    };
  }

  function deskRows(symbols) {
    const catalog = catalogNames();
    const live = window.MarketDeskHost?.liveMarks || {};
    return symbols
      .map((sym) => {
        const mark = live[sym];
        const q =
          mark && Number.isFinite(mark.c) && Number.isFinite(mark.pc) && mark.pc > 0
            ? { c: mark.c, pc: mark.pc }
            : quote(sym);
        if (!q) return null;
        return {
          symbol: sym,
          name: catalog[sym] || sym,
          price: q.c,
          previousClose: q.pc,
          listingCurrency: 'USD',
          quoteTime: mark?.t ? mark.t * 1000 : snapshot?.heatmap?.asOf || start,
          quoteFetchedAt: start,
          changePct: +(((q.c - q.pc) / q.pc) * 100).toFixed(2),
        };
      })
      .filter(Boolean);
  }

  function changeForHeat(sym) {
    const row = snapshot?.heatmap?.rows?.find((r) => r.symbol === sym);
    return row?.change ?? 0.5;
  }

  function normalizeAlerts(packet) {
    const base = packet || { revision: 1, alerts: [], events: [] };
    const alerts = (base.alerts || []).map((a, index) => ({
      ...a,
      status: a.status || (a.armed ? 'armed' : 'paused'),
      arm: a.arm ?? a.armed ?? 1,
      armed_at: a.armed_at || start - 3600000 - index * 60000,
      created_at: a.created_at || start - 86400000,
      frequency: a.frequency || 'once',
      rule_text:
        a.rule_text ||
        (a.kind === 'cross'
          ? `Crosses ${a.direction === 'above' ? 'above' : 'below'} ${a.target} ${a.unit || 'USD'}`
          : `${a.direction === 'above' ? 'At or above' : 'At or below'} ${a.target} ${a.unit || 'USD'}`),
      // Public host: armed stubs only — never imply continuous live evaluation.
      evaluation_note:
        a.evaluation_note ||
        'Armed stub · not evaluated against quotes on the public host.',
      evaluated: false,
    }));
    const events = (base.events || []).map((e) => ({
      ...e,
      // Evidence cards stay; label them as recorded/DEMO — not live push.
      evidence_kind: e.evidence_kind || 'demo_recorded',
      source: e.source || 'saved_daily_close',
    }));
    return {
      ...base,
      alerts,
      events,
      serverTime: start,
      evaluatedLive: false,
      notice:
        base.notice ||
        'Public DEMO · alerts are armed stubs · evidence cards are bundled DEMO history, not live triggers.',
    };
  }

  function historyPoints(sym, sinceMs) {
    // Honest series only: remapped tape samples and/or bundled daily closes.
    // Never invent a sine-wave path that could be mistaken for live ticks.
    const points = [];
    const floor = Number.isFinite(sinceMs) ? sinceMs : start - 86400000;
    const windowMs = Math.max(0, start - floor);
    // Overview 1H/1D (and similar short windows) must stay tape-only. Mixing an
    // EOD dailyBar into a remapped intraday window creates a jagged frankenstein path.
    const shortWindow = windowMs <= 2 * 86400000;
    const tape = tapePacket(sym, false, floor);
    for (const event of tape.events || []) {
      if (!Number.isFinite(event.t) || !Number.isFinite(event.p) || event.p <= 0) continue;
      if (event.t < floor || event.t > start + 60000) continue;
      points.push({ t: event.t, p: +event.p, source: 'demo_tape' });
    }
    if (!shortWindow) {
      const bars = snapshot?.dailyBars?.[sym];
      if (bars?.t?.length && bars?.c?.length) {
        for (let i = 0; i < bars.t.length; i++) {
          const raw = bars.t[i];
          const t = raw < 1e12 ? raw * 1000 : raw;
          const p = bars.c[i];
          if (!Number.isFinite(t) || !Number.isFinite(p) || p <= 0) continue;
          if (t < floor || t > start + 60000) continue;
          points.push({ t, p: +p, source: 'demo_daily' });
        }
      }
    }
    points.sort((a, b) => a.t - b.t);
    const unique = [];
    for (const pt of points) {
      if (unique.length && unique[unique.length - 1].t === pt.t) {
        if (pt.source === 'demo_daily') unique[unique.length - 1] = pt;
      } else unique.push(pt);
    }
    if (unique.length >= 2) return unique;
    const q = quote(sym);
    if (!q) return unique;
    return [
      { t: Math.max(floor, start - 86400000), p: q.pc, source: 'demo_fixture' },
      { t: start - 60000, p: q.c, source: 'demo_fixture' },
    ];
  }

  function deskNewsPacket(syms) {
    const news = {
      general: { items: newsItems(null), fetchedAt: start, mode: 'snapshot' },
    };
    for (const sym of syms || []) {
      if (!sym || sym === 'general') continue;
      news[sym] = { items: newsItems(sym), fetchedAt: start, symbolScoped: true, mode: 'snapshot' };
    }
    return news;
  }

  function tapePacket(sym, review, sinceMs) {
    const saved = snapshot?.tape?.[sym];
    // Remap against wall-clock now on every request so a long-lived tab does not
    // leave the default 1H window empty while quotes stay fresh.
    const now = Date.now();
    const seedQ = quote(sym);
    let events = saved?.events || (seedQ
      ? [{ t: now - 3000, p: seedQ.c, v: 12, receivedAt: now - 3000, id: 1, s: sym }]
      : []);
    // Bundled trades keep absolute export stamps. Remap whenever the last tick
    // is older than a minute so the default 1H follow window is never empty on
    // same-day / few-hour-old snapshots (previously only remapped after 7 days).
    // Cap at 24H so the Live Tape 24H range can show the full DEMO sample window
    // (longer honest remapped history — not invented intra-minute density).
    const STALE_MS = 60 * 1000;
    const DEMO_TAPE_REPLAY_MS = 24 * 3600000;
    if (events.length && now - events[events.length - 1].t > STALE_MS) {
      const span = Math.max(1000, events[events.length - 1].t - events[0].t);
      const anchor = now - Math.min(span, DEMO_TAPE_REPLAY_MS);
      const origin = events[0].t;
      events = events.map((e, index) => {
        const offset = e.t - origin;
        const t = anchor + offset;
        return { ...e, t, receivedAt: t + 12, id: index + 1, s: sym };
      });
    }
    const floor = Number.isFinite(sinceMs) ? sinceMs : now - 86400000;
    return {
      symbol: sym,
      events: review ? events : events.filter((e) => e.t >= floor),
      recordingDays: saved?.recordingDays || [{ date: '2025-11-12', count: events.length }],
      source: 'Portfolio demo · synthetic tape',
      complete_market_tape: false,
      notice: 'Illustrative captured trades on the public demo · remapped DEMO replay, not a live Finnhub socket.',
      // Shape matches coverage41 / ChartResearch.describeCoverage so callers that
      // still pipe the packet through Charts helpers do not print "Source not labelled".
      coverage: {
        freshness: 'saved',
        complete: false,
        source: 'DEMO REPLAY · bundled sample',
        asOf: now,
        tradingGapCount: 0,
        label: 'Demo partial tape',
        gaps: 0,
      },
      demoMode: true,
    };
  }

  function newsItems(sym) {
    const raw = sym && snapshot?.newsBySymbol?.[sym] ? snapshot.newsBySymbol[sym] : snapshot?.news || [];
    // Always stamp DEMO provenance on the public snapshot path — never imply LIVE wire.
    return (raw || []).map((item, index) => ({
      ...item,
      demo: true,
      label: item?.label || 'DEMO DATA',
      source: item?.source || 'Bundled demo headline · DEMO DATA',
      id: item?.id || `demo-${String(sym || 'general').toLowerCase()}-${index}`,
    }));
  }

  function markNewsSource(data) {
    const host = window.MarketDeskHost;
    if (!host) return;
    const live =
      data &&
      data.live === true &&
      data.demoMode !== true &&
      Array.isArray(data.items) &&
      data.items.some((it) => it && it.headline && it.live !== false && !it.demo);
    host.newsSource = live ? 'live' : 'snapshot';
    document.documentElement.dataset.newsSource = host.newsSource;
  }

  async function tryLiveNewsApi(pathname, options) {
    try {
      const res = await nativeFetch(pathname, options);
      if (!res || !res.ok) return null;
      const data = await res.json();
      if (!data || !Array.isArray(data.items) || !data.items.length) return null;
      if (!data.items.some((it) => it && it.headline && /^https:\/\//i.test(String(it.url || '')))) return null;
      markNewsSource(data);
      return jsonFetchResponse(data, 200);
    } catch {
      return null;
    }
  }

  function shiftCryptoPacket(packet) {
    if (!packet) return packet;
    const cloned = { ...packet, fetchedAt: start };
    if (packet.points?.length) {
      const last = packet.points[packet.points.length - 1].t;
      if (start - last > 86400000 * 2) {
        const delta = start - last;
        cloned.points = packet.points.map((p) => ({ ...p, t: p.t + delta }));
        cloned.start = (packet.start || 0) + delta;
        cloned.end = (packet.end || 0) + delta;
      }
    }
    if (packet.time && start - packet.time > 86400000 * 2) {
      cloned.time = start - 15000;
    }
    if (packet.price === undefined && packet.points?.length) {
      cloned.price = packet.points[packet.points.length - 1].p;
    }
    return cloned;
  }

  function snapshotAsOfDay() {
    if (snapshot?.heatmap?.end && /^\d{4}-\d{2}-\d{2}$/.test(String(snapshot.heatmap.end))) {
      return String(snapshot.heatmap.end);
    }
    if (snapshot?.generated && /^\d{4}-\d{2}-\d{2}/.test(String(snapshot.generated))) {
      return String(snapshot.generated).slice(0, 10);
    }
    return null;
  }

  function dailyResponse(sym) {
    const bars = snapshot?.dailyBars?.[sym];
    const asOf = snapshotAsOfDay();
    const asOfLabel = asOf ? ` as of ${asOf}` : '';
    if (bars) {
      return {
        status: 'ok',
        source: 'Portfolio demo bundle · historical daily closes',
        provider: 'demo',
        cached: true,
        adjusted: true,
        candles: bars,
        demoMode: true,
        live: false,
        mode: 'snapshot',
        label: `SNAPSHOT · DEMO DATA${asOfLabel}`,
        asOf: asOf || null,
        notice: (snapshot?.label || 'Bundled SNAPSHOT daily closes') + (asOf ? ` · through ${asOf}` : ''),
        cloudDemo: true,
      };
    }
    const q = quote(sym);
    if (!q) {
      return {
        status: 'unavailable',
        source: 'Portfolio demo bundle',
        provider: 'demo',
        cached: true,
        candles: { s: 'no_data', t: [], c: [], o: [], h: [], l: [] },
        demoMode: true,
        live: false,
        mode: 'snapshot',
        label: 'SNAPSHOT · DEMO DATA',
        notice: 'Symbol not in bundled snapshot.',
        cloudDemo: true,
      };
    }
    // Two honest session points only — do not invent a flat multi-month path.
    return {
      status: 'ok',
      source: 'Portfolio demo · session close/prevClose only',
      provider: 'demo',
      cached: true,
      candles: {
        s: 'ok',
        t: [sec - 86400, sec],
        c: [q.pc, q.c],
        o: [q.pc, q.c],
        h: [Math.max(q.pc, q.c), Math.max(q.pc, q.c)],
        l: [Math.min(q.pc, q.c), Math.min(q.pc, q.c)],
      },
      cloudDemo: true,
    };
  }

  function route(path, options) {
    const parsed = new URL(String(path), location.origin);
    const p = parsed.pathname;
    const qs = parsed.searchParams;
    const body = options?.body ? JSON.parse(options.body) : null;
    const isPost = String(options?.method || 'GET').toUpperCase() === 'POST';

    if (p === '/api/status') {
      return {
        configured: true,
        massive_configured: true,
        api_used_last_60s: 0,
        api_budget: 48,
        backgroundCollector: false,
        cloudDemo: true,
        demoMode: true,
      };
    }
    if (p === '/api/session') return { token: 'DEMO_ONLY', local_only: false, demoMode: true };
    if (p === '/api/diagnose') {
      return {
        ok: true,
        kind: 'quote_received',
        latency_ms: 8,
        tls_trust: 'Static portfolio host',
        checked_at: start,
        quote_time_ms: start - 120000,
        message: 'Demo bundle quote check · not a live Finnhub test.',
        demoMode: true,
      };
    }
    if (p === '/api/workspace') {
      if (isPost) return { ok: true, updated_at: start, demoMode: true, notice: 'Browser-only on public demo.' };
      const ws = snapshot?.workspace;
      const snap = snapshot
        ? {
            watch: snapshot.watchlist,
            names: ws?.names || {},
            notes: ws?.notes || [],
            reports: ws?.reports || [],
            portfolio: ws?.portfolio || { capital: 10000, trades: [] },
            // Leave appearance prefs to the browser; empty objects used to wipe Professional mode on reload.
            preferences: ws?.preferences || undefined,
            design: ws?.design || undefined,
            v3: ws?.v3 ? clone(ws.v3) : defaultV3State(),
            tapeSymbol: 'AAPL',
            analystDrafts: { version: 1, records: [] },
            journal: [],
            research: ws?.research || ws?.v3?.research || { projects: [], watchlists: [] },
          }
        : null;
      return { snapshot: snap, updated_at: snap ? start : 0, cloudDemo: true };
    }
    if (p === '/api/selftest') {
      return {
        ok: true,
        checks: [
          { name: 'Demo snapshot', ok: Boolean(snapshot), detail: snapshot ? snapshot.generated : 'missing' },
          { name: 'Website files', ok: true, detail: 'Static Vercel bundle' },
        ],
        notice: 'Public demo file check · no Mac database attached.',
        demoMode: true,
      };
    }
    if (p === '/api/quotes' || p === '/api/quote') {
      const syms =
        p === '/api/quote' ? [qs.get('symbol')] : String(qs.get('symbols') || snapshot?.watchlist?.join(',') || 'AAPL').split(',');
      return { items: quoteItems(syms), demoMode: true };
    }
    if (p === '/api/saved-quotes') {
      const syms = String(qs.get('symbols') || '').split(',');
      return { items: quoteItems(syms), demoMode: true };
    }
    if (p === '/api/history') {
      const sym = qs.get('symbol') || 'AAPL';
      const since = Number(qs.get('since') || 0);
      const sinceMs = since > 0 ? since * (since < 1e12 ? 1000 : 1) : start - 86400000;
      const points = historyPoints(sym, sinceMs);
      return {
        points,
        demoMode: true,
        notice:
          'Bundled DEMO DATA history · tape samples and/or daily closes from the portfolio snapshot — not a live tick stream.',
        source: points.some((pt) => pt.source === 'demo_daily')
          ? 'Portfolio demo · bundled daily closes'
          : points.some((pt) => pt.source === 'demo_tape')
            ? 'Portfolio demo · synthetic tape samples'
            : 'Portfolio demo · session quote markers only',
      };
    }
    if (p === '/api/candles' || p === '/api/saved-daily') return dailyResponse(qs.get('symbol') || 'AAPL');
    if (p === '/api/massive-diagnose') {
      return {
        ok: true,
        kind: 'daily_bars_received',
        count: 120,
        latency_ms: 5,
        latest_bar_time_ms: start - 86400000,
        message: 'Demo daily history ready for charts.',
        demoMode: true,
      };
    }
    if (p === '/api/massive-token' || p === '/api/token' || p === '/api/ticks') {
      return {
        ok: true,
        configured: true,
        demoMode: true,
        notice: 'API keys are not stored on the public demo host. Run server.py on your Mac for live Finnhub.',
      };
    }
    if (p === '/api/tape') {
      const sym = qs.get('symbol') || 'AAPL';
      const review = qs.get('last') === '1' || Boolean(qs.get('day'));
      const since = Number(qs.get('since') || 0);
      return tapePacket(sym, review, since || undefined);
    }
    if (p === '/api/search') {
      const q = String(qs.get('q') || '')
        .trim()
        .toUpperCase();
      const names = catalogNames();
      const curated = Object.keys(names)
        .filter((sym) => !q || sym.includes(q) || String(names[sym] || '').toUpperCase().includes(q))
        .slice(0, 10)
        .map((sym) => ({
          symbol: sym,
          description: names[sym],
          type: 'Curated directory · DEMO DATA chart available',
          displaySymbol: sym,
        }));
      const seen = new Set(curated.map((row) => row.symbol));
      const listingRows = Array.isArray(listingsIndex?.rows) ? listingsIndex.rows : [];
      const discovery = [];
      if (q.length >= 1) {
        for (const row of listingRows) {
          const sym = String(row?.symbol || '').toUpperCase();
          const name = String(row?.name || '');
          if (!sym || seen.has(sym)) continue;
          if (!(sym.includes(q) || name.toUpperCase().includes(q))) continue;
          seen.add(sym);
          discovery.push({
            symbol: sym,
            description: name || sym,
            type: 'Listings index · discovery only (no prices implied)',
            displaySymbol: sym,
          });
          if (discovery.length >= 12) break;
        }
      }
      return {
        result: [...curated, ...discovery].slice(0, 18),
        demoMode: true,
        curatedCount: curated.length,
        discoveryCount: discovery.length,
        notice:
          'Curated shortlist first; wider Nasdaq listings are discovery-only and do not imply live quotes or DEMO DATA bars.',
      };
    }
    if (p === '/api/company') {
      const sym = String(qs.get('symbol') || 'AAPL').toUpperCase();
      const q = quote(sym);
      const screen = (screenerPacket().rows || []).find((row) => String(row.symbol).toUpperCase() === sym);
      const bars = snapshot?.dailyBars?.[sym];
      const asOf = snapshotAsOfDay();
      let high52 = null;
      let low52 = null;
      if (bars?.t?.length && bars?.h?.length && bars?.l?.length) {
        const lastT = bars.t[bars.t.length - 1];
        const cut = lastT - 365 * 86400;
        for (let i = 0; i < bars.t.length; i += 1) {
          if (bars.t[i] < cut) continue;
          const hi = Number(bars.h[i]);
          const lo = Number(bars.l[i]);
          if (Number.isFinite(hi)) high52 = high52 == null ? hi : Math.max(high52, hi);
          if (Number.isFinite(lo)) low52 = low52 == null ? lo : Math.min(low52, lo);
        }
      }
      // Prefer screener/snapshot fundamentals over invented placeholders. Missing stays missing.
      const mcap = Number(screen?.marketCapMillions);
      const pe = Number(screen?.pe);
      const growth = Number(screen?.growth);
      const margin = Number(screen?.margin);
      const name =
        screen?.name ||
        snapshot?.workspace?.names?.[sym] ||
        sym;
      return {
        symbol: sym,
        profile: {
          name,
          ticker: sym,
          exchange: screen?.exchange || 'NASDAQ',
          currency: screen?.listingCurrency || screen?.marketCapCurrency || 'USD',
          country: 'US',
          marketCapitalization: Number.isFinite(mcap) && mcap > 0 ? mcap : null,
          weburl: '',
          finnhubIndustry: screen?.category || '',
          ipo: '',
        },
        metrics: {
          metric: {
            peTTM: Number.isFinite(pe) ? pe : null,
            peBasicExclExtraTTM: Number.isFinite(pe) ? pe : null,
            '52WeekHigh': high52,
            '52WeekLow': low52,
            revenueGrowthTTMYoy: Number.isFinite(growth) ? growth : null,
            netProfitMarginTTM: Number.isFinite(margin) ? margin : null,
          },
        },
        demoMode: true,
        mode: 'snapshot',
        // Key stats stay a DEMO bundle even when the quote mark is LIVE·CACHED.
        label: asOf ? `KEY STATS · DEMO BUNDLE · AS OF ${asOf}` : 'KEY STATS · DEMO BUNDLE',
        asOf: asOf || null,
        retrieved_at: start,
        notice:
          'Bundled DEMO DATA key stats from the portfolio screener + dailyBars 52-week range · not a live Finnhub refresh.',
        metrics_error: screen
          ? ''
          : 'No screener row for this symbol in the demo bundle; figures may be incomplete.',
      };
    }
    if (p === '/api/news' || p === '/api/saved-news') {
      const sym = qs.get('symbol');
      return {
        items: newsItems(sym),
        demoMode: true,
        live: false,
        mode: 'snapshot',
        label: 'DEMO DATA',
        notice: 'Bundled DEMO DATA headlines · contextual evidence only · not a live Finnhub wire.',
        symbol: sym || null,
      };
    }
    if (p === '/api/intelligence') {
      const rawSym = String(qs.get('symbol') || 'AAPL').trim().toUpperCase();
      const sym = /^[A-Z0-9][A-Z0-9.\-:_]{0,23}$/.test(rawSym) ? rawSym : '';
      if (!sym) return { error: 'Enter a valid stock symbol, such as AAPL.', demoMode: true };
      const packet = demoIntelligencePacket(snapshot, sym);
      return attachDemoIntelligenceBrief(
        {
          ...normaliseIntelligencePacket({
            ...packet,
            symbol: sym,
            label: packet.label || 'DEMO / SNAPSHOT',
          }),
          demoMode: true,
        },
        snapshot,
        sym
      );
    }
    if (p === '/api/imported-history') return { status: 'no_data', demoMode: true };
    if (p === '/api/desk') {
      const syms = String(qs.get('symbols') || snapshot?.watchlist?.join(',') || 'AAPL').split(',').filter(Boolean);
      const screen = screenerPacket();
      const bySym = Object.fromEntries(screen.rows.map((r) => [r.symbol, r]));
      return {
        ...screen,
        rows: syms.map((sym) => bySym[sym] || deskRows([sym])[0]),
        movers: deskRows(syms.slice(0, 4)),
        news: deskNewsPacket(syms),
        asOf: start,
        demoMode: true,
      };
    }
    if (p === '/api/desk/refresh' && isPost) {
      const modeName = body?.mode || 'briefing';
      const syms = (Array.isArray(body?.symbols) ? body.symbols : String(body?.symbols || '').split(','))
        .map((sym) => String(sym || '').trim().toUpperCase())
        .filter(Boolean)
        .slice(0, 8);
      const chosen = syms.length ? syms : (snapshot?.watchlist || ['AAPL']).slice(0, 8);
      const newsSyms = modeName === 'company' ? chosen.slice(0, 1) : chosen.slice(0, 4);
      return {
        ok: true,
        quotes: quoteItems(chosen),
        news: deskNewsPacket(newsSyms),
        warnings: [],
        demoMode: true,
        notice:
          'Public host desk refresh · snapshot quotes/news unless the client also upgrades via /api/quotes and /api/news.',
      };
    }
    if (p === '/api/v3/heatmap') return heatmapPacket(qs.get('period') || '1D');
    if (p === '/api/v3/heatmap-sync') {
      return {
        status: 'complete',
        completed: 6,
        required: 6,
        message: 'Demo bundle already includes directory history.',
        demoMode: true,
      };
    }
    if (p === '/api/screener') {
      return { ...screenerPacket(), demoMode: true };
    }
    if (p === '/api/screener/refresh') {
      return {
        symbol: body?.symbol || 'AAPL',
        warnings: ['Public demo does not call Finnhub. Figures stay on the bundled snapshot.'],
        stop: false,
        notice: 'Refresh simulated on the demo host.',
        demoMode: true,
      };
    }
    if (p === '/api/v3/overview60') {
      return { ...(snapshot?.overview60 || {}), demoMode: true };
    }
    if (p === '/api/v3/crypto-chart' || p === '/api/crypto-chart') {
      const product = qs.get('product') || 'BTC-USD';
      const range = qs.get('range') || '1D';
      const chart = snapshot?.crypto?.charts?.[`${product}|${range}`];
      if (chart) {
        return {
          ...shiftCryptoPacket(chart),
          demoMode: true,
          live: false,
          source: 'Bundled DEMO DATA crypto candles',
          notice: 'DEMO DATA · bundled Coinbase-style candles · not a live feed.',
        };
      }
      for (const fallbackRange of ['1W', '1D', '1H']) {
        const near = snapshot?.crypto?.charts?.[`${product}|${fallbackRange}`];
        if (near) {
          return {
            ...shiftCryptoPacket(near),
            demoMode: true,
            live: false,
            requestedRange: range,
            servedRange: fallbackRange,
            source: 'Bundled DEMO DATA crypto candles',
            notice: `DEMO DATA · ${range} candles are not in the bundle; showing ${fallbackRange} instead.`,
          };
        }
      }
      return { error: 'Crypto chart not in demo bundle.', demoMode: true, live: false };
    }
    if (p === '/api/v3/crypto-quote' || p === '/api/crypto-quote') {
      const product = qs.get('product') || 'BTC-USD';
      const row = snapshot?.crypto?.quotes?.[product];
      if (!row) return { error: 'Crypto quote not in demo bundle.', demoMode: true, live: false };
      return {
        ...shiftCryptoPacket(row),
        demoMode: true,
        live: false,
        source: 'Bundled DEMO DATA crypto mark',
        notice: 'DEMO DATA · bundled snapshot · not a live Coinbase or Finnhub quote.',
      };
    }
    if (p === '/api/v3/crypto-board' || p === '/api/crypto-board') {
      return {
        ...(snapshot?.crypto?.board || { rows: [] }),
        demoMode: true,
        live: false,
        source: 'Bundled DEMO DATA crypto board',
      };
    }
    if (p === '/api/v3/crypto-follow') {
      return { followed: body?.products || snapshot?.crypto?.followed || [], demoMode: true };
    }
    if (p === '/api/v3/crypto57') {
      return {
        product: qs.get('product') || 'BTC-USD',
        horizons: [],
        issued: [],
        exchange: 'Coinbase Exchange',
        quote: 'USD',
        timezone: 'UTC',
        notice:
          'Crypto Forecast Lab training needs the Mac server collector. This public host keeps equity Forecast Lab separate and does not invent crypto model scores.',
        demoMode: true,
        live: false,
      };
    }
    if (p === '/api/v3/equity-session') {
      return {
        symbol: qs.get('symbol') || 'AAPL',
        status: 'demo',
        session: '2025-11-12',
        notice: 'Bundled session label for the public demo.',
        demoMode: true,
      };
    }
    if (p === '/api/v3/state') return { state: defaultV3State(), demoMode: true };
    if (p === '/api/v3/calculate' && isPost) return { ...v3Calculate(body), demoMode: true };
    if (p === '/api/v3/overview') {
      const s = defaultV3State();
      const calc = v3Calculate({ state: s });
      const macro = (snapshot?.macro?.series || []).slice(0, 4).map((row) => ({
        title: row.title,
        unit: row.unit,
        latest: row.latest,
      }));
      return {
        state: s,
        portfolio: calc.portfolio,
        events: demoCalendarEvents().map((event) => ({
          date: event.date,
          title: event.title,
          symbol: event.symbol,
          status: event.status,
          origin: event.origin || 'portfolio demo',
          note: event.note,
          source: event.source,
        })),
        accounts: { rows: [] },
        macro,
        notice: 'Portfolio demo home · bundled macro, practice ledger and watchlist.',
        demoMode: true,
      };
    }
    if (p === '/api/v3/events') {
      const asOf = snapshotAsOfDay() || start;
      return {
        events: demoCalendarEvents().map((event) => ({
          ...event,
          // Calendar merges API rows that are not "user event" with browser ledger events.
          origin: event.origin === 'user event' ? 'portfolio demo' : event.origin || 'portfolio demo',
          demoMode: true,
          label: event.label || 'DEMO DATA',
          fetchedAt: event.fetchedAt || start,
        })),
        asOf,
        notice: 'DEMO DATA · labelled sample company dates from the portfolio demo bundle · not a live IR feed.',
        demoMode: true,
      };
    }
    if (p === '/api/v3/listings-refresh') {
      return {
        ok: true,
        notice: 'SEC directory refresh needs your Mac. Demo search uses the bundled watchlist slice.',
        demoMode: true,
      };
    }
    if (p === '/api/v3/listings') {
      const q = String(qs.get('q') || '').toUpperCase();
      const names = catalogNames();
      const rows = Object.keys(names)
        .filter((sym) => !q || sym.includes(q) || names[sym].toUpperCase().includes(q))
        .slice(0, 100)
        .map((sym) => ({ symbol: sym, name: names[sym] }));
      return {
        rows,
        total: Object.keys(names).length,
        source: 'Bundled directory names',
        checkedAt: snapshot?.heatmap?.asOf,
        demoMode: true,
      };
    }
    if (p === '/api/v3/screen') {
      const screen = screenerPacket();
      // Demo snapshot carries Finnhub TTM margin/growth ratios, not SEC dollar
      // sales/profit. Map honestly — leave revenue/profit null so the UI can hide
      // those columns instead of painting a full table of "Unavailable".
      const rows = screen.rows
        .filter((r) => r.inDirectory)
        .slice(0, 60)
        .map((r) => ({
          symbol: r.symbol,
          name: r.name,
          currency: r.filingCurrency || r.listingCurrency || 'USD',
          start: '',
          end: '',
          revenue: Number.isFinite(r.revenue) ? r.revenue : null,
          profit: Number.isFinite(r.profit) ? r.profit : null,
          margin: Number.isFinite(r.margin) ? r.margin : null,
          growth: Number.isFinite(r.growth) ? r.growth : null,
          source: r.source || 'Portfolio demo · TTM ratios in snapshot (not live Finnhub)',
          notice:
            'Demo sample: TTM margin and sales growth from the bundled snapshot. Dollar annual sales and net profit need SEC accounts on your Mac.',
        }));
      return {
        rows,
        notice:
          'Accounts sample incomplete on the public demo — TTM margin and growth are shown; annual sales and net profit stay on your Mac with SEC accounts.',
        demoMode: true,
        accountsIncomplete: true,
      };
    }
    if (p === '/api/v3/macro') {
      return { ...(snapshot?.macro || { series: [], available: {} }), demoMode: true };
    }
    if (p === '/api/macro') {
      return { items: snapshot?.macro?.series || [], demoMode: true };
    }
    if (p === '/api/v3/sources') {
      const asOf = snapshotStamp() || snapshotAsOfDay() || snapshot?.generated || snapshot?.heatmap?.asOf || null;
      const quoteLive = window.MarketDeskHost?.quoteSource === 'live';
      return {
        accounts: { count: 0, latestFetch: null },
        listings: {
          count: snapshot?.heatmap?.rows?.length || snapshot?.directory?.length || 0,
          checkedAt: snapshot?.heatmap?.asOf || asOf,
        },
        macro: (snapshot?.macro?.series || []).slice(0, 6).map((m) => ({
          id: m.id,
          url: m.url || ('https://fred.stlouisfed.org/series/' + (m.id || '')),
          date: m.latest?.date || m.date || null,
          fetchedAt: m.fetchedAt || null,
        })),
        matrix: [
          {
            provider: 'Finnhub',
            uses: 'Quotes · news · profile · metric',
            honesty: quoteLive ? 'LIVE · CACHED REST quotes on this host' : 'SNAPSHOT · DEMO DATA on this host',
            asOf: asOf || '—',
          },
          {
            provider: 'Massive',
            uses: 'EOD daily bars / Overview chart history',
            honesty: 'LIVE · CACHED EOD when key present · else bundled SNAPSHOT closes',
            asOf: asOf || '—',
          },
          {
            provider: 'Coinbase',
            uses: 'Crypto spot + candles',
            honesty: 'LIVE when reachable · labelled on Crypto page',
            asOf: 'session',
          },
          {
            provider: 'FRED / World Bank',
            uses: 'Official macro series',
            honesty: 'Bundled sample or Mac-loaded · missing stays blank',
            asOf: snapshot?.macro?.series?.[0]?.latest?.date || 'Not loaded',
          },
          {
            provider: 'Bundled snapshot',
            uses: 'Public portfolio fallback · DEMO REPLAY tape',
            honesty: 'SNAPSHOT · DEMO DATA',
            asOf: asOf || '—',
          },
        ],
        snapshotAsOf: asOf,
        limits: [
          'Public demo uses a bundled snapshot with honest LIVE · CACHED / SNAPSHOT / DEMO REPLAY badges.',
          'Live Finnhub WebSocket trades, SEC refresh and local AI run on your Mac with server.py.',
          'Publisher names on headlines are via Finnhub — Market Desk does not scrape Yahoo or Google.',
          'Not investment advice. Missing figures stay missing.',
        ],
        demoMode: true,
      };
    }
    if (p === '/api/v3/statements' || p === '/api/financials') {
      return { symbol: qs.get('symbol') || 'AAPL', books: [], notice: 'SEC accounts need the Mac server.', demoMode: true };
    }
    if (p === '/api/v3/chart-compare') {
      return buildChartCompare(qs.get('symbols') || 'AAPL,MSFT,NVDA');
    }
    if (p === '/api/v3/ask48') {
      if (qs.get('saved') === '1') {
        return { saved: [], notice: 'Saved assistant answers stay in this browser on the public host.', demoMode: true };
      }
      return answerAsk48(qs.get('question') || body?.question || '', {
        symbol: qs.get('symbol') || body?.symbol || '',
        range: qs.get('range') || body?.range || '',
        start: qs.get('start') || body?.start || '',
        end: qs.get('end') || body?.end || '',
        kind: qs.get('kind') || body?.kind || '',
        compareSymbols: qs.get('compareSymbols') || body?.compareSymbols || '',
        scenarioId: qs.get('scenarioId') || '',
        scanId: qs.get('scanId') || '',
        product: qs.get('product') || '',
        stressId: qs.get('stressId') || '',
        packId: qs.get('packId') || '',
        investigationId: qs.get('investigationId') || '',
        journalStatus: qs.get('journalStatus') || '',
        expectation: qs.get('expectation') || '',
        capturedAt: qs.get('capturedAt') || '',
        originalPrice: qs.get('originalPrice') || '',
      });
    }
    if (p === '/api/v3/compare52') {
      // Use the full shared dailyBars window — do not hard-stop at a stale mid-2026 demo date.
      const asOfDay = snapshotAsOfDay() || new Date(start).toISOString().slice(0, 10);
      const demoStart = (() => {
        const closes = barCloses('AAPL');
        const days = Object.keys(closes).sort();
        return days[Math.max(0, days.length - 126)] || '2025-11-17';
      })();
      if (qs.get('part') === 'list') {
        return {
          saved: [
            {
              id: 'demo-compare-aapl-ttwo-nvda',
              title: 'AAPL · TTWO · NVDA',
              symbols: 'AAPL,TTWO,NVDA',
              start: demoStart,
              end: asOfDay,
              createdAt: start,
            },
          ],
          demoMode: true,
        };
      }
      if (qs.get('id')) {
        const built = buildCompare52('AAPL,TTWO,NVDA', demoStart, asOfDay);
        const saved = {
          ...built,
          savedAt: start,
          title: 'AAPL · TTWO · NVDA · demo sample',
        };
        return { saved, fresh: built, openedAt: start, notice: built.notice, demoMode: true };
      }
      if (isPost) {
        if (body?.action === 'save') {
          const built = buildCompare52(body.symbols, body.start, body.end);
          if (built.status !== 'ok') {
            return { error: built.notice || 'Comparison could not be saved.', demoMode: true };
          }
          return {
            id: 'demo-compare-browser',
            saved: { ...built, savedAt: start, title: String(body.title || built.symbols.join(' · ')).slice(0, 160) },
            notice: 'Saved in this browser only on the public demo.',
            demoMode: true,
          };
        }
        return { error: 'Choose save.', demoMode: true };
      }
      return buildCompare52(qs.get('symbols') || 'AAPL,TTWO,NVDA', qs.get('start') || '', qs.get('end') || '');
    }
    if (p === '/api/v3/events42') {
      const sym = String(qs.get('symbol') || 'AAPL').toUpperCase();
      const today = new Date(start).toISOString().slice(0, 10);
      const matched = demoCalendarEvents().filter((event) => String(event.symbol || '').toUpperCase() === sym);
      const events = (matched.length ? matched : demoCalendarEvents().slice(0, 1)).map((event, index) => {
        const title = String(event.title || '');
        const isEarnings = /earnings|results window/i.test(title) || String(event.origin || '').includes('calendar');
        return {
          id: event.id || 'demo-event-' + sym + '-' + index,
          symbol: sym,
          title: event.title,
          timeLabel: event.window || event.date,
          date: event.date,
          kind: isEarnings ? 'earnings' : 'calendar',
          kindLabel: isEarnings ? 'Third-party calendar · DEMO' : (event.status === 'estimated' ? 'Estimate · DEMO' : 'Demo event'),
          publisher: 'Portfolio demo bundle',
          reason: event.note || 'Bundled DEMO DATA event for admissions.',
          source: event.source,
          origin: event.origin || 'portfolio demo',
          status: event.status || 'estimated',
          timing: 'date',
          window: event.window || '',
          note: event.note || '',
        };
      });
      const upcoming = events
        .filter((event) => event.date >= today && event.status !== 'completed' && event.status !== 'cancelled')
        .sort((a, b) => {
          const earn = (row) => (row.kind === 'earnings' ? 0 : 1);
          return a.date.localeCompare(b.date) || earn(a) - earn(b);
        });
      const preferred = upcoming.find((event) => event.kind === 'earnings') || upcoming[0] || null;
      const nextEvent = preferred
        ? {
            id: preferred.id,
            title: preferred.title,
            date: preferred.date,
            daysUntil: Math.round((Date.parse(preferred.date + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000),
            kind: preferred.kind,
            kindLabel: preferred.kindLabel,
            window: preferred.window || '',
            origin: preferred.origin || '',
            status: preferred.status || 'estimated',
            timeLabel: preferred.timeLabel || preferred.date,
            note: preferred.note || '',
            source: preferred.source || '',
          }
        : null;
      return {
        symbol: sym,
        events,
        nextEvent,
        honesty: 'DEMO',
        asOf: start,
        comparisons: {},
        gaps: ['Live event refresh needs server.py on your Mac. These rows are DEMO DATA only.'],
        updatedAt: start,
        offline: true,
        demoMode: true,
      };
    }
    if (p === '/api/v3/annotate60') {
      return {
        items: [],
        notice: 'Chart annotations stay in this browser on the public demo · DEMO DATA OHLC comes from the snapshot.',
        demoMode: true,
      };
    }
    if (p === '/api/v3/forecast61') {
      const sym = qs.get('symbol') || 'AAPL';
      const packet = snapshot?.forecasts?.[sym];
      if (!packet) {
        return {
          symbol: sym,
          status: 'withheld',
          rows: [],
          notice:
            'No purple scenario on Overview for this symbol in the demo bundle. Forecast Lab: TTWO (shown path) or AMD (withheld).',
          demoMode: true,
        };
      }
      // Synchronous snapshot path — live Massive rebase happens in tryLiveForecast61.
      const asOf = snapshotAsOfDay();
      return {
        ...packet,
        symbol: sym,
        demoMode: true,
        anchorDate: packet.anchorDate || asOf || null,
        notice:
          (packet.notice || 'DEMO chronological model') +
          (asOf && !packet.anchorDate ? ` · bundled anchor as of ${asOf}.` : ''),
      };
    }
    if (p === '/api/v3/forecast-journal') {
      return {
        asOf: start,
        rows: [],
        summary: { all: { count: 0 }, nonOverlapping: { count: 0 } },
        notice: 'Forecast journal needs your Mac.',
        demoMode: true,
      };
    }
    if (p === '/api/v3/drafts-validate' && isPost) {
      const drafts = body?.drafts;
      return {
        records: Array.isArray(drafts?.records) ? drafts.records : [],
        demoMode: true,
      };
    }
    if (p === '/api/ai/status') {
      return {
        ready: false,
        configured: false,
        models: [],
        message: 'Local AI is not available on the public demo host.',
        demoMode: true,
      };
    }
    if (p === '/api/ai/library') {
      return { documents: [], runs: [], demoMode: true };
    }
    if (p === '/api/alerts') {
      if (isPost) {
        return {
          ...normalizeAlerts(snapshot?.alerts),
          ok: true,
          notice:
            'Public DEMO · alert stays an armed stub in this browser · not evaluated live · no invented trigger.',
          demoMode: true,
          evaluatedLive: false,
        };
      }
      return { ...normalizeAlerts(snapshot?.alerts), demoMode: true, evaluatedLive: false };
    }
    if (p === '/api/v3/learning') {
      const sym = qs.get('symbol') || 'AAPL';
      const packet = snapshot?.learning?.[sym] || snapshot?.learning?.TTWO;
      if (!packet) return { error: 'No learning bundle for this symbol.', demoMode: true };
      return { ...packet, symbol: sym, demoMode: true };
    }
    if (p === '/api/collector' || p === '/api/collector-pulse') {
      return {
        cursor: 1,
        epoch: 'demo',
        lastTrade: start - 120000,
        status: {
          stream: 'Demo bundle',
          quotes: 'Bundled',
          history: 'Bundled',
          model: 'Illustration only',
        },
        symbols: snapshot?.watchlist || [],
        events: [],
        gap: false,
        notice: 'Background collector runs on your Mac · not on this public demo.',
        demoMode: true,
      };
    }
    if (p === '/api/v3/overnight51') {
      const part = qs.get('part') || 'status';
      if (part === 'morning') {
        return {
          notice: 'Bundled overnight log for the portfolio demo.',
          jobs: [
            { symbol: 'AAPL', kind: 'history', status: 'complete', detail: 'Demo daily closes refreshed' },
            { symbol: 'TTWO', kind: 'training', status: 'complete', detail: 'Bundled evaluation kept' },
          ],
          demoMode: true,
        };
      }
      return {
        notice: 'Overnight schedule is illustrative on the public demo.',
        paused: false,
        inWindow: false,
        databaseBytes: 0,
        lastHistoryAt: start - 86400000,
        lastTrainingAt: start - 172800000,
        jobs: [{ symbol: 'AMD', kind: 'quotes', status: 'skipped', detail: 'Live collection needs server.py' }],
        demoMode: true,
      };
    }
    if (p === '/api/v3/desk50') {
      const sym = qs.get('symbol') || 'AAPL';
      if (qs.get('part') === 'since') {
        const syms = String(qs.get('symbols') || snapshot?.watchlist?.join(',') || 'AAPL').split(',');
        return {
          moves: syms.slice(0, 4).map((s) => ({
            symbol: s,
            start: '2025-11-08',
            end: '2025-11-12',
            returnPct: changeForHeat(s),
          })),
          alerts: [{ symbol: 'TTWO', price: 158.2, rule: 'At or above 155 USD' }],
          graded: [{ symbol: 'TTWO', forecastPrice: 167.0, actualPrice: 168.5, anchorDay: '2025-08-01', targetDay: '2025-08-08' }],
          gaps: [],
          demoMode: true,
        };
      }
      if (qs.get('part') === 'storage') {
        return { databaseBytes: 0, workspaceBytes: 0, backupCount: 0, cleanup: 'Mac backups not available on Vercel.', demoMode: true };
      }
      return {
        detail: `Bundled context for ${sym}.`,
        source: 'Portfolio demo · not a live collector status.',
        demoMode: true,
      };
    }
    if (isPost) {
      return { ok: true, demoMode: true, notice: 'Saved in your browser only on the public demo.' };
    }
    return {
      error: 'This tool needs the full Mac server.',
      demoMode: true,
      notice:
        'Overview, Heatmap, Screener, Browser, Tape, Crypto, Intelligence, Research and Settings use the bundled demo snapshot.',
    };
  }

  const nativeFetch = window.fetch.bind(window);

  function jsonFetchResponse(payload, status) {
    const ok = status >= 200 && status < 300 && !payload?.error;
    return {
      ok,
      status: status || (ok ? 200 : 503),
      json: async () => payload,
      text: async () => JSON.stringify(payload),
    };
  }

  function snapshotStamp() {
    const raw =
      snapshot?.generated ||
      snapshot?.heatmap?.end ||
      window.MarketDeskHost?.snapshotGenerated ||
      snapshot?.label ||
      '';
    const match = String(raw).match(/(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : '';
  }

  function rememberLiveMarks(data) {
    const host = window.MarketDeskHost;
    if (!host) return;
    host.liveMarks = host.liveMarks || {};
    for (const item of data?.items || []) {
      const q = item?.quote;
      // Only genuine live (or stale live) marks — never promote snapshot/DEMO fills as live heatmap marks.
      if (!item?.symbol || item.status !== 'ok' || !q) continue;
      if (item.demoMode || item.mixed || item.live === false || item.mode === 'snapshot') continue;
      if (!(Number.isFinite(q.c) && Number.isFinite(q.pc) && q.pc > 0)) continue;
      host.liveMarks[item.symbol] = {
        c: q.c,
        pc: q.pc,
        o: Number.isFinite(q.o) && q.o > 0 ? q.o : undefined,
        h: Number.isFinite(q.h) && q.h > 0 ? q.h : undefined,
        l: Number.isFinite(q.l) && q.l > 0 ? q.l : undefined,
        dp: Number.isFinite(q.dp) ? q.dp : ((q.c - q.pc) / q.pc) * 100,
        t: Number.isInteger(q.t) ? q.t : Math.floor(Date.now() / 1000),
        stale: Boolean(item.stale || item.mode === 'stale'),
        mode: item.stale || item.mode === 'stale' ? 'stale' : 'live',
        cached: Boolean(item.cached),
      };
    }
  }

  function markQuoteSource(data) {
    const host = window.MarketDeskHost;
    if (!host) return;
    host.quoteProbeDone = true;
    const live =
      data &&
      data.live === true &&
      data.demoMode !== true &&
      Array.isArray(data.items) &&
      data.items.some((it) => it && it.status === 'ok' && it.quote && !it.demoMode);
    const fellBack = Boolean(data?.fallback === 'snapshot' || data?.demoMode === true);
    // Once LIVE, keep that chrome and merge new marks — a later snapshot miss for one
    // movers expand chunk must not wipe liveMarks or flip the ribbon back to SNAPSHOT.
    if (live) {
      host.quoteSource = 'live';
      rememberLiveMarks(data);
    } else if (host.quoteSource !== 'live') {
      host.quoteSource = 'snapshot';
      host.liveMarks = {};
    } else {
      return;
    }
    const stamp = snapshotStamp();
    host.label = live
      ? 'Public portfolio · LIVE QUOTES (CACHED)'
      : stamp
        ? 'Public portfolio · SNAPSHOT · ' + stamp
        : 'Public portfolio · SNAPSHOT · DEMO DATA';
    document.documentElement.dataset.quoteSource = host.quoteSource;
    const bind = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    const ribbonRight = document.querySelector('.desk-ribbon-right');
    if (live) {
      bind('top-status', 'LIVE QUOTES (CACHED)');
      bind('side-identity-tagline', 'PUBLIC PORTFOLIO · LIVE QUOTES');
      bind('connection-label', 'Live quotes (cached)');
      bind(
        'connection-sub',
        'LIVE · CACHED Finnhub REST quotes · short cache · latest print, not recorded trades · tape needs server.py'
      );
      bind('desk-session-label', 'LIVE QUOTES · CACHED');
      const deskLocal = document.querySelector('.desk-local');
      if (deskLocal) deskLocal.textContent = 'Public portfolio · LIVE · CACHED quotes';
      // Leave #overview-chart-source to loadChart / demo-polish — live quotes must not
      // relabel a bundled daily/tape series as if the plotted path were a live tick feed.
      if (ribbonRight) {
        const session = document.getElementById('desk-session-label');
        ribbonRight.innerHTML =
          '<span class="ribbon-diamond">◆</span> LIVE · CACHED QUOTES · NOT A TICK TAPE <span class="ribbon-divider"></span>' +
          (session ? session.outerHTML : '<span id="desk-session-label">LIVE QUOTES · CACHED</span>');
      }
      for (const id of ['connection-dot', 'top-dot']) {
        const dot = document.getElementById(id);
        if (dot) dot.className = 'status-dot green';
      }
      const alert = document.getElementById('global-alert');
      if (alert) {
        alert.textContent =
          'LIVE · CACHED Finnhub REST quotes (≈60s TTL). Overview daily charts use LIVE · CACHED Massive EOD (or Finnhub candles when entitled); otherwise bundled SNAPSHOT closes. Tape stays DEMO unless server.py. Crypto may be LIVE via Coinbase.';
        alert.classList.remove('hidden');
      }
    } else {
      bind('top-status', stamp ? 'SNAPSHOT · ' + stamp : 'SNAPSHOT · DEMO DATA');
      bind('side-identity-tagline', 'PUBLIC PORTFOLIO · SNAPSHOT');
      bind('connection-label', 'Snapshot portfolio data');
      bind(
        'connection-sub',
        (fellBack && data?.provider_error
          ? 'Live quotes unavailable (' +
            (data.provider_error.kind || data.provider_error.error || 'provider') +
            ') · labelled SNAPSHOT fallback · '
          : '') +
          (stamp
            ? 'Public portfolio · snapshot refreshed ' + stamp + ' · not a live Finnhub feed'
            : 'Public portfolio · bundled snapshot · not a live Finnhub feed')
      );
      bind('desk-session-label', stamp ? 'SNAPSHOT · ' + stamp : 'SNAPSHOT · DEMO DATA');
      if (ribbonRight) {
        const session = document.getElementById('desk-session-label');
        ribbonRight.innerHTML =
          '<span class="ribbon-diamond">◆</span> LABELLED SNAPSHOT · NOT LIVE MARKET DATA <span class="ribbon-divider"></span>' +
          (session
            ? session.outerHTML
            : '<span id="desk-session-label">' +
              (stamp ? 'SNAPSHOT · ' + stamp : 'SNAPSHOT · DEMO DATA') +
              '</span>');
      }
      for (const id of ['connection-dot', 'top-dot']) {
        const dot = document.getElementById(id);
        if (dot) dot.className = 'status-dot amber';
      }
    }
    window.MarketDeskDemo?.assertDemoChrome?.();
    window.MarketDeskDemoPolish?.refresh?.();
    // Movers board can paint before /api/quotes upgrades SNAPSHOT → LIVE; force a recollect.
    try {
      window.MoversBoard?.refresh?.();
    } catch (_) {
      /* ignore */
    }
    window.dispatchEvent(
      new CustomEvent('marketdesk:quotes-live', {
        detail: { quoteSource: host.quoteSource, live: host.quoteSource === 'live' },
      })
    );
  }

  function usableQuoteItem(item) {
    const q = item && item.quote;
    return Boolean(
      item &&
        item.status === 'ok' &&
        q &&
        Number.isFinite(q.c) &&
        q.c > 0 &&
        q.c <= 1e9 &&
        Number.isFinite(q.pc) &&
        q.pc > 0 &&
        Number.isFinite(q.t)
    );
  }

  function isThinSessionCandles(data) {
    if (!data || data.status !== 'ok' || !data.candles?.t?.length) return false;
    if (data.live === true && data.demoMode !== true) return false;
    const n = data.candles.t.length;
    if (n > 3) return false;
    return /session close\/prevClose only/i.test(String(data.source || ''));
  }

  function usableCandlesPayload(data) {
    if (isThinSessionCandles(data)) return false;
    return Boolean(
      data &&
        data.status === 'ok' &&
        data.candles &&
        Array.isArray(data.candles.t) &&
        data.candles.t.length >= 2 &&
        Array.isArray(data.candles.c) &&
        data.candles.c.length >= 2
    );
  }

  function markChartSource(data) {
    const host = window.MarketDeskHost;
    if (!host) return;
    const live = Boolean(data && data.live === true && data.demoMode !== true);
    host.chartHistorySource = live ? 'live' : 'snapshot';
    document.documentElement.dataset.chartHistorySource = host.chartHistorySource;
  }

  async function tryLiveCandlesApi(pathname, options) {
    try {
      const res = await nativeFetch(pathname, options);
      if (!res || !res.ok) return null;
      const data = await res.json();
      if (!data || data.error) return null;
      if (!usableCandlesPayload(data)) return null;
      markChartSource(data);
      return jsonFetchResponse(data, 200);
    } catch {
      return null;
    }
  }

  async function tryLiveQuoteApi(pathname, options) {
    try {
      const res = await nativeFetch(pathname, options);
      if (!res || !res.ok) return null;
      const data = await res.json();
      // Empty or all-null quote payloads must not win over the browser snapshot.
      // Serverless hosts without includeFiles used to return HTTP 200 + quote:null
      // ("Symbol not in bundled snapshot"), which blanked Overview / watchlist prices.
      if (!data || !Array.isArray(data.items) || !data.items.length) return null;
      if (!data.items.some(usableQuoteItem)) return null;
      markQuoteSource(data);
      return jsonFetchResponse(data, 200);
    } catch {
      return null;
    }
  }

  function usableCryptoQuote(data) {
    return Boolean(
      data &&
        Number.isFinite(Number(data.price)) &&
        Number(data.price) > 0 &&
        Number(data.price) <= 1e9 &&
        Number.isFinite(Number(data.time))
    );
  }

  function usableCryptoChart(data) {
    return Boolean(data && Array.isArray(data.points) && data.points.length >= 2);
  }

  function usableCryptoBoard(data) {
    return Boolean(data && Array.isArray(data.rows) && data.rows.some((row) => usableCryptoQuote(row) || Number.isFinite(Number(row?.price))));
  }

  async function tryLiveCryptoApi(pathname, options) {
    try {
      // Map legacy Mac paths onto the Vercel serverless handlers.
      const livePath = pathname
        .replace('/api/v3/crypto-quote', '/api/crypto-quote')
        .replace('/api/v3/crypto-chart', '/api/crypto-chart')
        .replace('/api/v3/crypto-board', '/api/crypto-board');
      const res = await nativeFetch(livePath, options);
      if (!res || !res.ok) return null;
      const data = await res.json();
      if (!data || data.error) return null;
      if (livePath.includes('/api/crypto-quote') && !usableCryptoQuote(data)) return null;
      if (livePath.includes('/api/crypto-chart') && !usableCryptoChart(data)) return null;
      if (livePath.includes('/api/crypto-board') && !usableCryptoBoard(data)) return null;
      // Prefer live REST; still accept labelled DEMO fallback from the serverless function.
      return jsonFetchResponse(data, 200);
    } catch {
      return null;
    }
  }

  function intelligencePoint(point) {
    if (!point || typeof point !== 'object') return null;
    const price = Number(point.p);
    return Number.isFinite(price) ? point : null;
  }

  function normaliseIntelligenceWindow(window) {
    if (!window || typeof window !== 'object') return window;
    const next = { ...window };
    const points = Array.isArray(next.points) ? next.points.map(intelligencePoint).filter(Boolean) : [];
    if (!(next.first && Number.isFinite(Number(next.first.p))) && points.length) next.first = points[0];
    if (!(next.last && Number.isFinite(Number(next.last.p))) && points.length) next.last = points[points.length - 1];
    if (!(next.low && Number.isFinite(Number(next.low.p))) && points.length) {
      next.low = points.reduce((best, row) => (Number(row.p) < Number(best.p) ? row : best), points[0]);
    }
    if (!(next.high && Number.isFinite(Number(next.high.p))) && points.length) {
      next.high = points.reduce((best, row) => (Number(row.p) > Number(best.p) ? row : best), points[0]);
    }
    if (!Array.isArray(next.gaps)) next.gaps = [];
    return next;
  }

  function normaliseIntelligencePacket(packet) {
    if (!packet || typeof packet !== 'object') return packet;
    return {
      ...packet,
      hour: normaliseIntelligenceWindow(packet.hour),
      day: normaliseIntelligenceWindow(packet.day),
    };
  }

  function emptyIntelligenceWindow(hours) {
    const requested = Number(hours) || 24;
    return {
      hours: requested,
      start: null,
      end: null,
      count: 0,
      occupiedMinutes: 0,
      requestedMinutes: requested * 60,
      gaps: [],
      first: null,
      last: null,
      sources: [],
      stale: true,
      complete: false,
      points: [],
    };
  }

  function intelligenceWindowFromPoints(points, hours) {
    const window = emptyIntelligenceWindow(hours);
    const rows = Array.isArray(points) ? points.filter((row) => row && Number.isFinite(Number(row.p))) : [];
    if (!rows.length) return window;
    const first = rows[0];
    const last = rows[rows.length - 1];
    return {
      ...window,
      start: first.t,
      end: last.t,
      count: rows.length,
      occupiedMinutes: rows.length,
      first,
      last,
      low: rows.reduce((best, row) => (Number(row.p) < Number(best.p) ? row : best), rows[0]),
      high: rows.reduce((best, row) => (Number(row.p) > Number(best.p) ? row : best), rows[0]),
      sources: [...new Set(rows.map((row) => row.source).filter(Boolean))],
      points: rows,
      changePct: rows.length >= 2 && Number(first.p) > 0 ? ((Number(last.p) / Number(first.p) - 1) * 100) : undefined,
    };
  }

  /** Snapshot packet for the requested symbol only — never substitute AAPL. */
  function demoIntelligencePacket(snap, sym) {
    const existing = snap?.intelligence?.[sym];
    if (existing && typeof existing === 'object') return { ...existing, symbol: sym };
    const bars = snap?.dailyBars?.[sym];
    const times = Array.isArray(bars?.t) ? bars.t : [];
    const closes = Array.isArray(bars?.c) ? bars.c : [];
    const n = Math.min(times.length, closes.length);
    const points = [];
    for (let i = 0; i < n; i += 1) {
      const p = Number(closes[i]);
      const tSec = Number(times[i]);
      if (!(p > 0) || !Number.isFinite(tSec) || tSec <= 0) continue;
      points.push({ t: tSec * 1000, p, source: 'snapshot_daily' });
    }
    const asOf = points.length ? points[points.length - 1].t : null;
    return {
      symbol: sym,
      asOf,
      hour: emptyIntelligenceWindow(1),
      day: intelligenceWindowFromPoints(points, 24),
      model: {
        status: 'insufficient',
        count: points.length,
        required: 90,
        source: 'Bundled snapshot daily closes',
        method: 'Uses the last daily price change to estimate the next one (ridge AR(1), penalty 0.01). Each past test learns only from earlier data',
        computedAt: asOf,
        notice:
          'No bundled intelligence model packet for this symbol. Missing estimates are not filled in, and another company is never substituted.',
      },
      financial: { summary: null, sources: [] },
      retention: 'Public snapshot intelligence is limited to bundled packets and labelled quote / daily-bar fields for the requested symbol.',
      missingIntelligencePacket: true,
      notice: `Labelled DEMO intelligence for ${sym}. No bundled hour/day packet; missing fields stay Unavailable. Another symbol is never substituted.`,
    };
  }

  /** Stage A: attach a cited company brief on the public DEMO host (no invented fields). */
  function attachDemoIntelligenceBrief(packet, snap, sym) {
    if (!packet || packet.error) return packet;
    const now = Date.now();
    const symbol = String(sym || packet.symbol || '').toUpperCase();
    const row = (snap?.screener?.rows || []).find((r) => String(r.symbol || '').toUpperCase() === symbol) || null;
    const q = snap?.quotes?.[symbol] || null;
    const price = Number(q?.c);
    const prev = Number(q?.pc);
    const quoteOk = Number.isFinite(price) && price > 0;
    const eodCloseRaw = packet?.day?.last?.p;
    const eodAsOfRaw = packet?.day?.last?.t;
    const eodClose = eodCloseRaw == null || eodCloseRaw === '' ? NaN : Number(eodCloseRaw);
    const eodAsOf = eodAsOfRaw == null || eodAsOfRaw === '' ? NaN : Number(eodAsOfRaw);
    const eodOk = Number.isFinite(eodClose);
    const events = (snap?.calendar?.events || []).filter((ev) => String(ev.symbol || '').toUpperCase() === symbol);
    const today = new Date(now).toISOString().slice(0, 10);
    const nextEvent = events
      .filter((ev) => String(ev.date || '') >= today && !/cancelled|completed/i.test(String(ev.status || '')))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))[0] || null;
    const newsRaw = (snap?.newsBySymbol && snap.newsBySymbol[symbol]) || [];
    const evidence = [];
    evidence.push({
      id: 'src-quote',
      tab: 'sources',
      title: 'Last quote',
      detail: quoteOk ? 'Bundled portfolio quote · labelled SNAPSHOT / DEMO DATA' : 'No authentic quote in this packet',
      asOf: quoteOk ? Number(row?.quoteTime) || null : null,
      asOfLabel: quoteOk && row?.quoteTime ? new Date(row.quoteTime).toISOString().slice(0, 10) : null,
      honesty: quoteOk ? 'SNAPSHOT' : 'UNAVAILABLE',
      url: row?.quoteUrl || null,
    });
    evidence.push({
      id: 'src-eod',
      tab: 'sources',
      title: 'Last EOD close',
      detail: eodOk ? (packet.day?.label || 'Bundled daily close') : 'No authentic EOD close',
      asOf: eodOk && Number.isFinite(eodAsOf) ? eodAsOf : null,
      asOfLabel: eodOk ? packet.asOfDay || (Number.isFinite(eodAsOf) ? new Date(eodAsOf).toISOString().slice(0, 10) : null) : null,
      honesty: eodOk ? 'SNAPSHOT' : 'UNAVAILABLE',
      url: null,
    });
    evidence.push({
      id: 'src-profile',
      tab: 'sources',
      title: 'Company profile / metric',
      detail: row ? 'Finnhub profile/metric fields via portfolio screener snapshot' : 'Unavailable',
      asOf: row?.profileFetchedAt || null,
      asOfLabel: row?.profileFetchedAt ? new Date(row.profileFetchedAt).toISOString().slice(0, 10) : null,
      honesty: row ? 'SNAPSHOT' : 'UNAVAILABLE',
      url: row?.profileUrl || null,
    });
    if (nextEvent) {
      evidence.push({
        id: 'src-event',
        tab: 'sources',
        title: 'Next calendar event',
        detail: `${nextEvent.title || 'Event'} · ${nextEvent.source || ''}`.trim(),
        asOf: null,
        asOfLabel: nextEvent.date || null,
        honesty: String(nextEvent.source || '').toLowerCase().includes('demo') ? 'DEMO' : 'SNAPSHOT',
        url: null,
      });
    }
    (Array.isArray(newsRaw) ? newsRaw : []).slice(0, 8).forEach((item, index) => {
      if (!item?.headline && !item?.title) return;
      const published = Number(item.datetime);
      const asOf = Number.isFinite(published) ? (published > 1e11 ? published : published * 1000) : null;
      evidence.push({
        id: `news-${index + 1}`,
        tab: 'news',
        title: item.headline || item.title,
        detail: item.source || 'Publisher unreported',
        asOf,
        asOfLabel: asOf ? new Date(asOf).toISOString().slice(0, 10) : null,
        honesty: item.label || 'DEMO DATA',
        url: typeof item.url === 'string' && /^https?:/i.test(item.url) ? item.url : null,
      });
    });
    (packet.financial?.sources || []).slice(0, 8).forEach((rowSec, index) => {
      if (!rowSec?.title) return;
      let url = null;
      try {
        const u = new URL(String(rowSec.url || ''));
        if (u.protocol === 'https:' && u.hostname === 'www.sec.gov') url = u.href;
      } catch {
        url = null;
      }
      evidence.push({
        id: `sec-${index + 1}`,
        tab: 'sec',
        title: rowSec.title,
        detail: rowSec.published ? `Filed ${rowSec.published}` : 'Filing date unreported',
        asOf: null,
        asOfLabel: rowSec.published || null,
        honesty: url ? 'SEC' : 'DEMO',
        url,
      });
    });
    ['hour', 'day'].forEach((key) => {
      const win = packet[key];
      if (!win) return;
      evidence.push({
        id: `chart-${key}`,
        tab: 'chart',
        title: key === 'hour' ? 'Past ~1 hour window' : 'Past ~24 hour / day window',
        detail: `${win.count || 0} recorded prices · ${win.occupiedMinutes || 0}/${win.requestedMinutes || '?'} minutes occupied`,
        asOf: win.last?.t || null,
        asOfLabel: win.last?.t ? new Date(win.last.t).toISOString().slice(0, 10) : ((win.count || 0) < 1 ? null : packet.asOfDay || null),
        honesty: (win.count || 0) < 1 ? 'UNAVAILABLE' : (win.label || 'DEMO'),
        url: null,
      });
    });
    const brief = {
      symbol,
      name: row?.name || null,
      honesty: packet.label || 'DEMO / SNAPSHOT',
      asOf: eodOk && Number.isFinite(eodAsOf)
        ? eodAsOf
        : quoteOk && row?.quoteTime
          ? Number(row.quoteTime)
          : null,
      asOfDay: eodOk
        ? packet.asOfDay || (Number.isFinite(eodAsOf) ? new Date(eodAsOf).toISOString().slice(0, 10) : null)
        : quoteOk && row?.quoteTime
          ? new Date(row.quoteTime).toISOString().slice(0, 10)
          : null,
      quote: {
        price: quoteOk ? price : null,
        previousClose: Number.isFinite(prev) ? prev : null,
        changePct: quoteOk && Number.isFinite(prev) && prev > 0 ? ((price / prev - 1) * 100) : null,
        asOf: row?.quoteTime || null,
        honesty: quoteOk ? 'SNAPSHOT' : 'UNAVAILABLE',
        source: quoteOk ? 'Bundled portfolio quote · labelled SNAPSHOT / DEMO DATA' : 'No authentic quote',
        provider: quoteOk ? 'snapshot' : null,
      },
      eod: {
        close: eodOk ? eodClose : null,
        asOf: eodOk && Number.isFinite(eodAsOf) ? eodAsOf : null,
        asOfDay: eodOk ? packet.asOfDay || (Number.isFinite(eodAsOf) ? new Date(eodAsOf).toISOString().slice(0, 10) : null) : null,
        honesty: eodOk ? 'SNAPSHOT' : 'UNAVAILABLE',
        source: eodOk ? (packet.day?.label || 'Bundled daily close') : 'No authentic EOD close',
        provider: eodOk ? 'snapshot' : null,
      },
      profile: row
        ? {
            status: 'ok',
            name: row.name || null,
            industry: row.category || null,
            exchange: row.exchange || null,
            country: null,
            currency: row.listingCurrency || row.marketCapCurrency || null,
            marketCapMillions: Number.isFinite(Number(row.marketCapMillions)) ? Number(row.marketCapMillions) : null,
            peTTM: Number.isFinite(Number(row.pe)) ? Number(row.pe) : null,
            week52High: null,
            week52Low: null,
            asOf: row.profileFetchedAt || null,
            honesty: 'SNAPSHOT',
            source: 'Finnhub profile/metric fields via portfolio screener snapshot',
            notice: 'Profile retrieval is not a financial reporting period. Missing metrics stay Unavailable.',
          }
        : {
            status: 'unavailable',
            name: null,
            industry: null,
            exchange: null,
            country: null,
            currency: null,
            marketCapMillions: null,
            peTTM: null,
            week52High: null,
            week52Low: null,
            asOf: null,
            honesty: 'UNAVAILABLE',
            source: 'Unavailable',
            notice: 'Company profile/metric not present in this packet.',
          },
      nextEvent: nextEvent
        ? {
            title: nextEvent.title || null,
            date: nextEvent.date || null,
            status: nextEvent.status || null,
            source: nextEvent.source || 'Portfolio calendar',
            note: nextEvent.note || null,
            honesty: String(nextEvent.source || '').toLowerCase().includes('demo') ? 'DEMO' : 'SNAPSHOT',
            window: nextEvent.window || null,
          }
        : null,
      sec: {
        summary: packet.financial?.summary || null,
        sources: packet.financial?.sources || [],
        honesty: (packet.financial?.sources || []).some((s) => String(s?.url || '').includes('sec.gov'))
          ? 'SEC'
          : (packet.financial?.sources || []).length
            ? 'DEMO'
            : 'UNAVAILABLE',
      },
      evidence,
      freshness: {
        checkedAt: now,
        quoteAgeMs: row?.quoteTime ? Math.max(0, now - Number(row.quoteTime)) : null,
        eodAgeMs: eodOk && Number.isFinite(eodAsOf) ? Math.max(0, now - eodAsOf) : null,
        notice:
          'Timestamps are provider or bundle retrieval times. REST quotes are not a tick tape. Missing fields stay blank.',
      },
    };
    return { ...packet, brief, hubVersion: 1 };
  }

  async function tryLiveAsk48Api(pathname, options) {
    try {
      // Mac clients call /api/v3/ask48; Vercel rewrites that onto /api/ask48.
      const livePath = pathname.replace('/api/v3/ask48', '/api/ask48');
      const res = await nativeFetch(livePath, options);
      if (!res || !res.ok) return null;
      const data = await res.json();
      if (!data || (data.error && !data.answer)) return null;
      return jsonFetchResponse(data, res.status || 200);
    } catch {
      return null;
    }
  }

  async function tryLiveIntelligenceApi(pathname, options) {
    try {
      const res = await nativeFetch(pathname, options);
      if (!res || !res.ok) return null;
      const data = await res.json();
      const requested = new URL(pathname, location.origin).searchParams.get('symbol') || 'AAPL';
      if (!data || data.error || !data.hour || data.symbol !== requested.toUpperCase()) return null;
      return jsonFetchResponse(normaliseIntelligencePacket(data), 200);
    } catch {
      return null;
    }
  }

  async function tryLiveMoversApi(pathname, options) {
    try {
      const livePath = pathname.replace('/api/v3/movers', '/api/movers');
      const res = await nativeFetch(livePath, options);
      if (!res || !res.ok) return null;
      const data = await res.json();
      if (!data?.windows?.['1m'] || !data?.windows?.['1y']) return null;
      if (window.MarketDeskHost) {
        window.MarketDeskHost.moversHistorySource = data.live ? 'live' : 'snapshot';
        window.MarketDeskHost.moversHistoryAsOf = data.asOf || null;
      }
      return jsonFetchResponse(data, 200);
    } catch {
      return null;
    }
  }

  function rebaseForecastToMassive(packet, candlesBody) {
    if (!packet || !candlesBody?.candles?.t?.length || !candlesBody?.candles?.c?.length) return packet;
    if (candlesBody.live !== true || candlesBody.demoMode === true) return packet;
    const times = candlesBody.candles.t;
    const closes = candlesBody.candles.c;
    const n = Math.min(times.length, closes.length);
    const lastClose = Number(closes[n - 1]);
    const lastSec = Number(times[n - 1]);
    if (!(lastClose > 0) || !Number.isFinite(lastSec)) return packet;
    const anchorDate = new Date(lastSec * 1000).toISOString().slice(0, 10);
    const firstSec = Number(times[0]);
    const firstDate = Number.isFinite(firstSec) ? new Date(firstSec * 1000).toISOString().slice(0, 10) : packet.first;
    const baseRow = Array.isArray(packet.rows) ? packet.rows.find((r) => Number(r.day) === 0) : null;
    const oldAnchor = Number(baseRow?.price);
    const scale = Number.isFinite(oldAnchor) && oldAnchor > 0 ? lastClose / oldAnchor : 1;
    const rows = Array.isArray(packet.rows)
      ? packet.rows.map((row) => {
          const price = Number(row.price);
          const low = Number(row.low);
          const high = Number(row.high);
          if (!Number.isFinite(price)) return row;
          return {
            ...row,
            price: price * scale,
            low: Number.isFinite(low) ? low * scale : price * scale,
            high: Number.isFinite(high) ? high * scale : price * scale,
          };
        })
      : packet.rows;
    return {
      ...packet,
      rows,
      anchorDate,
      first: firstDate || packet.first,
      observations: n,
      priceWindow: 'massive',
      demoMode: true,
      label: 'DEMO · anchored to LIVE · CACHED Massive last close',
      notice:
        `DEMO chronological model · purple path anchored to LIVE · CACHED Massive last close ${anchorDate}. ` +
        'Not an LLM forecast and not a promise.',
      inputs: packet.inputs || 'Daily closing prices only (Massive EOD on the public host).',
    };
  }

  async function tryLiveForecast61(pathname, options) {
    try {
      await snapshotReady;
      const u = new URL(pathname, location.origin);
      const sym = (u.searchParams.get('symbol') || 'AAPL').toUpperCase();
      const packet = snapshot?.forecasts?.[sym];
      if (!packet) return null;
      const to = Math.floor(Date.now() / 1000);
      const from = to - 400 * 86400;
      const candlePath =
        '/api/candles?symbol=' +
        encodeURIComponent(sym) +
        '&resolution=D&from=' +
        from +
        '&to=' +
        to;
      const liveCandles = await tryLiveCandlesApi(candlePath, { credentials: 'same-origin' });
      if (!liveCandles) return null;
      const candlesBody = await liveCandles.json();
      if (!(candlesBody?.live === true && candlesBody?.provider === 'massive')) return null;
      const rebased = rebaseForecastToMassive({ ...packet, symbol: sym }, candlesBody);
      return jsonFetchResponse(rebased, 200);
    } catch {
      return null;
    }
  }

  window.fetch = async function cloudFetch(url, options) {
    const text = String(url);
    if (!text.includes('/api/')) return nativeFetch(url, options);
    let pathname = text;
    let pathOnly = text;
    try {
      const u = new URL(text, location.origin);
      pathname = u.pathname + u.search;
      pathOnly = u.pathname;
    } catch {
      /* ignore */
    }
    if (!pathname.startsWith('/api/')) return nativeFetch(url, options);

    // Prefer serverless /api/quote(s) and /api/news. Probe on loopback too (quiet
    // fall-through) so local verify hosts with /api/quotes can upgrade SNAPSHOT → LIVE
    // for the ribbon and 1d movers — same pattern as candles / news / movers.
    const hostName = location.hostname;
    const loopback = hostName === 'localhost' || hostName === '127.0.0.1' || hostName === '::1';
    if (pathOnly === '/api/quotes' || pathOnly === '/api/quote') {
      const live = await tryLiveQuoteApi(pathname, options);
      if (live) return live;
    }
    if (pathOnly === '/api/news' || pathOnly === '/api/saved-news') {
      // Probe on loopback too (same quiet fall-through as crypto) so local verify
      // hosts that proxy /api/news can show LIVE headlines in Forecast Lab.
      const newsPath =
        pathOnly === '/api/saved-news'
          ? pathname.replace('/api/saved-news', '/api/news')
          : pathname;
      const live = await tryLiveNewsApi(newsPath, options);
      if (live) return live;
      if (loopback) {
        /* expected 404 on plain static demos — fall through to snapshot */
      }
    }
    if (
      pathOnly === '/api/v3/crypto-quote' ||
      pathOnly === '/api/v3/crypto-chart' ||
      pathOnly === '/api/v3/crypto-board' ||
      pathOnly === '/api/crypto-quote' ||
      pathOnly === '/api/crypto-chart' ||
      pathOnly === '/api/crypto-board'
    ) {
      // Crypto serverless uses public Coinbase REST (no key). Probe on loopback too so
      // local verify hosts with /api/crypto-* can show LIVE; failed probes fall through quietly.
      const live = await tryLiveCryptoApi(pathname, options);
      if (live) return live;
    }
    if (pathOnly === '/api/v3/ask48' || pathOnly === '/api/ask48') {
      // Prefer the Vercel serverless handler when outputDirectory is site (root api/*
      // still deploys). Probe on loopback too so local verify hosts with /api/ask48 work;
      // failed probes fall through quietly to the in-browser snapshot route.
      const live = await tryLiveAsk48Api(pathname, options);
      if (live) return live;
    }
    if (pathOnly === '/api/intelligence') {
      const live = await tryLiveIntelligenceApi(pathname, options);
      if (live) return live;
    }
    if (pathOnly === '/api/candles' || pathOnly === '/api/saved-daily') {
      const live = await tryLiveCandlesApi(pathname, options);
      if (live) return live;
    }
    if (pathOnly === '/api/movers' || pathOnly === '/api/v3/movers') {
      const live = await tryLiveMoversApi(pathname, options);
      if (live) return live;
    }
    if (pathOnly === '/api/v3/forecast61') {
      const live = await tryLiveForecast61(pathname, options);
      if (live) return live;
    }

    await snapshotReady;
    if (pathOnly === '/api/search') await ensureListingsIndex();
    const payload = route(pathname, options);
    if (pathOnly === '/api/quotes' || pathOnly === '/api/quote') {
      markQuoteSource({ ...payload, demoMode: true, live: false });
    }
    if (pathOnly === '/api/news' || pathOnly === '/api/saved-news') {
      markNewsSource({ ...payload, demoMode: true, live: false });
    }
    const ok = !payload.error;
    return jsonFetchResponse(payload, ok ? 200 : 503);
  };

  class DemoSocket extends EventTarget {
    static OPEN = 1;
    constructor() {
      super();
      this.readyState = 0;
      setTimeout(() => {
        this.readyState = 1;
        this.dispatchEvent(new Event('open'));
      }, 50);
    }
    send() {}
    close() {
      this.readyState = 3;
      this.dispatchEvent(new Event('close'));
    }
  }
  window.WebSocket = DemoSocket;

  function seedDemoWorkflow(data) {
    const flag = 'md-demo-workflow-seed-v2';
    try {
      const ws = data?.workspace;
      if (!ws?.v3?.ledger?.length) return;
      let existing = null;
      try {
        existing = JSON.parse(localStorage.getItem('md-reborn-v3') || 'null');
      } catch {
        existing = null;
      }
      const hasLedger = Array.isArray(existing?.ledger) && existing.ledger.length > 0;
      // Re-seed when the flag is missing OR a prior visit left an empty ledger
      // (race / cleared site data) so Practice Portfolio never stays blank.
      if (localStorage.getItem(flag) === '1' && hasLedger) return;
      localStorage.setItem('md-reborn-v3', JSON.stringify(ws.v3));
      if (ws.portfolio && Array.isArray(ws.portfolio.trades)) {
        localStorage.setItem('md-reborn-portfolio', JSON.stringify(ws.portfolio));
      }
      if (Array.isArray(ws.notes) && ws.notes.length) {
        localStorage.setItem('md-reborn-notes', JSON.stringify(ws.notes));
      }
      if (Array.isArray(ws.reports) && ws.reports.length) {
        localStorage.setItem('md-reborn-reports', JSON.stringify(ws.reports));
      }
      localStorage.setItem(flag, '1');
      try {
        localStorage.removeItem('md-demo-workflow-seed-v1');
      } catch {}
    } catch (error) {
      console.warn('Demo workflow seed skipped:', error);
    }
  }

  window.MarketDeskHost = {
    mode: 'cloud-demo',
    demoMode: true,
    publicHost: Boolean(mode.publicHost),
    quoteSource: 'snapshot',
    chartHistorySource: 'snapshot',
    quoteProbeDone: false,
    newsSource: 'snapshot',
    liveMarks: {},
    snapshot: null,
    snapshotGenerated: '',
    bundleLabel: '',
    label: 'Public portfolio · SNAPSHOT · DEMO DATA',
    snapshotReady: false,
    whenSnapshotReady: () => snapshotReady,
    ensureListingsIndex,
    isCloud: () => true,
    getWorkspaceSeed: () => clone(snapshot?.workspace || null),
  };

  function applyChrome() {
    document.documentElement.dataset.demoMode = 'true';
    if (mode.publicHost) document.documentElement.dataset.publicPortfolio = 'true';
    const stamp = snapshotStamp();
    const alert = document.getElementById('global-alert');
    if (alert) {
      alert.textContent = stamp
        ? 'Public portfolio · labelled SNAPSHOT refreshed ' +
          stamp +
          ' on this host (no ?demo=1 needed) · run server.py on your Mac for full Finnhub research (see README-START-HERE.txt).'
        : 'Public portfolio · labelled SNAPSHOT / DEMO DATA on this host (no ?demo=1 needed) · run server.py on your Mac for full Finnhub research (see README-START-HERE.txt).';
      alert.classList.remove('hidden');
    }
    const bind = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    // Default honest SNAPSHOT; live proxy upgrades via markQuoteSource when /api/quotes succeeds.
    // Do not clobber an already-upgraded LIVE state if applyChrome re-runs after quotes land.
    if (window.MarketDeskHost?.quoteSource === 'live') {
      window.MarketDeskDemo?.assertDemoChrome?.();
      return;
    }
    // Public Vercel host: avoid a false DEMO flash before the quotes probe finishes.
    const checking = Boolean(mode.publicHost) && !window.MarketDeskHost?.quoteProbeDone;
    bind(
      'connection-sub',
      checking
        ? 'Checking Finnhub REST quotes via host proxy · short cache · not a WebSocket tick tape'
        : stamp
          ? 'Public portfolio · snapshot refreshed ' + stamp + ' · not a live Finnhub feed'
          : 'Public portfolio · bundled snapshot · not a live Finnhub feed'
    );
    bind('connection-label', checking ? 'Checking live quotes' : 'Snapshot portfolio data');
    bind('top-status', checking ? 'CHECKING QUOTES…' : stamp ? 'SNAPSHOT · ' + stamp : 'SNAPSHOT · DEMO DATA');
    bind('side-identity-tagline', checking ? 'PUBLIC PORTFOLIO · CHECKING QUOTES' : 'PUBLIC PORTFOLIO · SNAPSHOT');
    bind('desk-session-label', checking ? 'CHECKING QUOTES…' : stamp ? 'SNAPSHOT · ' + stamp : 'SNAPSHOT · DEMO DATA');
    document.documentElement.dataset.quoteSource = 'snapshot';
    const deskLocal = document.querySelector('.desk-local');
    if (deskLocal) {
      deskLocal.textContent = checking
        ? 'Public portfolio · checking LIVE · CACHED quotes'
        : 'Public portfolio · labelled snapshot';
    }
    bind('desk-edition-label', 'DEMO / 01');
    bind('preferences-state', 'DEMO · BROWSER ONLY');
    const overline = document.querySelector('.top-location-overline');
    if (overline) overline.innerHTML = 'PUBLIC PORTFOLIO <i>◆</i> RESEARCH DESK';
    const ribbonRight = document.querySelector('.desk-ribbon-right');
    if (ribbonRight) {
      ribbonRight.dataset.demoRibbon = '1';
      const session = document.getElementById('desk-session-label');
      ribbonRight.innerHTML =
        (checking
          ? '<span class="ribbon-diamond">◆</span> CHECKING LIVE QUOTES · NOT A TICK TAPE <span class="ribbon-divider"></span>'
          : '<span class="ribbon-diamond">◆</span> LABELLED SNAPSHOT · NOT LIVE MARKET DATA <span class="ribbon-divider"></span>') +
        (session
          ? session.outerHTML
          : '<span id="desk-session-label">' +
            (checking ? 'CHECKING QUOTES…' : stamp ? 'SNAPSHOT · ' + stamp : 'SNAPSHOT · DEMO DATA') +
            '</span>');
    }
    const ticker = document.querySelector('.ticker-placeholder');
    if (ticker) {
      ticker.textContent = checking
        ? 'Checking LIVE · CACHED Finnhub quotes · tape stays DEMO without server.py'
        : 'Sample watchlist quotes from the bundled snapshot';
    }
    const mast = document.querySelector('.masthead-caption');
    if (mast) {
      mast.innerHTML = checking
        ? 'PUBLIC PORTFOLIO &nbsp; · &nbsp; CHECKING LIVE · CACHED QUOTES'
        : 'PUBLIC PORTFOLIO &nbsp; · &nbsp; LABELLED SNAPSHOT, INDEPENDENT RESEARCH';
    }
    const foot = document.querySelector('.side-footer');
    if (foot) foot.textContent = 'PUBLIC PORTFOLIO · 01 / 26';
    const ribbonLeft = document.querySelector('.desk-ribbon-left');
    if (ribbonLeft) {
      ribbonLeft.querySelectorAll('span').forEach((span) => {
        if (span.classList.contains('ribbon-edition')) span.textContent = 'DEMO / 01';
        else if (!span.classList.contains('ribbon-divider') && /LOCAL|FINNHUB|PORTFOLIO|WORKSTATION/i.test(span.textContent)) {
          span.innerHTML = /FINNHUB/i.test(span.textContent)
            ? 'BUNDLED <b>SNAPSHOT</b>'
            : 'PUBLIC <b>PORTFOLIO</b>';
        }
      });
    }
    for (const id of ['connection-dot', 'top-dot']) {
      const dot = document.getElementById(id);
      if (dot) dot.className = 'status-dot amber';
    }
    document.querySelectorAll('#api-key, #massive-api-key, #save-key, #massive-save-key').forEach((el) => {
      if (el) {
        el.disabled = true;
        if (el.type === 'password' || el.type === 'text') el.placeholder = 'Not used on public demo';
      }
    });
    const warn = document.querySelector('.massive-card .warning-note, .settings-grid .warning-note');
    if (warn) {
      warn.textContent =
        'Provider keys stay on your Mac. This URL is a read-only admissions demo with a bundled snapshot.';
    }
    const prefs = document.querySelector('.pro-preferences > p');
    if (prefs && !prefs.dataset.demoCopy) {
      prefs.dataset.demoCopy = '1';
      prefs.textContent =
        'Choose how your desk looks on this demo. The full Signal and Pro experience with live Finnhub runs when you start server.py on your Mac.';
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', applyChrome);
  else applyChrome();
})();