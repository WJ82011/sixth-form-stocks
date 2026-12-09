// Independent UTC exchange calendar / daylight-saving / 23/5 overnight tests; no network, no fake prices.
'use strict';
const assert = require('node:assert/strict');
const {
  marketSessionFor,
  usTicker,
  resolveVenue,
  supportsTwentyThreeFive,
} = require('../site/market-hours.js');

const test = (s, iso, state, opts) =>
  assert.equal(
    marketSessionFor(s, new Date(iso), opts).state,
    state,
    `${s} ${iso} expected ${state} got ${marketSessionFor(s, new Date(iso), opts).state}`
  );

// --- Classic calendar (before 23/5 start 2026-12-06 21:00 ET) ---
test('AAPL', '2026-11-02T14:29:00Z', 'premarket'); // UK GMT / New York EST
test('AAPL', '2026-11-02T14:30:00Z', 'open');
test('NVDA', '2026-11-02T20:59:00Z', 'open');
test('NVDA', '2026-11-02T21:00:00Z', 'afterhours');
test('AAPL', '2026-06-01T13:30:00Z', 'open'); // NY daylight savings
// Day after UK DST switches but US DST has not yet ended: NY remains EDT.
test('AAPL', '2026-10-30T13:30:00Z', 'open');
test('MSFT', '2026-07-03T14:00:00Z', 'closed'); // Independence holiday observed
test('AAPL', '2026-11-26T15:30:00Z', 'closed'); // Thanksgiving
test('AAPL', '2026-11-27T17:59:00Z', 'open'); // NYSE 1pm early close
test('AAPL', '2026-11-27T18:00:00Z', 'afterhours');
test('AAPL', '2026-11-27T21:59:00Z', 'afterhours'); // early-close AH through 16:59 ET
test('AAPL', '2026-11-27T22:00:00Z', 'closed'); // early-close AH ends 17:00 ET (not 20:00)
test('AAPL', '2026-12-24T17:30:00Z', 'open');
test('AAPL', '2026-12-24T18:00:00Z', 'afterhours');
test('AAPL', '2027-12-24T15:00:00Z', 'closed');
test('AAPL', '2028-07-03T16:59:00Z', 'open');
test('AAPL', '2028-07-03T17:00:00Z', 'afterhours');
test('AAPL', '2026-11-07T15:00:00Z', 'closed'); // Saturday
test('TSLA', '2029-03-02T16:00:00Z', 'unknown'); // stale calendar: don't guess
test('VOD.L', '2026-11-02T15:00:00Z', 'unknown');
test('7203.T', '2026-11-02T15:00:00Z', 'unknown');
test('BINANCE:BTCUSDT', '2026-11-02T15:00:00Z', 'unknown');
assert.equal(usTicker('BRK.B'), true);
assert.equal(usTicker('AAPL'), true);
assert.equal(usTicker('SHOP.TO'), false);
assert.match(
  marketSessionFor('NVDA', new Date('2026-11-02T14:30:00Z')).detail,
  /Scheduled regular US equity session/
);

// --- 23/5 Nasdaq / NYSE Arca (from Sunday 2026-12-06 21:00 ET) ---
const nasdaq = { exchange: 'Nasdaq' };
const arca = { exchange: 'NYSE Arca' };
const nyse = { exchange: 'NYSE' };

// Sunday reopen 21:00 ET (2026-12-06 → Monday trade date week).
test('AAPL', '2026-12-07T01:59:00Z', 'closed', nasdaq); // Sunday 20:59 ET
test('AAPL', '2026-12-07T02:00:00Z', 'overnight', nasdaq); // Sunday 21:00 ET
test('SPY', '2026-12-07T02:00:00Z', 'overnight', arca);
// NYSE does not follow Arca overnight.
test('IBM', '2026-12-07T02:00:00Z', 'closed', nyse);
// Venue unknown after 23/5 start: do not invent Overnight or Market closed.
test('AAPL', '2026-12-07T02:00:00Z', 'unknown');

// Overnight window mid-week 21:00–04:00 ET, separate from pre-market.
test('AAPL', '2026-12-09T02:30:00Z', 'overnight', nasdaq); // Tue 21:30 ET
test('AAPL', '2026-12-09T08:59:00Z', 'overnight', nasdaq); // Wed 03:59 ET
test('AAPL', '2026-12-09T09:00:00Z', 'premarket', nasdaq); // Wed 04:00 ET
test('AAPL', '2026-12-09T14:30:00Z', 'open', nasdaq); // Wed 09:30 ET regular
test('AAPL', '2026-12-09T21:00:00Z', 'afterhours', nasdaq); // Wed 16:00 ET
test('AAPL', '2026-12-10T00:59:00Z', 'afterhours', nasdaq); // Wed 19:59 ET
test('AAPL', '2026-12-10T01:00:00Z', 'sessionbreak', nasdaq); // Wed 20:00 ET break
test('AAPL', '2026-12-10T01:59:00Z', 'sessionbreak', nasdaq); // Wed 20:59 ET
test('AAPL', '2026-12-10T02:00:00Z', 'overnight', nasdaq); // Wed 21:00 ET
// Classic NYSE during the same overnight window stays closed (not Overnight).
test('IBM', '2026-12-10T02:00:00Z', 'closed', nyse);
test('IBM', '2026-12-10T01:30:00Z', 'closed', nyse);

// Friday close at 20:00 ET — no overnight until Sunday.
test('AAPL', '2026-12-12T00:59:00Z', 'afterhours', nasdaq); // Fri 19:59 ET
test('AAPL', '2026-12-12T01:00:00Z', 'closed', nasdaq); // Fri 20:00 ET
test('AAPL', '2026-12-12T03:00:00Z', 'closed', nasdaq); // Fri 22:00 ET
test('AAPL', '2026-12-13T15:00:00Z', 'closed', nasdaq); // Saturday

// Holiday daytime closed; Mon–Thu holiday evening overnight resumes 21:00 ET on 23/5.
// Christmas Day Friday 2026-12-25 — closed; resume Sunday 21:00.
test('AAPL', '2026-12-25T15:00:00Z', 'closed', nasdaq);
test('AAPL', '2026-12-28T02:00:00Z', 'overnight', nasdaq); // Sunday 21:00 ET after Christmas Friday
// MLK Day Monday 2027-01-18: daytime closed, overnight 21:00 Monday; no Sunday overnight before it.
test('AAPL', '2027-01-18T02:00:00Z', 'closed', nasdaq); // Sunday 21:00 before Monday holiday
test('AAPL', '2027-01-18T15:00:00Z', 'closed', nasdaq); // Monday holiday daytime
test('AAPL', '2027-01-19T02:00:00Z', 'overnight', nasdaq); // Monday 21:00 ET holiday evening

// Christmas Eve 2026-12-24 (Thu early close): NYSE Arca after-hours ends 17:00 ET;
// no overnight at 21:00 ET into Christmas Day. Nasdaq same; NYSE never overnight.
test('SPY', '2026-12-24T21:59:00Z', 'afterhours', arca); // Thu 16:59 ET
test('SPY', '2026-12-24T22:00:00Z', 'closed', arca); // Thu 17:00 ET · AH end
assert.match(
  marketSessionFor('SPY', new Date('2026-12-24T22:00:00Z'), arca).detail,
  /17:00 ET|ended 17:00/i
);
test('SPY', '2026-12-25T01:30:00Z', 'closed', arca); // Thu 20:30 ET · not SESSION BREAK
test('SPY', '2026-12-25T02:00:00Z', 'closed', arca); // Thu 21:00 ET · no overnight before Christmas
test('AAPL', '2026-12-25T02:00:00Z', 'closed', nasdaq); // Nasdaq · same Christmas Eve rule
test('IBM', '2026-12-25T02:00:00Z', 'closed', nyse); // classic NYSE · still closed
assert.notEqual(
  marketSessionFor('SPY', new Date('2026-12-25T02:00:00Z'), arca).state,
  'overnight'
);
assert.match(
  marketSessionFor('SPY', new Date('2026-12-25T02:00:00Z'), arca).detail,
  /no overnight session into the next US exchange holiday/i
);

// Early close still labels AFTER-HOURS (not Overnight) while AH is open.
test('AAPL', '2026-11-27T18:00:00Z', 'afterhours', nasdaq); // before 23/5 era
test('AAPL', '2027-11-26T18:00:00Z', 'afterhours', nasdaq); // early close Friday 2027 → afterhours
test('AAPL', '2027-11-26T22:00:00Z', 'closed', nasdaq); // early-close Friday AH ends 17:00 ET

// DST: US spring forward 2027-03-14; autumn back 2027-11-07.
test('AAPL', '2027-03-15T13:30:00Z', 'open', nasdaq); // Monday after spring forward · 09:30 EDT
test('AAPL', '2027-11-08T14:30:00Z', 'open', nasdaq); // Monday after fall back · 09:30 EST

assert.equal(supportsTwentyThreeFive('Nasdaq', Date.parse('2026-12-07T02:00:00Z')), true);
assert.equal(supportsTwentyThreeFive('NYSE', Date.parse('2026-12-07T02:00:00Z')), false);
assert.equal(supportsTwentyThreeFive('Nasdaq', Date.parse('2026-11-01T00:00:00Z')), false);
assert.equal(resolveVenue('AAPL', 'Nasdaq'), 'Nasdaq');

const overnight = marketSessionFor('AAPL', new Date('2026-12-09T05:00:00Z'), nasdaq);
assert.equal(overnight.state, 'overnight');
assert.equal(overnight.isOpen, false); // schedule ≠ feed; do not treat overnight as regular open
assert.match(overnight.detail, /separate from pre-market/i);
assert.notEqual(overnight.label, 'MARKET CLOSED');
assert.notEqual(overnight.label, 'LIVE');

const brk = marketSessionFor('AAPL', new Date('2026-12-10T01:30:00Z'), nasdaq);
assert.equal(brk.state, 'sessionbreak');
assert.match(brk.detail, /8–9 pm/i);

console.log(
  'Market hours: 24 calendar, DST, holiday, venue, early-close and 23/5 overnight checks passed'
);
