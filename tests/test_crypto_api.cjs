'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  handleCryptoRequest,
  resetCryptoApiState,
  validProduct,
  validRange,
  BOARD_PRODUCTS,
} = require('../lib/crypto-api');

const root = path.join(__dirname, '..');

async function main() {
  resetCryptoApiState();
  assert.equal(validProduct('btc-usd'), 'BTC-USD');
  assert.equal(validProduct('../etc'), '');
  assert.equal(validRange('1d'), '1D');
  assert.equal(validRange('9Y'), '');

  const snapQuote = await handleCryptoRequest({
    mode: 'quote',
    query: { product: 'BTC-USD' },
    env: {},
    cwd: root,
    now: Date.now(),
    fetchImpl: async () => {
      throw Object.assign(new Error('offline'), { status: 0 });
    },
  });
  assert.equal(snapQuote.statusCode, 200);
  assert.equal(snapQuote.body.demoMode, true);
  assert.equal(snapQuote.body.live, false);
  assert.ok(snapQuote.body.price > 0);
  assert.ok(String(snapQuote.body.source || snapQuote.body.notice || '').match(/DEMO|Bundled/i));

  const liveQuote = await handleCryptoRequest({
    mode: 'quote',
    query: { product: 'BTC-USD' },
    env: {},
    cwd: root,
    now: Date.now(),
    fetchImpl: async (url) => {
      assert.match(String(url), /api\.exchange\.coinbase\.com\/products\/BTC-USD\/ticker/);
      return {
        ok: true,
        json: async () => ({
          price: '64012.5',
          time: new Date().toISOString(),
        }),
      };
    },
  });
  assert.equal(liveQuote.statusCode, 200);
  assert.equal(liveQuote.body.live, true);
  assert.equal(liveQuote.body.demoMode, false);
  assert.equal(liveQuote.body.price, 64012.5);
  assert.match(liveQuote.body.source, /Coinbase/);

  const finnhubQuote = await handleCryptoRequest({
    mode: 'quote',
    query: { product: 'ETH-USD' },
    env: { FINNHUB_API_KEY: 'test-key-not-real' },
    cwd: root,
    now: Date.now(),
    fetchImpl: async (url) => {
      if (String(url).includes('coinbase')) {
        return { ok: false, status: 503, json: async () => ({}) };
      }
      assert.match(String(url), /finnhub\.io\/api\/v1\/quote/);
      assert.ok(!String(url).includes('test-key-not-real') || String(url).includes('token='));
      return {
        ok: true,
        json: async () => ({ c: 3120.4, pc: 3100, t: Math.floor(Date.now() / 1000) }),
      };
    },
  });
  assert.equal(finnhubQuote.body.live, true);
  assert.equal(finnhubQuote.body.price, 3120.4);
  assert.match(finnhubQuote.body.source, /Finnhub/);
  assert.ok(!JSON.stringify(finnhubQuote.body).includes('test-key-not-real'));

  const nowSec = Math.floor(Date.now() / 1000);
  const step = 300;
  const end = Math.floor(nowSec / step) * step;
  const start = end - 288 * step;
  const candleRows = [];
  for (let stamp = start; stamp < end; stamp += step) {
    candleRows.push([stamp, 100, 110, 102, 105, 1.5]);
  }
  const liveChart = await handleCryptoRequest({
    mode: 'chart',
    query: { product: 'BTC-USD', range: '1D' },
    env: {},
    cwd: root,
    now: end * 1000,
    fetchImpl: async () => ({ ok: true, json: async () => candleRows }),
  });
  assert.equal(liveChart.statusCode, 200);
  assert.equal(liveChart.body.live, true);
  assert.ok(liveChart.body.points.length >= 2);

  const demoChartMissing = await handleCryptoRequest({
    mode: 'chart',
    query: { product: 'BTC-USD', range: '1Y' },
    env: {},
    cwd: root,
    now: Date.now(),
    fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({}) }),
  });
  assert.equal(demoChartMissing.statusCode, 200);
  assert.equal(demoChartMissing.body.demoMode, true);
  assert.ok(demoChartMissing.body.points?.length >= 2);
  assert.ok(demoChartMissing.body.servedRange || demoChartMissing.body.notice);

  const board = await handleCryptoRequest({
    mode: 'board',
    query: {},
    env: {},
    cwd: root,
    now: Date.now(),
    fetchImpl: async (url) => {
      if (String(url).includes('/ticker')) {
        const product = String(url).match(/products\/([A-Z0-9-]+)\//)?.[1];
        return {
          ok: true,
          json: async () => ({ price: '12.5', time: new Date().toISOString(), product }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    },
  });
  assert.equal(board.statusCode, 200);
  assert.equal(board.body.live, true);
  assert.equal(board.body.rows.length, BOARD_PRODUCTS.length);

  assert.ok(fs.existsSync(path.join(root, 'api/crypto-quote.js')));
  assert.ok(fs.existsSync(path.join(root, 'api/crypto-chart.js')));
  assert.ok(fs.existsSync(path.join(root, 'api/crypto-board.js')));
  const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  assert.ok(vercel.functions['api/crypto-quote.js']);
  assert.ok(vercel.rewrites?.some((row) => row.source === '/api/v3/crypto-quote'));
  const cloud = fs.readFileSync(path.join(root, 'site/cloud-host.js'), 'utf8');
  assert.ok(cloud.includes('tryLiveCryptoApi'));
  const crypto38 = fs.readFileSync(path.join(root, 'site/crypto38.js'), 'utf8');
  assert.ok(crypto38.includes("readyState==='loading'"), 'crypto38 mounts after lazy load');
  assert.ok(crypto38.includes('DEMO DATA · bundled snapshot'));
  assert.ok(crypto38.includes('LIVE ·'));
  const crypto57 = fs.readFileSync(path.join(root, 'site/crypto57.js'), 'utf8');
  assert.ok(crypto57.includes("readyState==='loading'"), 'crypto57 mounts after lazy load');

  console.log('crypto API tests OK');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
