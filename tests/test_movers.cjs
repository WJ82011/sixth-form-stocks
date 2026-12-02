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

/* Session vs open — honest 1h stand-in */
const sessionOk = M.changeFromSession(
  { c: 105, o: 100, pc: 98, t: Math.floor((now - 30_000) / 1000), live: true },
  now,
  { requireLive: true }
);
assert.equal(sessionOk.usable, true);
assert.ok(Math.abs(sessionOk.change - 5) < 1e-9);
assert.equal(sessionOk.basis, 'session_open');
assert.equal(
  M.changeFromSession({ c: 105, o: 100, live: false, demoMode: true }, now, { requireLive: true }).usable,
  false,
  'demo/live=false rejected when requireLive'
);
assert.equal(
  M.changeFromSession({ c: 105, pc: 100, t: Math.floor((now - 30_000) / 1000) }, now).usable,
  false,
  'missing open rejected'
);
const fabricated = { c: 100, o: 99.7, h: 101.5, l: 98.4, pc: 99, t: Math.floor(now / 1000), live: true };
assert.equal(M.isFabricatedSnapshotOpen(fabricated), true);
assert.equal(M.changeFromSession(fabricated, now, { requireLive: true }).usable, false, 'fabricated snapshot open rejected');

/* 1h resolve priority: trades > session > demo tape */
const demoTape = [
  { t: now - 40 * 60_000, p: 50 },
  { t: now - 5 * 60_000, p: 80 },
];
const liveTrades = [
  { t: now - 45 * 60_000, p: 200 },
  { t: now - 3 * 60_000, p: 210 },
];
const liveQuote = { c: 110, o: 100, pc: 99, t: Math.floor((now - 20_000) / 1000), live: true };

const preferTrades = M.resolveHourMove(
  { liveEvents: liveTrades, liveQuotes: true, quote: liveQuote, demoEvents: demoTape },
  now
);
assert.equal(preferTrades.hourSource, 'trades');
assert.ok(Math.abs(preferTrades.change - 5) < 1e-9);

const preferSession = M.resolveHourMove(
  { liveEvents: [{ t: now - 1000, p: 100 }], liveQuotes: true, quote: liveQuote, demoEvents: demoTape },
  now
);
assert.equal(preferSession.hourSource, 'session');
assert.ok(Math.abs(preferSession.change - 10) < 1e-9);

const preferDemo = M.resolveHourMove(
  { liveEvents: [], liveQuotes: false, quote: liveQuote, demoEvents: demoTape },
  now
);
assert.equal(preferDemo.hourSource, 'demo');
assert.ok(Math.abs(preferDemo.change - 60) < 1e-9);

const unavailable = M.resolveHourMove({ liveEvents: [], liveQuotes: true, quote: { c: 10, pc: 9 }, demoEvents: [] }, now);
assert.equal(unavailable.usable, false);
assert.equal(unavailable.hourSource, null);

/* Honesty badges for 1h ranking board */
const honestyTrades = M.hourHonesty({ trades: 4, session: 0, demo: 0 });
assert.equal(honestyTrades.mode, 'live');
assert.match(honestyTrades.sourceLabel, /LIVE TRADES/);
assert.doesNotMatch(honestyTrades.sourceLabel, /DEMO/);

const honestySession = M.hourHonesty({ trades: 0, session: 12, demo: 0 });
assert.equal(honestySession.mode, 'session');
assert.match(honestySession.sourceLabel, /SESSION · LIVE/);
assert.doesNotMatch(honestySession.sourceLabel, /1h candle|LIVE 1H/i);
assert.match(honestySession.notice, /Not a true 1-hour candle/i);

const honestySessionOnly = M.hourHonesty({ trades: 0, session: 8, demo: 0 });
assert.equal(honestySessionOnly.mode, 'session');
assert.equal(honestySessionOnly.sourceLabel, 'SESSION · LIVE · vs open');
assert.match(honestySessionOnly.notice, /Not a true 1-hour candle/i);
assert.doesNotMatch(honestySessionOnly.sourceLabel, /DEMO/);

const honestyDemo = M.hourHonesty({ trades: 0, session: 0, demo: 5 });
assert.equal(honestyDemo.mode, 'demo');
assert.match(honestyDemo.sourceLabel, /DEMO TAPE/);

const honestyNone = M.hourHonesty({ trades: 0, session: 0, demo: 0 });
assert.equal(honestyNone.mode, 'snapshot');
assert.match(honestyNone.sourceLabel, /UNAVAILABLE/);

/* Rank 1h session movers — largest rises/falls, unused rows ignored */
const rankedHour = M.rankMovers(
  [
    { symbol: 'AAA', usable: true, change: 3.2, hourSource: 'session' },
    { symbol: 'BBB', usable: true, change: -4.1, hourSource: 'session' },
    { symbol: 'CCC', usable: true, change: 7.5, hourSource: 'session' },
    { symbol: 'DDD', usable: true, change: -1.2, hourSource: 'demo' },
    { symbol: 'EEE', usable: false, change: 99, hourSource: null },
    { symbol: 'FFF', usable: true, change: 0, hourSource: 'session' },
  ],
  2
);
assert.deepEqual(rankedHour.gainers.map((r) => r.symbol), ['CCC', 'AAA']);
assert.deepEqual(rankedHour.losers.map((r) => r.symbol), ['BBB', 'DDD']);
assert.equal(rankedHour.available, 5);

const boardHour = M.board({
  universe: 6,
  asOf: now,
  limit: 2,
  windows: {
    '1h': {
      label: '1 hour',
      ...honestySession,
      rows: [
        { symbol: 'NVDA', usable: true, change: 2.5, hourSource: 'session' },
        { symbol: 'AAPL', usable: true, change: -1.1, hourSource: 'session' },
        { symbol: 'MSFT', usable: true, change: 0.4, hourSource: 'session' },
      ],
    },
    '1d': { rows: [], mode: 'live', sourceLabel: 'LIVE · CACHED' },
    '1m': { rows: [], mode: 'snapshot' },
    '1y': { rows: [], mode: 'snapshot' },
  },
});
assert.equal(boardHour.windows['1h'].mode, 'session');
assert.match(boardHour.windows['1h'].sourceLabel, /SESSION · LIVE/);
assert.equal(boardHour.windows['1h'].gainers[0].symbol, 'NVDA');
assert.equal(boardHour.windows['1h'].losers[0].symbol, 'AAPL');
assert.equal(boardHour.windows['1h'].gainers.length, 2);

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
const honestySessionFlag = M.honestyMode({ session: true });
assert.equal(honestySessionFlag.mode, 'session');
assert.match(honestySessionFlag.sourceLabel, /SESSION · LIVE/);

console.log('movers board math · quotes · session · bars · tape · 1h honesty PASS');
