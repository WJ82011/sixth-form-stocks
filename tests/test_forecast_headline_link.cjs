/* MLS-85: LIVE/DEMO headlines link honestly to the predicted path as student evidence. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const ctx = {
  document: { readyState: 'loading', addEventListener() {} },
  console,
  URL,
  E: { demoMode: true, forecastPinned: [] },
};
vm.runInNewContext(
  src +
    ';this.testing={forecastNewsBadge,forecastHeadlinePathLink,forecastPathBridgeHtml,forecastNewsContextHtml,escapeHtml,validHttpLink};',
  ctx
);
const {
  forecastNewsBadge,
  forecastHeadlinePathLink,
  forecastPathBridgeHtml,
  forecastNewsContextHtml,
} = ctx.testing;

const livePacket = {
  live: true,
  mode: 'live',
  label: 'LIVE',
  message: 'Live Finnhub headlines via serverless proxy.',
  items: [
    {
      headline: 'Take-Two Interactive reports GTA VI timing update',
      source: 'Yahoo',
      url: 'https://example.com/ttwo-live',
    },
  ],
};
const demoPacket = {
  live: false,
  mode: 'snapshot',
  label: 'DEMO DATA',
  message: 'Bundled DEMO DATA headlines.',
  items: [
    {
      headline: 'Take-Two Interactive investor relations — DEMO context',
      source: 'DEMO',
      url: 'https://example.com/ttwo-demo',
    },
  ],
};

const liveBadge = forecastNewsBadge(livePacket);
assert.equal(liveBadge.text, 'LIVE');
assert.equal(liveBadge.cls, 'is-live');
assert.equal(forecastNewsBadge(demoPacket).text, 'DEMO DATA');

const liveLink = forecastHeadlinePathLink(livePacket, 'learned');
assert.equal(liveLink.live, true);
assert.match(liveLink.bridgeTitle, /LIVE headline → path/);
assert.match(liveLink.bridgeBody, /student evidence/);
assert.match(liveLink.bridgeBody, /not<\/strong> silent model inputs/);
assert.match(liveLink.contextTitle, /LIVE headlines as student evidence/);
assert.equal(liveLink.pinLabel, 'Link as student evidence');

const demoLink = forecastHeadlinePathLink(demoPacket, 'withheld');
assert.equal(demoLink.live, false);
assert.match(demoLink.bridgeTitle, /DEMO headline → path/);
assert.match(demoLink.bridgeBody, /withheld path/);

const liveBridge = forecastPathBridgeHtml(livePacket, 'learned');
assert.match(liveBridge, /forecast-path-bridge/);
assert.match(liveBridge, /data-news-mode="live"/);
assert.match(liveBridge, /Path<\/span> from saved daily closes only/);
assert.match(liveBridge, /LIVE headline/);
assert.match(liveBridge, /never a silent retrain/);

const liveAside = forecastNewsContextHtml('TTWO', livePacket, 'learned');
assert.match(liveAside, /STUDENT EVIDENCE · LIVE/);
assert.match(liveAside, /Link as student evidence/);
assert.match(liveAside, /Take-Two Interactive reports GTA VI timing update/);
assert.doesNotMatch(liveAside, /silent inputs that retrain/);
assert.match(liveAside, /does not change evaluated sessions/);

const demoAside = forecastNewsContextHtml('AMD', demoPacket, 'withheld');
assert.match(demoAside, /STUDENT EVIDENCE · DEMO DATA/);
assert.match(demoAside, /Headlines as student evidence/);

console.log('Forecast headline → path honesty link: PASS');
