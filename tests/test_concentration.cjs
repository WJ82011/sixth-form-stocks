/* Offline check: largest marked holding −10% portfolio impact. No invented fills. */
const assert = require('node:assert/strict');

function concentrationFromHoldings(view, portfolio, shockPct = -10) {
  const rows = (view && view.holdings) || [];
  const priced = rows.filter((row) => Number.isFinite(row.valueUSD));
  const base = {
    status: 'withheld',
    shockPct,
    impactUSD: null,
    portfolioImpactPct: null,
    stressedTotalUSD: null,
  };
  if (!priced.length) return base;
  const largest = priced
    .slice()
    .sort((a, b) => b.valueUSD - a.valueUSD || String(a.symbol).localeCompare(String(b.symbol)))[0];
  const impact = largest.valueUSD * shockPct / 100;
  const total = Number.isFinite(view.recordedValueUSD)
    ? view.recordedValueUSD
    : Number.isFinite(portfolio?.totalValueUSD)
      ? portfolio.totalValueUSD
      : null;
  const complete = Boolean((view.complete ?? portfolio?.complete) && Number.isFinite(total) && total > 0);
  return {
    status: complete ? 'ok' : 'partial',
    shockPct,
    symbol: largest.symbol,
    holdingValueUSD: largest.valueUSD,
    impactUSD: impact,
    portfolioImpactPct: complete ? (impact / total) * 100 : null,
    stressedTotalUSD: complete ? total + impact : null,
  };
}

const complete = concentrationFromHoldings(
  {
    complete: true,
    recordedValueUSD: 12936.62,
    holdings: [
      { symbol: 'AAPL', valueUSD: 4182.24, sharePct: 32.33 },
      { symbol: 'TTWO', valueUSD: 3842.46, sharePct: 29.7 },
      { symbol: 'NVDA', valueUSD: 1249.12, sharePct: 9.66 },
    ],
  },
  { complete: true, totalValueUSD: 12936.62 },
  -10
);
assert.equal(complete.status, 'ok');
assert.equal(complete.symbol, 'AAPL');
assert.ok(Math.abs(complete.impactUSD - -418.224) < 1e-9);
assert.ok(Math.abs(complete.portfolioImpactPct - (-418.224 / 12936.62) * 100) < 1e-9);
assert.ok(Math.abs(complete.stressedTotalUSD - 12518.396) < 1e-9);

const withheld = concentrationFromHoldings({ complete: false, holdings: [{ symbol: 'AAA', valueUSD: null }] }, {});
assert.equal(withheld.status, 'withheld');
assert.equal(withheld.impactUSD, null);

const partial = concentrationFromHoldings(
  {
    complete: false,
    holdings: [
      { symbol: 'AAA', valueUSD: 1200 },
      { symbol: 'BBB', valueUSD: null },
    ],
  },
  { complete: false }
);
assert.equal(partial.status, 'partial');
assert.equal(partial.symbol, 'AAA');
assert.equal(partial.impactUSD, -120);
assert.equal(partial.portfolioImpactPct, null);

console.log('Concentration −10% largest-holding maths OK');
