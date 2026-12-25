/**
 * Public Vercel intelligence helper — normalised DEMO snapshot packets.
 * When MASSIVE_API_KEY is present, align the day window / as-of stamp to the
 * LIVE · CACHED Massive last close while keeping model answers labelled DEMO.
 * Fills missing low/high extrema from recorded points so the client summary never throws.
 */
'use strict';

const {
  loadSnapshot,
  loadSnapshotAsync,
  resetDemoSnapshotState,
  snapshotCandidates,
} = require('./demo-snapshot');
const { readKey, handleQuotesRequest } = require('./quotes-api');
const { handleCandlesRequest, resetCandlesApiState } = require('./candles-api');
const { attachBrief } = require('./intelligence-brief');

const { validSymbol } = require('./market-symbol');

function pointPrice(point) {
  if (!point || typeof point !== 'object') return null;
  const price = Number(point.p);
  return Number.isFinite(price) ? { t: point.t, p: price, source: point.source || 'demo_fixture' } : null;
}

/** Ensure hour/day windows expose first/last/low/high so client summary() cannot throw. */
function normaliseWindow(window) {
  if (!window || typeof window !== 'object') return window;
  const next = { ...window };
  const points = Array.isArray(next.points) ? next.points.map(pointPrice).filter(Boolean) : [];
  if (!next.first && points.length) next.first = points[0];
  if (!next.last && points.length) next.last = points[points.length - 1];
  if ((!next.low || !Number.isFinite(Number(next.low.p))) && points.length) {
    next.low = points.reduce((best, row) => (row.p < best.p ? row : best), points[0]);
  }
  if ((!next.high || !Number.isFinite(Number(next.high.p))) && points.length) {
    next.high = points.reduce((best, row) => (row.p > best.p ? row : best), points[0]);
  }
  if (!Array.isArray(next.gaps)) next.gaps = [];
  return next;
}

function normalisePacket(packet) {
  if (!packet || typeof packet !== 'object') return packet;
  return {
    ...packet,
    hour: normaliseWindow(packet.hour),
    day: normaliseWindow(packet.day),
    demoMode: true,
  };
}

function emptyWindow(hours) {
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

function windowFromPoints(points, hours) {
  const window = emptyWindow(hours);
  const rows = Array.isArray(points) ? points.filter((row) => row && Number.isFinite(Number(row.p))) : [];
  if (!rows.length) return window;
  const first = rows[0];
  const last = rows[rows.length - 1];
  const low = rows.reduce((best, row) => (Number(row.p) < Number(best.p) ? row : best), rows[0]);
  const high = rows.reduce((best, row) => (Number(row.p) > Number(best.p) ? row : best), rows[0]);
  return {
    ...window,
    start: first.t,
    end: last.t,
    count: rows.length,
    occupiedMinutes: rows.length,
    first,
    last,
    low,
    high,
    sources: [...new Set(rows.map((row) => row.source).filter(Boolean))],
    stale: true,
    complete: false,
    points: rows,
    changePct: rows.length >= 2 && Number(first.p) > 0 ? ((Number(last.p) / Number(first.p) - 1) * 100) : undefined,
  };
}

function dailyPointsFromSnapshot(snapshot, sym) {
  const bars = snapshot?.dailyBars?.[sym];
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
  return points;
}

/**
 * Packet for the requested symbol only. Never substitutes another ticker
 * (including AAPL) when the snapshot has no intelligence bundle.
 */
function packetForSymbol(snapshot, sym, now) {
  const existing = snapshot?.intelligence?.[sym];
  if (existing && typeof existing === 'object') {
    return { ...existing, symbol: sym };
  }
  const dailyPoints = dailyPointsFromSnapshot(snapshot, sym);
  const asOf = dailyPoints.length ? dailyPoints[dailyPoints.length - 1].t : now || Date.now();
  return {
    symbol: sym,
    asOf,
    hour: emptyWindow(1),
    day: windowFromPoints(dailyPoints, 24),
    model: {
      status: 'insufficient',
      count: dailyPoints.length,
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
  };
}

function packetHasRecordedPrices(packet) {
  const dayCount = Number(packet?.day?.count);
  const hourCount = Number(packet?.hour?.count);
  if ((Number.isFinite(dayCount) && dayCount > 0) || (Number.isFinite(hourCount) && hourCount > 0)) {
    return true;
  }
  if (Array.isArray(packet?.day?.points) && packet.day.points.length) return true;
  if (Array.isArray(packet?.hour?.points) && packet.hour.points.length) return true;
  const last = packet?.day?.last?.p;
  return last != null && last !== '' && Number.isFinite(Number(last));
}

function snapshotWindowAsOf(packet, snapshot) {
  if (!packetHasRecordedPrices(packet)) return null;
  return snapshotAsOfDay(snapshot) || packet?.asOfDay || null;
}

function snapshotAsOfDay(snapshot) {
  if (snapshot?.heatmap?.end && /^\d{4}-\d{2}-\d{2}$/.test(String(snapshot.heatmap.end))) {
    return String(snapshot.heatmap.end);
  }
  if (snapshot?.generated && /^\d{4}-\d{2}-\d{2}/.test(String(snapshot.generated))) {
    return String(snapshot.generated).slice(0, 10);
  }
  return null;
}

function dayIsoFromSec(sec) {
  return new Date(Number(sec) * 1000).toISOString().slice(0, 10);
}

/**
 * Rebuild the day window from Massive EOD closes when available.
 * Keeps DEMO labelling for narrative answers — only the price window moves live.
 */
async function alignPacketToMassive(packet, sym, opts) {
  const env = opts.env || process.env;
  const massiveKey = readKey(env, ['MASSIVE_API_KEY', 'POLYGON_API_KEY', 'MASSIVE_KEY']);
  if (!massiveKey) {
    const asOf = snapshotWindowAsOf(packet, opts.snapshot);
    return {
      ...packet,
      asOfDay: asOf || null,
      priceWindow: 'snapshot',
      notice:
        (packet.notice ? String(packet.notice) + ' ' : '') +
        (asOf
          ? `DEMO / SNAPSHOT intelligence · price window as of ${asOf}.`
          : 'DEMO / SNAPSHOT intelligence · no dated price window in this packet.'),
    };
  }
  const now = opts.now || Date.now();
  const to = Math.floor(now / 1000);
  const from = to - 40 * 86400;
  try {
    const result = await handleCandlesRequest({
      mode: 'candles',
      query: { symbol: sym, resolution: 'D', from: String(from), to: String(to) },
      env,
      cwd: opts.cwd,
      fetchImpl: opts.fetchImpl,
      now,
      cache: opts.candleCache,
    });
    const body = result?.body;
    if (!(body?.live === true && body?.provider === 'massive' && body?.candles?.t?.length >= 2)) {
      const asOf = snapshotWindowAsOf(packet, opts.snapshot);
      return {
        ...packet,
        asOfDay: asOf || null,
        priceWindow: 'snapshot',
        massiveConfigured: true,
        notice:
          (packet.notice ? String(packet.notice) + ' ' : '') +
          (asOf
            ? `DEMO answers · Massive live window unavailable; bundled closes as of ${asOf}.`
            : 'DEMO answers · Massive live window unavailable; no dated close in this packet.'),
      };
    }
    const times = body.candles.t;
    const closes = body.candles.c;
    const n = Math.min(times.length, closes.length);
    const points = [];
    for (let i = Math.max(0, n - 12); i < n; i += 1) {
      const p = Number(closes[i]);
      const tSec = Number(times[i]);
      if (!(p > 0) || !Number.isFinite(tSec)) continue;
      points.push({ t: tSec * 1000, p, source: 'massive_eod' });
    }
    if (points.length < 2) return packet;
    const first = points[0];
    const last = points[points.length - 1];
    const low = points.reduce((best, row) => (row.p < best.p ? row : best), points[0]);
    const high = points.reduce((best, row) => (row.p > best.p ? row : best), points[0]);
    const asOfDay = dayIsoFromSec(times[n - 1]);
    return {
      ...packet,
      asOf: last.t,
      asOfDay,
      priceWindow: 'massive',
      massiveConfigured: true,
      day: {
        ...(packet.day || {}),
        points,
        first,
        last,
        low,
        high,
        gaps: [],
        liveCloses: true,
        provider: 'massive',
        label: `LIVE · CACHED Massive last close ${asOfDay}`,
      },
      // Hour window stays DEMO — Massive Basic is EOD-only on the public host.
      hour: {
        ...(packet.hour || {}),
        notice:
          (packet.hour?.notice ? String(packet.hour.notice) + ' ' : '') +
          'Intraday hour window stays DEMO/SNAPSHOT on free Massive Stocks Basic (EOD-only).',
      },
      label: 'DEMO · price window LIVE · CACHED',
      notice:
        `DEMO intelligence narrative · day window aligned to LIVE · CACHED Massive last close ${asOfDay}. ` +
        'Not an LLM answer and not a WebSocket tick feed.',
    };
  } catch {
    const asOf = snapshotWindowAsOf(packet, opts.snapshot);
    return {
      ...packet,
      asOfDay: asOf || null,
      priceWindow: 'snapshot',
      notice:
        (packet.notice ? String(packet.notice) + ' ' : '') +
        (asOf ? `DEMO / SNAPSHOT · as of ${asOf}.` : 'DEMO / SNAPSHOT intelligence · no dated price window in this packet.'),
    };
  }
}

async function resolveLiveQuote(sym, opts) {
  const env = opts.env || process.env;
  const finnhubKey = readKey(env, ['FINNHUB_API_KEY', 'FINNHUB_TOKEN', 'FINNHUB_KEY']);
  if (!finnhubKey) return null;
  try {
    const result = await handleQuotesRequest({
      mode: 'quote',
      query: { symbol: sym },
      env,
      cwd: opts.cwd,
      fetchImpl: opts.fetchImpl,
      now: opts.now,
      cache: opts.quoteCache,
    });
    const item = result?.body?.items?.[0];
    if (!item || item.status !== 'ok' || !item.quote || item.demoMode) return null;
    if (result.body.live !== true && item.live !== true) return null;
    return {
      ...item.quote,
      live: true,
      label: 'LIVE · CACHED',
      honesty: 'LIVE · CACHED',
      provider: 'finnhub',
      source: 'Finnhub REST quote via serverless proxy (cached) · not a WebSocket tick tape',
    };
  } catch {
    return null;
  }
}

async function handleIntelligenceRequest(opts = {}) {
  const cwd = opts.cwd || process.cwd();
  const snapshot =
    (await loadSnapshotAsync({
      cwd,
      env: opts.env || process.env,
      fetchImpl: opts.fetchImpl,
    })) || loadSnapshot(cwd);
  const sym = validSymbol(opts.query?.symbol) || 'AAPL';
  if (opts.query?.symbol && !validSymbol(opts.query.symbol)) {
    return { statusCode: 400, body: { error: 'Enter a valid stock symbol, such as AAPL.', demoMode: true } };
  }
  if (!snapshot) {
    return {
      statusCode: 503,
      body: {
        error: 'Demo snapshot unavailable on this host.',
        demoMode: true,
        notice: 'Intelligence needs the labelled DEMO bundle. The browser may still answer from /demo/snapshot.json.',
      },
    };
  }
  const packet = packetForSymbol(snapshot, sym, opts.now || Date.now());
  const aligned = await alignPacketToMassive(
    {
      ...packet,
      symbol: sym,
      label: 'DEMO / SNAPSHOT',
      notice:
        packet.notice ||
        (packet.missingIntelligencePacket
          ? `Labelled DEMO intelligence for ${sym}. No bundled hour/day packet; missing fields stay Unavailable. Another symbol is never substituted.`
          : 'Labelled DEMO intelligence from the portfolio snapshot · not a live Finnhub tick feed.'),
    },
    sym,
    { ...opts, cwd, snapshot }
  );
  const liveQuote = await resolveLiveQuote(sym, { ...opts, cwd });
  const withBrief = attachBrief(normalisePacket(aligned), {
    snapshot,
    liveQuote,
    now: opts.now || Date.now(),
    host: 'public',
    symbol: sym,
  });
  return {
    statusCode: 200,
    body: withBrief,
  };
}

function createVercelHandler(options = {}) {
  return async function handler(req, res) {
    if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
      res.statusCode = 405;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Allow', 'GET, HEAD');
      res.end(JSON.stringify({ error: 'Method not allowed', demoMode: true }));
      return;
    }
    const url = new URL(req.url || '/', 'http://localhost');
    const query = Object.fromEntries(url.searchParams.entries());
    const result = await handleIntelligenceRequest({
      query,
      cwd: options.cwd,
      env: options.env,
      fetchImpl: options.fetchImpl,
    });
    const body = result.body;
    const rendered = JSON.stringify(body);
    const env = options.env || process.env;
    for (const name of ['FINNHUB_API_KEY', 'FINNHUB_TOKEN', 'FINNHUB_KEY', 'MASSIVE_API_KEY', 'POLYGON_API_KEY', 'MASSIVE_KEY']) {
      const secret = env[name];
      if (secret && secret.length >= 8 && rendered.includes(secret)) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ error: 'Refusing to return a response that contained a secret.', demoMode: true }));
        return;
      }
    }
    res.statusCode = result.statusCode;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60');
    res.end(rendered);
  };
}

function resetIntelligenceApiState() {
  resetDemoSnapshotState();
  resetCandlesApiState();
}

module.exports = {
  loadSnapshot,
  snapshotCandidates,
  normaliseWindow,
  normalisePacket,
  alignPacketToMassive,
  handleIntelligenceRequest,
  createVercelHandler,
  resetIntelligenceApiState,
  attachBrief,
  resolveLiveQuote,
  packetForSymbol,
};
