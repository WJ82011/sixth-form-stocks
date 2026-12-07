'use strict';

/**
 * Phase 2 slice 2 — public /api/news fresh · stale · missing offline coverage.
 * Keeps browser cloud-host news fallback untouched; this only exercises lib/news-api.js.
 */
const assert = require('node:assert/strict');
const path = require('node:path');
const news = require('../lib/news-api');

const root = path.resolve(__dirname, '..');
const NOW = Date.parse('2026-12-07T12:00:00Z');

async function main() {
  news.resetNewsApiState();

  // Missing key → labelled DEMO DATA from snapshot (no provider call).
  const missing = await news.handleNewsRequest({
    cwd: root,
    env: {},
    now: NOW,
    fetchImpl: () => {
      throw new Error('Unexpected provider call on missing-key path');
    },
  });
  assert.equal(missing.statusCode, 200);
  assert.equal(missing.body.demoMode, true);
  assert.equal(missing.body.live, false);
  assert.equal(missing.body.mode, 'snapshot');
  assert.equal(missing.body.label, 'DEMO DATA');
  assert.match(String(missing.body.notice || ''), /DEMO DATA|snapshot/i);
  assert.ok(Array.isArray(missing.body.items));
  assert.ok(missing.body.items.length > 0, 'snapshot must supply demo headlines');
  assert.ok(missing.body.items.every((item) => item.demo === true || /DEMO/i.test(item.label || '')));

  // Fresh live response is cached inside TTL.
  const cache = new Map();
  let fetches = 0;
  const liveFetch = async () => {
    fetches += 1;
    return {
      ok: true,
      json: async () => [
        {
          headline: 'Fresh Finnhub headline',
          source: 'Finnhub',
          datetime: Math.floor(NOW / 1000),
          url: 'https://example.com/fresh',
        },
      ],
    };
  };
  const fresh = await news.handleNewsRequest({
    cwd: root,
    env: { FINNHUB_API_KEY: 'test-key-not-real' },
    now: NOW,
    cache,
    fetchImpl: liveFetch,
  });
  assert.equal(fresh.statusCode, 200);
  assert.equal(fresh.body.live, true);
  assert.equal(fresh.body.demoMode, false);
  assert.equal(fresh.body.label, 'LIVE');
  assert.equal(fresh.body.cached, false);
  assert.equal(fetches, 1);
  assert.ok(fresh.body.items.some((item) => /Fresh Finnhub/.test(item.headline || item.title || '')));

  const withinTtl = await news.handleNewsRequest({
    cwd: root,
    env: { FINNHUB_API_KEY: 'test-key-not-real' },
    now: NOW + news.CACHE_TTL_MS - 1_000,
    cache,
    fetchImpl: liveFetch,
  });
  assert.equal(withinTtl.body.cached, true);
  assert.equal(withinTtl.body.live, true);
  assert.equal(withinTtl.body.demoMode, false);
  assert.ok(withinTtl.body.items.every((item) => item.cached === true));
  assert.equal(fetches, 1, 'fresh cache hit must not re-fetch');

  // Stale cache (past TTL) refetches.
  const stale = await news.handleNewsRequest({
    cwd: root,
    env: { FINNHUB_API_KEY: 'test-key-not-real' },
    now: NOW + news.CACHE_TTL_MS + 1_000,
    cache,
    fetchImpl: liveFetch,
  });
  assert.equal(stale.body.cached, false);
  assert.equal(stale.body.live, true);
  assert.equal(fetches, 2, 'stale entry must refresh');

  // Provider failure → snapshot DEMO fallback (cloud-host still remains for browser).
  const failed = await news.handleNewsRequest({
    cwd: root,
    env: { FINNHUB_API_KEY: 'test-key-not-real' },
    now: NOW + news.CACHE_TTL_MS * 3,
    cache: new Map(),
    fetchImpl: async () => {
      throw new Error('Simulated Finnhub outage');
    },
  });
  assert.equal(failed.statusCode, 200);
  assert.equal(failed.body.demoMode, true);
  assert.equal(failed.body.live, false);
  assert.equal(failed.body.fallback, 'snapshot');
  assert.equal(failed.body.label, 'DEMO DATA');
  assert.match(String(failed.body.notice || ''), /DEMO DATA|snapshot/i);

  // Caps / honesty locks for this slice.
  assert.equal(news.CACHE_TTL_MS, 600_000);
  console.log('Phase 2 /api/news fresh·stale·missing cache contracts passed');
}

module.exports = main();
if (require.main === module) {
  module.exports.catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
