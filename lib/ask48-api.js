/**
 * Public Vercel ask48 helper — answers from the bundled DEMO snapshot.
 * Used by /api/ask48 (rewritten from /api/v3/ask48). No secrets required.
 * Client cloud-host.js still answers when this function is unreachable.
 */
'use strict';

const {
  loadSnapshot,
  loadSnapshotAsync,
  resetDemoSnapshotState,
} = require('./demo-snapshot');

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

function barCloses(snapshot, sym) {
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

function buildCompare52(snapshot, rawSymbols, startDay, endDay) {
  const parsed = parseCompareSymbols(rawSymbols, 2, 4);
  if (parsed.error) {
    return {
      status: 'insufficient',
      symbols: [],
      dates: [],
      rows: [],
      notice: parsed.error,
      demoMode: true,
    };
  }
  const series = Object.fromEntries(parsed.symbols.map((sym) => [sym, barCloses(snapshot, sym)]));
  let shared = null;
  for (const sym of parsed.symbols) {
    const days = new Set(Object.keys(series[sym]));
    shared = shared ? new Set([...shared].filter((day) => days.has(day))) : days;
  }
  let dates = [...(shared || [])].sort();
  if (startDay) dates = dates.filter((day) => day >= String(startDay).slice(0, 10));
  if (endDay) dates = dates.filter((day) => day <= String(endDay).slice(0, 10));
  if (dates.length < 2) {
    return {
      status: 'insufficient',
      symbols: parsed.symbols,
      dates,
      rows: [],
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
    return {
      symbol: sym,
      indexEnd: (points[last] / base) * 100,
      returnPct: (points[last] / base - 1) * 100,
    };
  });
  return {
    status: 'ok',
    symbols: parsed.symbols,
    start: first,
    end: last,
    dates,
    rows,
    notice:
      'DEMO DATA · each company starts at 100 on ' +
      first +
      '. Only shared bundled closes are plotted · not live market data and not a total-return chart.',
    demoMode: true,
  };
}

function ask48Mentioned(snapshot, question) {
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

function ask48Move(snapshot, sym, startDay, endDay) {
  const closes = barCloses(snapshot, sym);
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

function newsItems(snapshot, sym) {
  const raw = sym && snapshot?.newsBySymbol?.[sym] ? snapshot.newsBySymbol[sym] : snapshot?.news || [];
  return (raw || []).map((item, index) => ({
    ...item,
    demo: true,
    label: item?.label || 'DEMO DATA',
    source: item?.source || 'Bundled demo headline · DEMO DATA',
    id: item?.id || `demo-${String(sym || 'general').toLowerCase()}-${index}`,
  }));
}

function answerAsk48(snapshot, question, context, options = {}) {
  const text = String(question || '').trim();
  const ctx = context || {};
  const live = Boolean(options.live);
  const mode = live
    ? {
        demoMode: false,
        live: true,
        mode: 'live',
        label: 'LIVE QUOTES (CACHED)',
        honesty:
          'Answers use bundled chart history plus LIVE cached quotes when available. Estimates stay labelled — never promises.',
      }
    : {
        demoMode: true,
        live: false,
        mode: 'snapshot',
        label: 'DEMO DATA',
        honesty:
          'Answers use labelled DEMO DATA from the portfolio snapshot. Not live market data and not personal advice.',
      };
  if (!text) {
    return { error: 'Enter a question.', ...mode };
  }
  const mentioned = ask48Mentioned(snapshot, text);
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
    const built = buildCompare52(snapshot, compareSymbols || symbol, ctx.start || '', ctx.end || '');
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
      const horizons = (forecast.horizons || forecast.rows || []).filter(
        (row) => row.status === 'learned' || row.kind === 'evaluated'
      );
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
    const items = newsItems(snapshot, symbol).slice(0, 6);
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
    const review = ask48Move(snapshot, symbol, ctx.start, ctx.end);
    if (review.status !== 'ready') {
      packet.answer = review.reason;
      packet.evidence = { gaps: [review.reason], sampleSize: 0 };
      return packet;
    }
    let answer = `${review.symbol} moved ${review.returnPct.toFixed(2)}% from ${review.startPrice} on ${review.start} to ${review.endPrice} on ${review.end}.`;
    if (kind === 'compare') {
      const spy = ask48Move(snapshot, 'SPY', review.start, review.end);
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

async function handleAsk48Request(opts = {}) {
  const cwd = opts.cwd || process.cwd();
  const snapshot =
    (await loadSnapshotAsync({
      cwd,
      env: opts.env || process.env,
      fetchImpl: opts.fetchImpl,
    })) || loadSnapshot(cwd);
  const query = opts.query || {};
  if (String(query.saved || '') === '1') {
    return {
      statusCode: 200,
      body: {
        saved: [],
        notice: 'Saved assistant answers stay in this browser on the public host.',
        demoMode: true,
      },
    };
  }
  if (!snapshot) {
    return {
      statusCode: 503,
      body: {
        error: 'Demo snapshot unavailable on this host.',
        demoMode: true,
        notice: 'Ask48 needs the labelled DEMO bundle. The browser may still answer from /demo/snapshot.json.',
      },
    };
  }
  const context = {
    symbol: query.symbol || '',
    range: query.range || '',
    start: query.start || '',
    end: query.end || '',
    kind: query.kind || '',
    compareSymbols: query.compareSymbols || '',
    scenarioId: query.scenarioId || '',
    scanId: query.scanId || '',
    product: query.product || '',
    stressId: query.stressId || '',
    packId: query.packId || '',
    investigationId: query.investigationId || '',
    journalStatus: query.journalStatus || '',
    expectation: query.expectation || '',
    capturedAt: query.capturedAt || '',
    originalPrice: query.originalPrice || '',
  };
  const env = opts.env || process.env;
  const finnhubKey = Boolean(
    env.FINNHUB_API_KEY || env.FINNHUB_TOKEN || env.FINNHUB_KEY
  );
  // Parity with Intelligence assistant: LIVE QUOTES (CACHED) when Finnhub is configured on this host.
  const body = answerAsk48(snapshot, query.question || '', context, { live: finnhubKey });
  if (body && !body.error) {
    body.label = body.label || (finnhubKey ? 'LIVE QUOTES (CACHED)' : 'DEMO / SNAPSHOT');
    body.mode = body.mode || (finnhubKey ? 'live' : 'snapshot');
    body.honesty =
      body.honesty ||
      (finnhubKey
        ? 'Answers use bundled chart history plus LIVE cached quotes when available. Estimates stay labelled — never promises.'
        : 'Answers use labelled DEMO DATA from the portfolio snapshot. Not live market data and not personal advice.');
  }
  const statusCode = body.error ? 400 : 200;
  return { statusCode, body };
}

function createVercelHandler(options = {}) {
  return async function handler(req, res) {
    const method = req.method || 'GET';
    if (method !== 'GET' && method !== 'HEAD' && method !== 'POST') {
      res.statusCode = 405;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Allow', 'GET, HEAD, POST');
      res.end(JSON.stringify({ error: 'Method not allowed', demoMode: true }));
      return;
    }
    const url = new URL(req.url || '/', 'http://localhost');
    const query = Object.fromEntries(url.searchParams.entries());
    if (method === 'POST' && req.body && typeof req.body === 'object') {
      for (const [key, value] of Object.entries(req.body)) {
        if (query[key] == null && value != null) query[key] = String(value);
      }
    }
    const result = await handleAsk48Request({
      query,
      cwd: options.cwd,
      env: options.env,
      fetchImpl: options.fetchImpl,
    });
    res.statusCode = result.statusCode;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=10, s-maxage=30');
    res.end(JSON.stringify(result.body));
  };
}

function resetAsk48ApiState() {
  resetDemoSnapshotState();
}

module.exports = {
  ASK48_ALIASES,
  ASK48_ESTIMATE,
  loadSnapshot,
  answerAsk48,
  ask48Mentioned,
  handleAsk48Request,
  createVercelHandler,
  resetAsk48ApiState,
};
