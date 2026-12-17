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

async function main() {
  const compare = await ask48Api.handleAsk48Request({
    cwd: root,
    query: { question: 'Compare Apple to Nvidia', symbol: 'AAPL' },
  });
  assert.equal(compare.statusCode, 200);
  assert.equal(compare.body.kind, 'best');
  assert.match(compare.body.answer || '', /AAPL|NVDA/);
  assert.ok(compare.body.supported);

  const advice = await ask48Api.handleAsk48Request({
    cwd: root,
    query: { question: 'Should I buy Apple now?', symbol: 'AAPL' },
  });
  assert.equal(advice.statusCode, 200);
  assert.equal(advice.body.kind, 'advice');
  assert.equal(advice.body.supported, false);

  const saved = await ask48Api.handleAsk48Request({
    cwd: root,
    query: { saved: '1', symbol: 'AAPL' },
  });
  assert.equal(saved.statusCode, 200);
  assert.deepEqual(saved.body.saved, []);

  const intel = await intelligenceApi.handleIntelligenceRequest({
    cwd: root,
    query: { symbol: 'AAPL' },
  });
  assert.equal(intel.statusCode, 200);
  assert.ok(intel.body.hour);
  assert.ok(Number.isFinite(Number(intel.body.hour.low?.p)), 'hour.low filled');
  assert.ok(Number.isFinite(Number(intel.body.hour.high?.p)), 'hour.high filled');
  assert.ok(Number.isFinite(Number(intel.body.day.low?.p)), 'day.low filled');
  assert.ok(Number.isFinite(Number(intel.body.day.high?.p)), 'day.high filled');
  assert.match(intel.body.label || '', /DEMO|SNAPSHOT/i);

  // Missing on-disk snapshot → remote DEMO pack via VERCEL_URL (production lambda path).
  intelligenceApi.resetIntelligenceApiState();
  ask48Api.resetAsk48ApiState();
  const remoteSnap = JSON.parse(fs.readFileSync(path.join(root, 'site/demo/snapshot.json'), 'utf8'));
  const remoteIntel = await intelligenceApi.handleIntelligenceRequest({
    cwd: path.join(root, 'does-not-exist-for-snapshot'),
    env: { VERCEL_URL: 'sixth-form-stocks.vercel.app' },
    query: { symbol: 'AAPL' },
    fetchImpl: async (url) => {
      assert.match(String(url), /\/demo\/snapshot\.json$/);
      return {
        ok: true,
        async json() {
          return remoteSnap;
        },
      };
    },
  });
  assert.equal(remoteIntel.statusCode, 200);
  assert.ok(remoteIntel.body.hour);

  const cloud = fs.readFileSync(path.join(root, 'site/cloud-host.js'), 'utf8');
  assert.match(cloud, /tryLiveAsk48Api/);
  assert.match(cloud, /tryLiveIntelligenceApi/);
  assert.match(cloud, /normaliseIntelligencePacket/);
  assert.match(cloud, /CHECKING QUOTES/);
  assert.match(cloud, /quoteProbeDone/);
  assert.match(cloud, /NOT A TICK TAPE/);

  const intelligenceJs = fs.readFileSync(path.join(root, 'site/intelligence.js'), 'utf8');
  assert.match(intelligenceJs, /function extrema/);
  assert.match(intelligenceJs, /Recorded prices are present, but first\/last/);

  const viewLoader = fs.readFileSync(path.join(root, 'site/view-loader.js'), 'utf8');
  assert.match(viewLoader, /el\.async = false/);
  assert.match(viewLoader, /intelligence\.js\?v=6\.11\.8-mdi-a/);
  assert.match(viewLoader, /ask48\.js\?v=6\.9\.3-mdi-a/);
  assert.ok(intel.body.brief, 'Stage A brief attached');
  assert.equal(intel.body.hubVersion, 1);

  console.log('ask48/intelligence serverless API OK');
}

module.exports = main().catch((err) => {
  console.error(err);
  process.exit(1);
});
