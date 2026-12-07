/* Unit tests for serverless news helper — no real provider keys required. */
'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');

const root = path.join(__dirname, '..');
const {
  handleNewsRequest,
  resetNewsApiState,
  createVercelHandler,
  CACHE_TTL_MS,
  MAX_ITEMS,
  validSymbol,
  normalizeItem,
} = require(path.join(root, 'lib/news-api.js'));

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
  resetNewsApiState();

  assert.equal(validSymbol('aapl'), 'AAPL');
  assert.equal(validSymbol('../x'), '');
  assert.equal(validSymbol('ABCDEFGHIJKL'), 'ABCDEFGHIJKL');
  assert.equal(validSymbol('ABCDEFGHIJKLMNOPQRSTUVWXY'), '');

  assert.ok(CACHE_TTL_MS >= 300_000, 'news cache must be aggressive for free tier');
  assert.ok(MAX_ITEMS >= 20);

  assert.equal(
    normalizeItem({ headline: 'Hi', url: 'http://insecure.example' }, { live: true }),
    null,
    'reject non-HTTPS'
  );
  assert.equal(normalizeItem({ headline: 'Hi', url: 'https://example.com/a' }, { live: true }).live, true);

  // No keys → snapshot DEMO fallback.
  {
    const result = await handleNewsRequest({
      query: { symbol: 'AAPL' },
      env: {},
      cwd: root,
      cache: new Map(),
      now: 1_700_000_000_000,
    });
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.demoMode, true);
    assert.equal(result.body.live, false);
    assert.equal(result.body.fallback, 'snapshot');
    assert.ok(result.body.items.length >= 1, 'snapshot must supply DEMO headlines for AAPL');
    assert.ok(result.body.items.every((it) => it.demo && /DEMO/i.test(it.label || it.source)));
    const blob = JSON.stringify(result.body);
    assert.ok(!blob.includes('token='));
    assert.ok(!/sk_live|FINNHUB_API_KEY\s*[:=]\s*\S+/.test(blob));
  }

  // Live Finnhub path with fake fetch.
  {
    resetNewsApiState();
    const secret = 'test-finnhub-secret-value-xyz';
    let sawTokenInClient = false;
    const result = await handleNewsRequest({
      query: { symbol: 'NVDA' },
      env: { FINNHUB_API_KEY: secret },
      cwd: root,
      cache: new Map(),
      now: Date.UTC(2026, 10, 29),
      fetchImpl: async (url) => {
        const text = String(url);
        assert.match(text, /company-news/);
        assert.match(text, /symbol=NVDA/);
        if (text.includes(secret)) {
          /* token is required on the outbound Finnhub URL — must never appear in response body */
        }
        return jsonResponse(200, [
          {
            headline: 'NVDA live sample',
            summary: 'Provider headline',
            source: 'FinnhubTest',
            url: 'https://nvidianews.nvidia.com/',
            datetime: Math.floor(Date.UTC(2026, 10, 28) / 1000),
          },
        ]);
      },
    });
    assert.equal(result.body.live, true);
    assert.equal(result.body.demoMode, false);
    assert.equal(result.body.items[0].headline, 'NVDA live sample');
    assert.equal(result.body.items[0].live, true);
    assert.equal(result.body.items[0].label, 'LIVE');
    const blob = JSON.stringify(result.body);
    assert.ok(!blob.includes(secret), 'secret must never appear in JSON body');
    assert.ok(!sawTokenInClient);
  }

  // Provider 429 → snapshot fallback still HTTP 200.
  {
    resetNewsApiState();
    const result = await handleNewsRequest({
      query: { symbol: 'TTWO' },
      env: { FINNHUB_API_KEY: 'another-secret-key-abcdef' },
      cwd: root,
      cache: new Map(),
      fetchImpl: async () => jsonResponse(429, { error: 'rate' }),
    });
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.demoMode, true);
    assert.equal(result.body.fallback, 'snapshot');
    assert.ok(result.body.items.length >= 1);
    assert.equal(result.body.provider_error.kind, 'rate_limit');
    assert.ok(!JSON.stringify(result.body).includes('another-secret-key-abcdef'));
  }

  // Cache hit avoids second fetch.
  {
    resetNewsApiState();
    let calls = 0;
    const cache = new Map();
    const env = { FINNHUB_API_KEY: 'cache-secret-key-12345678' };
    const fetchImpl = async () => {
      calls += 1;
      return jsonResponse(200, [
        {
          headline: 'Cached live',
          url: 'https://ir.take2games.com/',
          source: 'Test',
          datetime: 1700000000,
        },
      ]);
    };
    const first = await handleNewsRequest({
      query: { symbol: 'TTWO' },
      env,
      cwd: root,
      cache,
      now: 1_700_000_000_000,
      fetchImpl,
    });
    const second = await handleNewsRequest({
      query: { symbol: 'TTWO' },
      env,
      cwd: root,
      cache,
      now: 1_700_000_000_000 + 60_000,
      fetchImpl,
    });
    assert.equal(calls, 1);
    assert.equal(first.body.live, true);
    assert.equal(second.body.cached, true);
    assert.equal(second.body.items[0].headline, 'Cached live');
  }

  // Vercel handler shape + secret scrub.
  {
    resetNewsApiState();
    const handler = createVercelHandler({
      env: {},
      cwd: root,
      cache: new Map(),
    });
    const chunks = [];
    const res = {
      statusCode: 0,
      headers: {},
      setHeader(k, v) {
        this.headers[k] = v;
      },
      end(body) {
        chunks.push(body);
      },
    };
    await handler({ method: 'GET', url: '/api/news?symbol=AAPL' }, res);
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(chunks.join(''));
    assert.equal(body.demoMode, true);
    assert.ok(Array.isArray(body.items));
  }

  console.log('news-api tests OK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
