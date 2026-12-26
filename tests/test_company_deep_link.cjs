/* ?company= deep links on the public demo desk — listings symbols without snapshot data. */
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const assert = require('node:assert/strict');

const listings = JSON.parse(fs.readFileSync(path.join(__dirname, '../site/listings-index.json'), 'utf8'));
const listingRow = listings.rows.find((row) => row.symbol === 'BF.B');
assert.ok(listingRow, 'BF.B fixture row');

const nodes = new Map();
const node = (id) => {
  if (!nodes.has(id)) {
    nodes.set(id, {
      id,
      value: '',
      textContent: '',
      innerHTML: '',
      hidden: false,
      classList: { add() {}, remove() {}, toggle() {} },
      dataset: {},
      attributes: {},
      setAttribute(k, v) {
        this.attributes[k] = String(v);
      },
      getAttribute(k) {
        return this.attributes[k];
      },
      querySelector() {
        return null;
      },
      querySelectorAll() {
        return [];
      },
    });
  }
  return nodes.get(id);
};

const alertEl = node('global-alert');
alertEl.classList = {
  hidden: true,
  add(k) {
    if (k === 'hidden') this.hidden = true;
  },
  remove(k) {
    if (k === 'hidden') this.hidden = false;
  },
  toggle() {},
};
let lastToast = '';
const context = {
  window: { location: { search: '?demo=1&company=BF.B' } },
  document: {
    readyState: 'loading',
    body: { dataset: { edition: 'signal' } },
    documentElement: { dataset: {} },
    addEventListener() {},
    getElementById: (id) => {
      if (id === 'global-alert') return alertEl;
      return node(id);
    },
    querySelectorAll() {
      return [];
    },
    querySelector() {
      return null;
    },
  },
  console,
  URL,
  Date,
  Math,
  Map,
  Set,
  JSON,
  Object,
  Number,
  String,
  Array,
  Promise,
  fetch: async (url) => {
    if (String(url).includes('listings-index.json')) {
      return { ok: true, json: async () => listings };
    }
    if (String(url).includes('stock-directory.json')) {
      return {
        ok: true,
        json: async () => JSON.parse(fs.readFileSync(path.join(__dirname, '../site/stock-directory.json'), 'utf8')),
      };
    }
    throw new Error('unexpected fetch ' + url);
  },
  setTimeout() {
    return 1;
  },
  clearTimeout() {},
  setInterval() {
    return 1;
  },
  clearInterval() {},
  toast(msg) {
    lastToast = String(msg);
  },
  MarketDeskHost: { demoMode: true, whenSnapshotReady: async () => {} },
};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../site/app.js'), 'utf8'), context);
const run = (s) => vm.runInContext(s, context);

(async () => {
  const bfb = await run('(async()=>resolveRequestedCompanySymbol("BF.B"))()');
  assert.equal(bfb.kind, 'ok');
  assert.equal(bfb.sym, 'BF.B');
  assert.match(bfb.name, /Brown Forman/i);

  run('E.demoMode=true;E.watch=["AAPL"];E.selected="AAPL";E.names={}');
  await run('(async()=>{const r=await resolveRequestedCompanySymbol("BF.B");if(r.kind==="ok"){E.selected=r.sym;if(r.name)E.names[r.sym]=r.name;}})()');
  assert.equal(run('E.selected'), 'BF.B');
  assert.match(run('E.names["BF.B"]'), /Brown Forman/i);
  assert(run('companyChoices().includes("BF.B")'));

  lastToast = '';
  alertEl.textContent = '';
  alertEl.hidden = true;
  await run('(async()=>{globalThis.__unknownLink=await resolveRequestedCompanySymbol("ZZZZTOP");})()');
  assert.equal(run('__unknownLink.kind'), 'unknown');
  const msg = run('companyDeepLinkNotice(__unknownLink, "ZZZZTOP")');
  assert.match(msg, /ZZZZTOP/);
  assert.match(msg, /not in this demo/i);
  run(`alertBanner(${JSON.stringify(msg)})`);
  assert.match(alertEl.textContent, /ZZZZTOP/);

  await run('(async()=>{globalThis.__invalidLink=await resolveRequestedCompanySymbol("<bad>");})()');
  assert.equal(run('__invalidLink.kind'), 'invalid');
  assert.match(run('companyDeepLinkNotice(__invalidLink, "<bad>")'), /not a valid ticker/i);

  const welcomeJs = fs.readFileSync(path.join(__dirname, '../site/welcome.js'), 'utf8');
  assert.doesNotMatch(welcomeJs, /\bstatus\.textContent\b/, 'welcome.js must not write the browser status string');
  assert.doesNotMatch(welcomeJs, /\bparams\.get\b/, 'welcome.js must read demo= from the page query');
  assert.match(welcomeJs, /is not in this USD demo snapshot/);

  console.log('company deep-link regressions PASS');
})();
