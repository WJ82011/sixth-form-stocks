/**
 * Thin CommonJS wrapper around site/market-hours.js for serverless quote honesty.
 * Falls back to "unknown" (never force STALE) if the calendar module is missing.
 */
'use strict';

let impl = null;
try {
  impl = require('../site/market-hours.js');
} catch {
  impl = null;
}

function marketSessionFor(symbol, date = new Date()) {
  if (impl && typeof impl.marketSessionFor === 'function') {
    return impl.marketSessionFor(symbol, date);
  }
  return {
    state: 'unknown',
    label: 'HOURS UNKNOWN',
    detail: 'Exchange calendar unavailable in this runtime.',
    isOpen: false,
    isSchedule: false,
  };
}

function usTicker(symbol) {
  if (impl && typeof impl.usTicker === 'function') return impl.usTicker(symbol);
  return false;
}

/**
 * Finnhub REST free quotes often keep the prior regular-session close overnight.
 * Only call that STALE when the regular US session is open and the stamp is old.
 */
function quoteFreshness(symbol, quoteTsSec, nowMs = Date.now()) {
  const ageSec = Math.floor(nowMs / 1000) - Number(quoteTsSec || 0);
  const session = marketSessionFor(symbol, new Date(nowMs));
  const aged = Number.isFinite(ageSec) && ageSec > 900;
  const stale = Boolean(session.isOpen && aged);
  let mode = 'live';
  let note = 'Latest Finnhub REST quote · short host cache · not a WebSocket tick';
  if (stale) {
    mode = 'stale';
    note = 'Provider quote is older than 15 minutes while the regular US session is open · not a live tick';
  } else if (session.state === 'overnight') {
    mode = 'live';
    note =
      'LIVE · CACHED last regular-session quote · Overnight session on schedule · Finnhub trade coverage not assumed · not a WebSocket tick';
  } else if (!session.isOpen && session.state !== 'unknown') {
    mode = 'live';
    note =
      'LIVE · CACHED last regular-session quote · US equities are ' +
      (session.label || 'outside the regular session') +
      ' · not a WebSocket tick';
  }
  return {
    stale,
    mode,
    session: session.state,
    sessionLabel: session.label,
    ageSec: Number.isFinite(ageSec) ? ageSec : null,
    note,
  };
}

module.exports = {
  marketSessionFor,
  usTicker,
  quoteFreshness,
};
