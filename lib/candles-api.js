/**
 * Shared public equity daily-history helper for Vercel /api/candles and /api/saved-daily.
 * Prefer Finnhub stock/candle when the plan allows it; free Finnhub never includes that
 * endpoint (HTTP 403), so fall through to Massive Stocks Basic daily aggregates when
 * MASSIVE_API_KEY is set. Otherwise labelled snapshot dailyBars.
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
const MASSIVE_BASE = 'https://api.massive.com/';
/** Align with server.py provider_get ttl for stock/candle. */
const CACHE_TTL_MS = 900_000;
/** Massive EOD changes once per session — keep warm longer to respect free 5/min budget. */
const MASSIVE_CACHE_TTL_MS = 21_600_000;
/** Skip Finnhub candle calls for a while after plan/key 401/403 (free tier never has OHLC). */
const FINNHUB_DENY_TTL_MS = 3_600_000;
const MAX_RANGE_SEC = 86400 * 365 * 12;
const MIN_FROM = 946684800;

/** @type {Map<string, { at: number, body: object, ttl: number }>} */
const candleCache = new Map();

/** @type {number} */
let finnhubCandleDeniedUntil = 0;

function dayFloorSec(sec) {
  return Math.floor(Number(sec) / 86400) * 86400;
}

function cacheKeyFor(sym, resolution, from, to) {
  return `${sym}|${resolution}|${dayFloorSec(from)}|${dayFloorSec(to)}`;
}

function readCache(cache, key, now) {
  const cached = cache.get(key);
  if (!cached) return null;
  if (now - cached.at < (cached.ttl || CACHE_TTL_MS)) {
    return { ...cached.body, cached: true, received_at: now };
  }
  return null;
}

function writeCache(cache, key, body, now, ttl) {
  cache.set(key, { at: now, body, ttl: ttl || CACHE_TTL_MS });
}

/** Prefer an exact cache hit; otherwise any live Massive series for the symbol (stale OK). */
function findStaleMassive(cache, sym, now) {
  let best = null;
  for (const [key, entry] of cache.entries()) {
    if (!key.startsWith(`${sym}|`)) continue;
    const body = entry?.body;
    if (!body || body.provider !== 'massive' || body.live !== true || !body.candles?.t?.length) continue;
    if (!best || (body.candles.t.length > best.body.candles.t.length)) {
      best = entry;
    }
  }
  if (!best) return null;
  return {
    ...best.body,
    cached: true,
    received_at: now,
    notice:
      (best.body.notice ? String(best.body.notice) + ' ' : '') +
      'Serving previously fetched LIVE · CACHED Massive EOD bars after a provider rate limit or refresh miss.',
    refresh_error: 'massive_rate_limit_or_stale',
  };
}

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
  // Default ~2y calendar window aligns with Massive Stocks Basic EOD entitlement.
  if (!from || from < MIN_FROM) from = to - 750 * 86400;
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

function snapshotAsOfDay(snap) {
  if (snap?.heatmap?.end && /^\d{4}-\d{2}-\d{2}$/.test(String(snap.heatmap.end))) {
    return String(snap.heatmap.end);
  }
  if (snap?.generated && /^\d{4}-\d{2}-\d{2}/.test(String(snap.generated))) {
    return String(snap.generated).slice(0, 10);
  }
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

function snapshotCandlesFallback(sym, snap, from, to, now) {
  const candles = filterSnapshotCandles(sym, snap, from, to);
  if (candles) {
    const asOf = snapshotAsOfDay(snap);
    const asOfLabel = asOf ? ` as of ${asOf}` : '';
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
        label: `SNAPSHOT · DEMO DATA${asOfLabel}`,
        asOf: asOf || null,
        fallback: 'snapshot',
        notice:
          (snap?.label ||
            'FINNHUB_API_KEY is not set on this host. Serving labelled DEMO DATA daily closes from the bundled snapshot.') +
          (asOf ? ` Bundle closes through ${asOf}.` : ''),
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
    const err = new Error(
      'Finnhub rejected the server key for stock/candle (free plan never includes US OHLC candles).'
    );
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

/** Conservative Stocks Basic entitlement window (New York calendar dates). */
function massiveFreeDateWindow(nowMs) {
  const instant = new Date(nowMs);
  // Approximate America/New_York without a tz dependency: use UTC−5 as winter floor.
  // Basic excludes the *current* NY date; previous date is available after local midnight ET.
  const nyOffsetMin = 5 * 60;
  const nyMs = instant.getTime() - nyOffsetMin * 60_000;
  const ny = new Date(nyMs);
  const y = ny.getUTCFullYear();
  const m = ny.getUTCMonth();
  const d = ny.getUTCDate();
  const todayUtc = Date.UTC(y, m, d);
  const latest = new Date(todayUtc - 86400_000);
  let earliestY = y - 2;
  let earliestM = m;
  let earliestD = d + 2;
  const earliestProbe = new Date(Date.UTC(earliestY, earliestM, earliestD));
  const fmt = (dt) => {
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  };
  return { oldest: fmt(earliestProbe), newest: fmt(latest), oldestDate: earliestProbe, newestDate: latest };
}

function clipMassiveDayRange(fromSec, toSec, nowMs) {
  const { oldest, newest, oldestDate, newestDate } = massiveFreeDateWindow(nowMs);
  const fromDay = new Date(Math.max(fromSec * 1000, oldestDate.getTime()));
  const toDay = new Date(Math.min(toSec * 1000, newestDate.getTime()));
  const fmt = (dt) => {
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  };
  if (fromDay.getTime() > toDay.getTime()) {
    return { error: `Date range outside Massive Stocks Basic window (${oldest} to ${newest} New York dates).` };
  }
  return { fromDay: fmt(fromDay), toDay: fmt(toDay), oldest, newest };
}

function normalizeMassiveCandles(payload, symbol, startSec, endSec, nowMs) {
  if (!payload || typeof payload !== 'object') return null;
  const status = String(payload.status || '').toUpperCase();
  if (status !== 'OK' && status !== 'DELAYED') return null;
  if (String(payload.ticker || '').toUpperCase() !== String(symbol).toUpperCase()) return null;
  if (payload.adjusted !== true) return null;
  const rows = payload.results;
  if (!Array.isArray(rows) || rows.length > 5000) return null;
  const out = { s: 'ok', t: [], o: [], h: [], l: [], c: [], v: [] };
  let prev = 0;
  const nowMsCap = (nowMs || Date.now()) + 60_000;
  for (const row of rows) {
    if (!row || typeof row !== 'object') return null;
    const stamp = row.t;
    if (typeof stamp !== 'number' || !Number.isFinite(stamp) || stamp !== Math.floor(stamp)) return null;
    const tSec = Math.floor(stamp / 1000);
    if (stamp < 946684800000 || stamp > nowMsCap || stamp <= prev) return null;
    if (tSec < startSec - 86400 || tSec > endSec + 86400) continue;
    const op = Number(row.o);
    const hi = Number(row.h);
    const lo = Number(row.l);
    const close = Number(row.c);
    const vol = Number(row.v);
    if (![op, hi, lo, close, vol].every((v) => Number.isFinite(v))) return null;
    if (!(lo > 0 && lo <= op && op <= hi && hi <= 1e9 && lo <= close && close <= hi && vol >= 0 && vol <= 1e13)) {
      return null;
    }
    prev = stamp;
    out.t.push(tSec);
    out.o.push(op);
    out.h.push(hi);
    out.l.push(lo);
    out.c.push(close);
    out.v.push(vol);
  }
  return out.t.length ? out : null;
}

async function fetchMassiveDailyCandles(sym, fromSec, toSec, token, fetchImpl, nowMs) {
  const clipped = clipMassiveDayRange(fromSec, toSec, nowMs);
  if (clipped.error) {
    const err = new Error(clipped.error);
    err.status = 403;
    err.kind = 'massive_recency';
    throw err;
  }
  const endpoint = `v2/aggs/ticker/${encodeURIComponent(sym)}/range/1/day/${clipped.fromDay}/${clipped.toDay}`;
  const url =
    `${MASSIVE_BASE}${endpoint}?` +
    new URLSearchParams({ adjusted: 'true', sort: 'asc', limit: '5000' }).toString();
  const res = await fetchImpl(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      'User-Agent': 'MarketDesk-Reborn/public-candles (+https://github.com/wj82011/sixth-form-stocks)',
    },
  });
  if (res.status === 401) {
    const err = new Error('Massive authentication failed.');
    err.status = 401;
    err.kind = 'massive_authentication';
    throw err;
  }
  if (res.status === 403) {
    const err = new Error('Massive plan does not permit this historical request.');
    err.status = 403;
    err.kind = 'massive_entitlement';
    throw err;
  }
  if (res.status === 429) {
    const err = new Error('Massive rate limit reached.');
    err.status = 429;
    err.kind = 'massive_rate_limit';
    throw err;
  }
  if (!res.ok) {
    const err = new Error(`Massive HTTP ${res.status}`);
    err.status = res.status;
    err.kind = 'massive_http';
    throw err;
  }
  const payload = await res.json();
  const candles = normalizeMassiveCandles(payload, sym, fromSec, toSec, nowMs);
  if (!candles || !validProviderCandles(candles)) {
    const err = new Error('Massive returned no usable split-adjusted daily bars.');
    err.status = 502;
    err.kind = 'massive_no_data';
    throw err;
  }
  return { candles, window: clipped };
}

function liveFinnhubBody(raw, now, massivePresent) {
  return {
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
      'Not WebSocket ticks — only provider EOD/aggregated bars.',
  };
}

function liveMassiveBody(candles, now, finnhubConfigured, windowMeta, priorError) {
  const body = {
    status: 'ok',
    candles,
    provider: 'massive',
    source: 'Massive · split-adjusted US daily closes (EOD)',
    cached: false,
    adjusted: true,
    demoMode: false,
    live: true,
    mode: 'live',
    label: 'LIVE · CACHED',
    finnhubConfigured,
    massiveConfigured: true,
    cache_ttl_ms: MASSIVE_CACHE_TTL_MS,
    received_at: now,
    notice:
      'LIVE · CACHED Massive Stocks Basic EOD bars via serverless proxy (≈6h host cache). ' +
      `Entitlement through ${windowMeta?.newest || 'previous New York date'}; current NY session excluded on Basic. ` +
      'Not WebSocket ticks — Finnhub still supplies separate REST quotes when configured.',
  };
  if (priorError) body.provider_error = priorError;
  return body;
}

async function snapshotAfterProviders(sym, snap, from, to, now, cwd, env, fetchImpl, meta) {
  let richSnap = snap;
  if (!filterSnapshotCandles(sym, snap, from, to)) {
    richSnap = (await resolveSnapshot({ cwd, env, fetchImpl })) || snap;
  }
  const snapResult = snapshotCandlesFallback(sym, richSnap, from, to, now);
  Object.assign(snapResult.body, meta || {});
  return snapResult;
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
  const massiveKey = readKey(env, ['MASSIVE_API_KEY', 'POLYGON_API_KEY', 'MASSIVE_KEY']);
  const massivePresent = Boolean(massiveKey);
  const finnhubConfigured = Boolean(finnhubKey);

  if (mode === 'saved-daily') {
    const body = snapshotCandlesFallback(sym, snap, from, to, now).body;
    body.provider = body.provider || 'demo';
    body.source = body.source || 'Portfolio demo bundle · saved daily snapshot';
    body.notice =
      (body.notice ? body.notice + ' ' : '') +
      'Public saved-daily path serves the bundled snapshot only — no Mac SQLite or Massive file cache.';
    return {
      statusCode: 200,
      body: { ...body, massiveConfigured: massivePresent, finnhubConfigured },
    };
  }

  if (typeof fetchImpl !== 'function' || (!finnhubKey && !massiveKey)) {
    const snapResult = snapshotCandlesFallback(sym, snap, from, to, now);
    snapResult.body.finnhubConfigured = finnhubConfigured;
    snapResult.body.massiveConfigured = massivePresent;
    if (!finnhubKey && !massiveKey) {
      snapResult.body.notice =
        (snapResult.body.notice ? snapResult.body.notice + ' ' : '') +
        'No FINNHUB_API_KEY or MASSIVE_API_KEY on this host — labelled SNAPSHOT daily closes only.';
    }
    return snapResult;
  }

  const cacheKey = cacheKeyFor(sym, resolution, from, to);
  const cachedBody = readCache(cache, cacheKey, now);
  if (cachedBody) {
    return { statusCode: 200, body: cachedBody };
  }

  /** @type {{ kind: string, code?: number, error: string } | null} */
  let finnhubError = null;
  const finnhubDenied = now < finnhubCandleDeniedUntil;

  if (finnhubKey && !finnhubDenied) {
    try {
      const raw = await fetchFinnhubCandles(sym, resolution, from, to, finnhubKey, fetchImpl);
      if (validProviderCandles(raw)) {
        const body = liveFinnhubBody(raw, now, massivePresent);
        writeCache(cache, cacheKey, body, now, CACHE_TTL_MS);
        return { statusCode: 200, body };
      }
      finnhubError = {
        kind: 'no_data',
        error: 'Finnhub did not return a complete daily OHLC series for this symbol and range.',
      };
    } catch (err) {
      finnhubError = {
        kind: err.kind || 'network',
        code: err.status || 502,
        error: err.message || 'Provider error',
      };
      if (err.status === 401 || err.status === 403) {
        finnhubCandleDeniedUntil = now + FINNHUB_DENY_TTL_MS;
      }
    }
  } else if (finnhubKey && finnhubDenied) {
    finnhubError = {
      kind: 'auth',
      code: 403,
      error:
        'Finnhub stock/candle previously rejected on this host (free plan has no US OHLC); skipping until deny TTL elapses.',
    };
  }

  if (massiveKey) {
    try {
      const { candles, window: windowMeta } = await fetchMassiveDailyCandles(
        sym,
        from,
        to,
        massiveKey,
        fetchImpl,
        now
      );
      const body = liveMassiveBody(candles, now, finnhubConfigured, windowMeta, finnhubError);
      writeCache(cache, cacheKey, body, now, MASSIVE_CACHE_TTL_MS);
      return { statusCode: 200, body };
    } catch (err) {
      const stale = findStaleMassive(cache, sym, now);
      if (stale && (err.kind === 'massive_rate_limit' || err.status === 429)) {
        writeCache(cache, cacheKey, { ...stale, cached: false }, now, MASSIVE_CACHE_TTL_MS);
        return { statusCode: 200, body: stale };
      }
      const snapResult = await snapshotAfterProviders(sym, snap, from, to, now, cwd, env, fetchImpl, {
        finnhubConfigured,
        massiveConfigured: true,
        provider_error: {
          kind: err.kind || 'network',
          code: err.status || 502,
          error: err.message || 'Massive provider error',
          finnhub: finnhubError || undefined,
        },
        notice:
          finnhubError?.kind === 'auth'
            ? 'Finnhub free plan excludes stock/candle; Massive daily bars also unavailable — labelled SNAPSHOT daily closes.'
            : 'Live daily providers unavailable; using labelled SNAPSHOT daily closes.',
      });
      return snapResult;
    }
  }

  const snapResult = await snapshotAfterProviders(sym, snap, from, to, now, cwd, env, fetchImpl, {
    finnhubConfigured,
    massiveConfigured: false,
    provider_error: finnhubError || {
      kind: 'no_provider',
      error: 'No Massive key and Finnhub candles unavailable.',
    },
    notice:
      finnhubError?.kind === 'auth'
        ? 'Finnhub historical candles unavailable on the free plan (stock/candle is paid-only); using labelled SNAPSHOT daily closes. Set MASSIVE_API_KEY on Vercel for LIVE · CACHED EOD bars.'
        : 'Live daily providers unavailable; using labelled SNAPSHOT daily closes.',
  });
  return snapResult;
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
  finnhubCandleDeniedUntil = 0;
}

module.exports = {
  CACHE_TTL_MS,
  MASSIVE_CACHE_TTL_MS,
  FINNHUB_DENY_TTL_MS,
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
  normalizeMassiveCandles,
  massiveFreeDateWindow,
  clipMassiveDayRange,
  cacheKeyFor,
  findStaleMassive,
};