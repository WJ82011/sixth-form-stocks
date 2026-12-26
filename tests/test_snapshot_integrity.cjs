const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../site/cloud-host.js'), 'utf8');
const row = {symbol:'AAPL', quoteTime:123000, financialsFetchedAt:101, pe:null, growth:' ', margin:0};
const fixture = {
  generated:'2026-12-04',
  quotes:{AAPL:{c:43,pc:42},MSFT:{c:20,pc:19}},
  crypto:{charts:{'BTC-USD|1D':{points:[{t:1000,p:42}],fetchedAt:1200}}},
  screener:{asOf:135000, rows:[row]},
  dailyBars:{AAPL:{t:[123,124],h:[52,null],l:[31,null]}}
};
const context = {
  EventTarget, URL, location:new URL('https://example.org/?demo=1'), window:{fetch:async()=>({ok:false})},
  document:{readyState:'loading',addEventListener(){},documentElement:{dataset:{}}},
  fetch:async()=>({ok:true,json:async()=>fixture})
};
// Exercise the actual snapshot routes without starting the UI or contacting a provider.
vm.runInNewContext(source, context);
module.exports = (async () => {
  const route = async path => (await context.window.fetch(path)).json();
  const quotes = await route('/api/saved-quotes?symbols=AAPL,MSFT');
  assert.equal(quotes.items[0].quote.t,123);
  assert.equal(quotes.items[1].quote.t,null);
  const candles = await route('/api/saved-daily?symbol=MSFT');
  assert.equal(candles.candles.s,'no_data');
  assert.equal(candles.candles.t.length,0);
  const crypto = await route('/api/crypto-chart?product=BTC-USD&range=1D');
  assert.equal(crypto.points[0].t,1000);
  assert.equal(crypto.fetchedAt,1200);
  const screen = await route('/api/screener');
  assert.equal(screen.asOf,135000);
  const desk = await route('/api/desk?symbols=AAPL,UNKNOWN');
  assert.equal(desk.asOf,135000);
  assert.equal(desk.rows.length,1);
  assert.equal(desk.movers[0].quoteTime,123000);
  assert.equal(desk.movers[0].quoteFetchedAt,null);
  assert.equal(screen.rows[0].quoteTime,123000);
  assert.equal(screen.rows[0].financialsFetchedAt,101);
  assert.equal(screen.rows[0].profileFetchedAt,undefined);
  const metrics = (await route('/api/company?symbol=AAPL')).metrics.metric;
  assert.equal(metrics.peTTM,null);
  assert.equal(metrics.revenueGrowthTTMYoy,null);
  assert.equal(metrics.netProfitMarginTTM,0);
  assert.equal(metrics['52WeekLow'],31);
  assert.equal(metrics['52WeekHigh'],52);
})();
