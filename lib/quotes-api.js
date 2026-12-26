/**
 * Shared public quotes helper for Vercel serverless /api/quote(s).
 * Reads FINNHUB_API_KEY (and optionally MASSIVE_API_KEY presence) from env only.
 * Never echoes secret values. Falls back to site/demo/snapshot.json when keys
 * are missing or the provider errors.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { quoteFreshness } = require('./market-session');
const {
  loadSnapshot: loadSharedSnapshot,
  loadSnapshotAsync,
  snapshotCandidates: sharedSnapshotCandidates,
  resetDemoSnapshotState,
} = require('./demo-snapshot');

const FINNHUB_QUOTE = 'https://finnhub.io/api/v1/quote';
const CACHE_TTL_MS = 60_000;
/** One request may cover the full admissions DEFAULT_WATCH (16). Free Finnhub ≈60/min; 60s cache keeps budget safe. */
const MAX_SYMBOLS = 16;
/** Hard cap on live Finnhub HTTP calls per serverless invocation (cache hits do not count). */
const LIVE_FETCH_CAP = 16;
const DEFAULT_WATCH = [
  'AAPL',
  'NVDA',
  'MSFT',
  'GOOGL',
  'AMZN',
  'META',
  'TSLA',
  'AMD',
  'PLTR',
  'JPM',
  'KO',
  'DIS',
  'NFLX',
  'BA',
  'TSM',
  'TTWO',
];
const DEFAULT_WATCH_RANK = new Map(DEFAULT_WATCH.map((sym, i) => [sym, i]));

/** Compact embedded DEMO DATA quotes for core watchlist when snapshot.json is absent from the serverless bundle. */
let embeddedFallback = null;
try {
  embeddedFallback = require('./demo-quotes-fallback.json');
} catch {
  embeddedFallback = null;
}

/** @type {Map<string, { at: number, item: object }>} */
const quoteCache = new Map();

/** @type {{ symbols: Set<string>, loadedAt: number } | null} */
let allowlistState = null;

/** @type {{ snap: object|null, loadedAt: number, pathTried: string[] } | null} */
let snapshotCache = null;

function envFlag(env, name) {
  const value = env && typeof env[name] === 'string' ? env[name].trim() : '';
  return Boolean(value);
}

function readKey(env, names) {
  for (const name of names) {
    const raw = env?.[name];
    if (typeof raw === 'string' && raw.trim()) return raw.trim();
  }
  return '';
}

const { validSymbol } = require('./market-symbol');

function snapshotCandidates(cwd) {
  return sharedSnapshotCandidates(cwd);
}

function snapshotPath(cwd) {
  return snapshotCandidates(cwd)[0];
}

function mergeEmbeddedFallback(snap) {
  if (!embeddedFallback?.quotes || typeof embeddedFallback.quotes !== 'object') return snap;
  if (!snap) {
    return {
      version: embeddedFallback.version || 1,
      label: embeddedFallback.label || 'Embedded DEMO DATA quote fallback',
      generated: embeddedFallback.generated || '',
      watchlist: embeddedFallback.watchlist || DEFAULT_WATCH.slice(),
      quotes: { ...embeddedFallback.quotes },
    };
  }
  const quotes = { ...(embeddedFallback.quotes || {}), ...(snap.quotes || {}) };
  const watchlist = [...new Set([...(snap.watchlist || []), ...(embeddedFallback.watchlist || []), ...DEFAULT_WATCH])];
  return { ...snap, quotes, watchlist };
}

function quoteCount(snap) {
  return snap?.quotes && typeof snap.quotes === 'object' ? Object.keys(snap.quotes).length : 0;
}

function loadSnapshot(cwd) {
  const now = Date.now();
  if (snapshotCache && now - snapshotCache.loadedAt < 300_000) return snapshotCache.snap;
  const tried = snapshotCandidates(cwd);
  let snap = loadSharedSnapshot(cwd);
  snap = mergeEmbeddedFallback(snap);
  snapshotCache = { snap, loadedAt: now, pathTried: tried };
  return snap;
}

/**
 * Prefer on-disk / includeFiles snapshot; when the lambda only has the embedded
 * 16-name fallback, pull the same public /demo/snapshot.json the browser loads
 * so the allowlist matches the curated directory (not invent ticks — labelled SNAPSHOT).
 */
async function resolveSnapshot(opts = {}) {
  const cwd = opts.cwd || process.cwd();
  const env = opts.env || process.env;
  const fetchImpl = opts.fetchImpl;
  let snap = opts.seedSnap != null ? mergeEmbeddedFallback(opts.seedSnap) : loadSnapshot(cwd);
  if (opts.seedSnap != null) {
    snapshotCache = { snap, loadedAt: Date.now(), pathTried: ['seedSnap'] };
    allowlistState = null;
  }
  if (quoteCount(snap) >= 50) return snap;
  // Disk miss / thin embedded pack — pull the browser's public snapshot (forceRemote skips
  // accidental local hits in unit tests and stuck thin includeFiles layouts).
  const remote = await loadSnapshotAsync({ cwd, env, fetchImpl, forceRemote: true });
  if (remote && quoteCount(remote) > quoteCount(snap)) {
    snap = mergeEmbeddedFallback(remote);
    snapshotCache = {
      snap,
      loadedAt: Date.now(),
      pathTried: [...(snapshotCache?.pathTried || []), 'remote:/demo/snapshot.json'],
    };
    allowlistState = null;
  }
  return snap;
}

function buildAllowlist(cwd, snap) {
  const now = Date.now();
  if (allowlistState && now - allowlistState.loadedAt < 300_000) return allowlistState.symbols;
  const symbols = new Set(DEFAULT_WATCH);
  const source = snap || loadSnapshot(cwd);
  for (const sym of source?.watchlist || []) {
    const v = validSymbol(sym);
    if (v) symbols.add(v);
  }
  for (const sym of Object.keys(source?.quotes || {})) {
    const v = validSymbol(sym);
    if (v) symbols.add(v);
  }
  for (const row of source?.heatmap?.rows || []) {
    const v = validSymbol(row?.symbol);
    if (v) symbols.add(v);
  }
  allowlistState = { symbols, loadedAt: now };
  return symbols;
}

function validProviderQuote(result) {
  if (!result || typeof result !== 'object') return false;
  const c = result.c;
  const stamp = result.t;
  const pc = result.pc;
  return (
    typeof c === 'number' &&
    Number.isFinite(c) &&
    c > 0 &&
    c <= 1e9 &&
    typeof stamp === 'number' &&
    Number.isFinite(stamp) &&
    stamp === Math.floor(stamp) &&
    stamp > 946684800 &&
    typeof pc === 'number' &&
    Number.isFinite(pc) &&
    pc > 0
  );
}

function normalizeQuote(raw) {
  const c = Number(raw.c);
  const pc = Number(raw.pc);
  const t = Math.floor(Number(raw.t));
  const o = Number(raw.o);
  const h = Number(raw.h);
  const l = Number(raw.l);
  const dp =
    typeof raw.dp === 'number' && Number.isFinite(raw.dp)
      ? raw.dp
      : pc > 0
        ? ((c - pc) / pc) * 100
        : null;
  return {
    c,
    pc,
    t,
    o: Number.isFinite(o) && o > 0 ? o : c,
    h: Number.isFinite(h) && h > 0 ? h : c,
    l: Number.isFinite(l) && l > 0 ? l : c,
    dp,
  };
}

function recordedQuoteSec(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  const sec = n > 1e12 ? Math.floor(n / 1000) : Math.floor(n);
  if (!Number.isInteger(sec) || sec < 946684800) return null;
  return sec;
}

function snapshotQuoteTime(sym, snap) {
  const hit = snap?.quotes?.[sym];
  const fromHit = recordedQuoteSec(hit?.t);
  if (fromHit) return fromHit;
  const screener = snap?.screener?.rows?.find((row) => row.symbol === sym);
  const fromScreener = recordedQuoteSec(screener?.quoteTime);
  if (fromScreener) return fromScreener;
  const heat = snap?.heatmap?.rows?.find((row) => row.symbol === sym);
  const fromHeat = recordedQuoteSec(heat?.quoteTime);
  if (fromHeat) return fromHeat;
  const generated = String(snap?.screener?.asOf || snap?.generated || '').slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(generated)) {
    return recordedQuoteSec(Date.parse(generated + 'T00:00:00Z'));
  }
  return null;
}

function snapshotQuoteItem(sym, snap) {
  const hit = snap?.quotes?.[sym];
  let c;
  let pc;
  if (hit && Number.isFinite(hit.c) && Number.isFinite(hit.pc) && hit.pc > 0) {
    c = hit.c;
    pc = hit.pc;
  } else {
    const row = snap?.heatmap?.rows?.find((r) => r.symbol === sym);
    if (row && Number.isFinite(row.price) && row.price > 0 && Number.isFinite(row.change)) {
      c = row.price;
      pc = c / (1 + row.change / 100);
    }
  }
  if (!(Number.isFinite(c) && Number.isFinite(pc) && pc > 0 && c > 0)) {
    return {
      symbol: sym,
      quote: null,
      status: 'unavailable',
      source: 'Portfolio demo bundle',
      demoMode: true,
      error: 'Symbol not in bundled snapshot.',
    };
  }
  // Keep the recorded snapshot print time. Opening the page is not a new quote.
  const quote = {
    c,
    pc,
    t: snapshotQuoteTime(sym, snap),
    o: c,
    h: c,
    l: c,
    dp: ((c - pc) / pc) * 100,
  };
  return {
    symbol: sym,
    quote,
    source: 'Portfolio demo bundle',
    status: 'ok',
    cached: true,
    demoMode: true,
    live: false,
    mode: 'snapshot',
    syntheticOhlc: true,
  };
}

function prioritizeSymbols(symbols) {
  return [...symbols].sort((a, b) => {
    const ra = DEFAULT_WATCH_RANK.has(a) ? DEFAULT_WATCH_RANK.get(a) : 1000;
    const rb = DEFAULT_WATCH_RANK.has(b) ? DEFAULT_WATCH_RANK.get(b) : 1000;
    if (ra !== rb) return ra - rb;
    return a.localeCompare(b);
  });
}

function parseSymbols(mode, query, snap) {
  let raw = [];
  if (mode === 'quote') {
    raw = [query.symbol || query.symbols || 'AAPL'];
  } else {
    const joined = query.symbols || (snap?.watchlist || DEFAULT_WATCH).slice(0, MAX_SYMBOLS).join(',');
    raw = String(joined).split(',');
  }
  const out = [];
  const seen = new Set();
  for (const piece of raw) {
    const sym = validSymbol(piece);
    if (!sym || seen.has(sym)) continue;
    seen.add(sym);
    out.push(sym);
  }
  // Admissions watch first, then other allowlisted symbols — still hard-capped.
  return prioritizeSymbols(out).slice(0, MAX_SYMBOLS);
}

async function fetchFinnhubQuote(sym, token, fetchImpl) {
  const url = `${FINNHUB_QUOTE}?symbol=${encodeURIComponent(sym)}&token=${encodeURIComponent(token)}`;
  const res = await fetchImpl(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'MarketDesk-Reborn/public-quotes (+https://github.com/wj82011/sixth-form-stocks)',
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
 * Core handler used by Vercel routes and unit tests.
 * @param {{ mode?: 'quote'|'quotes', query?: Record<string,string>, env?: NodeJS.ProcessEnv, fetchImpl?: typeof fetch, now?: number, cwd?: string, cache?: Map }} opts
 */
async function handleQuotesRequest(opts = {}) {
  const mode = opts.mode === 'quote' ? 'quote' : 'quotes';
  const env = opts.env || process.env;
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  const now = opts.now || Date.now();
  const cwd = opts.cwd || process.cwd();
  const cache = opts.cache || quoteCache;
  const snap = await resolveSnapshot(opts);
  const allow = buildAllowlist(cwd, snap);
  const symbols = parseSymbols(mode, opts.query || {}, snap);

  if (!symbols.length) {
    return {
      statusCode: 400,
      body: {
        items: [],
        error: `Request 1–${MAX_SYMBOLS} symbols at a time.`,
        demoMode: true,
        received_at: now,
      },
    };
  }

  const rejected = symbols.filter((sym) => !allow.has(sym));
  const allowed = symbols.filter((sym) => allow.has(sym));
  const rejectItems = rejected.map((symbol) => ({
    symbol,
    status: 'error',
    quote: null,
    error: 'Symbol not on the public allowlist.',
    kind: 'not_allowlisted',
  }));
  // A17: do not 400 the whole batch when one symbol is off the allowlist —
  // serve allowlisted quotes as 200 and attach per-item rejects. Only 400 when
  // nothing allowlisted remains and the bundle has no labelled SNAPSHOT quotes
  // either (keeps admissions console clean on Vercel).
  if (!allowed.length && rejected.length) {
    const snapItems = rejected
      .map((sym) => snapshotQuoteItem(sym, snap))
      .filter((item) => item.status === 'ok' && item.quote);
    if (snapItems.length) {
      return {
        statusCode: 200,
        body: {
          items: [
            ...snapItems.map((item) => ({ ...item, mode: 'snapshot', live: false })),
            ...rejectItems.filter((it) => !snapItems.some((s) => s.symbol === it.symbol)),
          ],
          provider: 'snapshot',
          demoMode: true,
          live: false,
          fallback: 'snapshot',
          allowlist_size: allow.size,
          max_symbols: MAX_SYMBOLS,
          received_at: now,
          skipped_not_allowlisted: rejected.filter((sym) => !snapItems.some((s) => s.symbol === sym)),
          notice:
            'Requested symbols are outside the live Finnhub allowlist for this host. Serving labelled SNAPSHOT · DEMO DATA from the bundled portfolio where available — not invented ticks and not a WebSocket feed.',
        },
      };
    }
    return {
      statusCode: 400,
      body: {
        items: rejectItems,
        error: 'None of the requested symbols are on the public allowlist.',
        demoMode: true,
        received_at: now,
      },
    };
  }

  const finnhubKey = readKey(env, ['FINNHUB_API_KEY', 'FINNHUB_TOKEN', 'FINNHUB_KEY']);
  const massivePresent = envFlag(env, 'MASSIVE_API_KEY') || envFlag(env, 'POLYGON_API_KEY') || envFlag(env, 'MASSIVE_KEY');
  const meta = {
    provider: finnhubKey ? 'finnhub' : 'snapshot',
    finnhubConfigured: Boolean(finnhubKey),
    massiveConfigured: massivePresent,
    cache_ttl_ms: CACHE_TTL_MS,
    max_symbols: MAX_SYMBOLS,
    allowlist_size: allow.size,
    received_at: now,
    skipped_not_allowlisted: rejected,
  };
  // Continue with allowlisted symbols only.
  const workSymbols = allowed;

  if (!finnhubKey) {
    const items = [
      ...workSymbols.map((sym) => snapshotQuoteItem(sym, snap)),
      ...rejectItems,
    ];
    return {
      statusCode: 200,
      body: {
        items,
        ...meta,
        demoMode: true,
        fallback: 'snapshot',
        notice:
          'FINNHUB_API_KEY is not set on this host. Serving labelled DEMO DATA from the bundled snapshot. Add the key in Vercel project env (not Cursor secrets).' +
          (rejected.length ? ' Some requested symbols are outside the public allowlist.' : ''),
      },
    };
  }

  if (typeof fetchImpl !== 'function') {
    const items = [
      ...workSymbols.map((sym) => snapshotQuoteItem(sym, snap)),
      ...rejectItems,
    ];
    return {
      statusCode: 200,
      body: {
        items,
        ...meta,
        provider: 'snapshot',
        demoMode: true,
        fallback: 'snapshot',
        notice:
          'Fetch unavailable in this runtime; using snapshot fallback.' +
          (rejected.length ? ' Some requested symbols are outside the public allowlist.' : ''),
      },
    };
  }

  const items = [];
  let hardFailure = null;
  let liveFetched = 0;

  for (const sym of workSymbols) {
    const cached = cache.get(sym);
    if (cached && now - cached.at < CACHE_TTL_MS) {
      items.push({ ...cached.item, cached: true });
      continue;
    }
    if (hardFailure) {
      items.push({
        symbol: sym,
        status: 'skipped',
        quote: null,
        error: 'Not requested because the preceding Finnhub request failed.',
        kind: 'skipped_due_to_provider_failure',
        demoMode: true,
      });
      continue;
    }
    if (liveFetched >= LIVE_FETCH_CAP) {
      items.push({
        symbol: sym,
        status: 'skipped',
        quote: null,
        error: 'Deferred to protect the free Finnhub request budget.',
        kind: 'budget_deferred',
        demoMode: true,
      });
      continue;
    }
    try {
      liveFetched += 1;
      const raw = await fetchFinnhubQuote(sym, finnhubKey, fetchImpl);
      if (!validProviderQuote(raw)) {
        items.push({
          symbol: sym,
          quote: null,
          status: 'unavailable',
          source: 'Finnhub REST quote',
          error: 'No valid positive price and provider timestamp received.',
        });
        continue;
      }
      const quote = normalizeQuote(raw);
      const freshness = quoteFreshness(sym, quote.t, now);
      const item = {
        symbol: sym,
        quote,
        source: 'Finnhub REST quote',
        status: 'ok',
        cached: false,
        live: true,
        stale: freshness.stale,
        mode: freshness.mode,
        session: freshness.session,
        sessionLabel: freshness.sessionLabel,
        freshnessNote: freshness.note,
      };
      cache.set(sym, { at: now, item });
      items.push(item);
    } catch (err) {
      const status = err?.status || 502;
      const kind = err?.kind || 'network';
      hardFailure = { status, kind, message: err?.message || 'Provider error' };
      items.push({
        symbol: sym,
        status: 'error',
        quote: null,
        error: hardFailure.message,
        code: status,
        kind,
      });
      if (status === 401 || status === 403 || status === 429 || kind === 'network') {
        // Remaining symbols marked skipped on next loops via hardFailure.
      }
    }
  }

  const liveOk = items.filter((it) => it.status === 'ok' && it.quote && !it.demoMode && it.live !== false);
  if (!liveOk.length) {
    // Provider miss / auth / rate limit → labelled snapshot fallback (still HTTP 200 for UI).
    const fallbackItems = [
      ...workSymbols.map((sym) => {
        const snapItem = snapshotQuoteItem(sym, snap);
        snapItem.mode = 'snapshot';
        const live = items.find((it) => it.symbol === sym);
        if (live && live.status !== 'ok') {
          snapItem.provider_error = { status: live.status, kind: live.kind, code: live.code, error: live.error };
        }
        return snapItem;
      }),
      ...rejectItems,
    ];
    return {
      statusCode: 200,
      body: {
        items: fallbackItems,
        ...meta,
        provider: 'snapshot',
        demoMode: true,
        live: false,
        fallback: 'snapshot',
        live_fetched: liveFetched,
        provider_error: hardFailure
          ? { kind: hardFailure.kind, code: hardFailure.status, error: hardFailure.message }
          : { kind: 'unavailable', error: 'No live quotes returned.' },
        notice:
          'Live quotes unavailable; serving labelled DEMO DATA from the bundled snapshot. Keys are never sent to the browser.' +
          (rejected.length ? ' Some requested symbols are outside the public allowlist.' : ''),
      },
    };
  }

  // Partial success: fill gaps from snapshot so the desk stays populated.
  const mixed = [
    ...items.map((it) => {
      if (it.status === 'ok' && it.quote && !it.demoMode) {
        const freshness = quoteFreshness(it.symbol, it.quote.t, now);
        return {
          ...it,
          live: true,
          stale: freshness.stale,
          mode: freshness.mode,
          session: freshness.session,
          sessionLabel: freshness.sessionLabel,
          freshnessNote: freshness.note,
        };
      }
      const snapItem = snapshotQuoteItem(it.symbol, snap);
      return {
        ...snapItem,
        status: 'ok',
        mixed: true,
        live: false,
        mode: 'snapshot',
        provider_error: { status: it.status, kind: it.kind, error: it.error },
      };
    }),
    ...rejectItems,
  ];

  const anyStale = mixed.some((it) => it.stale);
  const anySnapshot = mixed.some((it) => it.mode === 'snapshot' || it.demoMode);
  return {
    statusCode: 200,
    body: {
      items: mixed,
      ...meta,
      demoMode: false,
      live: true,
      live_fetched: liveFetched,
      notice:
        'LIVE · CACHED Finnhub REST quotes via serverless proxy (≈60s TTL). ' +
        (anySnapshot ? 'Some symbols fell back to labelled SNAPSHOT. ' : '') +
        (anyStale ? 'STALE marks mean the stamp is old while the regular US session is open. ' : '') +
        (rejected.length ? 'Some requested symbols are outside the public allowlist. ' : '') +
        'Not a WebSocket tick tape — recorded trades need Finnhub WS via server.py on your Mac. Massive free history is not served on this Vercel path.',
    },
  };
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
    const result = await handleQuotesRequest({
      mode,
      query,
      env,
      cwd: options.cwd,
      fetchImpl: options.fetchImpl,
      cache: options.cache,
      now: options.now,
    });
    const body = result.body;
    // Defence in depth: never leak env secret values into JSON.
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
    res.setHeader('Cache-Control', `public, max-age=30, s-maxage=${Math.floor(CACHE_TTL_MS / 1000)}`);
    res.end(rendered);
  };
}

function resetQuotesApiState() {
  quoteCache.clear();
  allowlistState = null;
  snapshotCache = null;
  resetDemoSnapshotState();
}

module.exports = {
  CACHE_TTL_MS,
  MAX_SYMBOLS,
  LIVE_FETCH_CAP,
  DEFAULT_WATCH,
  handleQuotesRequest,
  createVercelHandler,
  resetQuotesApiState,
  validSymbol,
  validProviderQuote,
  buildAllowlist,
  loadSnapshot,
  resolveSnapshot,
  quoteCount,
  snapshotCandidates,
  prioritizeSymbols,
  readKey,
};
