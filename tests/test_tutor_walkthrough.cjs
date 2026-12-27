'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const indexSrc = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
const appSrc = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const stylesSrc = fs.readFileSync(path.join(root, 'site/styles.css'), 'utf8');
const wiringSrc = fs.readFileSync(path.join(root, 'site/demo-wiring.js'), 'utf8');

assert.match(indexSrc, /id="tutor-start"[^>]*>Start tutor walkthrough</);
assert.match(indexSrc, /id="tutor-guide"[^>]*aria-label="Tutor walkthrough"[^>]*hidden/);
assert.match(indexSrc, /id="tutor-step"/);
assert.match(indexSrc, /id="tutor-prompt"/);
assert.match(indexSrc, /id="tutor-back"[^>]*>Back</);
assert.match(indexSrc, /id="tutor-next"/);
assert.match(indexSrc, /id="tutor-exit"[^>]*>Exit walkthrough</);
assert.match(indexSrc, /app\.js\?v=6\.11\./);
assert.match(indexSrc, /styles\.css\?v=6\.11\./);

assert.match(appSrc, /const tutorStepsMac = \[/);
assert.match(appSrc, /const tutorStepsAdmissions = \[/);
assert.match(appSrc, /function activeTutorSteps\(\)/);
assert.match(appSrc, /view:'overview'/);
assert.match(appSrc, /view:'tape'/);
assert.match(appSrc, /view:'comparison'/);
assert.match(appSrc, /view:'sources'/);
assert.match(appSrc, /view:'heatmap'/);
assert.match(appSrc, /view:'markets'/);
assert.match(appSrc, /view:'forecast'/);
assert.match(appSrc, /Pick a stock and check the chart/);
assert.match(appSrc, /Read the feed badge/);
assert.match(appSrc, /Check the source and reporting period/);
assert.match(appSrc, /what the desk shows when a feed is unavailable/);
assert.match(appSrc, /never invents a forecast/);
assert.match(appSrc, /function closeTutorWalkthrough/);
assert.match(appSrc, /function showTutorStep/);
assert.match(appSrc, /function openTutorStep/);
assert.match(appSrc, /async function changeView\(view, request, stillCurrent = \(\) => true\)/);
assert.match(appSrc, /window\.MarketDeskTutor=/);
assert.match(appSrc, /\$\('tutor-start'\)\.addEventListener\('click'/);
assert.match(appSrc, /\$\('tutor-back'\)\.addEventListener\('click'/);
assert.match(appSrc, /\$\('tutor-next'\)\.addEventListener\('click'/);
assert.match(appSrc, /\$\('tutor-exit'\)\.addEventListener\('click'/);
assert.doesNotMatch(appSrc, /SIP|Level\s*2|paid\s+feed|Bloomberg|Refinitiv/i);

assert.match(wiringSrc, /startAdmissionsWalkthrough/);
assert.match(wiringSrc, /MarketDeskTutor/);
assert.doesNotMatch(wiringSrc, /Open Settings for the guided demo/);
assert.match(wiringSrc, /syncTutorEntry/);

assert.match(stylesSrc, /\.tutor-walkthrough/);
assert.match(stylesSrc, /#tutor-guide/);
assert.match(stylesSrc, /\.forecast-withheld-reason/);

const elements = new Map();
function el(id) {
  if (!elements.has(id)) {
    elements.set(id, {
      id,
      textContent: '',
      hidden: false,
      disabled: false,
      scrollTop: 0,
      focused: false,
      focusOptions: null,
      tabIndex: 0,
      attributes: {},
      focus(opts) { this.focused = true; this.focusOptions = opts || null; },
      addEventListener() {},
      classList: { toggle() {}, contains() { return false; }, add() {}, remove() {} },
      setAttribute(k, v) { this.attributes[k] = String(v); },
      getAttribute(k) { return this.attributes[k] ?? null; },
      removeAttribute(k) { delete this.attributes[k]; },
      querySelectorAll() { return []; },
      querySelector() { return null },
      options: [],
      dataset: {},
      value: '',
    });
  }
  return elements.get(id);
}

['tutor-start', 'tutor-guide', 'tutor-step', 'tutor-prompt', 'tutor-back', 'tutor-next', 'tutor-exit', 'main-content', 'breadcrumb-current', 'sidebar', 'forecast-select', 'forecast-content'].forEach(el);
el('tutor-guide').hidden = true;
el('tutor-start').hidden = false;
el('forecast-select').options = [{ value: 'AMD' }, { value: 'TTWO' }, { value: 'AAPL' }];

const views = {};
for (const id of ['overview', 'tape', 'comparison', 'sources', 'home', 'heatmap', 'markets', 'forecast']) {
  const node = el('view-' + id);
  node.classList = {
    _on: id === 'overview',
    toggle(name, on) { if (name === 'active') this._on = !!on; },
    contains(name) { return name === 'active' && this._on; }
  };
  views[id] = node;
}

const MarketDeskViews = { ensureView: async () => {}, boot: async () => {} };
const context = {
  Date, Math, Number, JSON, Object, Array, Set, Map, String, Promise, console,
  MarketDeskViews,
  window: { scrollTo() {}, MarketDeskViews, MarketDeskDemo: { syncTutorEntry() {} } },
  document: {
    readyState: 'complete',
    getElementById: (id) => el(id),
    querySelectorAll(sel) {
      if (sel === '.view') return Object.values(views);
      if (sel === '.nav-btn') return [];
      return [];
    },
    addEventListener() {},
    body: { classList: { toggle() {}, contains() { return false; }, add() {}, remove() {} } }
  },
  localStorage: { getItem() { return null; }, setInterval() {}, setItem() {} },
  setTimeout() { return 1; },
  clearTimeout() {},
  setInterval() { return 2; },
  clearInterval() {},
  requestAnimationFrame(fn) { fn(); return 1; },
  toast() {},
  AppDesign: undefined
};

context.E = { view: 'overview', demoMode: false };
vm.createContext(context);
const extract = `
${appSrc.match(/const tutorStepsMac = \[[\s\S]*?let tutorRequest = null;/)[0]}
${appSrc.match(/function syncTutorStartLabel[\s\S]*?function closeTutorWalkthrough[\s\S]*?return commit\(\);\n}/)[0]}
async function hydrateDemoForecast(preferSym){ globalThis.__hydratePrefer = preferSym || null; }
function $(id){return document.getElementById(id)}
function commitView(view){
  E.view=view;
  document.querySelectorAll('.view').forEach(el=>el.classList.toggle('active',el.id==='view-'+view));
  $('breadcrumb-current').textContent=view;
}
function moveFocusAfterViewChange(){}
globalThis.openTutorStep = openTutorStep;
globalThis.closeTutorWalkthrough = closeTutorWalkthrough;
globalThis.changeView = changeView;
globalThis.tutorStepRef = () => tutorStep;
globalThis.activeTutorSteps = activeTutorSteps;
`;
vm.runInContext(extract, context);

async function runMacPath() {
  context.E.demoMode = false;
  await context.openTutorStep(0);
  assert.equal(context.E.view, 'overview');
  assert.equal(el('tutor-guide').hidden, false);
  assert.equal(el('tutor-start').hidden, true);
  assert.match(el('tutor-step').textContent, /Step 1 of 4 · Overview/);
  assert.match(el('tutor-prompt').textContent, /chart/);
  assert.equal(el('tutor-back').disabled, true);
  assert.match(el('tutor-next').textContent, /Next · Live Tape/);

  await context.openTutorStep(1);
  assert.equal(context.E.view, 'tape');
  assert.match(el('tutor-step').textContent, /Step 2 of 4 · Live Tape/);
  assert.equal(el('tutor-back').disabled, false);
  assert.match(el('tutor-next').textContent, /Next · Compare/);

  await context.openTutorStep(2);
  assert.equal(context.E.view, 'comparison');
  assert.match(el('tutor-step').textContent, /Step 3 of 4 · Compare/);

  await context.openTutorStep(3);
  assert.equal(context.E.view, 'sources');
  assert.match(el('tutor-step').textContent, /Step 4 of 4 · Sources/);
  assert.match(el('tutor-next').textContent, /Finish walkthrough/);

  context.closeTutorWalkthrough(true);
  assert.equal(el('tutor-guide').hidden, true);
  assert.equal(el('tutor-start').hidden, false);
  assert.equal(el('tutor-start').focused, true);
  assert.equal(context.tutorStepRef(), -1);

  await context.openTutorStep(0);
  await context.changeView('home');
  assert.equal(el('tutor-guide').hidden, true, 'manual nav away closes tutor');
  assert.equal(el('tutor-start').hidden, false);
}

async function runAdmissionsPath() {
  context.E.demoMode = true;
  context.__hydratePrefer = null;
  await context.openTutorStep(0);
  assert.equal(
    context.activeTutorSteps().map((s) => s.view).join(','),
    'overview,heatmap,markets,forecast'
  );
  assert.match(el('tutor-next').textContent, /Next · Heatmap/);
  await context.openTutorStep(1);
  assert.equal(context.E.view, 'heatmap');
  await context.openTutorStep(2);
  assert.equal(context.E.view, 'markets');
  await context.openTutorStep(3);
  assert.equal(context.E.view, 'forecast');
  assert.match(el('tutor-prompt').textContent, /never invents a forecast/);
  assert.match(el('tutor-next').textContent, /Finish walkthrough/);
  // prepareTutorForecastStep is fire-and-forget; allow microtask
  await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(el('forecast-select').value, 'AMD');
  assert.equal(context.__hydratePrefer, 'AMD');
  context.closeTutorWalkthrough(true);
}

module.exports = (async () => {
  await runMacPath();
  await runAdmissionsPath();
})();
module.exports.then(() => {
  console.log('PASS tutor walkthrough: Mac path preserved, admissions path Overview→Heatmap→Browser→Forecast, exit/nav close');
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
