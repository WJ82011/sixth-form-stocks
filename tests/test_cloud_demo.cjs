/* Snapshot + shim wiring checks for the public Vercel demo (no network). */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const snapshot = JSON.parse(fs.readFileSync(path.join(root, 'site/demo/snapshot.json'), 'utf8'));
const shim = fs.readFileSync(path.join(root, 'site/cloud-host.js'), 'utf8');

assert.ok(snapshot.version >= 3, 'snapshot version');
assert.ok(snapshot.learning.TTWO.rows.length >= 3, 'learning TTWO rows');
assert.ok(snapshot.alerts.alerts.some((a) => a.status === 'armed'), 'demo armed alert');
assert.ok(snapshot.alerts.events.length >= 1, 'demo alert history');
assert.equal(snapshot.heatmap.rows.length, snapshot.screener.rows.length, 'heatmap/screener parity');
assert.ok(snapshot.heatmap.rows.length >= 200, 'directory heatmap rows');
const coloured = snapshot.heatmap.rows.filter((r) => Number.isFinite(r.change));
assert.ok(coloured.length >= 180, 'most tiles should have a period change');
assert.ok(snapshot.dailyBars.AAPL.c.length > 100, 'AAPL daily chart series');
assert.ok(Object.keys(snapshot.dailyBars).length >= 300, 'deepen-first: dailyBars cover curated directory');
assert.ok(Object.keys(snapshot.tape || {}).length >= 16, 'demo tape covers full admissions watch');
assert.ok(Object.keys(snapshot.newsBySymbol || {}).length >= 40, 'news depth beyond thin 16-symbol pack');
assert.ok((snapshot.news || []).length >= 5, 'global DEMO news pack feels full on Overview');
assert.ok((snapshot.newsBySymbol.AAPL || []).length >= 4, 'watch/forecast symbols get several DEMO headlines');
assert.ok((snapshot.newsBySymbol.TTWO || []).length >= 4, 'Forecast Lab TTWO has dense DEMO news');
assert.ok((snapshot.newsBySymbol.AMD || []).length >= 4, 'Forecast Lab AMD has dense DEMO news');
assert.ok(
  (snapshot.newsBySymbol.AAPL || []).every((n) => /DEMO/i.test(String(n.source || n.label || '')) && /^https:\/\//.test(String(n.url || ''))),
  'AAPL news stays DEMO-labelled with real HTTPS URLs'
);
assert.ok(
  !(snapshot.newsBySymbol.AAPL || []).some((n) => /example\.com/i.test(String(n.url || ''))),
  'prefer public IR/EDGAR/newsroom URLs over example.com placeholders'
);
assert.match(shim, /Bundled DEMO DATA headlines/, 'cloud-host news route labels snapshot DEMO');
assert.match(fs.readFileSync(path.join(root, 'site/app.js'), 'utf8'), /newsModeBadge|news-mode-badge/, 'news cards show DEMO/LIVE badge');
assert.equal(snapshot.breadth?.strategy, 'deepen-first', 'breadth metadata records deepen-first choice');
assert.match(String(snapshot.heatmap?.notice || ''), /not the whole market|Curated shortlist/i, 'heatmap copy denies whole-market claim');
assert.ok(fs.statSync(path.join(root, 'site/demo/snapshot.json')).size < 1_800_000, 'snapshot stays practical for Vercel cold load');
assert.ok(shim.includes('listings-index.json') || shim.includes('listingsIndex'), 'cloud search uses listings index');
assert.ok(shim.includes('discovery only'), 'search labels listing hits as discovery-only');
assert.ok(
  fs.readFileSync(path.join(root, 'site/index.html'), 'utf8').includes('curated shortlist of 316'),
  'Stock Browser states curated shortlist'
);
assert.ok(
  fs.readFileSync(path.join(root, 'tools/export-demo-snapshot.py'), 'utf8').includes('daily_bars_map'),
  'export deepens dailyBars across catalog'
);
assert.ok(snapshot.overview60.equity.included > 50, 'overview60 equity included');
assert.ok(snapshot.crypto.board.rows.length >= 6, 'crypto board rows');
// Quotes must be distinct session moves — never a flat ~+1.01% book.
{
  const watch = snapshot.watchlist || Object.keys(snapshot.quotes || {});
  const pcts = watch.map((sym) => {
    const q = snapshot.quotes[sym];
    assert.ok(q && q.c > 0 && q.pc > 0, `quote pair for ${sym}`);
    return +(((q.c - q.pc) / q.pc) * 100).toFixed(2);
  });
  assert.ok(new Set(pcts).size >= Math.min(8, pcts.length), 'watchlist % moves must differ across symbols');
  assert.notEqual(
    +(((snapshot.quotes.AAPL.c - snapshot.quotes.AAPL.pc) / snapshot.quotes.AAPL.pc) * 100).toFixed(2),
    +(((snapshot.quotes.NVDA.c - snapshot.quotes.NVDA.pc) / snapshot.quotes.NVDA.pc) * 100).toFixed(2),
    'AAPL and NVDA day % must differ'
  );
  const flat101 = pcts.filter((p) => Math.abs(p - 1.01) < 0.05).length;
  assert.ok(flat101 < pcts.length / 2, 'must not apply ~+1.01% to most symbols');
}
assert.match(String(snapshot.label || ''), /DEMO DATA|not live/i, 'snapshot stays honestly labelled');
assert.ok(!fs.readFileSync(path.join(root, 'tools/export-demo-snapshot.py'), 'utf8').includes("price(sym) * 0.99"), 'exporter must not force pc=c*0.99');
assert.ok(fs.existsSync(path.join(root, 'tools/demo_fixtures/equity_bars.json')), 'equity fixture present');
assert.ok(fs.existsSync(path.join(root, 'tools/demo_data_sources.py')), 'free-provider helper present');
assert.ok(snapshot.tape.AAPL.events.length >= 300, 'tape events cover a longer DEMO replay window');
{
  const ev = snapshot.tape.AAPL.events;
  const spanH = (ev[ev.length - 1].t - ev[0].t) / 3600000;
  assert.ok(spanH >= 20 && spanH <= 26, 'bundled DEMO tape spans ~24H of sample history, not a 6H cluster');
}
assert.ok((snapshot.dailyBars?.AAPL?.t || []).length >= 400, 'watchlist dailyBars deepened toward Massive Basic ~2Y');
assert.ok(shim.includes('STALE_MS'), 'demo tape remaps stale bundled trades for the default 1H window');
assert.ok(shim.includes('DEMO_TAPE_REPLAY_MS'), 'demo tape remaps across a named 24H replay window');
assert.ok(shim.includes('24 * 3600000'), 'demo tape remapping allows a full day of sample history');
assert.ok(!shim.includes('86400000 * 7'), 'demo tape must not wait 7 days before remapping');
assert.ok(shim.includes('const now = Date.now()'), 'demo tape remaps against wall-clock now each request');
assert.ok(shim.includes('remapped DEMO replay'), 'demo tape notice denies live Finnhub socket');
assert.ok(
  fs.readFileSync(path.join(root, 'site/tape.js'), 'utf8').includes('DEMO TAPE · BUNDLED REPLAY'),
  'tape.js owns a single honest DEMO TAPE pill'
);
assert.ok(
  fs.readFileSync(path.join(root, 'site/tape.js'), 'utf8').includes('needsBuild'),
  'tape marquee rebuilds when DOM was wiped'
);
assert.ok(snapshot.intelligence.TTWO.hour.count > 0, 'intelligence hour points');
assert.equal(snapshot.forecasts.TTWO.status, 'learned', 'TTWO shown forecast');
assert.equal(snapshot.forecasts.AMD.status, 'withheld', 'AMD withheld forecast');
assert.ok(Object.keys(snapshot.workspace.names).length >= 200, 'workspace name index');
assert.ok(Array.isArray(snapshot.workspace.notes) && snapshot.workspace.notes.length >= 1, 'demo research notes');
assert.ok(snapshot.workspace.notes.every((n) => n.title && n.thesis && n.risk && n.evidence && n.date), 'notes use thesis/risk/evidence schema');
assert.ok(snapshot.workspace.portfolio?.trades?.length >= 2, 'demo paper portfolio trades');
assert.ok(snapshot.workspace.v3?.ledger?.length >= 3, 'demo V3 practice ledger');
assert.ok(snapshot.workspace.v3?.marks?.length >= 2, 'demo V3 dated marks');
assert.ok(snapshot.workspace.v3?.research?.projects?.length >= 1, 'demo research project');
assert.ok(snapshot.workspace.v3.research.projects[0].items?.length >= 1, 'demo research project has evidence items');
assert.ok(snapshot.workspace.v3Calc?.portfolio?.holdings?.length >= 2, 'precomputed demo holdings');
assert.match(String(snapshot.workspace.v3Calc.notice || snapshot.workspace.v3Calc.portfolio.notice || ''), /demo|synthetic|labelled/i, 'portfolio calc stays labelled');
assert.ok(Array.isArray(snapshot.calendar?.events) && snapshot.calendar.events.length >= 2, 'demo calendar events seeded');
assert.ok(
  snapshot.calendar.events.every((e) => e.title && e.date && e.symbol && /demo|synthetic|labelled/i.test(String(e.source || e.note || ''))),
  'calendar events stay labelled demo samples'
);
assert.equal((snapshot.workspace.v3?.events || []).length, 0, 'calendar samples stay out of v3.events to avoid double render');
{
  // Shared compare window must overlap TTWO/AMD bars (start mid-Nov 2025 in the bundle).
  const dayOf = (sec) => new Date(sec * 1000).toISOString().slice(0, 10);
  const closes = (sym) => {
    const bars = snapshot.dailyBars[sym];
    const out = new Set();
    for (let i = 0; i < bars.t.length; i++) out.add(dayOf(bars.t[i]));
    return out;
  };
  const shared = [...closes('AAPL')].filter((d) => closes('TTWO').has(d) && closes('NVDA').has(d));
  const windowed = shared.filter((d) => d >= '2025-11-17' && d <= '2026-05-15').sort();
  assert.ok(windowed.length >= 40, 'demo compare window has shared closes for AAPL/TTWO/NVDA');
}

for (const needle of [
  '/api/v3/heatmap',
  '/api/screener',
  '/api/v3/overview60',
  '/api/v3/crypto-chart',
  '/api/intelligence',
  '/api/v3/ask48',
  '/api/v3/forecast61',
  '/api/v3/learning',
  '/api/v3/desk50',
  '/api/v3/overnight51',
  '/api/collector',
  '/api/v3/annotate60',
  '/api/candles',
  '/api/saved-daily',
]) {
  assert.ok(shim.includes(needle), `shim routes ${needle}`);
}
const indexHtml = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
assert.ok(indexHtml.includes('cloud-host.js'));
assert.ok(indexHtml.includes('public-host-mode.js'), 'index loads shared public-host detection first');
assert.ok(
  indexHtml.indexOf('public-host-mode.js') < indexHtml.indexOf('cloud-host.js'),
  'public-host-mode.js must precede cloud-host.js'
);
const cloud = fs.readFileSync(path.join(root, 'site/cloud-host.js'), 'utf8');
assert.ok(!cloud.includes('XMLHttpRequest'), 'demo snapshot must not use sync XHR on the main thread');
assert.ok(cloud.includes('whenSnapshotReady'), 'demo host exposes async snapshot readiness');
assert.ok(cloud.includes('MarketDeskPublicHost'), 'cloud-host uses shared public-host resolver');
assert.ok(indexHtml.includes('release.js'));
assert.ok(indexHtml.includes('view-loader.js'));
assert.ok(indexHtml.includes('demo-wiring.js'));
assert.ok(fs.existsSync(path.join(root, 'site/demo-wiring.js')));
assert.ok(fs.existsSync(path.join(root, 'site/demo-polish.js')));
assert.ok(fs.existsSync(path.join(root, 'site/public-host-mode.js')));
assert.ok(fs.existsSync(path.join(root, 'site/demo-chrome.css')));
assert.ok(indexHtml.includes('demo-chrome.css'));
assert.ok(indexHtml.includes('demo-polish.js'));
assert.ok(cloud.includes("querySelector('.desk-local')"));
const wiring = fs.readFileSync(path.join(root, 'site/demo-wiring.js'), 'utf8');
const polish = fs.readFileSync(path.join(root, 'site/demo-polish.js'), 'utf8');
const hostMode = fs.readFileSync(path.join(root, 'site/public-host-mode.js'), 'utf8');
assert.ok(polish.includes('DEMO REPLAY') && polish.includes('LIVE TAPE · DEMO'), 'demo polish keeps DEMO honesty without Demo Tape product H1');
assert.ok(
  polish.includes('tape-mast-caption') || polish.includes('tape-board-title') || polish.includes('page-title'),
  'demo polish targets page-match masthead/page-title, not a missing intro'
);
assert.ok(!polish.includes("title.textContent = 'Demo Tape'"), 'demo polish must not rename Live Tape H1 to Demo Tape');
assert.ok(!polish.includes('DEMO RECORDING · BUNDLED TRADES'), 'polish must not fight tapeRenderHealth pill');
assert.ok(wiring.includes('SOFT_HIDE'), 'demo wiring soft-hides thin nav');
assert.ok(wiring.includes("'indicators'"), 'demo wiring soft-hides chart indicators');
assert.ok(wiring.includes("'home'"), 'demo wiring demotes Home behind Overview');
assert.ok(wiring.includes('DEMO_TOOLS'), 'demo wiring shortens All tools');
assert.ok(wiring.includes('trimAllTools'), 'demo wiring rebuilds All tools shortlist');
assert.ok(wiring.includes('demo-nav-soft-hidden'), 'demo wiring marks soft-hidden nav');
assert.ok(
  fs.readFileSync(path.join(root, 'site/design.js'), 'utf8').includes('trimAllTools'),
  'design.js uses demo All-tools shortlist'
);
assert.ok(wiring.includes('MarketDeskPublicHost'), 'wiring shares public-host detection');
assert.ok(polish.includes('MarketDeskPublicHost'), 'polish shares public-host detection');
assert.ok(wiring.includes('PUBLIC PORTFOLIO'), 'wiring chrome says public portfolio');
assert.ok(polish.includes('PUBLIC PORTFOLIO'), 'polish chrome says public portfolio');
assert.ok(cloud.includes('PUBLIC PORTFOLIO'), 'cloud-host chrome says public portfolio');
assert.ok(cloud.includes('DEMO DATA') || cloud.includes('SNAPSHOT'), 'status stays honestly labelled SNAPSHOT/DEMO DATA on fallback');
assert.ok(cloud.includes('SNAPSHOT ·'), 'snapshot chrome uses SNAPSHOT label');
assert.ok(cloud.includes('isThinSessionCandles'), 'public host rejects thin session candle stubs from serverless');
assert.ok(cloud.includes('tryLiveQuoteApi'), 'public host prefers serverless /api/quotes when available');
assert.ok(cloud.includes('tryLiveNewsApi'), 'public host prefers serverless /api/news when available');
assert.ok(cloud.includes('tryLiveCryptoApi'), 'public host prefers serverless crypto quote/chart/board when available');
assert.ok(cloud.includes('markNewsSource'), 'news LIVE vs DEMO source tracked like quotes');
assert.ok(cloud.includes('usableQuoteItem'), 'rejects empty serverless quote payloads before blanking UI');
assert.ok(cloud.includes('usableCryptoQuote'), 'rejects empty serverless crypto payloads before blanking UI');
assert.ok(
  cloud.includes('local verify hosts with /api/quotes') || cloud.includes('quiet fall-through'),
  'live quote probe runs on loopback verify hosts (quiet fall-through)'
);
assert.ok(fs.existsSync(path.join(root, 'api/news.js')), 'serverless /api/news route present');
assert.ok(fs.existsSync(path.join(root, 'lib/news-api.js')), 'shared news-api helper present');
assert.ok(fs.existsSync(path.join(root, 'api/crypto-quote.js')), 'serverless /api/crypto-quote present');
assert.ok(fs.existsSync(path.join(root, 'api/crypto-chart.js')), 'serverless /api/crypto-chart present');
assert.ok(fs.existsSync(path.join(root, 'api/crypto-board.js')), 'serverless /api/crypto-board present');
assert.ok(fs.existsSync(path.join(root, 'lib/crypto-api.js')), 'shared crypto-api helper present');
assert.match(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'), /api\/news\.js/, 'vercel packs /api/news');
assert.match(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'), /api\/crypto-quote\.js/, 'vercel packs crypto quote');
assert.ok(
  fs.readFileSync(path.join(root, 'site/crypto38.js'), 'utf8').includes("readyState==='loading'"),
  'crypto38 mounts after lazy load (not only DOMContentLoaded)'
);
assert.ok(
  fs.readFileSync(path.join(root, 'site/crypto57.js'), 'utf8').includes("readyState==='loading'"),
  'crypto57 mounts after lazy load (not only DOMContentLoaded)'
);
assert.ok(fs.existsSync(path.join(root, 'lib/demo-quotes-fallback.json')), 'serverless DEMO DATA quote fallback present');
assert.ok(fs.readFileSync(path.join(root, 'site/look43.js'), 'utf8').includes('setSeries'), 'look43 exports candle series control');
assert.ok(fs.readFileSync(path.join(root, 'site/look43.js'), 'utf8').includes('/api/candles'), 'look43 falls back to /api/candles for OHLC');
assert.ok(cloud.includes('LIVE QUOTES (CACHED)'), 'live proxy upgrades status pill honestly');
assert.ok(
  cloud.includes('LIVE · CACHED quotes') || cloud.includes('live quotes (cached)'),
  'live proxy upgrades Look43 desk-local label'
);
assert.ok(cloud.includes('CHECKING QUOTES'), 'public host avoids false DEMO flash before quote probe');
assert.ok(cloud.includes('NOT A TICK TAPE'), 'ribbon distinguishes REST quotes from tick tape');
assert.ok(
  polish.includes('CHART · LIVE CACHED EOD CLOSES') ||
    polish.includes('CHART · LIVE QUOTE · DEMO') ||
    polish.includes('LIVE FINNHUB QUOTES (CACHED)') ||
    polish.includes('LIVE QUOTE · BUNDLED DEMO'),
  'demo polish keeps honest LIVE quote labelling without claiming a fake live path'
);
assert.ok(polish.includes('liveQuotes'), 'demo polish branches on live quoteSource');
assert.ok(
  polish.includes('BUNDLED DEMO DAILY CLOSES') || polish.includes('CHART · BUNDLED DEMO DAILY CLOSES'),
  'polish preserves bundled daily series honesty'
);
assert.ok(
  polish.includes('LIVE (FINNHUB|MASSIVE)') ||
    polish.includes('LIVE FINNHUB') ||
    polish.includes('MASSIVE') ||
    polish.includes('CHART · LIVE CACHED EOD'),
  'demo polish recognises LIVE Massive or Finnhub daily closes'
);
assert.ok(
  fs.readFileSync(path.join(root, 'lib/candles-api.js'), 'utf8').includes('api.massive.com'),
  'serverless candles can fetch Massive Stocks Basic EOD when Finnhub candle is denied'
);
assert.ok(!cloud.includes('0.996 + progress'), 'cloud-host no longer invents sine-wave intraday paths');
assert.ok(!cloud.includes('96.5'), 'cloud-host must not invent a 96.5 missing-symbol quote');
assert.ok(
  cloud.includes("return null") || cloud.includes('status: \'unavailable\'') || cloud.includes('status: "unavailable"'),
  'cloud-host missing quotes stay unavailable'
);
assert.ok(cloud.includes('demo_tape') || cloud.includes('demo_daily'), 'history prefers tape/daily DEMO sources');
assert.ok(cloud.includes('/api/desk/refresh'), 'public desk refresh route exists');
assert.ok(cloud.includes('deskNewsPacket'), 'desk payloads include news packets');
assert.ok(fs.readFileSync(path.join(root, 'site/desk.js'), 'utf8').includes('fetchPublicNews'), 'desk refresh calls public /api/news');
assert.ok(
  fs.readFileSync(path.join(root, 'site/desk.js'), 'utf8').includes('upgrade DEMO desk headlines to LIVE'),
  'public Overview auto-upgrades desk headlines via /api/news'
);
assert.ok(fs.readFileSync(path.join(root, 'site/view-loader.js'), 'utf8').includes('v43.css'), 'chart43 toolbar styles load on boot');
assert.ok(cloud.includes('liveMarks'), 'heatmap can overlay live marks from allowlisted quotes');
assert.ok(cloud.includes('not a WebSocket tick feed') || cloud.includes('not a WebSocket'), 'heatmap live marks deny WS ticks');
assert.ok(cloud.includes('item.demoMode') || cloud.includes("item.mode === 'snapshot'"), 'liveMarks skip snapshot fills');
const heat = fs.readFileSync(path.join(root, 'site/heatmap.js'), 'utf8');
assert.ok(heat.includes('LIVE · CACHED'), 'heatmap tiles show LIVE · CACHED badge');
assert.ok(heat.includes('liveDepthSymbols'), 'heatmap exposes bounded live depth allowlist');
assert.ok(heat.includes('not a WebSocket tick'), 'heatmap aria copy denies WS ticks');
assert.ok(!heat.includes('221 curated'), 'heatmap uses actual curated count, not stale 221');
const appJs = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
assert.ok(appJs.includes("E.range='1Y'"), 'public host defaults Overview chart to 1Y daily closes');
assert.ok(appJs.includes('preferLive') || appJs.includes("E.demoMode"), 'loadNews prefers /api/news on public host');
assert.ok(appJs.includes('forecast-news-context'), 'Forecast Lab renders News context panel');
assert.ok(appJs.includes('forecastHeadlinePathLink') && appJs.includes('forecast-path-bridge'), 'honest LIVE/DEMO headline → path bridge');
assert.ok(appJs.includes('student evidence') && appJs.includes('not</strong> silent model inputs'), 'copy names student evidence, denies silent model inputs');
assert.ok(appJs.includes('LIVE headline → path') || appJs.includes('LIVE headlines as student evidence'), 'LIVE headline link copy present');
assert.ok(appJs.includes('retrain or nudge the purple line') || appJs.includes('never retrain or nudge the purple line'), 'copy denies silent retrain/nudge');
assert.ok(appJs.includes('Link as student evidence') && appJs.includes('forecast-pinned-block'), 'optional link-as-evidence into explain block');
assert.ok(
  fs.readFileSync(path.join(root, 'site/cloud-host.js'), 'utf8').includes("pathOnly === '/api/news'") &&
    fs.readFileSync(path.join(root, 'site/cloud-host.js'), 'utf8').includes('tryLiveNewsApi'),
  'cloud-host probes live news (including loopback verify proxies)'
);
assert.ok(appJs.includes('forecastHeadlines'), 'forecast headlines helper present');
assert.match(appJs, /forecastHeadlines[\s\S]{0,400}E\.demoMode/, 'forecastHeadlines works when demoMode even without Mac key');
assert.ok(appJs.includes('newsModeBadge'), 'news cards show DEMO/LIVE badge');
assert.ok(appJs.includes('quoteModeBadge'), 'overview/watch show LIVE/SNAPSHOT/STale badges');
assert.ok(appJs.includes('PUBLIC_QUOTE_MAX'), 'client caps public quote floods');
assert.ok(appJs.includes('QUOTE_BATCH_SIZE'), 'client batches within Finnhub budget');
assert.ok(appJs.includes('manualRefreshQuotes'), 'admissions Refresh quotes affordance');
assert.ok(appJs.includes('syncQuoteRefreshStatus'), 'last-refreshed + mixed LIVE/SNAPSHOT status');
assert.ok(appJs.includes('watchQuoteMix'), 'mixed live+snapshot counts for honesty');
assert.ok(
  fs.readFileSync(path.join(root, 'site/index.html'), 'utf8').includes('quotes-refresh-status'),
  'Overview exposes one quote refresh status region'
);
// MLS-78 / Wave D1 — accessibility foundation on admissions path
assert.ok(indexHtml.includes('skip-link') && indexHtml.includes('Skip to main content'), 'skip-to-content link present');
assert.ok(indexHtml.includes('id="main-content"'), 'main content landmark for skip target');
assert.ok(indexHtml.includes('role="status" aria-live="polite"') || /feed-indicator"[^>]*aria-live="polite"/.test(indexHtml), 'mode badge live region is polite');
assert.ok(indexHtml.includes('overview-chart') && /id="overview-chart"[^>]*aria-label=/.test(indexHtml), 'overview chart has accessible name');
assert.ok(indexHtml.includes('role="img"') && indexHtml.includes('overview-chart'), 'overview chart exposes role=img');
assert.ok(appJs.includes('moveFocusAfterViewChange'), 'view change keeps keyboard focus out of chrome traps');
assert.ok(appJs.includes('syncOverviewChartLabel'), 'overview chart aria-label stays in sync with selection');
assert.ok(appJs.includes('[role="button"]') && appJs.includes("e.key==='Enter'"), 'Enter/Space activates role=button controls');
assert.ok(appJs.includes('aria-label="Open ${escapeHtml(safeName(sym))}') || appJs.includes('aria-label="Open'), 'watch/hero rows expose aria-labels');
assert.ok(
  fs.readFileSync(path.join(root, 'site/modern.css'), 'utf8').includes('.skip-link') &&
    fs.readFileSync(path.join(root, 'site/modern.css'), 'utf8').includes('[role="button"]:focus-visible'),
  'visible focus-visible covers skip link and role=button'
);
assert.ok(
  fs.readFileSync(path.join(root, 'site/motion.css'), 'utf8').includes('prefers-reduced-motion') &&
    fs.readFileSync(path.join(root, 'site/motion.css'), 'utf8').includes('ticker-track'),
  'reduced-motion disables admissions motion including ticker'
);
assert.ok(
  fs.readFileSync(path.join(root, 'site/demo-chrome.css'), 'utf8').includes('MLS-78') ||
    fs.readFileSync(path.join(root, 'site/demo-chrome.css'), 'utf8').includes('admissions-path accessibility'),
  'demo chrome keeps admissions a11y focus rings without stripping LIVE/DEMO'
);
assert.ok(
  fs.readFileSync(path.join(root, 'site/index.html'), 'utf8').includes('heat-refresh-quotes'),
  'Heatmap has Refresh quotes without claiming WS ticks'
);
assert.ok(
  fs.readFileSync(path.join(root, 'docs/DEPLOY-VERCEL.md'), 'utf8').includes('Admissions tip: after export'),
  'deploy doc notes snapshot refresh for tutors'
);
assert.ok(fs.readFileSync(path.join(root, 'lib/quotes-api.js'), 'utf8').includes('MAX_SYMBOLS = 16'), 'serverless admits full 16-symbol watch');
assert.ok(fs.readFileSync(path.join(root, 'lib/quotes-api.js'), 'utf8').includes('LIVE_FETCH_CAP'), 'serverless live fetch budget cap');
assert.ok(fs.readFileSync(path.join(root, 'site/demo-chrome.css'), 'utf8').includes('quote-mode-badge'), 'demo chrome styles mode badges');
assert.ok(
  !fs.readFileSync(path.join(root, 'site/desk.js'), 'utf8').includes('const api={open'),
  'desk.js must not shadow global api() (briefing "api is not a function")'
);
assert.ok(
  fs.readFileSync(path.join(root, 'site/desk.js'), 'utf8').includes('const deskApi='),
  'desk.js exports deskApi without shadowing fetch helper'
);
assert.ok(fs.existsSync(path.join(root, 'api/quotes.js')), 'Vercel /api/quotes handler present');
assert.ok(fs.existsSync(path.join(root, 'api/quote.js')), 'Vercel /api/quote handler present');
assert.ok(fs.existsSync(path.join(root, 'api/candles.js')), 'Vercel /api/candles handler present');
assert.ok(fs.existsSync(path.join(root, 'api/saved-daily.js')), 'Vercel /api/saved-daily handler present');
assert.ok(fs.existsSync(path.join(root, 'api/movers.js')), 'Vercel /api/movers handler present');
assert.ok(fs.existsSync(path.join(root, 'lib/quotes-api.js')), 'shared quotes helper present');
assert.ok(fs.existsSync(path.join(root, 'lib/candles-api.js')), 'shared candles helper present');
assert.ok(fs.existsSync(path.join(root, 'lib/movers-api.js')), 'shared movers helper present');
assert.ok(cloud.includes('tryLiveCandlesApi'), 'cloud-host probes serverless chart history');
assert.ok(cloud.includes('tryLiveMoversApi'), 'cloud-host probes serverless Massive movers');
assert.ok(cloud.includes('tryLiveForecast61'), 'cloud-host re-anchors forecast to Massive last close');
assert.ok(fs.readFileSync(path.join(root, 'site/desk.js'), 'utf8').includes('window.Desk='), 'desk assigns window.Desk to avoid TDZ race');
assert.ok(
  fs.readFileSync(path.join(root, 'site/desk.js'), 'utf8').includes('refreshWithLiveHistory'),
  'desk kicks LIVE Massive movers history on paint'
);
assert.ok(
  fs.readFileSync(path.join(root, 'site/movers.js'), 'utf8').includes('/api/movers'),
  'movers board prefers serverless LIVE · CACHED 1m/1y'
);
assert.ok(
  fs.readFileSync(path.join(root, 'site/app.js'), 'utf8').includes('SNAPSHOT · DEMO INTRADAY'),
  'overview 1H/1D stays honest DEMO/SNAPSHOT (no fake LIVE candles)'
);
assert.ok(fs.readFileSync(path.join(root, 'site/app.js'), 'utf8').includes('hydrateDemoForecast'), 'forecast auto-hydrates on demo');
assert.ok(shim.includes('accountsIncomplete'), 'v3 screen marks incomplete dollar accounts on demo');
assert.ok(wiring.includes('assertDemoChrome'), 'demo wiring re-asserts DEMO DATA chrome');
assert.ok(fs.readFileSync(path.join(root, 'site/demo-chrome.css'), 'utf8').includes('demo-nav-soft-hidden'));
assert.ok(fs.readFileSync(path.join(root, 'site/demo-chrome.css'), 'utf8').includes('demo-mac-only'));
assert.ok(cloud.includes("dataset.demoMode = 'true'"));
assert.ok(cloud.includes('md-demo-workflow-seed-v2'), 'demo seeds portfolio/research once (v2)');
assert.ok(hostMode.includes('.tmp.now'), 'anonymous Vercel *.tmp.now hosts auto-enable demo mode');
assert.ok(hostMode.includes('.vercel.app'), 'production *.vercel.app hosts auto-enable without ?demo=1');
assert.ok(hostMode.includes("params.get('demo') === 'local'"), 'loopback ?demo=local stays supported');
assert.ok(cloud.includes('v3Calc'), 'cloud host uses precomputed demo portfolio calc');
assert.ok(cloud.includes('concentrationFromInsights'), 'cloud host enriches demo concentration without inventing marks');
assert.ok(cloud.includes('enrichInsights'), 'cloud host attaches concentration to seeded insights');
assert.ok(cloud.includes('pnlStoryFromPortfolio'), 'cloud host enriches demo P&L story without inventing marks');
assert.ok(
  fs.readFileSync(path.join(root, 'site/v3.js'), 'utf8').includes('Portfolio concentration'),
  'practice portfolio UI shows concentration view'
);
assert.ok(
  fs.readFileSync(path.join(root, 'site/v3.js'), 'utf8').includes('concentrationFromHoldings'),
  'practice portfolio can derive −10% largest-holding impact from marked holdings'
);
assert.ok(
  fs.readFileSync(path.join(root, 'insights46.py'), 'utf8').includes('concentration_shock'),
  'insights46 computes labelled largest-holding shock'
);
assert.ok(
  fs.readFileSync(path.join(root, 'site/v3.js'), 'utf8').includes('v3-p-pnl') &&
    fs.readFileSync(path.join(root, 'site/v3.js'), 'utf8').includes('Day vs total'),
  'practice portfolio UI shows day vs total P&L story'
);
assert.ok(
  fs.readFileSync(path.join(root, 'insights46.py'), 'utf8').includes('def pnl_story'),
  'insights46 builds day vs total P&L story from marked history only'
);
assert.ok(cloud.includes('workspace?.v3') || cloud.includes('workspace.v3'), 'cloud host serves seeded V3 workspace');
assert.ok(cloud.includes('buildCompare52'), 'cloud host builds compare52 from bundled closes');
assert.ok(cloud.includes('buildChartCompare'), 'cloud host builds chart-compare from bundled closes');
assert.ok(cloud.includes('/api/v3/compare52'), 'cloud host routes compare52');
assert.ok(cloud.includes('demoCalendarEvents'), 'cloud host serves labelled calendar events');
assert.ok(!cloud.includes("if (p === '/api/v3/events') return { events: [], demoMode: true }"), 'calendar is no longer an empty stub');
assert.ok(
  fs.readFileSync(path.join(root, 'site/compare52.js'), 'utf8').includes('demoAutoload'),
  'compare52 auto-loads DEMO DATA chart on public demo'
);
assert.ok(
  fs.readFileSync(path.join(root, 'site/compare52.js'), 'utf8').includes("readyState==='loading'"),
  'compare52 mounts after lazy load (not only DOMContentLoaded)'
);
assert.ok(
  fs.readFileSync(path.join(root, 'tools/export-demo-snapshot.py'), 'utf8').includes('calendar_bundle'),
  'export script builds calendar bundle'
);
assert.ok(
  fs.readFileSync(path.join(root, 'tools/export-demo-snapshot.py'), 'utf8').includes('demo-cal-ttwo-earn'),
  'export script seeds calendar events'
);
assert.ok(fs.readFileSync(path.join(root, 'site/signal.js'), 'utf8').includes('SNAPSHOT · DEMO DATA'));
assert.ok(fs.readFileSync(path.join(root, 'site/signal.js'), 'utf8').includes('LIVE QUOTES · CACHED'));
assert.ok(
  fs.readFileSync(path.join(root, 'site/pro.js'), 'utf8').includes('assertDemoChrome'),
  'pro re-syncs honesty ribbon on public demo edition apply'
);
assert.ok(fs.existsSync(path.join(root, 'site/pro-dashboard.js')), 'professional overview dashboard script');
assert.ok(fs.existsSync(path.join(root, 'site/pro-dashboard.css')), 'professional overview dashboard styles');
assert.ok(
  !fs.readFileSync(path.join(root, 'site/demo-wiring.js'), 'utf8').includes('forceStandardEdition'),
  'public host allows Standard / Professional toggle'
);
assert.ok(fs.existsSync(path.join(root, 'site/stock-directory.json')));
const release = fs.readFileSync(path.join(root, 'site/release.js'), 'utf8');
assert.ok(release.includes("version = '6.11.0'"), 'release.js version');
assert.ok(!indexHtml.includes('Market Desk<span>4.3</span>'));
const showcase = fs.readFileSync(path.join(root, 'site/showcase61.js'), 'utf8');
assert.ok(showcase.includes('md-guided-demo-seen'));
assert.ok(showcase.includes('MarketDeskShowcase'), 'showcase exposes beginGuidedDemo for soft CTA');
assert.ok(!showcase.includes('openSettingsForDemo'), 'no auto-hijack to Settings on first visit');
assert.ok(showcase.includes('Withheld on bundled sample'), 'pre-seeded tester task sample');
assert.ok(wiring.includes('firstRunCta'), 'demo wiring mounts soft first-run CTA');
assert.ok(wiring.includes('demo-first-run-cta'), 'soft CTA element id');
assert.ok(wiring.includes('startAdmissionsWalkthrough'), 'Overview CTA starts admissions walkthrough directly');
assert.ok(!wiring.includes('Open Settings for the guided demo'), 'CTA no longer routes visitors through Settings first');
assert.ok(wiring.includes('syncTutorEntry'), 'one next-action consolidates tutor start vs first-run CTA');
assert.ok(fs.readFileSync(path.join(root, 'site/demo-chrome.css'), 'utf8').includes('demo-first-run-cta'));
assert.ok(fs.readFileSync(path.join(root, 'site/demo-chrome.css'), 'utf8').includes('demo-has-first-run-cta'));
assert.ok(showcase.includes('MarketDeskTutor'), 'Settings restart entry launches shared tutor walkthrough');
assert.ok(fs.existsSync(path.join(root, 'tools/export-demo-snapshot.py')));
assert.ok(
  fs.readFileSync(path.join(root, 'tools/export-demo-snapshot.py'), 'utf8').includes('v3Calc'),
  'export script builds practice portfolio calc'
);
assert.ok(
  fs.readFileSync(path.join(root, 'site/view-loader.js'), 'utf8').includes('/projects32.js'),
  'research lazy bundle loads projects32'
);

// MLS-79 / Wave D2 — admissions visual clean-up
const demoChrome = fs.readFileSync(path.join(root, 'site/demo-chrome.css'), 'utf8');
const demoWiring = fs.readFileSync(path.join(root, 'site/demo-wiring.js'), 'utf8');
assert.ok(demoChrome.includes('MLS-79') || demoChrome.includes('admissions visual clean-up'), 'D2 chrome section present');
assert.ok(demoChrome.includes('#heat-refresh') && demoChrome.includes('display: none'), 'Mac heatmap load control hidden on public host');
assert.ok(demoChrome.includes('#history-import-panel'), 'Mac history import hidden on public host');
assert.ok(demoChrome.includes("[data-desk-mode='advanced']") || demoChrome.includes('[data-desk-mode="advanced"]'), 'Detailed workspace soft-hidden on public Overview');
assert.ok(demoChrome.includes("focus-shell='focus'] .desk-ribbon") || demoChrome.includes('honesty ribbon'), 'focus shell keeps honesty ribbon on public host');
assert.ok(demoChrome.includes('grid-template-columns: repeat(4') || demoChrome.includes('min-height: 44px'), 'mobile focus-nav thumb targets');
assert.ok(demoWiring.includes('syncHonestyRibbon'), 'wiring syncs LIVE/DEMO ribbon');
assert.ok(
  demoWiring.includes('LIVE · CACHED QUOTES · NOT A TICK TAPE') ||
    demoWiring.includes('LIVE QUOTES · CACHED PROXY') ||
    demoWiring.includes('LABELLED SNAPSHOT · NOT LIVE MARKET DATA'),
  'ribbon honesty copy present'
);
assert.ok(demoWiring.includes("dataset.focusShell = 'focus'") || demoWiring.includes("focusShell = 'focus'"), 'public host prefers focus shell');
assert.ok(demoWiring.includes('LIVE QUOTES (CACHED)') && demoWiring.includes('SNAPSHOT · DEMO DATA'), 'D2 keeps LIVE and DEMO honesty labels');
assert.ok(
  cloud.includes('MarketDeskDemo?.assertDemoChrome'),
  'live quote probe syncs honesty ribbon via demo wiring'
);
assert.ok(
  !cloud.includes('MarketDeskDemoWiring?.assertDemoChrome'),
  'cloud-host must not call dead MarketDeskDemoWiring-only hook'
);
assert.ok(demoWiring.includes('MarketDeskDemoWiring = window.MarketDeskDemo'), 'legacy wiring alias exported');
assert.ok(!indexHtml.includes('FEED OFFLINE'), 'static HTML avoids FEED OFFLINE flash on cold load');
assert.ok(
  !/forecasts\?\.\[sym\][\s\S]{0,120}forecasts\?\.AMD/.test(cloud),
  'forecast61 must not reuse AMD packet for other symbols on Overview'
);


// MLS-80 / Wave D3 — look43 must not hide honesty ribbon / focus destinations on public host
assert.ok(
  fs.readFileSync(path.join(root, 'site/look43.js'), 'utf8').includes("quoteSource==='live'") &&
    fs.readFileSync(path.join(root, 'site/look43.js'), 'utf8').includes('SNAPSHOT · DEMO DATA'),
  'look43 feed keeps LIVE/DEMO honesty on public host'
);

assert.ok(demoChrome.includes('MLS-80') || demoChrome.includes('look43 must not swallow'), 'D3 look43 honesty override present');
assert.ok(demoChrome.includes('body.look43-on .desk-ribbon') && demoChrome.includes('display: flex'), 'look43 ribbon forced visible on demo');
assert.ok(demoWiring.includes('look43-feed'), 'wiring syncs look43 feed LIVE/DEMO text');

require(path.join(__dirname, 'test_ribbon_honesty_sync.cjs'));
require(path.join(__dirname, 'test_ribbon_honesty_live.cjs'));
require(path.join(__dirname, 'test_public_host_mode.cjs'));
console.log(
  `Public demo bundle OK · v${snapshot.version} · ${snapshot.heatmap.rows.length} directory rows · ${(fs.statSync(path.join(root, 'site/demo/snapshot.json')).size / 1024).toFixed(0)} KB · ${snapshot.workspace.v3Calc.portfolio.holdings.length} demo holdings`
);