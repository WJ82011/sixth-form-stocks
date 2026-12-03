/* Unit tests for serverless movers helper — synthetic fixtures only. */
'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');

const root = path.join(__dirname, '..');
const {
  handleMoversRequest,
  resetMoversApiState,
  sessionsBefore,
  holidays,
  snapshotAsOfDay,
  normalizeGrouped,
  changeFromBars,
  rankMovers,
  CACHE_TTL_MS,
} = require(path.join(root, 'lib/movers-api.js'));
const { loadSnapshot } = require(path.join(root, 'lib/quotes-api.js'));

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return body;
    },
  };
}

function groupedPayload(day, closes) {
  const dayMs = Date.parse(`${day}T00:00:00.000Z`);
  return {
    status: 'OK',
    adjusted: true,
    results: Object.entries(closes).map(([T, c]) => ({
      T,
      t: dayMs + 14 * 3600_000,
      o: c - 1,
      h: c + 1,
      l: c - 2,
      c,
      v: 1_000_000,
    })),
  };
}

async function main() {
  resetMoversApiState();
  assert.ok(CACHE_TTL_MS >= 3_600_000);

  const h2026 = holidays(2026);
  assert.ok(h2026.has('2026-01-01'));
  assert.ok(h2026.has('2026-07-03') || h2026.has('2026-07-04'));

  const sessions = sessionsBefore('2026-12-03', 30);
  assert.ok(sessions.length >= 20);
  assert.equal(sessions[0], '2026-12-02');
  assert.ok(!sessions.includes('2026-11-28')); // Saturday
  assert.ok(!sessions.includes('2026-11-26')); // Thanksgiving 2026 is Thu 26 Nov

  const snap = loadSnapshot(root);
  const asOf = snapshotAsOfDay(snap);
  assert.ok(asOf && /^\d{4}-\d{2}-\d{2}$/.test(asOf));

  const bars = {
    t: [1_700_000_000, 1_700_086_400, 1_700_172_800],
    c: [100, 110, 121],
  };
  const move = changeFromBars(bars, 10 * 86400_000, 1_700_172_800_000);
  assert.equal(move.usable, true);
  assert.ok(Math.abs(move.change - 21) < 1e-6);

  const ranked = rankMovers(
    [
      { symbol: 'AAA', usable: true, change: 5 },
      { symbol: 'BBB', usable: true, change: -3 },
      { symbol: 'CCC', usable: true, change: 8 },
    ],
    2
  );
  assert.equal(ranked.gainers[0].symbol, 'CCC');
  assert.equal(ranked.losers[0].symbol, 'BBB');

  {
    const result = await handleMoversRequest({
      env: {},
      cwd: root,
      now: Date.parse('2026-12-03T18:00:00.000Z'),
    });
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.live, false);
    assert.equal(result.body.demoMode, true);
    assert.match(result.body.label, /SNAPSHOT/);
    assert.ok(result.body.asOf);
    assert.match(result.body.windows['1m'].sourceLabel, /SNAPSHOT/);
    assert.match(result.body.windows['1m'].sourceLabel, /as of/i);
    assert.ok(result.body.windows['1m'].available > 50);
    assert.ok(result.body.windows['1y'].available > 50);
    const blob = JSON.stringify(result.body);
    assert.ok(!blob.includes('sk_'));
  }

  {
    resetMoversApiState();
    const now = Date.parse('2026-12-03T18:00:00.000Z');
    const latest = '2026-12-02';
    const month = sessionsBefore('2026-12-03', 22)[21];
    const year = sessionsBefore('2026-12-03', 253)[252];
    const wanted = new Set(Object.keys(snap.dailyBars || {}).slice(0, 40));
    // Ensure a few names with distinct moves.
    const latestCloses = {};
    const monthCloses = {};
    const yearCloses = {};
    let i = 0;
    for (const sym of wanted) {
      latestCloses[sym] = 100 + (i % 7);
      monthCloses[sym] = 90 + (i % 5);
      yearCloses[sym] = 70 + (i % 9);
      i += 1;
    }
    latestCloses.AAPL = 200;
    monthCloses.AAPL = 100;
    yearCloses.AAPL = 50;
    latestCloses.MSFT = 80;
    monthCloses.MSFT = 100;
    yearCloses.MSFT = 160;

    const fetchImpl = async (url) => {
      const text = String(url);
      if (text.includes(`/stocks/${latest}`)) return jsonResponse(200, groupedPayload(latest, latestCloses));
      if (text.includes(`/stocks/${month}`)) return jsonResponse(200, groupedPayload(month, monthCloses));
      if (text.includes(`/stocks/${year}`)) return jsonResponse(200, groupedPayload(year, yearCloses));
      return jsonResponse(404, { status: 'NOT_FOUND' });
    };

    const result = await handleMoversRequest({
      env: { MASSIVE_API_KEY: 'test-massive-key-not-real' },
      cwd: root,
      now,
      fetchImpl,
    });
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.live, true);
    assert.equal(result.body.provider, 'massive');
    assert.equal(result.body.demoMode, false);
    assert.match(result.body.windows['1m'].sourceLabel, /LIVE · CACHED/);
    assert.match(result.body.windows['1y'].sourceLabel, /LIVE · CACHED/);
    assert.ok(result.body.windows['1m'].gainers.some((r) => r.symbol === 'AAPL'));
    assert.ok(result.body.windows['1m'].losers.some((r) => r.symbol === 'MSFT'));
    const blob = JSON.stringify(result.body);
    assert.ok(!blob.includes('test-massive-key-not-real'));
  }

  {
    resetMoversApiState();
    const result = await handleMoversRequest({
      env: { MASSIVE_API_KEY: 'test-massive-key-not-real' },
      cwd: root,
      now: Date.parse('2026-12-03T18:00:00.000Z'),
      fetchImpl: async () => jsonResponse(429, { status: 'ERROR', error: 'rate limited' }),
    });
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.live, false);
    assert.match(result.body.label, /SNAPSHOT/);
    assert.equal(result.body.provider_error.kind, 'massive_rate_limit');
  }

  {
    const day = '2026-12-01';
    const payload = groupedPayload(day, { AAPL: 190, ZZBAD: 1 });
    payload.results.push({ T: 'AAPL', t: Date.parse(`${day}T00:00:00.000Z`), o: 1, h: 2, l: 1, c: 1.5, v: 1 });
    const found = normalizeGrouped(payload, day, new Set(['AAPL', 'MSFT']));
    assert.ok(found.AAPL);
    assert.equal(found.AAPL.c, 190);
    assert.equal(found.MSFT, undefined);
  }

  console.log('test_movers_api.cjs: ok');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
