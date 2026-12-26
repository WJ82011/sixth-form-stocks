/* Unit tests for serverless candles helper — no real provider keys required. */
'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

const root = path.join(__dirname, '..');
const {
  handleCandlesRequest,
  resetCandlesApiState,
  createVercelHandler,
  validProviderCandles,
  filterSnapshotCandles,
  isThinSessionStub,
  resolveSnapshot,
  normalizeMassiveCandles,
  CACHE_TTL_MS,
} = require(path.join(root, 'lib/candles-api.js'));
const { loadSnapshot } = require(path.join(root, 'lib/quotes-api.js'));

function fakeFetchFactory(handler) {
  return async function fakeFetch(url, init) {
    return handler(String(url), init || {});
  };
}

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return body;
    },
  };
}

function massiveBars(symbol, from, count = 40) {
  const results = [];
  for (let i = 0; i < count; i++) {
    const t = (from + i * 86400) * 1000;
    const c = 150 + i * 0.25;
    results.push({ t, o: c - 0.5, h: c + 1, l: c - 1, c, v: 1_000_000 + i });
  }
  return { status: 'DELAYED', ticker: symbol, adjusted: true, results };
}

async function main() {
  resetCandlesApiState();
  assert.ok(CACHE_TTL_MS >= 60_000);
  assert.ok(validProviderCandles({ s: 'ok', t: [1, 2], o: [1, 2], h: [2, 2], l: [1, 1], c: [1.5, 2], v: [1, 1] }));
  assert.ok(!validProviderCandles({ s: 'no_data' }));

  const now = Date.now();
  const to = Math.floor(now / 1000);
  const from = to - 400 * 86400;

  {
    const result = await handleCandlesRequest({
      mode: 'candles',
      query: { symbol: 'AAPL', resolution: 'D', from: String(from), to: String(to) },
      env: {},
      cwd: root,
      now,
    });
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.demoMode, true);
    assert.equal(result.body.live, false);
    assert.equal(result.body.status, 'ok');
    assert.ok(result.body.candles.t.length > 50);
    const blob = JSON.stringify(result.body);
    assert.ok(!blob.includes('token='));
  }

  {
    const result = await handleCandlesRequest({
      mode: 'saved-daily',
      query: { symbol: 'TTWO', from: String(from), to: String(to) },
      env: {},
      cwd: root,
      now,
    });
    assert.equal(result.body.status, 'ok');
    assert.equal(result.body.provider, 'demo');
    assert.ok(result.body.notice.includes('bundled snapshot'));
  }

  let fetchCount = 0;
  const finnhubBody = {
    s: 'ok',
    t: [from, from + 86400, from + 2 * 86400],
    o: [100, 101, 102],
    h: [101, 102, 103],
    l: [99, 100, 101],
    c: [100.5, 101.5, 102.5],
    v: [1e6, 1e6, 1e6],
  };
  const fetchImpl = fakeFetchFactory((url) => {
    fetchCount++;
    assert.ok(url.includes('stock/candle'));
    assert.ok(url.includes('symbol=AAPL'));
    return jsonResponse(200, finnhubBody);
  });

  {
    fetchCount = 0;
    const result = await handleCandlesRequest({
      mode: 'candles',
      query: { symbol: 'AAPL', resolution: 'D', from: String(from), to: String(to) },
      env: { FINNHUB_API_KEY: 'test-key-not-real' },
      cwd: root,
      fetchImpl,
      cache: new Map(),
      now,
    });
    assert.equal(fetchCount, 1);
    assert.equal(result.body.live, true);
    assert.equal(result.body.demoMode, false);
    assert.equal(result.body.mode, 'live');
    assert.match(result.body.label, /LIVE/i);
    assert.equal(result.body.candles.c.length, 3);
    const rendered = JSON.stringify(result.body);
    assert.ok(!rendered.includes('test-key-not-real'));
  }

  {
    const handler = createVercelHandler('candles', { cwd: root, env: {}, now });
    const chunks = [];
    const res = {
      statusCode: 0,
      headers: {},
      setHeader(k, v) {
        this.headers[k] = v;
      },
      end(chunk) {
        chunks.push(chunk);
      },
    };
    await handler({ method: 'GET', url: `/api/candles?symbol=NVDA&from=${from}&to=${to}` }, res);
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(chunks.join(''));
    assert.equal(body.status, 'ok');
    assert.equal(body.demoMode, true);
  }

  {
    const snap = loadSnapshot(root);
    const to2 = Math.floor(Date.now() / 1000);
    const from2 = to2 - 86400 * 900;
    const clipped = filterSnapshotCandles('AAPL', snap, from2, to2);
    assert.ok(clipped.t.length > 50, 'empty strict window still serves bundled dailyBars');
  }

  {
    const embedded = require(path.join(root, 'lib/demo-quotes-fallback.json'));
    const quotesOnly = { quotes: embedded.quotes, watchlist: embedded.watchlist };
    const to3 = Math.floor(Date.now() / 1000);
    const from3 = to3 - 430 * 86400;
    const fullSnap = loadSnapshot(root);
    const fetchImpl = async (url) => {
      if (String(url).includes('snapshot.json')) {
        return {
          ok: true,
          async json() {
            return fullSnap;
          },
        };
      }
      return { ok: false, status: 404, async json() { return {}; } };
    };
    const resolved = await resolveSnapshot({ cwd: root, env: { VERCEL_URL: 'sixth-form-stocks.vercel.app' }, fetchImpl });
    assert.ok(resolved.dailyBars.AAPL.t.length > 50, 'resolveSnapshot pulls remote dailyBars when embedded-only');
    const result = await handleCandlesRequest({
      mode: 'candles',
      query: { symbol: 'AAPL', resolution: 'D', from: String(from3), to: String(to3) },
      env: { FINNHUB_API_KEY: 'bad-key', VERCEL_URL: 'sixth-form-stocks.vercel.app' },
      cwd: root,
      fetchImpl: async () => {
        const err = new Error('Finnhub rejected the server key.');
        err.status = 403;
        err.kind = 'auth';
        throw err;
      },
      cache: new Map(),
      now: Date.now(),
    });
    assert.ok(result.body.candles.t.length > 50, 'Finnhub 403 still serves bundled depth after remote snapshot resolve');
    assert.ok(!isThinSessionStub(result.body), 'not a session stub');
  }

  assert.ok(
    isThinSessionStub({
      status: 'ok',
      demoMode: true,
      source: 'Portfolio demo · session close/prevClose only',
      candles: { t: [1, 2], c: [10, 11] },
    })
  );

  {
    const src = fs.readFileSync(path.join(root, 'lib/candles-api.js'), 'utf8');
    assert.ok(!src.includes('t: [nowSec - 86400, nowSec]'), 'snapshot fallback must not invent a two-session path');
    const snap = loadSnapshot(root);
    const aapl = await handleCandlesRequest({
      mode: 'saved-daily',
      query: { symbol: 'AAPL' },
      env: {},
      cwd: root,
      now: Date.now(),
    });
    assert.equal(aapl.body.status, 'ok');
    assert.ok(aapl.body.candles.t.length > 50);
    const last = aapl.body.candles.t[aapl.body.candles.t.length - 1];
    assert.ok(last < Math.floor(Date.now() / 1000) - 86400, 'AAPL snapshot bars keep recorded dates');
    assert.ok(snap.dailyBars.AAPL.t.length > 50);
  }

  {
    const bad = await handleCandlesRequest({
      mode: 'candles',
      query: { symbol: '../../x', from: '1', to: '2' },
      env: {},
      cwd: root,
      now: Date.now(),
    });
    assert.equal(bad.statusCode, 400);
  }

  {
    resetCandlesApiState();
    const payload = massiveBars('AAPL', from, 30);
    assert.ok(normalizeMassiveCandles(payload, 'AAPL', from, to, now));
    assert.equal(normalizeMassiveCandles({ ...payload, adjusted: false }, 'AAPL', from, to, now), null);
    assert.equal(normalizeMassiveCandles({ ...payload, ticker: 'MSFT' }, 'AAPL', from, to, now), null);
  }

  {
    resetCandlesApiState();
    let finnhubHits = 0;
    let massiveHits = 0;
    const fetchImpl = fakeFetchFactory((url, init) => {
      if (url.includes('finnhub.io')) {
        finnhubHits++;
        return jsonResponse(403, { error: "You don't have access to this resource." });
      }
      if (url.includes('api.massive.com')) {
        massiveHits++;
        assert.ok(String(init.headers?.Authorization || '').startsWith('Bearer '));
        assert.ok(!url.includes('test-massive-secret'));
        return jsonResponse(200, massiveBars('AAPL', from, 45));
      }
      return jsonResponse(404, {});
    });
    const result = await handleCandlesRequest({
      mode: 'candles',
      query: { symbol: 'AAPL', resolution: 'D', from: String(from), to: String(to) },
      env: { FINNHUB_API_KEY: 'test-finnhub-secret', MASSIVE_API_KEY: 'test-massive-secret' },
      cwd: root,
      fetchImpl,
      cache: new Map(),
      now,
    });
    assert.equal(finnhubHits, 1);
    assert.equal(massiveHits, 1);
    assert.equal(result.body.live, true);
    assert.equal(result.body.demoMode, false);
    assert.equal(result.body.provider, 'massive');
    assert.equal(result.body.label, 'LIVE · CACHED');
    assert.equal(result.body.adjusted, true);
    assert.ok(result.body.candles.t.length >= 40);
    assert.equal(result.body.provider_error?.kind, 'auth');
    const rendered = JSON.stringify(result.body);
    assert.ok(!rendered.includes('test-finnhub-secret'));
    assert.ok(!rendered.includes('test-massive-secret'));
    assert.match(result.body.notice, /Massive/i);

    // Deny TTL: second call skips Finnhub and still serves Massive LIVE.
    const result2 = await handleCandlesRequest({
      mode: 'candles',
      query: { symbol: 'AAPL', resolution: 'D', from: String(from), to: String(to) },
      env: { FINNHUB_API_KEY: 'test-finnhub-secret', MASSIVE_API_KEY: 'test-massive-secret' },
      cwd: root,
      fetchImpl,
      cache: new Map(),
      now: now + 1_000,
    });
    assert.equal(finnhubHits, 1, 'Finnhub candle deny TTL skips repeat 403s');
    assert.equal(massiveHits, 2);
    assert.equal(result2.body.provider, 'massive');
    assert.equal(result2.body.live, true);
  }

  {
    resetCandlesApiState();
    const fetchImpl = fakeFetchFactory((url) => {
      if (url.includes('api.massive.com')) return jsonResponse(200, massiveBars('NVDA', from, 20));
      return jsonResponse(404, {});
    });
    const result = await handleCandlesRequest({
      mode: 'candles',
      query: { symbol: 'NVDA', resolution: 'D', from: String(from), to: String(to) },
      env: { MASSIVE_API_KEY: 'massive-only-key' },
      cwd: root,
      fetchImpl,
      cache: new Map(),
      now,
    });
    assert.equal(result.body.provider, 'massive');
    assert.equal(result.body.live, true);
    assert.equal(result.body.finnhubConfigured, false);
    assert.equal(result.body.massiveConfigured, true);
  }

  {
    resetCandlesApiState();
    const fetchImpl = fakeFetchFactory((url) => {
      if (url.includes('finnhub.io')) return jsonResponse(403, { error: 'denied' });
      if (url.includes('api.massive.com')) return jsonResponse(403, { status: 'NOT_AUTHORIZED' });
      return jsonResponse(404, {});
    });
    const result = await handleCandlesRequest({
      mode: 'candles',
      query: { symbol: 'AAPL', resolution: 'D', from: String(from), to: String(to) },
      env: { FINNHUB_API_KEY: 'fh', MASSIVE_API_KEY: 'ms' },
      cwd: root,
      fetchImpl,
      cache: new Map(),
      now,
    });
    assert.equal(result.body.live, false);
    assert.equal(result.body.demoMode, true);
    assert.match(String(result.body.label), /^SNAPSHOT · DEMO DATA/);
    assert.ok(result.body.asOf);
    assert.ok(result.body.candles.t.length > 50);
    assert.match(String(result.body.notice), /SNAPSHOT|Bundle closes/i);
    assert.ok(!JSON.stringify(result.body).includes('fh'));
    assert.ok(!JSON.stringify(result.body).includes('ms'));
  }

  {
    resetCandlesApiState();
    const sharedCache = new Map();
    let massiveHits = 0;
    const fetchImpl = fakeFetchFactory((url) => {
      if (url.includes('finnhub.io')) return jsonResponse(403, { error: 'denied' });
      if (url.includes('api.massive.com')) {
        massiveHits++;
        if (massiveHits === 1) return jsonResponse(200, massiveBars('AAPL', from, 50));
        return jsonResponse(429, { status: 'ERROR', message: 'rate limited' });
      }
      return jsonResponse(404, {});
    });
    const first = await handleCandlesRequest({
      mode: 'candles',
      query: { symbol: 'AAPL', resolution: 'D', from: String(from), to: String(to) },
      env: { FINNHUB_API_KEY: 'fh', MASSIVE_API_KEY: 'ms' },
      cwd: root,
      fetchImpl,
      cache: sharedCache,
      now,
    });
    assert.equal(first.body.provider, 'massive');
    assert.equal(first.body.live, true);
    // Different second-level to/from would miss exact key without day flooring; force miss via future now past TTL by using a distinct range day and empty exact entry.
    const otherFrom = from - 86400 * 10;
    const limited = await handleCandlesRequest({
      mode: 'candles',
      query: { symbol: 'AAPL', resolution: 'D', from: String(otherFrom), to: String(to) },
      env: { FINNHUB_API_KEY: 'fh', MASSIVE_API_KEY: 'ms' },
      cwd: root,
      fetchImpl,
      cache: sharedCache,
      now: now + 1000,
    });
    assert.equal(massiveHits, 2);
    assert.equal(limited.body.provider, 'massive');
    assert.equal(limited.body.live, true);
    assert.equal(limited.body.cached, true);
    assert.match(String(limited.body.notice), /rate limit|previously fetched/i);
  }

  console.log('candles-api unit tests passed');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});