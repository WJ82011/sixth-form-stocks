/**
 * Public Vercel crypto helper — Coinbase Exchange REST first (no key),
 * Finnhub quote fallback when a key is present, then labelled DEMO snapshot.
 * Never echoes secret values. Paths: /api/crypto-quote|chart|board.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const COINBASE_BASE = 'https://api.exchange.coinbase.com/products/';
const FINNHUB_QUOTE = 'https://finnhub.io/api/v1/quote';
const CACHE_TTL_QUOTE_MS = 15_000;
const CACHE_TTL_CHART_MS = 60_000;
const CACHE_TTL_BOARD_MS = 30_000;
const USER_AGENT = 'MarketDesk-Reborn/6.8';

const PRODUCTS = {
  'BTC-USD': 'Bitcoin',
  'ETH-USD': 'Ethereum',
  'SOL-USD': 'Solana',
  'XRP-USD': 'XRP',
  'DOGE-USD': 'Dogecoin',
  'ADA-USD': 'Cardano',
  'LINK-USD': 'Chainlink',
  'AVAX-USD': 'Avalanche',
  'LTC-USD': 'Litecoin',
  'BCH-USD': 'Bitcoin Cash',
  'DOT-USD': 'Polkadot',
  'ATOM-USD': 'Cosmos',
  'UNI-USD': 'Uniswap',
  'AAVE-USD': 'Aave',
  'NEAR-USD': 'NEAR',
  'SUI-USD': 'Sui',
  'HBAR-USD': 'Hedera',
  'ICP-USD': 'Internet Computer',
  'FIL-USD': 'Filecoin',
  'INJ-USD': 'Injective',
  'ARB-USD': 'Arbitrum',
  'OP-USD': 'Optimism',
  'SEI-USD': 'Sei',
  'TIA-USD': 'Celestia',
  'FET-USD': 'Fetch.ai',
  'RENDER-USD': 'Render',
  'APT-USD': 'Aptos',
  'ENA-USD': 'Ethena',
  'POL-USD': 'Polygon',
  'SHIB-USD': 'Shiba Inu',
  'PEPE-USD': 'Pepe',
  'WIF-USD': 'dogwifhat',
  'BONK-USD': 'Bonk',
  'XLM-USD': 'Stellar',
};

/** Board / live refresh stays on the admissions shortlist to protect free-tier budgets. */
const BOARD_PRODUCTS = [
  'BTC-USD',
  'ETH-USD',
  'SOL-USD',
  'XRP-USD',
  'DOGE-USD',
  'ADA-USD',
  'LINK-USD',
  'AVAX-USD',
];

const RANGES = {
  '1H': { step: 60, count: 60 },
  '1D': { step: 300, count: 288 },
  '1W': { step: 3600, count: 168 },
  '1M': { step: 21600, count: 120 },
  '1Y': { step: 86400, count: 365 },
};

/** Coinbase product → Finnhub crypto symbol (Binance USDT pairs). */
const FINNHUB_SYMBOL = {
  'BTC-USD': 'BINANCE:BTCUSDT',
  'ETH-USD': 'BINANCE:ETHUSDT',
  'SOL-USD': 'BINANCE:SOLUSDT',
  'XRP-USD': 'BINANCE:XRPUSDT',
  'DOGE-USD': 'BINANCE:DOGEUSDT',
  'ADA-USD': 'BINANCE:ADAUSDT',
  'LINK-USD': 'BINANCE:LINKUSDT',
  'AVAX-USD': 'BINANCE:AVAXUSDT',
  'LTC-USD': 'BINANCE:LTCUSDT',
  'BCH-USD': 'BINANCE:BCHUSDT',
  'DOT-USD': 'BINANCE:DOTUSDT',
  'ATOM-USD': 'BINANCE:ATOMUSDT',
  'UNI-USD': 'BINANCE:UNIUSDT',
  'AAVE-USD': 'BINANCE:AAVEUSDT',
  'NEAR-USD': 'BINANCE:NEARUSDT',
  'SUI-USD': 'BINANCE:SUIUSDT',
  'ARB-USD': 'BINANCE:ARBUSDT',
  'OP-USD': 'BINANCE:OPUSDT',
  'SHIB-USD': 'BINANCE:SHIBUSDT',
  'PEPE-USD': 'BINANCE:PEPEUSDT',
  'RENDER-USD': 'BINANCE:RENDERUSDT',
  'APT-USD': 'BINANCE:APTUSDT',
  'XLM-USD': 'BINANCE:XLMUSDT',
};

/** @type {Map<string, { at: number, body: object }>} */
const responseCache = new Map();
/** @type {{ snap: object|null, loadedAt: number } | null} */
let snapshotCache = null;

function readKey(env, names) {
  for (const name of names) {
    const raw = env?.[name];
    if (typeof raw === 'string' && raw.trim()) return raw.trim();
  }
  return '';
}

function validProduct(raw) {
  const product = String(raw || '')
    .trim()
    .toUpperCase();
  return PRODUCTS[product] ? product : '';
}

function validRange(raw) {
  const range = String(raw || '')
    .trim()
    .toUpperCase();
  return RANGES[range] ? range : '';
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

function cacheGet(key, ttl, now) {
  const hit = responseCache.get(key);
  if (!hit) return null;
  if (now - hit.at > ttl) {
    responseCache.delete(key);
    return null;
  }
  return hit.body;
}

function cacheSet(key, body, now) {
  responseCache.set(key, { at: now, body });
  if (responseCache.size > 200) {
    const oldest = responseCache.keys().next().value;
    responseCache.delete(oldest);
  }
}

async function coinbaseGet(product, suffix, params, fetchImpl) {
  const query = params ? `?${new URLSearchParams(params)}` : '';
  const url = `${COINBASE_BASE}${product}/${suffix}${query}`;
  const res = await fetchImpl(url, {
    headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
  });
  if (!res || !res.ok) {
    const err = new Error(`Coinbase HTTP ${res ? res.status : 'network'}`);
    err.status = res ? res.status : 0;
    throw err;
  }
  return res.json();
}

function usablePrice(price) {
  return Number.isFinite(price) && price > 0 && price <= 1e9;
}

function normaliseTicker(row, now) {
  if (!row || typeof row !== 'object') throw new Error('Invalid ticker');
  const price = Number(row.price);
  const time = Date.parse(String(row.time || ''));
  if (!usablePrice(price) || !Number.isFinite(time) || time > now + 5000) {
    throw new Error('Unusable ticker');
  }
  return { price, time };
}

function normaliseCandles(rows, startSec, endSec, step) {
  if (!Array.isArray(rows) || rows.length > 400) throw new Error('Invalid candles');
  const points = new Map();
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const stamp = Number(row[0]);
    const low = Number(row[1]);
    const high = Number(row[2]);
    const open = Number(row[3]);
    const close = Number(row[4]);
    const volume = Number(row[5] ?? 1);
    if (!Number.isInteger(stamp) || stamp % step || stamp < startSec || stamp >= endSec) continue;
    if (![low, high, open, close, volume].every((n) => Number.isFinite(n))) continue;
    if (!(0 < low && low <= open && open <= high && high <= 1e9 && low <= close && close <= high && volume > 0)) {
      continue;
    }
    points.set(stamp, close);
  }
  return [...points.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([stamp, p]) => ({ t: (stamp + step) * 1000, p }));
}

function iso(seconds) {
  return new Date(seconds * 1000).toISOString();
}

async function fetchCoinbaseChart(product, range, now, fetchImpl) {
  const { step, count } = RANGES[range];
  const end = Math.floor(now / 1000 / step) * step;
  const start = end - count * step;
  const points = [];
  for (let left = start; left < end; left += step * 290) {
    const right = Math.min(end, left + step * 290);
    const rows = await coinbaseGet(
      product,
      'candles',
      { start: iso(left), end: iso(right), granularity: String(step) },
      fetchImpl
    );
    points.push(...normaliseCandles(rows, left, right, step));
  }
  if (!points.length) throw new Error('No usable completed candles');
  const missing = Math.max(0, count - points.length);
  const last = points[points.length - 1]?.t || now;
  return {
    points,
    start: start * 1000,
    end: end * 1000,
    interval: step * 1000,
    expected: count,
    product,
    fetchedAt: now,
    status: 'ok',
    live: true,
    demoMode: false,
    source: 'Coinbase Exchange REST candles',
    coverage: {
      source: 'Coinbase Exchange public ' + product + ' candles',
      asOf: last,
      checkedAt: now,
      freshness: 'live',
      complete: missing === 0,
      tradingGapCount: missing,
      tradingGaps: [],
      closureCount: 0,
      fillable: false,
      adjusted: null,
      splitNote: '',
      label: 'Coinbase Exchange completed candles · UTC',
      gaps: missing,
      notice: 'Crypto candles are labelled in UTC. A REST snapshot is not a WebSocket tick.',
    },
  };
}

async function fetchCoinbaseQuote(product, now, fetchImpl) {
  const ticker = await coinbaseGet(product, 'ticker', null, fetchImpl);
  const data = normaliseTicker(ticker, now);
  return {
    ...data,
    product,
    previous: null,
    fetchedAt: now,
    status: 'ok',
    live: true,
    demoMode: false,
    source: 'Coinbase Exchange REST ticker',
  };
}

async function fetchFinnhubQuote(product, now, env, fetchImpl) {
  const key = readKey(env, ['FINNHUB_API_KEY', 'FINNHUB_TOKEN', 'FINNHUB_KEY']);
  const symbol = FINNHUB_SYMBOL[product];
  if (!key || !symbol) return null;
  const url = `${FINNHUB_QUOTE}?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(key)}`;
  const res = await fetchImpl(url, { headers: { Accept: 'application/json', 'User-Agent': USER_AGENT } });
  if (!res || !res.ok) return null;
  const body = await res.json();
  const price = Number(body?.c);
  const tSec = Number(body?.t);
  const time = Number.isFinite(tSec) && tSec > 1e9 ? tSec * 1000 : Number.isFinite(tSec) ? tSec : now;
  if (!usablePrice(price) || !Number.isFinite(time)) return null;
  return {
    price,
    time,
    product,
    previous: Number.isFinite(Number(body?.pc)) ? Number(body.pc) : null,
    fetchedAt: now,
    status: 'ok',
    live: true,
    demoMode: false,
    source: `Finnhub REST crypto quote (${symbol})`,
    provider: 'finnhub',
  };
}

function shiftDemoPacket(packet, now) {
  if (!packet) return null;
  const cloned = { ...packet, fetchedAt: now, demoMode: true, live: false };
  if (packet.points?.length) {
    const last = packet.points[packet.points.length - 1].t;
    if (now - last > 86400000 * 2) {
      const delta = now - last;
      cloned.points = packet.points.map((p) => ({ ...p, t: p.t + delta }));
      cloned.start = (packet.start || 0) + delta;
      cloned.end = (packet.end || 0) + delta;
    }
  }
  if (packet.time && now - packet.time > 86400000 * 2) {
    cloned.time = now - 15000;
  }
  if (cloned.price === undefined && cloned.points?.length) {
    cloned.price = cloned.points[cloned.points.length - 1].p;
  }
  cloned.status = cloned.status || 'cached';
  cloned.source = cloned.source || 'Bundled DEMO DATA crypto mark';
  return cloned;
}

function snapshotQuote(product, snap, now) {
  const row = snap?.crypto?.quotes?.[product];
  if (!row || !usablePrice(Number(row.price))) return null;
  return shiftDemoPacket({ ...row, product }, now);
}

function snapshotChart(product, range, snap, now) {
  const chart = snap?.crypto?.charts?.[`${product}|${range}`];
  if (!chart?.points?.length) return null;
  return shiftDemoPacket({ ...chart, product }, now);
}

function snapshotBoard(snap, now) {
  const board = snap?.crypto?.board;
  if (!board) {
    return {
      exchange: 'Coinbase Exchange',
      quote: 'USD',
      timezone: 'UTC',
      trading: '24 hours, seven days. Candles are labelled in UTC.',
      unavailable: [],
      rows: [],
      followed: snap?.crypto?.followed || ['BTC-USD', 'ETH-USD', 'SOL-USD'],
      demoMode: true,
      live: false,
      source: 'Bundled DEMO DATA',
      fetchedAt: now,
    };
  }
  return {
    ...board,
    followed: board.followed || snap?.crypto?.followed || [],
    demoMode: true,
    live: false,
    source: 'Bundled DEMO DATA crypto board',
    fetchedAt: now,
  };
}

function changeFromPoints(points) {
  if (!points || points.length < 2 || !points[0].p) return null;
  return ((points[points.length - 1].p / points[0].p) - 1) * 100;
}

async function fetchCoinbaseStatsChange(product, now, fetchImpl) {
  try {
    const stats = await coinbaseGet(product, 'stats', null, fetchImpl);
    const open = Number(stats?.open);
    const last = Number(stats?.last || stats?.high);
    if (!usablePrice(open) || !usablePrice(last)) return null;
    return ((last / open) - 1) * 100;
  } catch {
    return null;
  }
}

async function buildLiveBoard(now, env, fetchImpl, cwd) {
  const snap = loadSnapshot(cwd);
  const demo = snapshotBoard(snap, now);
  const rows = [];
  let liveChanges = 0;
  for (const product of BOARD_PRODUCTS) {
    let quote = null;
    try {
      quote = await fetchCoinbaseQuote(product, now, fetchImpl);
    } catch {
      try {
        quote = await fetchFinnhubQuote(product, now, env, fetchImpl);
      } catch {
        quote = snapshotQuote(product, snap, now);
      }
    }
    let change24h = null;
    if (quote?.live) {
      change24h = await fetchCoinbaseStatsChange(product, now, fetchImpl);
      if (change24h != null) liveChanges += 1;
    }
    const day = snapshotChart(product, '1D', snap, now);
    const week = snapshotChart(product, '1W', snap, now);
    if (change24h == null) change24h = changeFromPoints(day?.points);
    rows.push({
      product,
      name: PRODUCTS[product],
      id: product,
      base: product.split('-')[0],
      quote: 'USD',
      exchange: 'Coinbase Exchange',
      timezone: 'UTC',
      price: quote?.price ?? null,
      time: quote?.time ?? null,
      quoteStatus: quote?.status || 'unavailable',
      change24h,
      change7d: changeFromPoints(week?.points),
      coverage: {
        label: quote?.live ? 'Live Coinbase REST mark' : 'Bundled DEMO DATA',
        gaps: 0,
        tradingGapCount: 0,
      },
      live: Boolean(quote?.live),
      demoMode: !quote?.live,
      source: quote?.source,
    });
  }
  const anyLive = rows.some((row) => row.live);
  return {
    exchange: 'Coinbase Exchange',
    quote: 'USD',
    timezone: 'UTC',
    trading: '24 hours, seven days. Candles are labelled in UTC, not the New York equity calendar.',
    unavailable: [],
    rows,
    followed: demo.followed || ['BTC-USD', 'ETH-USD', 'SOL-USD'],
    live: anyLive,
    demoMode: !anyLive,
    mixed: anyLive && rows.some((row) => !row.live),
    source: anyLive ? 'Coinbase/Finnhub live REST marks' : 'Bundled DEMO DATA',
    fetchedAt: now,
    notice: anyLive
      ? liveChanges
        ? 'Spot marks and 24h change use live Coinbase REST (not a WebSocket tick feed). 7d change may still use the labelled DEMO candle pack.'
        : 'Spot marks are live REST snapshots (not a WebSocket tick feed). 24h/7d change may use the labelled DEMO candle pack.'
      : 'Serving labelled DEMO DATA from the bundled snapshot.',
  };
}

async function handleCryptoRequest({ mode, query, env, cwd, fetchImpl, now }) {
  const fetchFn = fetchImpl || globalThis.fetch;
  const clock = typeof now === 'function' ? now() : now || Date.now();
  const product = validProduct(query?.product) || 'BTC-USD';
  const range = validRange(query?.range) || '1D';
  const snap = loadSnapshot(cwd);
  const finnhubConfigured = Boolean(readKey(env || process.env, ['FINNHUB_API_KEY', 'FINNHUB_TOKEN', 'FINNHUB_KEY']));

  if (mode === 'board') {
    const cached = cacheGet('board', CACHE_TTL_BOARD_MS, clock);
    if (cached) return { statusCode: 200, body: { ...cached, cached: true } };
    try {
      const body = await buildLiveBoard(clock, env || process.env, fetchFn, cwd);
      cacheSet('board', body, clock);
      return { statusCode: 200, body: { ...body, finnhubConfigured } };
    } catch {
      const body = snapshotBoard(snap, clock);
      return {
        statusCode: 200,
        body: {
          ...body,
          finnhubConfigured,
          fallback: 'snapshot',
          notice: 'Live crypto board unavailable; serving labelled DEMO DATA.',
        },
      };
    }
  }

  if (mode === 'quote') {
    const cacheKey = `quote:${product}`;
    const cached = cacheGet(cacheKey, CACHE_TTL_QUOTE_MS, clock);
    if (cached) return { statusCode: 200, body: { ...cached, cached: true } };
    try {
      const body = await fetchCoinbaseQuote(product, clock, fetchFn);
      cacheSet(cacheKey, body, clock);
      return { statusCode: 200, body: { ...body, finnhubConfigured } };
    } catch (coinbaseError) {
      try {
        const finnhub = await fetchFinnhubQuote(product, clock, env || process.env, fetchFn);
        if (finnhub) {
          cacheSet(cacheKey, finnhub, clock);
          return { statusCode: 200, body: { ...finnhub, finnhubConfigured, fallback: 'finnhub' } };
        }
      } catch {
        /* fall through */
      }
      const demo = snapshotQuote(product, snap, clock);
      if (demo) {
        return {
          statusCode: 200,
          body: {
            ...demo,
            // Snapshot fallback must not keep a live Coinbase source string from the bundle row.
            source: 'Bundled DEMO DATA crypto mark',
            demoMode: true,
            live: false,
            finnhubConfigured,
            fallback: 'snapshot',
            notice: 'Live crypto quote unavailable; serving labelled DEMO DATA.',
            provider_error: { error: String(coinbaseError.message || coinbaseError) },
          },
        };
      }
      return {
        statusCode: 503,
        body: {
          error: 'Crypto quote unavailable.',
          product,
          demoMode: true,
          live: false,
          finnhubConfigured,
        },
      };
    }
  }

  if (mode === 'chart') {
    const cacheKey = `chart:${product}|${range}`;
    const cached = cacheGet(cacheKey, CACHE_TTL_CHART_MS, clock);
    if (cached) return { statusCode: 200, body: { ...cached, cached: true } };
    try {
      const body = await fetchCoinbaseChart(product, range, clock, fetchFn);
      cacheSet(cacheKey, body, clock);
      return { statusCode: 200, body: { ...body, finnhubConfigured } };
    } catch (coinbaseError) {
      const demo = snapshotChart(product, range, snap, clock);
      if (demo) {
        return {
          statusCode: 200,
          body: {
            ...demo,
            source: 'Bundled DEMO DATA crypto candles',
            demoMode: true,
            live: false,
            finnhubConfigured,
            fallback: 'snapshot',
            notice: 'Live crypto candles unavailable; serving labelled DEMO DATA.',
            provider_error: { error: String(coinbaseError.message || coinbaseError) },
          },
        };
      }
      // Honest nearest DEMO pack when 1M/1Y missing from the bundle.
      for (const fallbackRange of ['1W', '1D', '1H']) {
        const near = snapshotChart(product, fallbackRange, snap, clock);
        if (near) {
          return {
            statusCode: 200,
            body: {
              ...near,
              requestedRange: range,
              servedRange: fallbackRange,
              finnhubConfigured,
              fallback: 'snapshot-nearest',
              demoMode: true,
              live: false,
              notice: `DEMO DATA · ${range} candles are not in the bundle; showing ${fallbackRange} instead.`,
              provider_error: { error: String(coinbaseError.message || coinbaseError) },
            },
          };
        }
      }
      return {
        statusCode: 503,
        body: {
          error: 'Crypto chart unavailable.',
          product,
          range,
          demoMode: true,
          live: false,
          finnhubConfigured,
        },
      };
    }
  }

  return { statusCode: 400, body: { error: 'Unknown crypto mode.', demoMode: true } };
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
    const result = await handleCryptoRequest({
      mode,
      query,
      env,
      cwd: options.cwd,
      fetchImpl: options.fetchImpl,
      now: options.now,
    });
    const rendered = JSON.stringify(result.body);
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
    res.setHeader(
      'Cache-Control',
      mode === 'quote' ? 'public, max-age=10, s-maxage=15' : 'public, max-age=30, s-maxage=60'
    );
    res.end(rendered);
  };
}

function resetCryptoApiState() {
  responseCache.clear();
  snapshotCache = null;
}

module.exports = {
  PRODUCTS,
  BOARD_PRODUCTS,
  RANGES,
  handleCryptoRequest,
  createVercelHandler,
  resetCryptoApiState,
  validProduct,
  validRange,
  loadSnapshot,
};
