'use strict';
/**
 * Live Horizons follow-up: 1W daily window must hang off the last authentic EOD
 * close. Wall-clock cutoffs empty 1W/5D when Massive/Finnhub cache lags "now"
 * (weekend / holiday / stale snapshot) while 1M/1Y still plot — no synthetic fills.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const C = require(path.join(root, 'site/chart-research.js'));
const app = fs.readFileSync(path.join(root, 'site/app.js'), 'utf8');
const desk = fs.readFileSync(path.join(root, 'site/desk.js'), 'utf8');
const snapshot = JSON.parse(fs.readFileSync(path.join(root, 'site/demo/snapshot.json'), 'utf8'));

assert.match(app, /ChartResearch\.dailyChartWindow/);
assert.match(app, /dailyAnchored/);
assert.match(app, /Window ends on the latest recorded daily close/);
assert.match(app, /No closes are invented for later calendar days/);
assert.doesNotMatch(app, /invent(?:ed)? (?:1W|week) (?:fill|price|close)/i);
assert.match(desk, /dailyChartWindow|hang the calendar length off the last close/);

const DAY = 86400000;
const aapl = snapshot.dailyBars.AAPL;
assert.ok((aapl.t || []).length >= 400, 'demo AAPL dailyBars needed for horizon checks');
const series = aapl.t.map((ts, i) => ({ t: Number(ts) * 1000, p: Number(aapl.c[i]) }));
const last = series.at(-1);
assert.ok(last && last.p > 0);

// Reproduce the Safari discrepancy: wall clock ~12 days after last EOD → empty 1W
// under a naive now-cutoff, while 1M/1Y still have points.
const wallNow = last.t + 12 * DAY;
const naiveCut = wallNow - 7 * DAY;
const naive1W = series.filter((pt) => pt.t >= naiveCut && pt.t <= wallNow + 60000);
assert.equal(naive1W.length, 0, 'fixture sanity: wall-clock 1W empties when EOD lags');

const win1W = C.dailyChartWindow(series, '1W', wallNow);
assert.equal(win1W.asOf, last.t);
assert.equal(win1W.to, last.t);
assert.ok(win1W.anchored);
assert.ok(win1W.points.length >= 4 && win1W.points.length <= 6, win1W.points.length);
assert.equal(win1W.points.at(-1).p, last.p);
assert.equal(win1W.points.at(-1).t, last.t);
// Prices are authentic closes from the series — never synthesised.
for (const pt of win1W.points) {
  const hit = series.find((row) => row.t === pt.t);
  assert.ok(hit, '1W point must exist in source series');
  assert.equal(pt.p, hit.p);
}

const win1M = C.dailyChartWindow(series, '1M', wallNow);
const win1Y = C.dailyChartWindow(series, '1Y', wallNow);
assert.equal(win1M.points.at(-1).p, last.p);
assert.equal(win1Y.points.at(-1).p, last.p);
assert.ok(win1W.points.length < win1M.points.length);
assert.ok(win1M.points.length < win1Y.points.length);

// Fresh series (last close ≈ now): short window still ~5 sessions; last price stable.
const freshNow = last.t + 2 * 3600000;
const fresh1W = C.dailyChartWindow(series, '1W', freshNow);
const fresh1M = C.dailyChartWindow(series, '1M', freshNow);
const fresh1Y = C.dailyChartWindow(series, '1Y', freshNow);
assert.equal(fresh1W.points.at(-1).p, last.p);
assert.equal(fresh1M.points.at(-1).p, last.p);
assert.equal(fresh1Y.points.at(-1).p, last.p);
assert.ok(fresh1W.points.length >= 4 && fresh1W.points.length <= 6);
// Fresh vs lagged 1W must use the same authentic closes ending at last.t
assert.deepEqual(
  fresh1W.points.map((p) => [p.t, p.p]),
  win1W.points.map((p) => [p.t, p.p])
);

// 5D keeps the same 7-calendar-day length; gap threshold still may differ in render.
const win5D = C.dailyChartWindow(series, '5D', wallNow);
assert.equal(win5D.asOf, last.t);
assert.equal(win5D.points.length, win1W.points.length);

assert.equal(C.dailyRangeMs('1W', last.t), 7 * DAY);
assert.equal(C.dailyRangeMs('1M', last.t), 30 * DAY);
const ytdMs = C.dailyRangeMs('YTD', Date.UTC(2026, 5, 15));
assert.ok(ytdMs >= DAY);
assert.ok(ytdMs < 366 * DAY);

// Heatmap explicit windows stay on the caller's dates (app.js branch) — helper
// itself never invents timestamps between closes.
assert.equal(C.chartSegments(win1W.points, '1W').length >= 1, true);

console.log(
  'Live Horizons 1W: EOD-anchored window restores',
  win1W.points.length,
  'authentic closes when wall-clock empties; 1M/1Y last price locked — PASS'
);
