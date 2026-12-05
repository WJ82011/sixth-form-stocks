'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const ctx = { document: { addEventListener() {} } };
vm.createContext(ctx);
for (const file of ['screener.js', 'heatmap.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../site/' + file), 'utf8'), ctx);
}
vm.runInContext('globalThis.h = HeatmapMath;', ctx);
const h = ctx.h;

const rows = [
  { symbol: 'AAPL', name: 'Apple', category: 'Technology', change: 1.2 },
  { symbol: 'MSFT', name: 'Microsoft', category: 'Technology', change: -0.4 },
  { symbol: 'NVDA', name: 'NVIDIA', category: 'Technology', change: -2.0 },
  { symbol: 'XOM', name: 'Exxon', category: 'Energy', change: 0.5 },
  { symbol: 'CVX', name: 'Chevron', category: 'Energy', change: null }
];

{
  const tech = h.clusterStats(rows.filter((r) => r.category === 'Technology'));
  assert.equal(tech.n, 3);
  assert.equal(tech.up, 1);
  assert.equal(tech.down, 2);
  assert.ok(Math.abs(tech.avg - ((1.2 - 0.4 - 2.0) / 3)) < 1e-9);
}

{
  const map = h.clusterMap(rows);
  assert.equal(map.length, 2);
  const tech = map.find((item) => item.name === 'Technology');
  assert.equal(tech.n, 3);
  const energy = map.find((item) => item.name === 'Energy');
  assert.equal(energy.n, 1, 'null change rows stay out of the average count');
}

{
  const why = h.whyCluster('Technology', rows, '1 day');
  assert.match(why.text, /Why this cluster/);
  assert.match(why.text, /Technology/);
  assert.match(why.text, /category average/);
  assert.match(why.text, /heatmap snapshot rows/);
  assert.match(why.text, /not a market index/);
  assert.equal(why.stats.n, 3);
}

{
  const empty = h.whyCluster('Games', rows, '1 day');
  assert.match(empty.text, /no usable labelled period returns/i);
  assert.equal(empty.stats.n, 0);
}

{
  const blank = h.whyCluster('', rows);
  assert.equal(blank.text, '');
}

console.log('test_heatmap_cluster: ok');
