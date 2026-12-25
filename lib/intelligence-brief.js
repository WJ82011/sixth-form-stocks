/**
 * Unified Market Desk Intelligence company brief.
 * Authentic fields only — missing stays Unavailable / null. Never invents ticks or fundamentals.
 */
'use strict';

function finiteNumber(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function dayIsoFromMs(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return null;
  try {
    return new Date(n).toISOString().slice(0, 10);
  } catch {
    return null;
  }
}

function dayIsoFromSec(sec) {
  const n = Number(sec);
  if (!Number.isFinite(n) || n <= 0) return null;
  return dayIsoFromMs(n * 1000);
}

function snapshotAsOfDay(snapshot) {
  if (snapshot?.heatmap?.end && /^\d{4}-\d{2}-\d{2}$/.test(String(snapshot.heatmap.end))) {
    return String(snapshot.heatmap.end);
  }
  if (snapshot?.generated && /^\d{4}-\d{2}-\d{2}/.test(String(snapshot.generated))) {
    return String(snapshot.generated).slice(0, 10);
  }
  return null;
}

function screenerRow(snapshot, sym) {
  const rows = snapshot?.screener?.rows;
  if (!Array.isArray(rows)) return null;
  return rows.find((row) => String(row?.symbol || '').toUpperCase() === sym) || null;
}

function snapshotQuote(snapshot, sym) {
  const q = snapshot?.quotes?.[sym];
  if (!q || typeof q !== 'object') return null;
  const price = finiteNumber(q.c);
  const previous = finiteNumber(q.pc);
  if (price == null) return null;
  const changePct =
    previous != null && previous > 0 ? ((price / previous - 1) * 100) : finiteNumber(q.dp);
  return {
    price,
    previousClose: previous,
    changePct,
    asOf: finiteNumber(q.t) != null && Number(q.t) > 1e11 ? Number(q.t) : finiteNumber(q.t) != null ? Number(q.t) * 1000 : null,
  };
}

function nextCalendarEvent(snapshot, sym, nowMs) {
  const events = snapshot?.calendar?.events;
  if (!Array.isArray(events)) return null;
  const today = dayIsoFromMs(nowMs) || '1970-01-01';
  const upcoming = events
    .filter((ev) => String(ev?.symbol || '').toUpperCase() === sym)
    .filter((ev) => {
      const status = String(ev?.status || '').toLowerCase();
      if (status === 'cancelled' || status === 'completed') return false;
      const day = String(ev?.date || '');
      return /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= today;
    })
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const row = upcoming[0];
  if (!row) return null;
  return {
    title: row.title || null,
    date: row.date || null,
    status: row.status || null,
    source: row.source || 'Portfolio calendar',
    note: row.note || null,
    honesty: String(row.source || '').toLowerCase().includes('demo') ? 'DEMO' : 'SNAPSHOT',
    window: row.window || null,
  };
}

function newsEvidence(snapshot, sym) {
  // Symbol-scoped headlines only. Never fall back to the generic / AAPL bundle.
  const raw = (sym && snapshot?.newsBySymbol?.[sym]) || [];
  return (raw || [])
    .filter((item) => item && (item.headline || item.title))
    .slice(0, 8)
    .map((item, index) => {
      const publishedSec = finiteNumber(item.datetime);
      const asOf = publishedSec != null ? (publishedSec > 1e11 ? publishedSec : publishedSec * 1000) : null;
      return {
        id: `news-${index + 1}`,
        tab: 'news',
        title: item.headline || item.title || 'Headline',
        detail: item.source || item.publisher || 'Publisher unreported',
        asOf,
        asOfLabel: asOf ? dayIsoFromMs(asOf) : null,
        honesty: item.label || 'DEMO DATA',
        url: typeof item.url === 'string' && /^https?:/i.test(item.url) ? item.url : null,
      };
    });
}

function secEvidence(financial) {
  const sources = Array.isArray(financial?.sources) ? financial.sources : [];
  return sources
    .filter((row) => row && row.title)
    .slice(0, 8)
    .map((row, index) => {
      let url = null;
      try {
        const parsed = new URL(String(row.url || ''));
        if (parsed.protocol === 'https:' && parsed.hostname === 'www.sec.gov') url = parsed.href;
      } catch {
        url = null;
      }
      return {
        id: `sec-${index + 1}`,
        tab: 'sec',
        title: row.title,
        detail: row.published ? `Filed ${row.published}` : 'Filing date unreported',
        asOf: null,
        asOfLabel: row.published || null,
        honesty: url ? 'SEC' : 'DEMO',
        url,
      };
    });
}

function chartEvidence(packet) {
  const out = [];
  for (const [key, label] of [
    ['hour', 'Past ~1 hour window'],
    ['day', 'Past ~24 hour / day window'],
  ]) {
    const win = packet?.[key];
    if (!win || typeof win !== 'object') continue;
    const last = win.last;
    const asOf = finiteNumber(last?.t);
    const count = Number(win.count) || 0;
    const honesty =
      count < 1
        ? 'UNAVAILABLE'
        : win.label ||
          (win.provider === 'massive' ? 'LIVE · CACHED' : packet?.priceWindow === 'snapshot' ? 'SNAPSHOT' : 'DEMO');
    out.push({
      id: `chart-${key}`,
      tab: 'chart',
      title: label,
      detail:
        `${Number(win.count) || 0} recorded prices` +
        (Number.isFinite(Number(win.occupiedMinutes))
          ? ` · ${win.occupiedMinutes}/${win.requestedMinutes || '?'} minutes occupied`
          : '') +
        (win.liveCloses ? ' · Massive EOD closes' : ''),
      asOf,
      asOfLabel: asOf ? dayIsoFromMs(asOf) : count < 1 ? null : packet?.asOfDay || null,
      honesty,
      url: null,
    });
  }
  return out;
}

/**
 * Build a company brief from an intelligence packet + optional snapshot / live quote.
 * @param {object} packet - intelligence packet (hour/day/model/financial…)
 * @param {object} opts
 * @param {object} [opts.snapshot]
 * @param {object} [opts.liveQuote] - { c, pc, t, dp?, live?, label? }
 * @param {number} [opts.now]
 * @param {string} [opts.host] - 'public' | 'mac'
 */
function buildCompanyBrief(packet, opts = {}) {
  const now = opts.now || Date.now();
  const snapshot = opts.snapshot || null;
  const requested = String(opts.symbol || '').trim().toUpperCase();
  const packetSym = String(packet?.symbol || '').trim().toUpperCase();
  const sym = requested || packetSym || 'AAPL';
  const host = opts.host || 'public';
  const row = screenerRow(snapshot, sym);
  const snapQ = snapshotQuote(snapshot, sym);
  const liveQ = opts.liveQuote && typeof opts.liveQuote === 'object' ? opts.liveQuote : null;

  let quoteHonesty = 'UNAVAILABLE';
  let quoteSource = 'No authentic quote in this packet';
  let quoteProvider = null;
  let price = null;
  let previousClose = null;
  let changePct = null;
  let quoteAsOf = null;

  if (liveQ && liveQ.live !== false && finiteNumber(liveQ.c) != null) {
    price = finiteNumber(liveQ.c);
    previousClose = finiteNumber(liveQ.pc);
    changePct =
      previousClose != null && previousClose > 0
        ? ((price / previousClose - 1) * 100)
        : finiteNumber(liveQ.dp);
    quoteAsOf = finiteNumber(liveQ.t) != null ? (Number(liveQ.t) > 1e11 ? Number(liveQ.t) : Number(liveQ.t) * 1000) : now;
    quoteHonesty = liveQ.label || 'LIVE · CACHED';
    quoteSource = 'Finnhub REST quote · cached on this host (not a WebSocket tick tape)';
    quoteProvider = 'finnhub';
  } else if (snapQ) {
    price = snapQ.price;
    previousClose = snapQ.previousClose;
    changePct = snapQ.changePct;
    quoteAsOf = snapQ.asOf || (row && finiteNumber(row.quoteTime)) || null;
    quoteHonesty = host === 'public' ? 'SNAPSHOT' : 'DEMO';
    quoteSource = row?.quoteUrl
      ? 'Bundled portfolio quote · labelled SNAPSHOT / DEMO DATA'
      : 'Bundled portfolio quote';
    quoteProvider = 'snapshot';
  } else if (row && finiteNumber(row.price) != null) {
    price = finiteNumber(row.price);
    previousClose = finiteNumber(row.previousClose);
    changePct = finiteNumber(row.change);
    quoteAsOf = finiteNumber(row.quoteTime) || finiteNumber(row.quoteFetchedAt);
    quoteHonesty = 'SNAPSHOT';
    quoteSource = row.source || 'Screener snapshot quote';
    quoteProvider = 'snapshot';
  }

  const day = packet?.day || {};
  const lastClose = finiteNumber(day.last?.p);
  const eodAsOf = finiteNumber(day.last?.t);
  let eodHonesty = 'UNAVAILABLE';
  let eodSource = 'No authentic EOD close in this packet';
  let eodProvider = null;
  if (lastClose != null) {
    if (day.provider === 'massive' || day.liveCloses) {
      eodHonesty = 'LIVE · CACHED';
      eodSource = day.label || `Massive last close ${packet.asOfDay || dayIsoFromMs(eodAsOf) || ''}`.trim();
      eodProvider = 'massive';
    } else if (packet.priceWindow === 'snapshot' || host === 'public') {
      eodHonesty = 'SNAPSHOT';
      eodSource = day.label || `Bundled daily close · as of ${packet.asOfDay || dayIsoFromMs(eodAsOf) || 'unknown'}`;
      eodProvider = 'snapshot';
    } else {
      eodHonesty = 'SAVED';
      eodSource = 'Locally saved daily close';
      eodProvider = 'local';
    }
  }

  const profileAsOf =
    finiteNumber(row?.profileFetchedAt) ||
    finiteNumber(row?.financialsFetchedAt) ||
    finiteNumber(row?.marketCapFetchedAt);
  const hasProfile = Boolean(row && (row.name || row.pe != null || row.marketCapMillions != null));
  const profile = hasProfile
    ? {
        status: 'ok',
        name: row.name || null,
        industry: row.category || null,
        exchange: row.exchange || null,
        country: null,
        currency: row.listingCurrency || row.marketCapCurrency || null,
        marketCapMillions: finiteNumber(row.marketCapMillions),
        peTTM: finiteNumber(row.pe),
        week52High: null,
        week52Low: null,
        asOf: profileAsOf,
        honesty: host === 'public' ? 'SNAPSHOT' : 'SAVED',
        source: row.profileUrl
          ? 'Finnhub profile/metric fields via portfolio screener snapshot'
          : 'Screener snapshot',
        notice:
          'Profile retrieval is not a financial reporting period. Missing metrics stay Unavailable — not invented.',
      }
    : {
        status: 'unavailable',
        name: null,
        industry: null,
        exchange: null,
        country: null,
        currency: null,
        marketCapMillions: null,
        peTTM: null,
        week52High: null,
        week52Low: null,
        asOf: null,
        honesty: 'UNAVAILABLE',
        source: 'Unavailable',
        notice: 'Company profile/metric not present in this packet. Missing values are not filled in.',
      };

  const nextEvent = nextCalendarEvent(snapshot, sym, now);
  const secSources = Array.isArray(packet?.financial?.sources) ? packet.financial.sources : [];
  const sec = {
    summary: packet?.financial?.summary || null,
    sources: secSources,
    honesty: secSources.some((s) => String(s?.url || '').includes('sec.gov')) ? 'SEC' : secSources.length ? 'DEMO' : 'UNAVAILABLE',
  };

  const evidence = [];
  evidence.push({
    id: 'src-quote',
    tab: 'sources',
    title: 'Last quote',
    detail: quoteSource,
    asOf: quoteAsOf,
    asOfLabel: dayIsoFromMs(quoteAsOf),
    honesty: quoteHonesty,
    url: row?.quoteUrl || null,
  });
  evidence.push({
    id: 'src-eod',
    tab: 'sources',
    title: 'Last EOD close',
    detail: eodSource,
    asOf: lastClose != null ? eodAsOf : null,
    asOfLabel: lastClose != null ? packet?.asOfDay || dayIsoFromMs(eodAsOf) : null,
    honesty: eodHonesty,
    url: null,
  });
  evidence.push({
    id: 'src-profile',
    tab: 'sources',
    title: 'Company profile / metric',
    detail: profile.source,
    asOf: profile.asOf,
    asOfLabel: dayIsoFromMs(profile.asOf),
    honesty: profile.honesty,
    url: row?.profileUrl || null,
  });
  if (nextEvent) {
    evidence.push({
      id: 'src-event',
      tab: 'sources',
      title: 'Next calendar event',
      detail: `${nextEvent.title || 'Event'} · ${nextEvent.source || ''}`.trim(),
      asOf: null,
      asOfLabel: nextEvent.date,
      honesty: nextEvent.honesty,
      url: null,
    });
  }
  evidence.push(...newsEvidence(snapshot, sym));
  evidence.push(...secEvidence(packet?.financial));
  evidence.push(...chartEvidence(packet));

  const overallHonesty =
    quoteHonesty === 'LIVE · CACHED' || eodHonesty === 'LIVE · CACHED'
      ? packet?.label && /DEMO/i.test(String(packet.label))
        ? 'DEMO · price window LIVE · CACHED'
        : 'LIVE · CACHED'
      : packet?.label || (host === 'public' ? 'DEMO / SNAPSHOT' : 'SAVED');

  return {
    symbol: sym,
    name: profile.name || null,
    honesty: overallHonesty,
    asOf:
      lastClose != null
        ? eodAsOf || finiteNumber(packet?.asOf) || null
        : quoteAsOf != null
          ? quoteAsOf
          : null,
    asOfDay:
      lastClose != null
        ? packet?.asOfDay || dayIsoFromMs(eodAsOf) || dayIsoFromMs(quoteAsOf)
        : quoteAsOf != null
          ? dayIsoFromMs(quoteAsOf)
          : null,
    quote: {
      price,
      previousClose,
      changePct,
      asOf: quoteAsOf,
      honesty: quoteHonesty,
      source: quoteSource,
      provider: quoteProvider,
    },
    eod: {
      close: lastClose,
      asOf: lastClose != null ? eodAsOf : null,
      asOfDay: lastClose != null ? packet?.asOfDay || dayIsoFromMs(eodAsOf) : null,
      honesty: eodHonesty,
      source: eodSource,
      provider: eodProvider,
    },
    profile,
    nextEvent,
    sec,
    evidence,
    freshness: {
      checkedAt: now,
      quoteAgeMs: quoteAsOf != null ? Math.max(0, now - quoteAsOf) : null,
      eodAgeMs: eodAsOf != null ? Math.max(0, now - eodAsOf) : null,
      notice:
        'Timestamps are provider or bundle retrieval times. REST quotes are not a tick tape. Missing fields stay blank.',
    },
  };
}

function attachBrief(packet, opts = {}) {
  if (!packet || typeof packet !== 'object' || packet.error) return packet;
  const brief = buildCompanyBrief(packet, opts);
  return { ...packet, brief, hubVersion: 1 };
}

module.exports = {
  buildCompanyBrief,
  attachBrief,
  snapshotAsOfDay,
  dayIsoFromMs,
  dayIsoFromSec,
  screenerRow,
  nextCalendarEvent,
};
