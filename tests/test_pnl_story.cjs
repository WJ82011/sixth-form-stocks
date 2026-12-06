/* Offline check: practice portfolio P&L story maths. No invented fills. */
const assert = require('node:assert/strict');

function pnlStoryFromAccount(view, portfolio) {
  const p = portfolio || {};
  const compare = (view && view.comparison) || {};
  const complete = Boolean(p.complete ?? view?.complete);
  const realised = Number.isFinite(p.realisedUSD)
    ? p.realisedUSD
    : Number.isFinite(view?.realisedUSD)
      ? view.realisedUSD
      : 0;
  const unrealised = complete
    ? Number.isFinite(p.knownUnrealisedUSD)
      ? p.knownUnrealisedUSD
      : Number.isFinite(view?.unrealisedUSD)
        ? view.unrealisedUSD
        : null
    : null;
  let totalPnL = complete && Number.isFinite(p.gainAfterCashFlowsUSD) ? p.gainAfterCashFlowsUSD : null;
  if (totalPnL == null && complete && Number.isFinite(unrealised)) totalPnL = realised + unrealised;
  const totalReturnPct =
    compare.status === 'ok' && Number.isFinite(compare.modifiedDietzPct) ? compare.modifiedDietzPct : null;
  return {
    status: complete ? 'ok' : 'partial',
    label: 'HYPOTHETICAL',
    depositsUSD: Number.isFinite(p.depositsUSD) ? p.depositsUSD : 0,
    realisedUSD: realised,
    unrealisedUSD: unrealised,
    totalPnLUSD: totalPnL,
    totalReturnPct,
    totalReturnMethod: totalReturnPct == null ? null : 'modifiedDietz',
    day: (view && view.pnlStory && view.pnlStory.day) || {
      status: 'withheld',
      pnlUSD: null,
      returnPct: null,
    },
  };
}

const complete = pnlStoryFromAccount(
  {
    complete: true,
    realisedUSD: 0,
    unrealisedUSD: 2936.62,
    comparison: { status: 'unavailable' },
    pnlStory: {
      day: { status: 'withheld', pnlUSD: null, returnPct: null },
    },
  },
  {
    complete: true,
    depositsUSD: 10000,
    realisedUSD: 0,
    knownUnrealisedUSD: 2936.62,
    gainAfterCashFlowsUSD: 2936.62,
  }
);
assert.equal(complete.status, 'ok');
assert.equal(complete.label, 'HYPOTHETICAL');
assert.equal(complete.depositsUSD, 10000);
assert.equal(complete.realisedUSD, 0);
assert.ok(Math.abs(complete.unrealisedUSD - 2936.62) < 1e-9);
assert.ok(Math.abs(complete.totalPnLUSD - 2936.62) < 1e-9);
assert.equal(complete.totalReturnPct, null);
assert.equal(complete.day.status, 'withheld');
assert.equal(complete.day.returnPct, null);

const withDietz = pnlStoryFromAccount(
  {
    complete: true,
    comparison: { status: 'ok', modifiedDietzPct: 2 },
    pnlStory: {
      day: { status: 'ok', pnlUSD: 20, returnPct: 2 },
    },
  },
  {
    complete: true,
    depositsUSD: 1000,
    realisedUSD: 0,
    knownUnrealisedUSD: 20,
    gainAfterCashFlowsUSD: 20,
  }
);
assert.equal(withDietz.totalReturnPct, 2);
assert.equal(withDietz.totalReturnMethod, 'modifiedDietz');
assert.equal(withDietz.day.status, 'ok');
assert.equal(withDietz.day.pnlUSD, 20);
assert.equal(withDietz.day.returnPct, 2);

const incomplete = pnlStoryFromAccount(
  { complete: false, comparison: { status: 'withheld' } },
  { complete: false, depositsUSD: 5000, realisedUSD: 0 }
);
assert.equal(incomplete.status, 'partial');
assert.equal(incomplete.depositsUSD, 5000);
assert.equal(incomplete.unrealisedUSD, null);
assert.equal(incomplete.totalPnLUSD, null);
assert.equal(incomplete.totalReturnPct, null);

console.log('Practice portfolio P&L story maths OK');
