/* Free-form Intelligence assistant: static wiring + DEMO bundle answers. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const snapshot = JSON.parse(fs.readFileSync(path.join(root, 'site/demo/snapshot.json'), 'utf8'));
const shim = fs.readFileSync(path.join(root, 'site/cloud-host.js'), 'utf8');
const indexHtml = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
const intelligenceJs = fs.readFileSync(path.join(root, 'site/intelligence.js'), 'utf8');
const ask48Js = fs.readFileSync(path.join(root, 'site/ask48.js'), 'utf8');
const ask48Py = fs.readFileSync(path.join(root, 'ask48.py'), 'utf8');
const polish = fs.readFileSync(path.join(root, 'site/demo-polish.js'), 'utf8');

assert.match(indexHtml, /STOCK MARKET PERSONAL ASSISTANT/);
assert.match(indexHtml, /id="mdi-assistant"/);
assert.match(indexHtml, /data-assistant-q="Compare Apple to Nvidia"/);
assert.match(indexHtml, /id="mdi-mode-badge"/);
assert.match(intelligenceJs, /askAssistant/);
assert.match(intelligenceJs, /\/api\/v3\/ask48/);
assert.match(intelligenceJs, /modeBadge/);
assert.match(intelligenceJs, /readyState==='loading'/);
assert.match(intelligenceJs, /function extrema/);
assert.match(ask48Js, /Compare Apple to Nvidia/);
assert.match(ask48Js, /honestyLabel/);
assert.match(ask48Js, /maxlength="800"/);
assert.match(ask48Js, /readyState==='loading'/);
assert.match(ask48Js, /let ready=false/);
assert.match(fs.readFileSync(path.join(root, 'site/view-loader.js'), 'utf8'), /MDI\.setup/);
assert.match(fs.readFileSync(path.join(root, 'site/view-loader.js'), 'utf8'), /el\.async = false/);
assert.ok(fs.existsSync(path.join(root, 'api/ask48.js')));
assert.ok(fs.existsSync(path.join(root, 'lib/ask48-api.js')));
assert.match(ask48Py, /Compare Apple to Nvidia/);
assert.match(ask48Py, /ESTIMATE_NOTICE/);
assert.match(ask48Py, /kind == 'estimate'/);
assert.match(ask48Py, /kind == 'advice'/);
assert.match(shim, /function answerAsk48/);
assert.match(shim, /\/api\/v3\/ask48/);
assert.match(shim, /ASK48_ESTIMATE/);
assert.match(polish, /STOCK MARKET PERSONAL ASSISTANT \/ LIVE QUOTES/);
assert.match(polish, /STOCK MARKET PERSONAL ASSISTANT \/ DEMO DATA/);

function barCloses(sym) {
  const bars = snapshot.dailyBars[sym];
  assert.ok(bars?.t?.length && bars?.c?.length, `dailyBars for ${sym}`);
  const out = {};
  const n = Math.min(bars.t.length, bars.c.length);
  for (let i = 0; i < n; i++) {
    const price = Number(bars.c[i]);
    if (!Number.isFinite(price) || price <= 0) continue;
    out[new Date(Number(bars.t[i]) * 1000).toISOString().slice(0, 10)] = price;
  }
  return out;
}

function compareReturn(sym) {
  const closes = barCloses(sym);
  const dates = Object.keys(closes).sort();
  assert.ok(dates.length >= 2, `${sym} needs two closes`);
  const start = dates[0];
  const end = dates.at(-1);
  return ((closes[end] / closes[start] - 1) * 100);
}

const apple = compareReturn('AAPL');
const nvidia = compareReturn('NVDA');
assert.notEqual(+apple.toFixed(4), +nvidia.toFixed(4), 'Apple and Nvidia DEMO paths must differ');

const sandbox = {
  window: { MarketDeskHost: { quoteSource: 'snapshot', demoMode: true } },
  snapshot,
  console,
};
const start = shim.indexOf('function answerAsk48');
const end = shim.indexOf('function demoCalendarEvents');
assert.ok(start > 0 && end > start, 'answerAsk48 block found');
const helpersStart = shim.indexOf('const ASK48_ALIASES');
const block =
  shim.slice(helpersStart, start) +
  shim.slice(start, end) +
  '\nthis.answerAsk48 = answerAsk48;\nthis.ask48Mentioned = ask48Mentioned;\n';
const prelude = `
  const snapshot = this.snapshot;
  const window = this.window;
  function barCloses(sym) {
    const bars = snapshot?.dailyBars?.[String(sym || '').toUpperCase()];
    if (!bars?.t?.length || !bars?.c?.length) return {};
    const out = {};
    const n = Math.min(bars.t.length, bars.c.length);
    for (let i = 0; i < n; i++) {
      const price = Number(bars.c[i]);
      if (!Number.isFinite(price) || price <= 0) continue;
      const day = new Date(Number(bars.t[i]) * 1000).toISOString().slice(0, 10);
      out[day] = price;
    }
    return out;
  }
  function parseCompareSymbols(raw, minCount, maxCount) {
    const parts = String(raw || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
    const chosen = [];
    for (const sym of parts) if (!chosen.includes(sym)) chosen.push(sym);
    if (chosen.length < minCount || chosen.length > maxCount) return { error: 'count' };
    return { symbols: chosen };
  }
  function buildCompare52(rawSymbols, startDay, endDay) {
    const parsed = parseCompareSymbols(rawSymbols, 2, 4);
    if (parsed.error) return { status: 'insufficient', notice: parsed.error, dates: [], rows: [] };
    const series = Object.fromEntries(parsed.symbols.map((sym) => [sym, barCloses(sym)]));
    let shared = null;
    for (const sym of parsed.symbols) {
      const days = new Set(Object.keys(series[sym]));
      shared = shared ? new Set([...shared].filter((day) => days.has(day))) : days;
    }
    let dates = [...(shared || [])].sort();
    if (startDay) dates = dates.filter((day) => day >= String(startDay).slice(0, 10));
    if (endDay) dates = dates.filter((day) => day <= String(endDay).slice(0, 10));
    if (dates.length < 2) return { status: 'insufficient', notice: 'need dates', dates, rows: [] };
    const first = dates[0], last = dates.at(-1);
    const rows = parsed.symbols.map((sym) => {
      const points = series[sym];
      const base = points[first];
      return {
        symbol: sym,
        startPrice: base,
        endPrice: points[last],
        indexEnd: (points[last] / base) * 100,
        returnPct: (points[last] / base - 1) * 100,
      };
    });
    return { status: 'ok', symbols: parsed.symbols, start: first, end: last, dates, rows, notice: 'DEMO DATA' };
  }
  function newsItems(sym) {
    return (snapshot.newsBySymbol && snapshot.newsBySymbol[sym]) || [];
  }
`;
vm.createContext(sandbox);
vm.runInContext(prelude + block, sandbox);

const mentioned = sandbox.ask48Mentioned('Compare Apple to Nvidia');
assert.equal(JSON.stringify([...mentioned].sort()), JSON.stringify(['AAPL', 'NVDA']));

const compared = sandbox.answerAsk48('Compare Apple to Nvidia', { symbol: 'TTWO' });
assert.equal(compared.kind, 'best');
assert.equal(compared.supported, true);
assert.match(compared.answer, /finished highest/);
assert.match(compared.answer, /DEMO DATA|labelled/i);
assert.ok(compared.context.compareSymbols.includes('AAPL'));
assert.ok(compared.context.compareSymbols.includes('NVDA'));

const estimate = sandbox.answerAsk48('Estimate the next close for this stock', { symbol: 'TTWO' });
assert.equal(estimate.kind, 'estimate');
assert.match(estimate.answer, /labelled|estimate|withheld|unchanged/i);
assert.match(estimate.answer, /not a promise/i);
const named = sandbox.answerAsk48('Estimate the next close for TTWO', { symbol: 'AAPL' });
assert.equal(named.kind, 'estimate');
assert.equal(named.context.symbol, 'TTWO');
assert.match(named.answer, /TTWO/);

const advice = sandbox.answerAsk48('Should I buy Nvidia?', {});
assert.equal(advice.kind, 'advice');
assert.equal(advice.supported, false);

const chart = sandbox.answerAsk48('What does the chart show for this stock?', { symbol: 'AAPL' });
assert.equal(chart.kind, 'move');
assert.match(chart.answer, /moved/);

console.log('Intelligence assistant OK · free-form compare/estimate/advice wired for DEMO host');
