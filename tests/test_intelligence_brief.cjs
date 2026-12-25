/* Stage A — unified Intelligence company brief (public API + UI chrome). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const briefApi = require('../lib/intelligence-brief');
const intelligenceApi = require('../lib/intelligence-api');
const ask48Api = require('../lib/ask48-api');

intelligenceApi.resetIntelligenceApiState();
ask48Api.resetAsk48ApiState();

const snapshot = JSON.parse(fs.readFileSync(path.join(root, 'site/demo/snapshot.json'), 'utf8'));
const packet = snapshot.intelligence.AAPL;
assert.ok(packet, 'AAPL intelligence fixture');

const demoBrief = briefApi.buildCompanyBrief(
  { ...packet, symbol: 'AAPL', label: 'DEMO / SNAPSHOT', asOfDay: '2026-09-09' },
  { snapshot, now: Date.parse('2026-09-10T12:00:00Z'), host: 'public' }
);
assert.equal(demoBrief.symbol, 'AAPL');
assert.equal(demoBrief.quote.honesty, 'SNAPSHOT');
assert.ok(Number.isFinite(demoBrief.quote.price), 'snapshot quote price');
assert.ok(Number.isFinite(demoBrief.eod.close) || demoBrief.eod.honesty === 'UNAVAILABLE');
assert.equal(demoBrief.profile.status, 'ok');
assert.ok(demoBrief.nextEvent === null || demoBrief.nextEvent.date);
assert.ok(Array.isArray(demoBrief.evidence) && demoBrief.evidence.length >= 3);
assert.ok(demoBrief.evidence.every((row) => row.honesty && row.tab));
assert.match(demoBrief.freshness.notice, /tick tape/i);

const liveBrief = briefApi.buildCompanyBrief(
  { ...packet, symbol: 'AAPL', label: 'DEMO · price window LIVE · CACHED', day: { ...packet.day, provider: 'massive', liveCloses: true, label: 'LIVE · CACHED Massive last close 2026-09-09' } },
  {
    snapshot,
    now: Date.parse('2026-09-10T12:00:00Z'),
    host: 'public',
    liveQuote: { c: 350.1, pc: 348.5, t: Date.parse('2026-09-10T15:30:00Z') / 1000, live: true, label: 'LIVE · CACHED' },
  }
);
assert.equal(liveBrief.quote.honesty, 'LIVE · CACHED');
assert.equal(liveBrief.eod.honesty, 'LIVE · CACHED');
assert.match(String(liveBrief.honesty), /LIVE|DEMO/i);

async function main() {
  const intel = await intelligenceApi.handleIntelligenceRequest({
    cwd: root,
    query: { symbol: 'AAPL' },
    env: {},
  });
  assert.equal(intel.statusCode, 200);
  assert.ok(intel.body.brief, 'serverless intelligence attaches brief');
  assert.equal(intel.body.hubVersion, 1);
  assert.equal(intel.body.symbol, 'AAPL');
  assert.equal(intel.body.brief.symbol, 'AAPL');
  assert.ok(intel.body.brief.quote);
  assert.ok(['SNAPSHOT', 'DEMO', 'LIVE · CACHED', 'UNAVAILABLE'].includes(intel.body.brief.quote.honesty));
  assert.ok(Array.isArray(intel.body.brief.evidence));
  assert.ok(intel.body.brief.evidence.some((row) => row.tab === 'sources'));
  assert.ok(intel.body.brief.evidence.some((row) => row.tab === 'chart'));

  // Wrong-symbol fallback regression: missing intelligence packets must not become AAPL.
  const brkQuote = snapshot.quotes['BRK.B'];
  assert.ok(brkQuote && Number.isFinite(Number(brkQuote.c)), 'snapshot has a BRK.B quote');
  const brk = await intelligenceApi.handleIntelligenceRequest({
    cwd: root,
    query: { symbol: 'BRK.B' },
    env: {},
  });
  assert.equal(brk.statusCode, 200);
  assert.equal(brk.body.symbol, 'BRK.B');
  assert.equal(brk.body.brief.symbol, 'BRK.B');
  assert.notEqual(String(brk.body.brief.name || '').toLowerCase(), 'apple');
  assert.match(String(brk.body.brief.name || ''), /Berkshire/i);
  assert.equal(Number(brk.body.brief.quote.price), Number(brkQuote.c));
  assert.notEqual(Number(brk.body.brief.quote.price), Number(snapshot.quotes.AAPL.c));
  assert.ok(['SNAPSHOT', 'DEMO', 'LIVE · CACHED'].includes(brk.body.brief.quote.honesty));
  assert.ok(Array.isArray(brk.body.brief.evidence) && brk.body.brief.evidence.length >= 3);
  assert.ok(
    brk.body.brief.evidence.every((row) => !/AAPL|Apple/i.test(`${row.title || ''} ${row.detail || ''}`)),
    'BRK.B evidence must not carry Apple / AAPL copy'
  );
  assert.match(String(brk.body.brief.freshness?.notice || ''), /tick tape/i);
  assert.equal(String(brk.body.financial?.summary || '').includes('AAPL'), false);

  const missing = await intelligenceApi.handleIntelligenceRequest({
    cwd: root,
    query: { symbol: 'BF.B' },
    env: {},
  });
  assert.equal(missing.statusCode, 200);
  assert.equal(missing.body.symbol, 'BF.B');
  assert.equal(missing.body.brief.symbol, 'BF.B');
  assert.equal(missing.body.brief.quote.price, null);
  assert.equal(missing.body.brief.quote.honesty, 'UNAVAILABLE');
  assert.equal(missing.body.brief.profile.status, 'unavailable');
  assert.equal(missing.body.brief.eod.honesty, 'UNAVAILABLE');
  assert.equal(missing.body.brief.eod.close, null);
  assert.equal(missing.body.brief.eod.asOf, null);
  assert.equal(missing.body.brief.eod.asOfDay, null, 'unavailable EOD must not keep a snapshot as-of day');
  assert.equal(missing.body.asOfDay, null, 'BF.B packet must not inherit the bundle snapshot date');
  assert.equal(missing.body.asOf, null, 'BF.B packet must not stamp the request time as the data date');
  assert.equal(missing.body.brief.asOf, null, 'BF.B brief must not stamp the request time as the data date');
  assert.ok(Number.isFinite(missing.body.brief.freshness.checkedAt), 'BF.B still records when the request was checked');
  assert.doesNotMatch(
    String(missing.body.notice || ''),
    /as of \d{4}-\d{2}-\d{2}|price window as of/i,
    'BF.B notice must not imply a dated close that is not in the packet'
  );
  const missingEod = (missing.body.brief.evidence || []).find((row) => row.id === 'src-eod');
  assert.ok(missingEod, 'BF.B sources include last EOD close');
  assert.equal(missingEod.honesty, 'UNAVAILABLE');
  assert.equal(missingEod.asOf, null);
  assert.equal(missingEod.asOfLabel, null, 'unavailable EOD evidence must not keep a snapshot as-of label');
  assert.notEqual(String(missing.body.brief.name || '').toLowerCase(), 'apple');
  assert.ok(
    (missing.body.brief.evidence || []).every((row) => !/AAPL|Apple/i.test(`${row.title || ''} ${row.detail || ''}`)),
    'missing-field symbol must not inherit Apple evidence'
  );

  assert.ok(brk.body.brief.eod.asOfDay, 'BRK.B with a snapshot close keeps an EOD as-of day');
  assert.match(String(brk.body.notice || ''), /as of \d{4}-\d{2}-\d{2}/);

  const askDemo = await ask48Api.handleAsk48Request({
    cwd: root,
    query: { question: 'What does the chart show for this stock?', symbol: 'AAPL' },
    env: {},
  });
  assert.equal(askDemo.statusCode, 200);
  assert.equal(askDemo.body.kind, 'move');
  assert.match(askDemo.body.label || '', /DEMO|SNAPSHOT/i);
  assert.ok(askDemo.body.honesty);

  const askLive = await ask48Api.handleAsk48Request({
    cwd: root,
    query: { question: 'What does the chart show for this stock?', symbol: 'AAPL' },
    env: { FINNHUB_API_KEY: 'test-key-not-used-for-network-in-this-path' },
  });
  assert.equal(askLive.statusCode, 200);
  assert.equal(askLive.body.kind, 'move');
  assert.equal(askLive.body.label, 'LIVE QUOTES (CACHED)');
  assert.match(askLive.body.honesty || '', /LIVE cached quotes/i);

  const indexHtml = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
  assert.match(indexHtml, /id="mdi-brief"/);
  assert.match(indexHtml, /id="mdi-evidence-rail"/);
  assert.match(indexHtml, /data-evidence-tab="sources"/);
  assert.match(indexHtml, /data-evidence-tab="news"/);
  assert.match(indexHtml, /data-evidence-tab="sec"/);
  assert.match(indexHtml, /data-evidence-tab="chart"/);

  const intelligenceJs = fs.readFileSync(path.join(root, 'site/intelligence.js'), 'utf8');
  assert.match(intelligenceJs, /function renderBrief/);
  assert.match(intelligenceJs, /function renderEvidence/);
  assert.match(intelligenceJs, /data-evidence-tab/);
  assert.match(intelligenceJs, /packet\.honesty/);

  const viewLoader = fs.readFileSync(path.join(root, 'site/view-loader.js'), 'utf8');
  assert.match(viewLoader, /intelligence\.js\?v=6\.11\.8-mdi-a6/);
  assert.match(viewLoader, /intelligence\.css\?v=6\.11\.8-mdi-a7/);

  const css = fs.readFileSync(path.join(root, 'site/intelligence.css'), 'utf8');
  assert.match(css, /\.mdi-brief-grid/);
  assert.match(css, /\.mdi-evidence-rail/);
  assert.match(css, /\.mdi-evidence-item-head strong\{color:#e8edf2\}/);
  assert.match(css, /html\[data-theme=light\] #mdi-status\{color:#182521\}/);
  assert.match(css, /html\[data-theme=light\] \.mdi-brief-lead/);
  assert.match(css, /#mdi-brief-freshness/);
  assert.match(css, /\.mdi-evidence-head p/);
  assert.match(css, /html\[data-theme=light\] \.mdi-card p/);
  assert.match(css, /html\[data-theme=light\] \.mdi-card small\{color:#31443c\}/);
  assert.match(css, /\.mdi-card p,\.mdi-card small\{line-height:1\.8;color:#b7c5d1\}/);

  const cloud = fs.readFileSync(path.join(root, 'site/cloud-host.js'), 'utf8');
  assert.match(cloud, /attachDemoIntelligenceBrief/);
  assert.doesNotMatch(cloud, /intelligence\?\.\[sym\]\s*\|\|\s*snapshot\?\.intelligence\?\.AAPL/);
  const intelApiSrc = fs.readFileSync(path.join(root, 'lib/intelligence-api.js'), 'utf8');
  assert.doesNotMatch(intelApiSrc, /intelligence\?\.\[sym\]\s*\|\|\s*snapshot\?\.intelligence\?\.AAPL/);

  // UI smoke: brief + evidence render from a packet with brief attached.
  const nodes = new Map();
  function el(id) {
    if (!nodes.has(id)) {
      nodes.set(id, {
        value: '',
        textContent: '',
        innerHTML: '',
        hidden: false,
        dataset: {},
        onclick: null,
        setAttribute() {},
        getAttribute() { return null; },
      });
    }
    return nodes.get(id);
  }
  const events = {};
  const sandbox = {
    window: {},
    document: {
      readyState: 'loading',
      getElementById: el,
      addEventListener: (k, f) => { events[k] = f; },
      querySelectorAll: (sel) => {
        if (sel === '[data-evidence-tab]') {
          return ['sources', 'news', 'sec', 'chart'].map((tab) => ({
            dataset: { evidenceTab: tab },
            id: 'mdi-tab-' + tab,
            setAttribute() {},
            tabIndex: 0,
            addEventListener() {},
          }));
        }
        if (sel === `[data-evidence-tab="sources"]`) {
          return [{ id: 'mdi-tab-sources', dataset: { evidenceTab: 'sources' } }];
        }
        return [];
      },
      querySelector: () => ({ id: 'mdi-tab-sources' }),
      documentElement: { dataset: {} },
      body: { dataset: {} },
    },
    E: { selected: 'AAPL', range: '1H' },
    Date,
    JSON,
    Math,
    URL,
    Blob,
    setTimeout,
    fetch: async () => ({
      ok: true,
      json: async () => ({
        symbol: 'AAPL',
        asOf: Date.now(),
        label: 'DEMO / SNAPSHOT',
        hour: packet.hour,
        day: packet.day,
        model: packet.model,
        financial: packet.financial,
        retention: 'test',
        brief: demoBrief,
        hubVersion: 1,
      }),
    }),
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, 'site/intelligence.js'), 'utf8') + '\nglobalThis.mdi=MDI;', sandbox);
  events.DOMContentLoaded();
  el('mdi-symbol').value = 'AAPL';
  await el('mdi-refresh').onclick();
  assert.equal(el('mdi-brief').hidden, false);
  assert.match(el('mdi-brief-grid').innerHTML, /Quote|EOD|Profile|event/i);
  assert.equal(el('mdi-evidence-rail').hidden, false);
  assert.match(el('mdi-evidence-panel').innerHTML, /As of|honesty|SNAPSHOT|quote/i);
  assert.match(el('mdi-status').textContent, /checked at/i);
  assert.match(el('mdi-status').textContent, /data as of/i);
  assert.doesNotMatch(el('mdi-status').textContent, /data checked at/i);

  // Missing numeric fields must render as em dash, never as 0.00.
  el('mdi-symbol').value = 'BF.B';
  sandbox.fetch = async () => ({
    ok: true,
    json: async () => missing.body,
  });
  await el('mdi-refresh').onclick();
  assert.match(el('mdi-brief-title').textContent, /BF\.B/);
  assert.doesNotMatch(el('mdi-brief-grid').innerHTML, /0\.00/);
  assert.match(el('mdi-brief-grid').innerHTML, /UNAVAILABLE/);
  assert.match(el('mdi-brief-grid').innerHTML, /—/);
  assert.match(el('mdi-brief-grid').innerHTML, /as-of unavailable/);
  assert.doesNotMatch(el('mdi-brief-grid').innerHTML, /as of 2026-12-04|2026-12-04/i);
  assert.match(el('mdi-evidence-panel').innerHTML, /as-of unavailable/);
  assert.doesNotMatch(el('mdi-evidence-panel').innerHTML, /As of 2026-12-04/);
  assert.match(el('mdi-status').textContent, /BF\.B/);
  assert.match(el('mdi-status').textContent, /checked at/i);
  assert.match(el('mdi-status').textContent, /data as-of unavailable/i);
  assert.doesNotMatch(el('mdi-status').textContent, /data checked at/i);
  assert.doesNotMatch(el('mdi-status').textContent, /data as of /i);
  assert.doesNotMatch(el('mdi-brief-grid').innerHTML, /as of 2026-12-04|2026-12-04/i);

  console.log('Intelligence Stage A brief · Ask48 honesty parity · evidence rail PASS');
}

module.exports = main().catch((err) => {
  console.error(err);
  process.exit(1);
});
