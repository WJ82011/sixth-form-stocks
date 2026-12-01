/**
 * Public Vercel intelligence helper — normalised DEMO snapshot packets.
 * Fills missing low/high extrema from recorded points so the client summary never throws.
 */
'use strict';

const {
  loadSnapshot,
  loadSnapshotAsync,
  resetDemoSnapshotState,
  snapshotCandidates,
} = require('./demo-snapshot');

function validSymbol(raw) {
  const sym = String(raw || '')
    .trim()
    .toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9.\-:_]{0,23}$/.test(sym)) return '';
  return sym;
}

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
  const packet = snapshot?.intelligence?.[sym] || snapshot?.intelligence?.AAPL;
  if (!packet) {
    return { statusCode: 404, body: { error: 'No intelligence bundle for this symbol.', demoMode: true } };
  }
  return {
    statusCode: 200,
    body: normalisePacket({
      ...packet,
      symbol: packet.symbol || sym,
      label: 'DEMO / SNAPSHOT',
      notice:
        packet.notice ||
        'Labelled DEMO intelligence from the portfolio snapshot · not a live Finnhub tick feed.',
    }),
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
    res.statusCode = result.statusCode;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60');
    res.end(JSON.stringify(result.body));
  };
}

function resetIntelligenceApiState() {
  resetDemoSnapshotState();
}

module.exports = {
  loadSnapshot,
  snapshotCandidates,
  normaliseWindow,
  normalisePacket,
  handleIntelligenceRequest,
  createVercelHandler,
  resetIntelligenceApiState,
};
