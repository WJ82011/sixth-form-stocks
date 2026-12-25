'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const contract = require('./phase2-contracts.json');
const quotes = require('../lib/quotes-api');
const news = require('../lib/news-api');
const intelligence = require('../lib/intelligence-api');
const { handleCandlesRequest } = require('../lib/candles-api');
const { handleAsk48Request } = require('../lib/ask48-api');
const crypto = require('../lib/crypto-api');
const vercel = require('../vercel.json');
const snapshot = require('../site/demo/snapshot.json');
const root = path.resolve(__dirname, '..');

async function main() {
  const app = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
  const browserRule = app.match(/^const safeSymbol = .*;$/m)[0];
  const browserSymbol = vm.runInNewContext(browserRule + '\nsafeSymbol');
  for (const [raw, expected] of Object.entries(contract.symbols)) {
    for (const validate of [quotes.validSymbol, news.validSymbol]) assert.equal(validate(raw), expected, raw);
    assert.equal(browserSymbol(raw.trim().toUpperCase()), Boolean(expected), raw);
  }

  const offline = {cwd:root, env:{}, now:Date.parse('2026-12-06T12:00:00Z'),
    fetchImpl:() => { throw new Error('Unexpected provider call'); }};
  const symbols = Object.keys(snapshot.quotes).slice(0, 20);
  assert.ok(symbols.length > contract.quoteLimits.public);
  const batch = await quotes.handleQuotesRequest({...offline, mode:'quotes', query:{symbols:symbols.join(',')}});
  assert.equal(batch.statusCode, 200);
  assert.equal(batch.body.max_symbols, contract.quoteLimits.public);
  assert.equal(batch.body.items.length, contract.quoteLimits.public);
  assert.ok(batch.body.items.every(item => item.demoMode && item.live === false));

  for (const resolution of [...contract.resolutions.mac, '2']) {
    const packet = await handleCandlesRequest({...offline, mode:'candles', query:{
      symbol:'AAPL', from:'1764547200', to:'1796688000', resolution,
    }});
    if (contract.resolutions.public.includes(resolution)) {
      assert.equal(packet.statusCode, 200, resolution);
    } else {
      assert.equal(packet.statusCode, 400, resolution);
      assert.match(packet.body.error, /Unsupported chart resolution/);
    }
  }

  const ask = await handleAsk48Request({...offline, query:{symbol:'AAPL', question:contract.ask.question}});
  assert.equal(ask.statusCode, 200);
  assert.equal(ask.body.kind, contract.ask.kind);
  assert.equal(ask.body.supported, contract.ask.supported);
  assert.equal(ask.body.offline, true);
  assert.match(ask.body.label, /DEMO|SNAPSHOT/);
  const intel = await intelligence.handleIntelligenceRequest({...offline, query:{symbol:'AAPL'}});
  assert.equal(intel.statusCode, 200);
  assert.equal(intel.body.symbol, 'AAPL');
  const missing = await intelligence.handleIntelligenceRequest({...offline, query:{symbol:'BF.B'}});
  assert.equal(missing.statusCode, 200);
  assert.equal(missing.body.symbol, 'BF.B');
  assert.notEqual(missing.body.symbol, 'AAPL');
  assert.equal(missing.body.brief.symbol, 'BF.B');
  assert.equal(missing.body.brief.eod.close, null);
  assert.equal(missing.body.brief.eod.asOfDay, null);
  assert.equal(missing.body.asOfDay, null);
  assert.ok(intel.body.hour && intel.body.day && intel.body.model);
  assert.match(intel.body.label, /DEMO|SNAPSHOT/);

  assert.ok(!fs.existsSync(path.join(root, 'api/tape.js')));
  assert.ok(!vercel.rewrites.some(rule => /\btape\b/.test(rule.source)));

  /** Vercel includeFiles is a node-glob. Brace lists are valid; bare commas are ambiguous. */
  function includePaths(pattern) {
    const text = String(pattern || '').trim();
    const braced = text.match(/^\{([^}]+)\}$/);
    if (braced) return braced[1].split(',').map((part) => part.trim()).filter(Boolean);
    if (text.includes(',') && !text.includes('{')) {
      // Documented hazard: treat as multi-path for offline verification only.
      return text.split(',').map((part) => part.trim()).filter(Boolean);
    }
    return [text];
  }

  for (const kind of ['quote', 'chart', 'board']) {
    const entry = `api/crypto-${kind}.js`;
    const include = vercel.functions[entry].includeFiles;
    assert.match(include, /\{[^}]*site\/demo\/snapshot\.json[^}]*lib\/crypto-catalog\.json[^}]*\}|\{[^}]*lib\/crypto-catalog\.json[^}]*site\/demo\/snapshot\.json[^}]*\}/,
      entry + ' includeFiles must use brace-glob for snapshot + catalog');
    const paths = includePaths(include);
    assert.ok(paths.includes('site/demo/snapshot.json'), entry + ' must include demo snapshot');
    assert.ok(paths.includes('lib/crypto-catalog.json'), entry + ' must include crypto catalog');
    for (const rel of paths) {
      assert.ok(fs.existsSync(path.join(root, rel)), entry + ' includeFiles path missing on disk: ' + rel);
    }
    assert.equal(typeof require(`../${entry}`), 'function');
  }

  // Static require path used inside the crypto helper (file-tracing + runtime).
  const catalog = require('../lib/crypto-catalog.json');
  assert.ok(catalog.products['BTC-USD']);
  assert.deepEqual(crypto.RANGES['1Y'], { step: 86400, count: 365 });
  assert.deepEqual(Object.keys(catalog.products).sort(), Object.keys(crypto.PRODUCTS).sort());

  // Simulated function cwd: crypto-api resolves catalog beside itself under lib/.
  const catalogBesideHelper = path.join(root, 'lib', 'crypto-catalog.json');
  const snapshotBesideSite = path.join(root, 'site', 'demo', 'snapshot.json');
  assert.ok(fs.existsSync(catalogBesideHelper));
  assert.ok(fs.existsSync(snapshotBesideSite));
  const snap = JSON.parse(fs.readFileSync(snapshotBesideSite, 'utf8'));
  assert.ok(snap && typeof snap === 'object');

  console.log('Phase 2 public route and packaging contracts passed');
}
module.exports = main();
if (require.main === module) module.exports.catch(error => { console.error(error); process.exitCode = 1; });
