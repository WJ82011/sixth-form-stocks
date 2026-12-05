'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');

const overview = require(path.join(__dirname, '..', 'site', 'home-market-overview.js'));

function row(symbol, price, previousClose, iso, name) {
  return { symbol, name: name || symbol, price, previousClose, quoteTime: Date.parse(iso) };
}

const duringDay = Date.parse('2026-11-18T16:00:00Z'); // 11:00 New York
const beforeOpen = Date.parse('2026-11-18T12:00:00Z'); // 07:00 New York

{
  const result = overview.buildMarketOverview([
    row('AAPL', 101, 100, '2026-11-18T15:30:00Z'),
    row('MSFT', 98, 100, '2026-11-18T15:20:00Z'),
    row('KO', 100, 100, '2026-11-18T15:10:00Z')
  ], duringDay, { demoMode: true, quoteSource: 'live' });
  assert.equal(result.window.label, 'Today so far');
  assert.equal(result.count, 3);
  assert.equal(result.up, 1);
  assert.equal(result.down, 1);
  assert.equal(result.flat, 1);
  assert.equal(result.honesty, 'LIVE·CACHED');
  assert.equal(result.gainers[0].symbol, 'AAPL');
  assert.equal(result.losers[0].symbol, 'MSFT');
  assert.match(result.paragraph.text, /Today so far/);
  assert.match(result.paragraph.text, /AAPL/);
  assert.match(result.paragraph.text, /MSFT/);
  assert.match(result.paragraph.text, /LIVE·CACHED/);
  assert.match(result.paragraph.text, /never invented ticks/);
}

{
  const result = overview.buildMarketOverview([
    row('NVDA', 101, 100, '2026-11-17T21:00:00Z'),
    row('AMD', 102, 100, '2026-11-17T20:40:00Z')
  ], beforeOpen, { demoMode: true });
  assert.equal(result.window.label, 'Yesterday close');
  assert.equal(result.count, 2);
  assert.equal(result.honesty, 'DEMO');
  assert.match(result.paragraph.text, /Yesterday close/);
  assert.match(result.paragraph.text, /AMD/);
}

{
  const result = overview.buildMarketOverview([], duringDay);
  assert.equal(result.window.label, 'Awaiting usable watchlist quotes');
  assert.equal(result.count, 0);
  assert.match(result.paragraph.text, /No usable watchlist comparisons/);
}

{
  assert.equal(overview.honestyLabel({ quoteSource: 'live' }), 'LIVE·CACHED');
  assert.equal(overview.honestyLabel({ demoMode: true }), 'DEMO');
  assert.equal(overview.honestyLabel({ snapshot: true }), 'SNAPSHOT');
}

{
  const q = overview.pickQuote([], 'seed-one');
  assert.ok(q.fallback, 'empty quote list should use fallback pool');
  assert.ok(q.author && q.text && q.source);
}

{
  const q = overview.pickQuote([{ text: 'Stay patient.', author: 'Example Author', source: 'Example Source' }], 'seed-two');
  assert.equal(q.fallback, false);
  assert.equal(q.author, 'Example Author');
}

console.log('test_home_market_overview: ok');
