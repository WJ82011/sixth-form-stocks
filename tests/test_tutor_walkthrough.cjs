'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const indexSrc = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
const appSrc = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const stylesSrc = fs.readFileSync(path.join(root, 'site/styles.css'), 'utf8');

assert.match(indexSrc, /id="tutor-start"[^>]*>Start tutor walkthrough</);
assert.match(indexSrc, /id="tutor-guide"[^>]*aria-label="Tutor walkthrough"[^>]*hidden/);
assert.match(indexSrc, /id="tutor-step"/);
assert.match(indexSrc, /id="tutor-prompt"/);
assert.match(indexSrc, /id="tutor-back"[^>]*>Back</);
assert.match(indexSrc, /id="tutor-next"/);
assert.match(indexSrc, /id="tutor-exit"[^>]*>Exit walkthrough</);
assert.match(indexSrc, /app\.js\?v=6\.11\.0-tutor1/);
assert.match(indexSrc, /styles\.css\?v=6\.11\.0-tutor1/);

assert.match(appSrc, /const tutorSteps = \[/);
assert.match(appSrc, /view:'overview'/);
assert.match(appSrc, /view:'tape'/);
assert.match(appSrc, /view:'comparison'/);
assert.match(appSrc, /view:'sources'/);
assert.match(appSrc, /Pick a stock and check the chart/);
assert.match(appSrc, /Read the feed badge/);
assert.match(appSrc, /Check the source and reporting period/);
assert.match(appSrc, /what the desk shows when a feed is unavailable/);
assert.match(appSrc, /function closeTutorWalkthrough/);
assert.match(appSrc, /function showTutorStep/);
assert.match(appSrc, /function openTutorStep/);
assert.match(appSrc, /async function changeView\(view, request\)/);
assert.match(appSrc, /\$\('tutor-start'\)\.addEventListener\('click'/);
assert.match(appSrc, /\$\('tutor-back'\)\.addEventListener\('click'/);
assert.match(appSrc, /\$\('tutor-next'\)\.addEventListener\('click'/);
assert.match(appSrc, /\$\('tutor-exit'\)\.addEventListener\('click'/);
assert.doesNotMatch(appSrc, /SIP|Level\s*2|paid\s+feed|Bloomberg|Refinitiv/i);

assert.match(stylesSrc, /\.tutor-walkthrough/);
assert.match(stylesSrc, /#tutor-guide/);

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
      focus(opts) { this.focused = true; this.focusOptions = opts || null; },
      addEventListener() {},
      classList: { toggle() {}, contains() { return false; }, add() {}, remove() {} },
      setAttribute() {},
      removeAttribute() {},
      querySelectorAll() { return []; },
      querySelector() { return null }
    });
  }
  return elements.get(id);
}

['tutor-start', 'tutor-guide', 'tutor-step', 'tutor-prompt', 'tutor-back', 'tutor-next', 'tutor-exit', 'main-content', 'breadcrumb-current', 'sidebar'].forEach(el);
el('tutor-guide').hidden = true;
el('tutor-start').hidden = false;

const views = {};
for (const id of ['overview', 'tape', 'comparison', 'sources', 'home']) {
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
  window: { scrollTo() {}, MarketDeskViews },
  document: {
    readyState: 'complete',
    getElementById: (id) => el(id),
    querySelectorAll(sel) {
      if (sel === '.view') return Object.values(views);
      if (sel === '.nav-btn') return [];
      return [];
    },
    addEventListener() {},
    body: { classList: { toggle() {} } }
  },
  localStorage: { getItem() { return null; }, setItem() {} },
  setTimeout() { return 1; },
  clearTimeout() {},
  setInterval() { return 2; },
  clearInterval() {},
  requestAnimationFrame(fn) { fn(); return 1; },
  toast() {},
  AppDesign: undefined
};

context.E = { view: 'overview' };
vm.createContext(context);
const extract = `
${appSrc.match(/const tutorSteps = \[[\s\S]*?let tutorRequest = null;/)[0]}
${appSrc.match(/function closeTutorWalkthrough[\s\S]*?return commit\(\);\n}/)[0]}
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
`;
vm.runInContext(extract, context);

async function run() {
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

module.exports = run();
module.exports.then(() => {
  console.log('PASS tutor walkthrough: markup, 4-step path, honesty prompts, exit/nav close');
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
