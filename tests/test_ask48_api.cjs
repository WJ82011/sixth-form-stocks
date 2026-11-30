/* Serverless ask48 + intelligence APIs for Vercel outputDirectory site. */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

const root = path.join(__dirname, '..');
const ask48Api = require('../lib/ask48-api');
const intelligenceApi = require('../lib/intelligence-api');

ask48Api.resetAsk48ApiState();
intelligenceApi.resetIntelligenceApiState();

const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
assert.equal(vercel.outputDirectory, 'site');
assert.ok(vercel.functions['api/ask48.js'], 'vercel configures api/ask48.js');
assert.ok(vercel.functions['api/intelligence.js'], 'vercel configures api/intelligence.js');
assert.ok(
  vercel.rewrites.some((row) => row.source === '/api/v3/ask48' && row.destination === '/api/ask48'),
  'rewrite /api/v3/ask48 → /api/ask48'
);
assert.ok(fs.existsSync(path.join(root, 'api/ask48.js')));
assert.ok(fs.existsSync(path.join(root, 'api/intelligence.js')));

const compare = ask48Api.handleAsk48Request({
  cwd: root,
  query: { question: 'Compare Apple to Nvidia', symbol: 'AAPL' },
});
assert.equal(compare.statusCode, 200);
assert.equal(compare.body.kind, 'best');
assert.match(compare.body.answer || '', /AAPL|NVDA/);
assert.ok(compare.body.supported);

const advice = ask48Api.handleAsk48Request({
  cwd: root,
  query: { question: 'Should I buy Apple now?', symbol: 'AAPL' },
});
assert.equal(advice.statusCode, 200);
assert.equal(advice.body.kind, 'advice');
assert.equal(advice.body.supported, false);

const saved = ask48Api.handleAsk48Request({
  cwd: root,
  query: { saved: '1', symbol: 'AAPL' },
});
assert.equal(saved.statusCode, 200);
assert.deepEqual(saved.body.saved, []);

const intel = intelligenceApi.handleIntelligenceRequest({
  cwd: root,
  query: { symbol: 'AAPL' },
});
assert.equal(intel.statusCode, 200);
assert.ok(intel.body.hour);
assert.ok(Number.isFinite(Number(intel.body.hour.low?.p)), 'hour.low filled');
assert.ok(Number.isFinite(Number(intel.body.hour.high?.p)), 'hour.high filled');
assert.ok(Number.isFinite(Number(intel.body.day.low?.p)), 'day.low filled');
assert.ok(Number.isFinite(Number(intel.body.day.high?.p)), 'day.high filled');

const cloud = fs.readFileSync(path.join(root, 'site/cloud-host.js'), 'utf8');
assert.match(cloud, /tryLiveAsk48Api/);
assert.match(cloud, /tryLiveIntelligenceApi/);
assert.match(cloud, /normaliseIntelligencePacket/);

const intelligenceJs = fs.readFileSync(path.join(root, 'site/intelligence.js'), 'utf8');
assert.match(intelligenceJs, /function extrema/);
assert.match(intelligenceJs, /Recorded prices are present, but first\/last/);

const viewLoader = fs.readFileSync(path.join(root, 'site/view-loader.js'), 'utf8');
assert.match(viewLoader, /el\.async = false/);
assert.match(viewLoader, /intelligence\.js\?v=6\.9\.2/);

console.log('ask48/intelligence serverless API OK');
