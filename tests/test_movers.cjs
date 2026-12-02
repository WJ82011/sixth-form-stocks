/* Synthetic fixtures only. No market data, network, or API keys. */
const assert = require('node:assert/strict');
const path = require('node:path');
const M = require(path.join(__dirname, '../site/movers.js'));

const now = Date.UTC(2026, 11, 2, 18, 0, 0); // 2 Dec 2026 18:00 UTC
const HOUR = 3600000;
const DAY = 86400000;

assert.ok(Math.abs(M.pctChange(100, 110) - 10) < 1e-9);
assert.ok(Math.abs(M.pctChange(200, 100) - -50) < 1e-9);
assert.equal(M.pctChange(0, 10), null);

const quoteOk = M.changeFromQuote({ c: 110, pc: 100, t: Math.floor((now - 60_000) / 1000) }, now);
assert.equal(quoteOk.usable, true);
assert.ok(Math.abs(quoteOk.change - 10) < 1e-9);
assert.equal(M.changeFromQuote({ c: 110, pc: 0 }, now).usable, false);
assert.equal(M.changeFromQuote({ c: 110, pc: 100, dp: 9.5, t: Math.floor((now - 60_000) / 1000) }, now).change, 9.5);
assert.equal(M.changeFromQuote({ c: 110, pc: 100, t: Math.floor((now - 4 * DAY) / 1000) }, now).usable, false, 'stale quote rejected');

const bars = {
  t: [
    Math.floor((now - 400 * DAY) / 1000),
    Math.floor((now - 40 * DAY) / 1000),
    Math.floor((now - 20 * DAY) / 1000),
    Math.floor((now - DAY) / 1000),
  ],
  c: [50, 80, 90, 100],
};
const month = M.changeFromBars(bars, 30 * DAY, now);
assert.equal(month.usable, true);
assert.ok(Math.abs(month.change - ((100 / 90) - 1) * 100) < 1e-9);

const year = M.changeFromBars(bars, 365 * DAY, now);
assert.equal(year.usable, true);
assert.ok(year.points >= 3);

const staleNow = now + 20 * DAY;
const anchored = M.changeFromBars(bars, 30 * DAY, staleNow);
assert.equal(anchored.usable, true);
assert.equal(anchored.anchoredToLastClose, true, 'stale snapshot anchors to last close');

assert.equal(M.changeFromBars({ t: [1], c: [1] }, DAY, now).usable, false);

const tape = [
  { t: now - 50 * 60_000, p: 100 },
  { t: now - 10 * 60_000, p: 103 },
  { t: now - 2 * 60_000, p: 105 },
];
const hour = M.changeFromTape(tape, HOUR, now);
assert.equal(hour.usable, true);
assert.ok(Math.abs(hour.change - 5) < 1e-9);
assert.equal(M.changeFromTape([{ t: now - 1000, p: 100 }], HOUR, now).usable, false);
assert.equal(M.changeFromTape([{ t: now - 2 * HOUR, p: 100 }, { t: now - 90 * 60_000, p: 120 }], HOUR, now).usable, false, 'prints outside hour ignored');

const ranked = M.rankMovers([
  { symbol: 'AAA', usable: true, change: 12 },
  { symbol: 'BBB', usable: true, change: -8 },
  { symbol: 'CCC', usable: true, change: 4 },
  { symbol: 'DDD', usable: true, change: -15 },
  { symbol: 'EEE', usable: false, change: 99 },
  { symbol: 'FFF', usable: true, change: 0 },
], 2);
assert.deepEqual(ranked.gainers.map((r) => r.symbol), ['AAA', 'CCC']);
assert.deepEqual(ranked.losers.map((r) => r.symbol), ['DDD', 'BBB']);
assert.equal(ranked.available, 5);
assert.equal(ranked.flat, 1);

const board = M.board({
  universe: 4,
  asOf: now,
  limit: 1,
  windows: {
    '1d': {
      label: '1 day',
      sourceLabel: 'LIVE · CACHED',
      mode: 'live',
      rows: [
        { symbol: 'AAPL', usable: true, change: 2 },
        { symbol: 'MSFT', usable: true, change: -1 },
      ],
    },
    '1h': { rows: [], sourceLabel: 'DEMO TAPE', mode: 'demo' },
    '1m': { rows: [{ symbol: 'NVDA', usable: true, change: 20 }], mode: 'snapshot' },
    '1y': { rows: [{ symbol: 'NVDA', usable: true, change: -30 }], mode: 'snapshot' },
  },
});
assert.equal(board.windows['1d'].gainers[0].symbol, 'AAPL');
assert.equal(board.windows['1d'].losers[0].symbol, 'MSFT');
assert.equal(board.windows['1d'].mode, 'live');
assert.equal(board.windows['1h'].sourceLabel, 'DEMO TAPE');
assert.equal(board.windows['1m'].gainers[0].symbol, 'NVDA');
assert.equal(board.windows['1y'].losers[0].symbol, 'NVDA');

const honestyLive = M.honestyMode({ live: true });
assert.equal(honestyLive.mode, 'live');
assert.match(honestyLive.sourceLabel, /LIVE/);
const honestyTape = M.honestyMode({ demoTape: true });
assert.equal(honestyTape.mode, 'demo');
assert.match(honestyTape.sourceLabel, /DEMO TAPE/);
const honestySnap = M.honestyMode({});
assert.equal(honestySnap.mode, 'snapshot');
assert.match(honestySnap.sourceLabel, /SNAPSHOT/);

console.log('movers board math · quotes · bars · tape · honesty PASS');
