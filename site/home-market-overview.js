/* Home market overview helpers: explicit timing labels, movers prose, curated quote fallback. */
(function(){
  'use strict';
  const DAY_MS = 24 * 60 * 60 * 1000;
  const MARKET_ZONE = 'America/New_York';
  const DEFAULT_QUOTES = [
    { id:'graham-margin', text:'The essence of investment management is the management of risks, not the management of returns.', author:'Benjamin Graham', source:'The Intelligent Investor' },
    { id:'bogle-costs', text:'In investing, you get what you do not pay for.', author:'John C. Bogle', source:'The Little Book of Common Sense Investing' },
    { id:'buffett-rule', text:'Rule No. 1 is never lose money. Rule No. 2 is never forget Rule No. 1.', author:'Warren Buffett', source:'Berkshire Hathaway shareholder letter' },
    { id:'lynch-know', text:'Know what you own, and know why you own it.', author:'Peter Lynch', source:'One Up On Wall Street' }
  ];
  const FALLBACK_QUOTE = {
    id:'market-desk-fallback',
    text:'Price labels matter more than excitement. Read the source time before drawing a conclusion.',
    author:'Market Desk',
    source:'Built-in demo fallback'
  };

  function finite(x){ return typeof x === 'number' && Number.isFinite(x); }
  function pad(n){ return String(n).padStart(2, '0'); }
  function toZoneParts(ts, zone){
    const out = {};
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false
    });
    for (const part of fmt.formatToParts(new Date(ts))) {
      if (part.type !== 'literal') out[part.type] = part.value;
    }
    return out;
  }
  function ymdFromParts(parts){ return `${parts.year}-${parts.month}-${parts.day}`; }
  function dayStartMsFromYmd(ymd){
    const [year, month, day] = ymd.split('-').map(Number);
    return Date.UTC(year, month - 1, day);
  }
  function ymdMinusDays(ymd, days){
    const next = new Date(dayStartMsFromYmd(ymd) - (days * DAY_MS));
    return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
  }
  function signedPct(n){
    if (!finite(n)) return 'n/a';
    const abs = Math.abs(n);
    const body = abs < 0.01 ? '<0.01' : abs.toFixed(2);
    return (n > 0 ? '+' : n < 0 ? '−' : '') + (n === 0 ? '0.00' : body) + '%';
  }

  function classifyWindow(rows, nowMs = Date.now()){
    const nowParts = toZoneParts(nowMs, MARKET_ZONE);
    const nyToday = ymdFromParts(nowParts);
    const nyYesterday = ymdMinusDays(nyToday, 1);
    const nowHour = Number(nowParts.hour || 0);
    const nowMinute = Number(nowParts.minute || 0);
    const afterOpen = nowHour > 9 || (nowHour === 9 && nowMinute >= 30);
    const beforeCloseBuffer = nowHour < 17;
    const hasToday = rows.some((row) => row.day === nyToday);
    const hasYesterday = rows.some((row) => row.day === nyYesterday);

    if (hasToday && afterOpen && beforeCloseBuffer) return { key: 'today', label: 'Today so far', day: nyToday };
    if (hasToday && !hasYesterday) return { key: 'today', label: 'Today so far', day: nyToday };
    if (hasYesterday) return { key: 'yesterday', label: 'Yesterday close', day: nyYesterday };
    if (hasToday) return { key: 'today', label: 'Today so far', day: nyToday };
    return { key: 'none', label: 'Awaiting usable watchlist quotes', day: '' };
  }

  function namedMovers(filtered, limit = 3){
    const gainers = [...filtered]
      .filter((row) => row.changePct > 0)
      .sort((a, b) => b.changePct - a.changePct)
      .slice(0, Math.max(0, limit))
      .map((row) => ({ symbol: row.symbol, name: row.name || row.symbol, changePct: row.changePct }));
    const losers = [...filtered]
      .filter((row) => row.changePct < 0)
      .sort((a, b) => a.changePct - b.changePct)
      .slice(0, Math.max(0, limit))
      .map((row) => ({ symbol: row.symbol, name: row.name || row.symbol, changePct: row.changePct }));
    return { gainers, losers };
  }

  function formatNameList(items){
    return items.map((item) => `${item.symbol} ${signedPct(item.changePct)}`).join(', ');
  }

  function honestyLabel(meta = {}){
    const demo = Boolean(meta.demoMode);
    const live = meta.quoteSource === 'live';
    if (live) return meta.quoteLabel || 'LIVE·CACHED';
    if (demo) return 'DEMO';
    if (meta.snapshot) return 'SNAPSHOT';
    return 'SNAPSHOT';
  }

  function moversParagraph(overview, honesty = 'SNAPSHOT'){
    if (!overview || !overview.count) {
      return {
        text: 'No usable watchlist comparisons yet — missing stays missing; nothing is invented.',
        honesty: honesty || 'SNAPSHOT'
      };
    }
    const windowLabel = overview.window?.label || 'Watchlist window';
    const breadth = `${overview.up} gainer${overview.up === 1 ? '' : 's'}, ${overview.down} loser${overview.down === 1 ? '' : 's'}${overview.flat ? `, ${overview.flat} flat` : ''} across ${overview.count} usable name${overview.count === 1 ? '' : 's'}`;
    const leaders = overview.gainers?.length
      ? ` Leaders: ${formatNameList(overview.gainers)}.`
      : overview.up === 0 ? ' No named gainers in this window.' : '';
    const softest = overview.losers?.length
      ? ` Softest: ${formatNameList(overview.losers)}.`
      : overview.down === 0 ? ' No named losers in this window.' : '';
    const avg = finite(overview.meanChangePct)
      ? ` Watchlist average ${signedPct(overview.meanChangePct)}.`
      : '';
    const text = `${windowLabel} · ${breadth}.${leaders}${softest}${avg} Source ${honesty} — quotes vs previous close only; never invented ticks.`;
    return { text, honesty };
  }

  function buildMarketOverview(rows, nowMs = Date.now(), meta = {}){
    const usable = (Array.isArray(rows) ? rows : [])
      .filter((row) => finite(row?.price) && finite(row?.previousClose) && row.previousClose > 0 && finite(row?.quoteTime))
      .map((row) => {
        const changePct = ((row.price / row.previousClose) - 1) * 100;
        return { ...row, changePct, day: ymdFromParts(toZoneParts(row.quoteTime, MARKET_ZONE)) };
      });
    const windowInfo = classifyWindow(usable, nowMs);
    const filtered = windowInfo.day ? usable.filter((row) => row.day === windowInfo.day) : usable;
    const up = filtered.filter((row) => row.changePct > 0).length;
    const down = filtered.filter((row) => row.changePct < 0).length;
    const flat = filtered.length - up - down;
    const mean = filtered.length ? filtered.reduce((sum, row) => sum + row.changePct, 0) / filtered.length : null;
    const latest = filtered.reduce((max, row) => Math.max(max, row.quoteTime), 0);
    const tone = !filtered.length ? 'flat' : mean > 0.05 ? 'up' : mean < -0.05 ? 'down' : 'flat';
    const { gainers, losers } = namedMovers(filtered, 3);
    const honesty = honestyLabel(meta);
    const overview = {
      window: windowInfo,
      count: filtered.length,
      up,
      down,
      flat,
      meanChangePct: mean,
      latestQuoteTime: latest || null,
      tone,
      gainers,
      losers,
      honesty
    };
    overview.paragraph = moversParagraph(overview, honesty);
    return overview;
  }

  function pickQuote(entries, seedText){
    const allowed = (Array.isArray(entries) ? entries : []).filter((row) =>
      row && typeof row.text === 'string' && row.text.trim() &&
      typeof row.author === 'string' && row.author.trim() &&
      typeof row.source === 'string' && row.source.trim()
    );
    const pool = allowed.length ? allowed : DEFAULT_QUOTES;
    const seed = String(seedText || new Date().toISOString().slice(0, 10));
    let hash = 0;
    for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 2147483647;
    const chosen = pool[hash % pool.length] || FALLBACK_QUOTE;
    return {
      ...chosen,
      fallback: !allowed.length
    };
  }

  const api = {
    buildMarketOverview,
    pickQuote,
    moversParagraph,
    honestyLabel,
    namedMovers,
    FALLBACK_QUOTE
  };
  if (typeof window !== 'undefined') window.HomeMarketOverview = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
