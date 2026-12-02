'use strict';

/* Regression harness (DOM): simulates live quote upgrade + view/edition churn. */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');

function loadScript(relative) {
  const code = fs.readFileSync(path.join(root, relative), 'utf8');
  const ctx = {
    window: {
      MarketDeskHost: { demoMode: true, quoteSource: 'snapshot', snapshotGenerated: '2025-11-01' },
      MarketDeskPublicHost: { resolve: () => ({ demoMode: true }) },
      document: {
        documentElement: { dataset: { demoMode: 'true', quoteSource: 'snapshot' } },
        body: { dataset: { edition: 'signal', focusShell: 'focus' } },
        readyState: 'complete',
        querySelector: () => null,
        querySelectorAll: () => [],
        getElementById: () => null,
        addEventListener: () => {},
      },
      location: { hostname: 'sixth-form-stocks.vercel.app', search: '' },
      dispatchEvent: () => {},
      addEventListener: () => {},
      E: { view: 'overview', initialised: true },
    },
    document: null,
    console,
    queueMicrotask: (fn) => fn(),
    localStorage: { getItem: () => null, setItem: () => {} },
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
  };
  ctx.document = ctx.window.document;
  vm.runInNewContext(code, ctx, { filename: relative });
  return ctx.window;
}

const win = loadScript('site/demo-wiring.js');

assert.equal(typeof win.MarketDeskDemoWiring?.assertDemoChrome, 'function', 'wiring alias');
assert.equal(typeof win.MarketDeskDemo?.syncHonestyRibbon, 'function', 'syncHonestyRibbon');

win.MarketDeskHost.quoteSource = 'live';
win.document.documentElement.dataset.quoteSource = 'live';

const left = { innerHTML: '' };
const right = { innerHTML: '' };
const ids = new Map([
  ['desk-edition-label', { textContent: 'DEMO · STANDARD' }],
  ['desk-session-label', { textContent: 'SNAPSHOT' }],
  ['top-status', { textContent: '' }],
  ['connection-dot', { className: 'status-dot amber' }],
  ['top-dot', { className: 'status-dot amber' }],
]);

win.document.querySelector = (sel) => {
  if (sel === '.desk-ribbon-left') return left;
  if (sel === '.desk-ribbon-right') return right;
  return null;
};
win.document.getElementById = (id) => ids.get(id) || null;

win.MarketDeskDemo.syncHonestyRibbon(true, '');
assert.ok(left.innerHTML.includes('LIVE / 01'), 'live left edition');
assert.ok(!left.innerHTML.includes('DEMO ·'), 'no DEMO · edition drift on live left ribbon');
assert.ok(right.innerHTML.includes('LIVE · CACHED QUOTES'), 'live right ribbon');

console.log('Ribbon honesty live DOM harness OK');