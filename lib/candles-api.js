/**
 * Shared public equity daily-history helper for Vercel /api/candles and /api/saved-daily.
 * Finnhub stock/candle when FINNHUB_API_KEY is set; otherwise labelled snapshot dailyBars.
 * Never echoes secret values. Keys stay server-side only.
 */
'use strict';

const {
  readKey,
  validSymbol,
  buildAllowlist,
  loadSnapshot,
  DEFAULT_WATCH,
} = require('./quotes-api');
const { loadSnapshotAsync } = require('./demo-snapshot');

/** Reject serverless session stubs; bundled / Finnhub series should exceed this. */
const MIN_USABLE_DAILY_BARS = 5;

const FINNHUB_CANDLE = 'https://finnhub.io/api/v1/stock/candle';
/** Align with server.py provider_get ttl for stock/candle. */
const CACHE_TTL_MS = 900_000;
const MAX_RANGE_SEC = 86400 * 365 * 12;
const MIN_FROM = 946684800;

/** @type {Map<string, { at: number, body: object }>} */
const candleCache = new Map();

function envFlag(env, name) {
  const value = env && typeof env[name] === 'string' ? env[name].trim() : '';
  return Boolean(value);
}

function parseRange(query, nowSec) {
  const sym = validSymbol(query.symbol || 'AAPL');
  const resolution = String(query.resolution || 'D').trim().toUpperCase();
  let from = Math.floor(Number(query.from || 0));
  let to = Math.floor(Number(query.to || 0));
  if (!to || to > nowSec + 86400) to = nowSec;
  if (!from || from < MIN_FROM) from = to - 430 * 86400;
  if (to <= from) return { error: 'Invalid historical range.', sym };
  if (to - from > MAX_RANGE_SEC) return { error: 'Historical range too wide.', sym };
  const allowed = new Set(['D', 'W', 'M']);
  if (!allowed.has(resolution)) return { error: 'Unsupported chart resolution on public host.', sym };
  return { sym, resolution, from, to };
}

function validProviderCandles(candles) {
  if (!candles || typeof candles !== 'object' || candles.s !== 'ok') return false;
  const keys = ['t', 'o', 'h', 'l', 'c', 'v'];
  const arrays = keys.map((k) => candles[k]);
  if (!arrays.every((arr) => Array.isArray(arr) && arr.length > 0)) return false;
  const len = arrays[0].length;
  if (!arrays.every((arr) => arr.length === len)) return false;
  return candles.c.every((x) => Number.isFinite(Number(x)) && Number(x) > 0 && Number(x) <= 1e9);
}

function appendSnapshotBar(out, bars, i) {
  const raw = Number(bars.t[i]);
  const ts = raw > 1e12 ? Math.floor(raw / 1000) : Math.floor(raw);
  if (!Number.isFinite(ts)) return;
  const c = Number(bars.c[i]);
  if (!Number.isFinite(c) || c <= 0) return;
  out.t.push(ts);
  out.c.push(c);
  out.o.push(Number.isFinite(Number(bars.o?.[i])) ? Number(bars.o[i]) : c);
  out.h.push(Number.isFinite(Number(bars.h?.[i])) ? Number(bars.h[i]) : c);
  out.l.push(Number.isFinite(Number(bars.l?.[i])) ? Number(bars.l[i]) : c);
  out.v.push(Number.isFinite(Number(bars.v?.[i])) ? Number(bars.v[i]) : 0);
}

function filterSnapshotCandles(sym, snap, from, to) {
  const bars = snap?.dailyBars?.[sym];
  if (!bars?.t?.length || !bars?.c?.length) return null;
  const out = { s: 'ok', t: [], o: [], h: [], l: [], c: [], v: [] };
  const n = Math.min(bars.t.length, bars.c.length);
  for (let i = 0; i < n; i++) {
    const raw = Number(bars.t[i]);
    const ts = raw > 1e12 ? Math.floor(raw / 1000) : Math.floor(raw);
    if (!Number.isFinite(ts) || ts < from || ts > to) continue;
    appendSnapshotBar(out, bars, i);
  }
  if (!out.t.length) {
    // Wall-clock from/to can sit before bundled bar dates on the public host — still serve honest bundled closes.
    for (let i = 0; i < n; i++) appendSnapshotBar(out, bars, i);
  }
  return out.t.length ? out : null;
}

function snapshotDailyBarCount(snap) {
  if (!snap?.dailyBars || typeof snap.dailyBars !== 'object') return 0;
  return Object.keys(snap.dailyBars).length;
}

/**
 * Prefer quotes-api snapshot; if dailyBars are thin/missing (embedded quote fallback only), pull /demo/snapshot.json.
 */
async function resolveSnapshot(opts) {
  const cwd = opts.cwd || process.cwd();
  const env = opts.env || process.env;
  const fetchImpl = opts.fetchImpl;
  let snap = loadSnapshot(cwd);
  if (snapshotDailyBarCount(snap) >= 50) return snap;
  const remote = await loadSnapshotAsync({ cwd, env, fetchImpl });
  if (remote?.dailyBars && snapshotDailyBarCount(remote) >= snapshotDailyBarCount(snap)) return remote;
  return snap;
}

function isThinSessionStub(body) {
  if (!body || body.status !== 'ok' || !body.candles?.t?.length) return false;
  const n = body.candles.t.length;
  if (n > 3) return false;
  return /session close\/prevClose only/i.test(String(body.source || ''));
}

function snapshotCandlesFallback(sym, snap, from, to, now) {
  const candles = filterSnapshotCandles(sym, snap, from, to);
  if (candles) {
    return {
      statusCode: 200,
      body: {
        status: 'ok',
        candles,
        provider: 'demo',
        source: 'Portfolio demo bundle · historical daily closes',
        cached: true,
        adjusted: true,
        demoMode: true,
        live: false,
        mode: 'snapshot',
        label: 'SNAPSHOT · DEMO DATA',
        fallback: 'snapshot',
        notice:
          snap?.label ||
          'FINNHUB_API_KEY is not set on this host. Serving labelled DEMO DATA daily closes from the bundled snapshot.',
        received_at: now,
      },
    };
  }
  const qRow = snap?.quotes?.[sym];
  let c;
  let pc;
  if (qRow && Number.isFinite(qRow.c) && Number.isFinite(qRow.pc) && qRow.pc > 0) {
    c = qRow.c;
    pc = qRow.pc;
  } else {
    const heat = snap?.heatmap?.rows?.find((r) => r.symbol === sym);
    if (heat && Number.isFinite(heat.price) && Number.isFinite(heat.change)) {
      c = heat.price;
      pc = c / (1 + heat.change / 100);
    }
  }
  const nowSec = Math.floor(now / 1000);
  if (!(Number.isFinite(c) && Number.isFinite(pc) && pc > 0 && c > 0)) {
    return {
      statusCode: 200,
      body: {
        status: 'no_data',
        candles: null,
        provider: 'demo',
        demoMode: true,
        live: false,
        mode: 'snapshot',
        label: 'SNAPSHOT · DEMO DATA',
        message: 'Symbol not in bundled daily snapshot.',
        received_at: now,
      },
    };
  }
  return {
    statusCode: 200,
    body: {
      status: 'ok',
      candles: {
        s: 'ok',
        t: [nowSec - 86400, nowSec],
        c: [pc, c],
        o: [pc, c],
        h: [Math.max(pc, c), Math.max(pc, c)],
        l: [Math.min(pc, c), Math.min(pc, c)],
        v: [0, 0],
      },
      provider: 'demo',
      source: 'Portfolio demo · session close/prevClose only',
      cached: true,
      demoMode: true,
      live: false,
      mode: 'snapshot',
      label: 'SNAPSHOT · DEMO DATA',
      fallback: 'snapshot',
      notice: 'Two honest session points only — not a invented multi-month path.',
      received_at: now,
    },
  };
}

async function fetchFinnhubCandles(sym, resolution, from, to, token, fetchImpl) {
  const url =
    `${FINNHUB_CANDLE}?symbol=${encodeURIComponent(sym)}&resolution=${encodeURIComponent(resolution)}` +
    `&from=${from}&to=${to}&token=${encodeURIComponent(token)}`;
  const res = await fetchImpl(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'MarketDesk-Reborn/public-candles (+https://github.com/wj82011/sixth-form-stocks)',
    },
  });
  if (res.status === 401 || res.status === 403) {
    const err = new Error('Finnhub rejected the server key.');
    err.status = res.status;
    err.kind = 'auth';
    throw err;
  }
  if (res.status === 429) {
    const err = new Error('Finnhub rate limit reached.');
    err.status = 429;
    err.kind = 'rate_limit';
    throw err;
  }
  if (!res.ok) {
    const err = new Error(`Finnhub HTTP ${res.status}`);
    err.status = res.status;
    err.kind = 'http';
    throw err;
  }
  return res.json();
}

/**
 * @param {{ mode?: 'candles'|'saved-daily', query?: Record<string,string>, env?: NodeJS.ProcessEnv, fetchImpl?: typeof fetch, now?: number, cwd?: string, cache?: Map }} opts
 */
async function handleCandlesRequest(opts = {}) {
  const mode = opts.mode === 'saved-daily' ? 'saved-daily' : 'candles';
  const env = opts.env || process.env;
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  const now = opts.now || Date.now();
  const nowSec = Math.floor(now / 1000);
  const cwd = opts.cwd || process.cwd();
  const cache = opts.cache || candleCache;
  const snap = await resolveSnapshot({ cwd, env, fetchImpl });
  const allow = buildAllowlist(cwd);
  const parsed = parseRange(opts.query || {}, nowSec);
  if (parsed.error || !parsed.sym) {
    return {
      statusCode: 400,
      body: {
        status: 'error',
        candles: null,
        error: parsed.error || 'Invalid symbol.',
        demoMode: true,
        received_at: now,
      },
    };
  }
  const { sym, resolution, from, to } = parsed;
  if (!allow.has(sym)) {
    return {
      statusCode: 400,
      body: {
        status: 'error',
        candles: null,
        error: 'Symbol not on the public allowlist.',
        kind: 'not_allowlisted',
        demoMode: true,
        received_at: now,
      },
    };
  }

  const finnhubKey = readKey(env, ['FINNHUB_API_KEY', 'FINNHUB_TOKEN', 'FINNHUB_KEY']);
  const massivePresent =
    envFlag(env, 'MASSIVE_API_KEY') || envFlag(env, 'POLYGON_API_KEY') || envFlag(env, 'MASSIVE_KEY');

  if (mode === 'saved-daily') {
    const body = snapshotCandlesFallback(sym, snap, from, to, now).body;
    body.provider = body.provider || 'demo';
    body.source = body.source || 'Portfolio demo bundle · saved daily snapshot';
    body.notice =
      (body.notice ? body.notice + ' ' : '') +
      'Public saved-daily path serves the bundled snapshot only — no Mac SQLite or Massive file cache.';
    return { statusCode: 200, body: { ...body, massiveConfigured: massivePresent, finnhubConfigured: Boolean(finnhubKey) } };
  }

  if (!finnhubKey || typeof fetchImpl !== 'function') {
    const snapResult = snapshotCandlesFallback(sym, snap, from, to, now);
    snapResult.body.finnhubConfigured = Boolean(finnhubKey);
    snapResult.body.massiveConfigured = massivePresent;
    return snapResult;
  }

  const cacheKey = `${sym}|${resolution}|${from}|${to}`;
  const cached = cache.get(cacheKey);
  if (cached && now - cached.at < CACHE_TTL_MS) {
    return {
      statusCode: 200,
      body: { ...cached.body, cached: true, received_at: now },
    };
  }

  try {
    const raw = await fetchFinnhubCandles(sym, resolution, from, to, finnhubKey, fetchImpl);
    if (!validProviderCandles(raw)) {
      let richSnap = snap;
      if (!filterSnapshotCandles(sym, snap, from, to)) {
        richSnap = (await resolveSnapshot({ cwd, env, fetchImpl })) || snap;
      }
      const snapResult = snapshotCandlesFallback(sym, richSnap, from, to, now);
      snapResult.body.finnhubConfigured = true;
      snapResult.body.massiveConfigured = massivePresent;
      snapResult.body.provider_error = {
        kind: 'no_data',
        error: 'Finnhub did not return a complete daily OHLC series for this symbol and range.',
      };
      return snapResult;
    }
    const body = {
      status: 'ok',
      candles: raw,
      provider: 'finnhub',
      source: 'Finnhub historical daily OHLC',
      cached: false,
      adjusted: null,
      demoMode: false,
      live: true,
      mode: 'live',
      label: 'LIVE · CACHED',
      finnhubConfigured: true,
      massiveConfigured: massivePresent,
      cache_ttl_ms: CACHE_TTL_MS,
      received_at: now,
      notice:
        'LIVE · CACHED Finnhub daily closes via serverless proxy (≈15m TTL). ' +
        'Not WebSocket ticks — only provider EOD/aggregated bars. Massive EOD on Vercel is not served here.',
    };
    cache.set(cacheKey, { at: now, body });
    return { statusCode: 200, body };
  } catch (err) {
    let richSnap = snap;
    if (!filterSnapshotCandles(sym, snap, from, to)) {
      richSnap = (await resolveSnapshot({ cwd, env, fetchImpl })) || snap;
    }
    const snapResult = snapshotCandlesFallback(sym, richSnap, from, to, now);
    snapResult.body.finnhubConfigured = true;
    snapResult.body.massiveConfigured = massivePresent;
    snapResult.body.provider_error = {
      kind: err.kind || 'network',
      code: err.status || 502,
      error: err.message || 'Provider error',
    };
    if (err.status === 401 || err.status === 403) {
      snapResult.body.notice =
        'Finnhub historical candles unavailable on this plan or key; using labelled SNAPSHOT daily closes.';
    }
    return snapResult;
  }
}

function createVercelHandler(mode, options = {}) {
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
    const env = options.env || process.env;
    const result = await handleCandlesRequest({
      mode,
      query,
      env,
      cwd: options.cwd,
      fetchImpl: options.fetchImpl,
      cache: options.cache,
      now: options.now,
    });
    const body = result.body;
    const rendered = JSON.stringify(body);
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
    const maxAge = body.live ? Math.floor(CACHE_TTL_MS / 1000) : 120;
    res.setHeader('Cache-Control', `public, max-age=30, s-maxage=${maxAge}`);
    res.end(rendered);
  };
}

function resetCandlesApiState() {
  candleCache.clear();
}

module.exports = {
  CACHE_TTL_MS,
  DEFAULT_WATCH,
  MIN_USABLE_DAILY_BARS,
  handleCandlesRequest,
  createVercelHandler,
  resetCandlesApiState,
  validProviderCandles,
  filterSnapshotCandles,
  isThinSessionStub,
  resolveSnapshot,
  snapshotDailyBarCount,
};