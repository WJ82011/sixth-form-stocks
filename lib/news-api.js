/**
 * Shared public news helper for Vercel serverless /api/news.
 * Reads FINNHUB_API_KEY from env only. Never echoes secret values.
 * Falls back to site/demo/snapshot.json news / newsBySymbol when keys
 * are missing or the provider errors. Headlines are contextual evidence —
 * never silent forecast training inputs.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const FINNHUB_COMPANY_NEWS = 'https://finnhub.io/api/v1/company-news';
const FINNHUB_GENERAL_NEWS = 'https://finnhub.io/api/v1/news';
/** Aggressive free-tier cache — company news rarely needs sub-minute refresh. */
const CACHE_TTL_MS = 600_000;
const MAX_ITEMS = 36;
const LOOKBACK_DAYS = 7;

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

/** @type {Map<string, { at: number, items: object[] }>} */
const newsCache = new Map();

/** @type {{ snap: object|null, loadedAt: number } | null} */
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

function validSymbol(raw) {
  const sym = String(raw || '')
    .trim()
    .toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9.\-:_]{0,23}$/.test(sym)) return '';
  return sym;
}

function snapshotCandidates(cwd) {
  const root = cwd || process.cwd();
  const here = typeof __dirname === 'string' ? __dirname : root;
  return [
    path.join(root, 'site', 'demo', 'snapshot.json'),
    path.join(here, '..', 'site', 'demo', 'snapshot.json'),
    path.join(here, 'site', 'demo', 'snapshot.json'),
    path.join(root, 'demo', 'snapshot.json'),
  ];
}

function loadSnapshot(cwd) {
  const now = Date.now();
  if (snapshotCache && now - snapshotCache.loadedAt < 300_000) return snapshotCache.snap;
  let snap = null;
  for (const candidate of snapshotCandidates(cwd)) {
    try {
      snap = JSON.parse(fs.readFileSync(candidate, 'utf8'));
      break;
    } catch {
      /* try next */
    }
  }
  snapshotCache = { snap, loadedAt: now };
  return snap;
}

function isoDay(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function validHttpUrl(raw) {
  const text = String(raw || '').trim();
  if (!/^https:\/\//i.test(text)) return '';
  try {
    const u = new URL(text);
    if (u.protocol !== 'https:') return '';
    return u.toString();
  } catch {
    return '';
  }
}

function normalizeItem(raw, { live = false, demo = false, label = '' } = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const headline = String(raw.headline || raw.title || '').trim();
  const url = validHttpUrl(raw.url || raw.link);
  if (!headline || !url) return null;
  const datetime = Number(raw.datetime ?? raw.time ?? raw.publishedAt);
  const stamp = Number.isFinite(datetime) && datetime > 1e9 ? Math.floor(datetime > 1e12 ? datetime / 1000 : datetime) : 0;
  return {
    headline: headline.slice(0, 280),
    summary: String(raw.summary || raw.description || '').slice(0, 400),
    source: String(raw.source || raw.publisher || (live ? 'Finnhub' : 'Bundled demo headline · DEMO DATA')).slice(0, 120),
    url,
    datetime: stamp || undefined,
    id: raw.id != null ? String(raw.id) : undefined,
    image: validHttpUrl(raw.image) || undefined,
    demo: Boolean(demo),
    live: Boolean(live) && !demo,
    label: label || (demo ? 'DEMO DATA' : live ? 'LIVE' : 'DEMO DATA'),
    mode: demo ? 'snapshot' : live ? 'live' : 'snapshot',
  };
}

function snapshotNewsItems(sym, snap) {
  const raw =
    sym && Array.isArray(snap?.newsBySymbol?.[sym]) && snap.newsBySymbol[sym].length
      ? snap.newsBySymbol[sym]
      : Array.isArray(snap?.news)
        ? snap.news
        : [];
  return raw
    .map((item, index) =>
      normalizeItem(
        {
          ...item,
          id: item?.id || `demo-${String(sym || 'general').toLowerCase()}-${index}`,
          source: item?.source || 'Bundled demo headline · DEMO DATA',
        },
        { live: false, demo: true, label: item?.label || 'DEMO DATA' }
      )
    )
    .filter(Boolean)
    .slice(0, MAX_ITEMS);
}

function cacheKey(sym) {
  return sym || '__general__';
}

async function fetchFinnhubNews(sym, token, fetchImpl, now) {
  const headers = {
    Accept: 'application/json',
    'User-Agent': 'MarketDesk-Reborn/public-news (+https://github.com/wj82011/sixth-form-stocks)',
  };
  let url;
  if (sym) {
    const to = isoDay(now);
    const from = isoDay(now - LOOKBACK_DAYS * 86400000);
    url = `${FINNHUB_COMPANY_NEWS}?symbol=${encodeURIComponent(sym)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&token=${encodeURIComponent(token)}`;
  } else {
    url = `${FINNHUB_GENERAL_NEWS}?category=general&token=${encodeURIComponent(token)}`;
  }
  const res = await fetchImpl(url, { headers });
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
  const data = await res.json();
  if (!Array.isArray(data)) return [];
  return data
    .map((item) => normalizeItem(item, { live: true, demo: false, label: 'LIVE' }))
    .filter(Boolean)
    .slice(0, MAX_ITEMS);
}

/**
 * @param {{ query?: Record<string,string>, env?: NodeJS.ProcessEnv, fetchImpl?: typeof fetch, now?: number, cwd?: string, cache?: Map }} opts
 */
async function handleNewsRequest(opts = {}) {
  const env = opts.env || process.env;
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  const now = opts.now || Date.now();
  const cwd = opts.cwd || process.cwd();
  const cache = opts.cache || newsCache;
  const snap = loadSnapshot(cwd);
  const rawSym = opts.query?.symbol;
  const sym = rawSym ? validSymbol(rawSym) : '';
  if (rawSym && !sym) {
    return {
      statusCode: 400,
      body: {
        items: [],
        error: 'Invalid symbol.',
        demoMode: true,
        live: false,
        mode: 'snapshot',
        received_at: now,
      },
    };
  }

  const finnhubKey = readKey(env, ['FINNHUB_API_KEY', 'FINNHUB_TOKEN', 'FINNHUB_KEY']);
  const massivePresent =
    envFlag(env, 'MASSIVE_API_KEY') || envFlag(env, 'POLYGON_API_KEY') || envFlag(env, 'MASSIVE_KEY');
  const meta = {
    symbol: sym || null,
    provider: finnhubKey ? 'finnhub' : 'snapshot',
    finnhubConfigured: Boolean(finnhubKey),
    massiveConfigured: massivePresent,
    cache_ttl_ms: CACHE_TTL_MS,
    received_at: now,
  };

  const key = cacheKey(sym);
  const hit = cache.get(key);
  if (hit && now - hit.at < CACHE_TTL_MS && Array.isArray(hit.items) && hit.items.length) {
    return {
      statusCode: 200,
      body: {
        items: hit.items.map((item) => ({ ...item, cached: true })),
        ...meta,
        demoMode: hit.demoMode,
        live: hit.live,
        mode: hit.mode,
        cached: true,
        notice: hit.notice,
      },
    };
  }

  if (!finnhubKey || typeof fetchImpl !== 'function') {
    const items = snapshotNewsItems(sym, snap);
    const notice = !finnhubKey
      ? 'FINNHUB_API_KEY is not set on this host. Serving labelled DEMO DATA headlines from the bundled snapshot.'
      : 'Fetch unavailable in this runtime; using snapshot news fallback.';
    const body = {
      items,
      ...meta,
      provider: 'snapshot',
      demoMode: true,
      live: false,
      mode: 'snapshot',
      fallback: 'snapshot',
      label: 'DEMO DATA',
      notice,
    };
    if (items.length) cache.set(key, { at: now, items, demoMode: true, live: false, mode: 'snapshot', notice });
    return { statusCode: 200, body };
  }

  try {
    const items = await fetchFinnhubNews(sym, finnhubKey, fetchImpl, now);
    if (!items.length) {
      const fallback = snapshotNewsItems(sym, snap);
      const notice =
        'Finnhub returned no headlines for this query; serving labelled DEMO DATA from the bundled snapshot. Keys never appear in the response.';
      const body = {
        items: fallback,
        ...meta,
        provider: 'snapshot',
        demoMode: true,
        live: false,
        mode: 'snapshot',
        fallback: 'snapshot',
        label: 'DEMO DATA',
        notice,
      };
      if (fallback.length) cache.set(key, { at: now, items: fallback, demoMode: true, live: false, mode: 'snapshot', notice });
      return { statusCode: 200, body };
    }
    const notice =
      'Live Finnhub headlines via serverless proxy (aggressive cache). Contextual evidence only — not silent forecast inputs. Snapshot remains the fallback.';
    const body = {
      items,
      ...meta,
      demoMode: false,
      live: true,
      mode: 'live',
      label: 'LIVE',
      cached: false,
      notice,
    };
    cache.set(key, { at: now, items, demoMode: false, live: true, mode: 'live', notice });
    return { statusCode: 200, body };
  } catch (err) {
    const fallback = snapshotNewsItems(sym, snap);
    const notice =
      'Live news unavailable; serving labelled DEMO DATA from the bundled snapshot. Keys are never sent to the browser.';
    return {
      statusCode: 200,
      body: {
        items: fallback,
        ...meta,
        provider: 'snapshot',
        demoMode: true,
        live: false,
        mode: 'snapshot',
        fallback: 'snapshot',
        label: 'DEMO DATA',
        provider_error: { kind: err?.kind || 'network', code: err?.status || 502, error: err?.message || 'Provider error' },
        notice,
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
    const result = await handleNewsRequest({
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
    res.setHeader('Cache-Control', `public, max-age=60, s-maxage=${Math.floor(CACHE_TTL_MS / 1000)}`);
    res.end(rendered);
  };
}

function resetNewsApiState() {
  newsCache.clear();
  snapshotCache = null;
}

module.exports = {
  CACHE_TTL_MS,
  MAX_ITEMS,
  LOOKBACK_DAYS,
  DEFAULT_WATCH,
  handleNewsRequest,
  createVercelHandler,
  resetNewsApiState,
  validSymbol,
  normalizeItem,
  loadSnapshot,
  readKey,
};
