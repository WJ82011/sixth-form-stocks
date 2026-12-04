'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');

const overview = require(path.join(__dirname, '..', 'site', 'home-market-overview.js'));

function row(price, previousClose, iso) {
  return { price, previousClose, quoteTime: Date.parse(iso) };
}

const duringDay = Date.parse('2026-11-18T16:00:00Z'); // 11:00 New York
const beforeOpen = Date.parse('2026-11-18T12:00:00Z'); // 07:00 New York

{
  const result = overview.buildMarketOverview([
    row(101, 100, '2026-11-18T15:30:00Z'),
    row(98, 100, '2026-11-18T15:20:00Z'),
    row(100, 100, '2026-11-18T15:10:00Z')
  ], duringDay);
  assert.equal(result.window.label, 'Today so far');
  assert.equal(result.count, 3);
  assert.equal(result.up, 1);
  assert.equal(result.down, 1);
  assert.equal(result.flat, 1);
}

{
  const result = overview.buildMarketOverview([
    row(101, 100, '2026-11-17T21:00:00Z'),
    row(102, 100, '2026-11-17T20:40:00Z')
  ], beforeOpen);
  assert.equal(result.window.label, 'Yesterday close');
  assert.equal(result.count, 2);
}

{
  const result = overview.buildMarketOverview([], duringDay);
  assert.equal(result.window.label, 'Awaiting usable watchlist quotes');
  assert.equal(result.count, 0);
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
