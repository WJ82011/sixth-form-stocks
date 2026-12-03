/**
 * Public Vercel movers helper — LIVE · CACHED 1m/1y board via Massive grouped daily
 * aggregates (one market-wide request per reference day). Falls back to labelled
 * SNAPSHOT · DEMO DATA from bundled dailyBars with an as-of date.
 * Free Finnhub + Massive only. Never echoes secrets.
 */
'use strict';

const { readKey, validSymbol, loadSnapshot } = require('./quotes-api');
const { loadSnapshotAsync } = require('./demo-snapshot');
const { massiveFreeDateWindow } = require('./candles-api');

const MASSIVE_BASE = 'https://api.massive.com/';
/** Align with candles Massive TTL — EOD changes once per session. */
const CACHE_TTL_MS = 21_600_000;
const SOURCE =
  'https://massive.com/docs/rest/stocks/aggregates/daily-market-summary';

/** @type {Map<string, { at: number, body: object }>} */
const moversCache = new Map();

function nthWeekday(year, monthIndex, weekday, n) {
  const first = new Date(Date.UTC(year, monthIndex, 1));
  const offset = (weekday - first.getUTCDay() + 7) % 7;
  return new Date(Date.UTC(year, monthIndex, 1 + offset + 7 * (n - 1)));
}

function observed(date) {
  // Match market37.py: Saturday → Friday, Sunday → Monday (JS getUTCDay: Sun=0 … Sat=6).
  const day = date.getUTCDay();
  if (day === 6) return new Date(date.getTime() - 86400_000);
  if (day === 0) return new Date(date.getTime() + 86400_000);
  return date;
}

function isoDay(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDay(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function addDays(date, n) {
  return new Date(date.getTime() + n * 86400_000);
}

/** NYSE holiday set for a year (UTC calendar dates standing in for NY dates). */
function holidays(year) {
  // Anonymous Gregorian Easter (same as market37.py).
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const h = (19 * a + b - d - Math.floor((b - f + 1) / 3) + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  const easter = new Date(Date.UTC(year, month - 1, day));
  const out = new Set();
  const add = (dt) => out.add(isoDay(dt));
  const newYear = new Date(Date.UTC(year, 0, 1));
  add(newYear.getUTCDay() === 0 ? addDays(newYear, 1) : newYear);
  add(nthWeekday(year, 0, 1, 3)); // MLK
  add(nthWeekday(year, 1, 1, 3)); // Presidents
  add(addDays(easter, -2)); // Good Friday
  add(nthWeekday(year, 8, 1, 1)); // Labor
  add(nthWeekday(year, 10, 4, 4)); // Thanksgiving
  add(observed(new Date(Date.UTC(year, 6, 4))));
  add(observed(new Date(Date.UTC(year, 11, 25))));
  const may = new Date(Date.UTC(year, 4, 31));
  add(addDays(may, -may.getUTCDay())); // Memorial
  if (year >= 2022) add(observed(new Date(Date.UTC(year, 5, 19))));
  if (year === 2025) add(new Date(Date.UTC(2025, 0, 9)));
  return out;
}

/** Completed US equity sessions ending before `endExclusive` (ISO day). Newest first. */
function sessionsBefore(endExclusiveIso, count) {
  const end = parseDay(endExclusiveIso);
  const out = [];
  let cursor = addDays(end, -1);
  const yearCache = new Map();
  while (out.length < count) {
    const y = cursor.getUTCFullYear();
    if (!yearCache.has(y)) yearCache.set(y, holidays(y));
    const day = cursor.getUTCDay();
    const stamp = isoDay(cursor);
    if (day >= 1 && day <= 5 && !yearCache.get(y).has(stamp)) out.push(stamp);
    cursor = addDays(cursor, -1);
    if (cursor.getUTCFullYear() < 2020) break;
  }
  return out;
}

function snapshotAsOfDay(snap) {
  if (snap?.heatmap?.end && /^\d{4}-\d{2}-\d{2}$/.test(String(snap.heatmap.end))) {
    return String(snap.heatmap.end);
  }
  if (snap?.generated && /^\d{4}-\d{2}-\d{2}/.test(String(snap.generated))) {
    return String(snap.generated).slice(0, 10);
  }
  let max = 0;
  for (const bars of Object.values(snap?.dailyBars || {})) {
    const t = bars?.t?.[bars.t.length - 1];
    if (!Number.isFinite(Number(t))) continue;
    const ms = Number(t) > 1e12 ? Number(t) : Number(t) * 1000;
    if (ms > max) max = ms;
  }
  return max ? new Date(max).toISOString().slice(0, 10) : null;
}

function universeFromSnapshot(snap) {
  const bars = snap?.dailyBars || {};
  const fromBars = Object.keys(bars).map((s) => String(s).toUpperCase());
  if (fromBars.length >= 20) return fromBars;
  const heat = snap?.heatmap?.rows || [];
  if (heat.length >= 20) return heat.map((r) => String(r.symbol).toUpperCase());
  return ['AAPL', 'MSFT', 'NVDA', 'GOOGL', 'AMZN', 'META', 'TSLA', 'AMD', 'TTWO'];
}

function nameFor(snap, sym) {
  const heat = snap?.heatmap?.rows?.find((r) => String(r.symbol).toUpperCase() === sym);
  if (heat?.name) return heat.name;
  const q = snap?.quotes?.[sym];
  if (q?.name) return q.name;
  return sym;
}

function stampMs(value) {
  if (!Number.isFinite(Number(value))) return null;
  const n = Number(value);
  return n > 1e12 ? n : n * 1000;
}

function pctChange(start, end) {
  if (!(start > 0) || !(end > 0) || start > 1e9 || end > 1e9) return null;
  return (end / start - 1) * 100;
}

function changeFromBars(bars, windowMs, now, anchorAsOfMs) {
  if (!bars || !Array.isArray(bars.t) || !Array.isArray(bars.c)) {
    return { usable: false, reason: 'Needs at least two recorded closes in range' };
  }
  const points = [];
  const n = Math.min(bars.t.length, bars.c.length);
  for (let i = 0; i < n; i += 1) {
    const t = stampMs(bars.t[i]);
    const c = Number(bars.c[i]);
    if (!Number.isFinite(t) || !(c > 0 && c <= 1e9)) continue;
    points.push({ t, c });
  }
  points.sort((a, b) => a.t - b.t);
  if (points.length < 2 || !(windowMs > 0)) {
    return { usable: false, reason: 'Needs at least two recorded closes in range' };
  }
  const newest = points[points.length - 1].t;
  const clock = Number.isFinite(anchorAsOfMs) ? anchorAsOfMs : now;
  const staleBundle = clock - newest > 2 * 86400_000;
  const end = staleBundle ? newest : Math.min(clock, newest);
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

function rankMovers(rows, limit = 5) {
  const usable = (Array.isArray(rows) ? rows : []).filter(
    (r) => r && r.usable && Number.isFinite(r.change)
  );
  return {
    gainers: [...usable].filter((r) => r.change > 0).sort((a, b) => b.change - a.change).slice(0, limit),
    losers: [...usable].filter((r) => r.change < 0).sort((a, b) => a.change - b.change).slice(0, limit),
    available: usable.length,
    up: usable.filter((r) => r.change > 0).length,
    down: usable.filter((r) => r.change < 0).length,
    flat: usable.filter((r) => r.change === 0).length,
  };
}

function normalizeGrouped(payload, day, wanted) {
  if (!payload || typeof payload !== 'object') return null;
  const status = String(payload.status || '').toUpperCase();
  if (status !== 'OK' && status !== 'DELAYED') return null;
  if (payload.adjusted !== true) return null;
  const rows = payload.results;
  if (!Array.isArray(rows) || rows.length > 50_000) return null;
  const found = {};
  const seen = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const sym = String(row.T || '').toUpperCase();
    if (!wanted.has(sym) || seen.has(sym)) continue;
    seen.add(sym);
    const t = row.t;
    const o = Number(row.o);
    const h = Number(row.h);
    const l = Number(row.l);
    const c = Number(row.c);
    const v = Number(row.v);
    if (typeof t !== 'number' || !Number.isFinite(t) || t !== Math.floor(t)) continue;
    if (![o, h, l, c, v].every((x) => Number.isFinite(x))) continue;
    if (!(l > 0 && l <= o && o <= h && h <= 1e9 && l <= c && c <= h && v >= 0 && v <= 1e13)) continue;
    // Accept provider session stamp; reject future-dated bars.
    if (t > Date.now() + 60_000) continue;
    found[sym] = { t, o, h, l, c, v, day };
  }
  return found;
}

async function fetchGroupedDay(day, token, wanted, fetchImpl) {
  const endpoint = `v2/aggs/grouped/locale/us/market/stocks/${day}`;
  const url =
    `${MASSIVE_BASE}${endpoint}?` +
    new URLSearchParams({ adjusted: 'true', include_otc: 'false' }).toString();
  const res = await fetchImpl(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      'User-Agent': 'MarketDesk-Reborn/public-movers (+https://github.com/wj82011/sixth-form-stocks)',
    },
  });
  if (res.status === 401) {
    const err = new Error('Massive authentication failed.');
    err.status = 401;
    err.kind = 'massive_authentication';
    throw err;
  }
  if (res.status === 403) {
    const err = new Error('Massive plan does not permit this grouped daily request.');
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
  const rows = normalizeGrouped(payload, day, wanted);
  if (!rows || !Object.keys(rows).length) {
    const err = new Error(`No usable directory closes for ${day}.`);
    err.status = 502;
    err.kind = 'massive_no_data';
    throw err;
  }
  return rows;
}

function buildWindowPack(label, mode, sourceLabel, notice, rows, limit) {
  const ranked = rankMovers(rows, limit);
  return {
    key: label === '1 month' ? '1m' : label === '1 year' ? '1y' : label,
    label,
    mode,
    sourceLabel,
    notice,
    ...ranked,
    rows,
  };
}

function snapshotWindows(snap, now, limit) {
  const symbols = universeFromSnapshot(snap);
  const asOf = snapshotAsOfDay(snap);
  const asOfMs = asOf ? Date.parse(`${asOf}T21:00:00.000Z`) : now;
  const asOfLabel = asOf ? ` as of ${asOf}` : '';
  const windows = {};
  for (const [key, ms, label] of [
    ['1m', 30 * 86400_000, '1 month'],
    ['1y', 365 * 86400_000, '1 year'],
  ]) {
    const rows = symbols.map((symbol) => {
      const move = changeFromBars(snap?.dailyBars?.[symbol], ms, now, asOfMs);
      return { symbol, name: nameFor(snap, symbol), ...move };
    });
    windows[key] = buildWindowPack(
      label,
      'snapshot',
      `SNAPSHOT · DEMO DATA · daily closes${asOfLabel}`,
      key === '1m'
        ? `Month move uses bundled daily closes${asOfLabel || ''}. Live Massive grouped summary was unavailable — not pretending this is LIVE.`
        : `Year move uses bundled daily closes${asOfLabel || ''}. Live Massive grouped summary was unavailable — not pretending this is LIVE.`,
      rows,
      limit
    );
  }
  return {
    live: false,
    mode: 'snapshot',
    label: `SNAPSHOT · DEMO DATA${asOfLabel}`,
    asOf,
    asOfMs: asOfMs || now,
    universe: symbols.length,
    provider: 'demo',
    windows,
    notice:
      `Labelled SNAPSHOT movers from the portfolio bundle${asOfLabel}. ` +
      'Set MASSIVE_API_KEY on Vercel for LIVE · CACHED Massive grouped daily closes.',
    demoMode: true,
    source: 'Portfolio demo bundle · dailyBars',
  };
}

function liveWindowsFromMaps(latestMap, monthMap, yearMap, latestDay, monthDay, yearDay, snap, limit) {
  const symbols = universeFromSnapshot(snap).filter((sym) => latestMap[sym]);
  const mkRows = (startMap, startDay) =>
    symbols.map((symbol) => {
      const end = latestMap[symbol];
      const start = startMap[symbol];
      if (!end || !start) {
        return {
          symbol,
          name: nameFor(snap, symbol),
          usable: false,
          reason: `Missing Massive close on ${!end ? latestDay : startDay}`,
        };
      }
      const change = pctChange(start.c, end.c);
      if (change === null) {
        return { symbol, name: nameFor(snap, symbol), usable: false, reason: 'Invalid close pair' };
      }
      return {
        symbol,
        name: nameFor(snap, symbol),
        usable: true,
        change,
        startPrice: start.c,
        endPrice: end.c,
        startTime: start.t,
        endTime: end.t,
        points: 2,
        startDay,
        endDay: latestDay,
      };
    });

  const monthRows = mkRows(monthMap, monthDay);
  const yearRows = mkRows(yearMap, yearDay);
  return {
    live: true,
    mode: 'live',
    label: 'LIVE · CACHED',
    asOf: latestDay,
    asOfMs: Date.parse(`${latestDay}T21:00:00.000Z`) || Date.now(),
    universe: symbols.length,
    provider: 'massive',
    demoMode: false,
    source: SOURCE,
    windows: {
      '1m': buildWindowPack(
        '1 month',
        'live',
        `LIVE · CACHED · Massive EOD ${monthDay} → ${latestDay}`,
        `Month move uses Massive Stocks Basic grouped daily closes (${monthDay} → ${latestDay}). ` +
          'One market-wide request per reference day, cached ~6h — not WebSocket ticks.',
        monthRows,
        limit
      ),
      '1y': buildWindowPack(
        '1 year',
        'live',
        `LIVE · CACHED · Massive EOD ${yearDay} → ${latestDay}`,
        `Year move uses Massive Stocks Basic grouped daily closes (${yearDay} → ${latestDay}). ` +
          'One market-wide request per reference day, cached ~6h — not WebSocket ticks.',
        yearRows,
        limit
      ),
    },
    notice:
      `LIVE · CACHED Massive grouped EOD movers · latest completed session ${latestDay}. ` +
      'Finnhub free stock/candle stays unused (paid-only). Not a tick tape.',
    referenceDays: { latest: latestDay, month: monthDay, year: yearDay },
  };
}

async function resolveSnapshot(opts) {
  const cwd = opts.cwd || process.cwd();
  const env = opts.env || process.env;
  const fetchImpl = opts.fetchImpl;
  let snap = loadSnapshot(cwd);
  const remote = await loadSnapshotAsync({ cwd, env, fetchImpl });
  if (remote?.dailyBars && Object.keys(remote.dailyBars).length >= Object.keys(snap?.dailyBars || {}).length) {
    snap = remote;
  }
  return snap;
}

/**
 * @param {{ query?: Record<string,string>, env?: NodeJS.ProcessEnv, fetchImpl?: typeof fetch, now?: number, cwd?: string, cache?: Map }} opts
 */
async function handleMoversRequest(opts = {}) {
  const env = opts.env || process.env;
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  const now = opts.now || Date.now();
  const cwd = opts.cwd || process.cwd();
  const cache = opts.cache || moversCache;
  const limit = Math.max(1, Math.min(12, Number(opts.query?.limit) || 5));
  const snap = await resolveSnapshot({ cwd, env, fetchImpl });
  const finnhubConfigured = Boolean(readKey(env, ['FINNHUB_API_KEY', 'FINNHUB_TOKEN', 'FINNHUB_KEY']));
  const massiveKey = readKey(env, ['MASSIVE_API_KEY', 'POLYGON_API_KEY', 'MASSIVE_KEY']);
  const massiveConfigured = Boolean(massiveKey);

  const meta = { finnhubConfigured, massiveConfigured, received_at: now, cache_ttl_ms: CACHE_TTL_MS };

  if (!massiveKey || typeof fetchImpl !== 'function') {
    return {
      statusCode: 200,
      body: { ...snapshotWindows(snap, now, limit), ...meta },
    };
  }

  const { newest } = massiveFreeDateWindow(now);
  // newest is the latest Basic-entitled NY date (yesterday floor). Collect targets from day after that.
  const sessions = sessionsBefore(isoDay(addDays(parseDay(newest), 1)), 260);
  if (sessions.length < 30) {
    return {
      statusCode: 200,
      body: {
        ...snapshotWindows(snap, now, limit),
        ...meta,
        provider_error: { kind: 'calendar', error: 'Could not build enough completed sessions.' },
      },
    };
  }

  const latestDay = sessions[0];
  const monthDay = sessions[Math.min(21, sessions.length - 1)];
  const yearDay = sessions[Math.min(252, sessions.length - 1)];
  const cacheKey = `movers|v2|${latestDay}|${monthDay}|${yearDay}|${limit}`;
  const hit = cache.get(cacheKey);
  if (hit && now - hit.at < CACHE_TTL_MS) {
    return {
      statusCode: 200,
      body: { ...hit.body, cached: true, received_at: now, ...meta },
    };
  }

  // Prefer any prior live board on 429 rather than flipping the desk to SNAPSHOT mid-day.
  let staleLive = null;
  for (const entry of cache.values()) {
    if (entry?.body?.live === true) {
      if (!staleLive || entry.at > staleLive.at) staleLive = entry;
    }
  }

  const wanted = new Set(universeFromSnapshot(snap));
  try {
    const latestMap = await fetchGroupedDay(latestDay, massiveKey, wanted, fetchImpl);
    const monthMap = await fetchGroupedDay(monthDay, massiveKey, wanted, fetchImpl);
    const yearMap = await fetchGroupedDay(yearDay, massiveKey, wanted, fetchImpl);
    const body = {
      ...liveWindowsFromMaps(latestMap, monthMap, yearMap, latestDay, monthDay, yearDay, snap, limit),
      ...meta,
      cached: false,
    };
    cache.set(cacheKey, { at: now, body });
    return { statusCode: 200, body };
  } catch (err) {
    if (staleLive && (err.kind === 'massive_rate_limit' || err.status === 429)) {
      return {
        statusCode: 200,
        body: {
          ...staleLive.body,
          cached: true,
          received_at: now,
          refresh_error: err.kind || 'massive_rate_limit',
          notice:
            (staleLive.body.notice ? String(staleLive.body.notice) + ' ' : '') +
            'Serving previously fetched LIVE · CACHED Massive movers after a provider rate limit.',
          ...meta,
        },
      };
    }
    const fallback = snapshotWindows(snap, now, limit);
    return {
      statusCode: 200,
      body: {
        ...fallback,
        ...meta,
        provider_error: {
          kind: err.kind || 'network',
          code: err.status || 502,
          error: err.message || 'Massive movers unavailable',
        },
      },
    };
  }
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
    const env = options.env || process.env;
    const result = await handleMoversRequest({
      query,
      env,
      cwd: options.cwd,
      fetchImpl: options.fetchImpl,
      cache: options.cache,
      now: options.now,
    });
    const body = result.body;
    const rendered = JSON.stringify(body);
    for (const name of [
      'FINNHUB_API_KEY',
      'FINNHUB_TOKEN',
      'FINNHUB_KEY',
      'MASSIVE_API_KEY',
      'POLYGON_API_KEY',
      'MASSIVE_KEY',
    ]) {
      const secret = env[name];
      if (secret && secret.length >= 8 && rendered.includes(secret)) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(
          JSON.stringify({ error: 'Refusing to return a response that contained a secret.', demoMode: true })
        );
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

function resetMoversApiState() {
  moversCache.clear();
}

module.exports = {
  CACHE_TTL_MS,
  SOURCE,
  sessionsBefore,
  holidays,
  snapshotAsOfDay,
  normalizeGrouped,
  changeFromBars,
  rankMovers,
  handleMoversRequest,
  createVercelHandler,
  resetMoversApiState,
  validSymbol,
};
