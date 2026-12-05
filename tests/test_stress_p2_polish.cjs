/* Stress-test P2 polish — mobile chrome height, heatmap filter on mode switch, search clear-after-pick. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const lookCss = fs.readFileSync(path.join(root, 'site/look43.css'), 'utf8');
const chrome = fs.readFileSync(path.join(root, 'site/demo-chrome.css'), 'utf8');
const look43 = fs.readFileSync(path.join(root, 'site/look43.js'), 'utf8');
const heat = fs.readFileSync(path.join(root, 'site/heatmap.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
const loader = fs.readFileSync(path.join(root, 'site/view-loader.js'), 'utf8');

// 1) Mobile sticky chrome — two-row layout, feed hidden, tighter inset.
assert.match(lookCss, /two-row sticky chrome/);
assert.match(lookCss, /#look43-feed\{display:none !important\}/);
assert.match(lookCss, /#look43-search\{order:5;flex:1 1 100%;min-width:100%\}/);
assert.match(lookCss, /#look43-mode button\{min-height:36px;padding:7px 11px;font-size:12px/);
assert.match(lookCss, /padding-top:88px !important/);
assert.match(chrome, /padding-top: 88px !important/);
assert.match(chrome, /#look43-feed \{\s*display: none !important;/);
assert.doesNotMatch(chrome, /padding-top: 122px !important/);
assert.match(html, /look43\.css\?v=6\.11\.3/);
assert.match(html, /demo-chrome\.css\?v=6\.11\.3/);
assert.match(loader, /look43\.js\?v=6\.11\.3/);

// Standard/Professional stay present and tappable (not removed on narrow).
assert.match(look43, /data-v43-edition="standard"/);
assert.match(look43, /data-v43-edition="professional"/);
assert.match(lookCss, /#look43-mode button\{min-height:36px/);

// 2) Search clears typed ticker after successful pick.
assert.match(look43, /Clear typed query after a successful pick/);
assert.match(look43, /if\(queryInput\)\{queryInput\.value='';queryInput\.removeAttribute\('aria-activedescendant'\);\}/);
assert.doesNotMatch(look43, /if\(queryInput\)queryInput\.value=symbol;/);

// 3) Heatmap cluster filter clears on edition change.
assert.match(heat, /Cluster filter is in-DOM session state/);
assert.match(heat, /marketdesk:edition-change',onEditionChange/);
assert.match(heat, /function onEditionChange\(\)\{\s*if\(\$\('heat-category'\)\?\.value\)clearCategory\(\);/);
assert.match(loader, /heatmap\.js\?v=4\.6\.1/);

// Behavioural: edition-change clears category through Heatmap.setup wiring.
const nodes = new Map();
const events = [];
function el(id) {
  if (!nodes.has(id)) {
    nodes.set(id, {
      value: '',
      innerHTML: '',
      textContent: '',
      hidden: false,
      disabled: false,
      checked: false,
      events: {},
      dataset: {},
      classList: { add() {}, remove() {}, toggle() {} },
      options: [{ value: '' }, { value: 'Tech' }],
      addEventListener(k, f) { this.events[k] = f; },
      setAttribute(k, v) { this[k] = v; },
      querySelectorAll() { return []; },
      focus() {},
    });
  }
  return nodes.get(id);
}
const ctx = {
  document: {
    addEventListener() {},
    createElement: (tag) => ({ tagName: String(tag).toUpperCase(), value: '', textContent: '', appendChild() {} }),
    getElementById: el,
    querySelectorAll() { return []; },
    visibilityState: 'visible',
    activeElement: null,
    body: { dataset: {} },
  },
  E: { watch: ['AAPL'], view: 'heatmap', candles: new Map(), demoMode: true },
  savedJSON: (k, d) => d,
  saveJSON() {},
  Date, Number, Set, Map, Math, Array, Object, String, JSON, Promise, Intl,
  setInterval() {},
  setTimeout() { return 1; },
  clearTimeout() {},
  openStock() {},
  changeView() {},
  fetch: async () => ({ ok: true, json: async () => ({ rows: [{ symbol: 'AAPL', name: 'Apple', category: 'Tech', inDirectory: true, change: 1, price: 1, points: [], listingCurrency: 'USD' }], period: '1D', start: '2026-12-04', end: '2026-12-05', latestAvailableSession: '2026-12-05', completed: 6, required: 6, nextDay: null, configured: true, notice: 'fixture', cloudDemo: true }) }),
  Event: class {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
  },
};
ctx.window = ctx;
ctx.globalThis = ctx;
const listeners = {};
ctx.window.addEventListener = (type, fn) => { listeners[type] = fn; events.push(type); };
ctx.window.dispatchEvent = (ev) => { listeners[ev.type]?.(ev); return true; };
vm.createContext(ctx);
for (const file of ['screener.js', 'heatmap.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'site/' + file), 'utf8'), ctx);
}
vm.runInContext('globalThis.map=Heatmap;', ctx);
el('heat-scope').value = 'directory';
el('heat-period').value = '1D';
el('heat-sort').value = 'symbol';
el('heat-grouped').checked = true;
el('heat-category').value = '';
el('heat-search').value = '';
el('heat-map-options').open = false;
el('heat-controls').classList = { add() {}, remove() {}, toggle() {} };

(async () => {
  await ctx.map.open();
  assert.ok(events.includes('marketdesk:edition-change'), 'heatmap listens for edition changes');
  ctx.map.focusCategory('Tech', { scope: 'directory' });
  assert.equal(el('heat-category').value, 'Tech');
  ctx.window.dispatchEvent(new ctx.Event('marketdesk:edition-change', { detail: { edition: 'signal' } }));
  assert.equal(el('heat-category').value, '', 'Pro→Standard clears cluster filter');
  assert.equal(el('heat-clear-category').hidden, true);
  console.log('test_stress_p2_polish: ok');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
