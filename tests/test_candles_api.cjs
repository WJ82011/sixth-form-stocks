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
  CACHE_TTL_MS,
} = require(path.join(root, 'lib/candles-api.js'));

function fakeFetchFactory(handler) {
  return async function fakeFetch(url) {
    return handler(String(url));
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
    const bad = await handleCandlesRequest({
      mode: 'candles',
      query: { symbol: '../../x', from: '1', to: '2' },
      env: {},
      cwd: root,
      now: Date.now(),
    });
    assert.equal(bad.statusCode, 400);
  }

  console.log('candles-api unit tests passed');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});