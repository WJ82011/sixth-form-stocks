'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

const demoWiring = fs.readFileSync(path.join(root, 'site/demo-wiring.js'), 'utf8');
const v43 = fs.readFileSync(path.join(root, 'site/v43.js'), 'utf8');
const pro = fs.readFileSync(path.join(root, 'site/pro.js'), 'utf8');
const cloud = fs.readFileSync(path.join(root, 'site/cloud-host.js'), 'utf8');

assert.ok(
  demoWiring.includes('window.MarketDeskDemoWiring = window.MarketDeskDemo'),
  'demo wiring exports MarketDeskDemoWiring alias for cloud-host'
);
assert.ok(
  cloud.includes('MarketDeskDemo?.assertDemoChrome') ||
    cloud.includes('MarketDeskDemoWiring?.assertDemoChrome'),
  'cloud-host calls assertDemoChrome after quote source changes'
);
assert.ok(
  v43.includes('assertDemoChrome') && !/demo\?\s*\(\s*'DEMO · '\s*\+/.test(v43),
  'v43 defers left ribbon to assertDemoChrome on public demo instead of DEMO · edition'
);
assert.ok(
  pro.includes('assertDemoChrome') && !/demo\?\s*\(\s*'DEMO · '\s*\+/.test(pro),
  'pro defers left ribbon to assertDemoChrome on public demo instead of DEMO · edition'
);
assert.ok(
  demoWiring.includes('syncFocusNav(selected)') && demoWiring.includes('assertDemoChrome()'),
  'demo wiring re-syncs honesty chrome when sidebar view changes'
);
assert.ok(
  demoWiring.includes('queueMicrotask(() => assertDemoChrome())'),
  'edition toggle re-syncs ribbon after v43/pro label handlers'
);
assert.ok(
  demoWiring.includes("live ? 'LIVE / 01' : 'DEMO / 01'"),
  'syncHonestyRibbon keeps LIVE/DEMO left edition aligned with quote source'
);

console.log('Ribbon honesty sync regression tests OK');