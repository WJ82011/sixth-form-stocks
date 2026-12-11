// Offline UI state tests with a minimal DOM fixture. No mock prices are included in app release.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const dirname=path.resolve(__dirname,'../site'),elements=new Map();
const canvasContext=()=>({setTransform(){},clearRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fillText(){},fillRect(){},fill(){},save(){},restore(){},closePath(){},arc(){},setLineDash(){},createLinearGradient(){return {addColorStop(){}}}});
const cls=()=>{let set=new Set();return {add(k){set.add(k)},remove(k){set.delete(k)},toggle(k,force){if(force===true)set.add(k);else if(force===false)set.delete(k);else set.has(k)?set.delete(k):set.add(k);return set.has(k)},contains(k){return set.has(k)}}};
function dom(id){if(!elements.has(id))elements.set(id,{id,value:'',textContent:'',innerHTML:'',style:{},className:'',width:0,height:0,dataset:{},classList:cls(),events:{},setAttribute(k,v){this[k]=v;if(String(k).startsWith('data-'))this.dataset[String(k).slice(5)]=v},removeAttribute(k){delete this[k]},getAttribute(k){return this[k]},addEventListener(k,cb){this.events[k]=cb},querySelectorAll(){return []},querySelector(){return dom(id+'-nested')},getBoundingClientRect(){return id==='tape-canvas'?{width:1024,height:380,left:0}:{width:100,height:100}},getContext(){return canvasContext()},blur(){},setPointerCapture(){}});return elements.get(id)}
const context={Date,Math,Number,JSON,Object,Array,Set,Map,RegExp,String,Promise,Intl,console,
 window:{devicePixelRatio:2,addEventListener(){},WebSocket:{OPEN:1}},
 document:{readyState:'loading',body:Object.assign(dom('body'),{dataset:{}}),documentElement:{dataset:{}},getElementById:dom,addEventListener(){},querySelectorAll(){return []},querySelector(sel){if(sel==='#view-tape .tape-legend-line')return dom('tape-legend-line');if(sel==='#view-tape .tape-health-rows > div:first-child strong')return dom('tape-provider-label');return null}},
 localStorage:{getItem(){return null},setItem(){}},
 requestAnimationFrame(fn){fn();return 1},setTimeout(){return 1},clearTimeout(){},setInterval(){return 2},clearInterval(){},URL,Blob};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(dirname,'market-hours.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(dirname,'app.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(dirname,'tape.js'),'utf8'),context);
vm.runInContext(`E.watch=['AAPL','NVDA'];E.configured=false;E.view='tape';`,context);
vm.runInContext('tapeSetup();tapeRender();',context);
assert.equal(dom('tape-metric-count').textContent,'0');
assert.equal(dom('tape-symbol-title').textContent,'AAPL');
assert(dom('tape-shortcuts').innerHTML.includes('data-tape-symbol="AAPL"'));
assert(dom('tape-shortcuts').innerHTML.includes('data-tape-symbol="NVDA"'));
assert(dom('tape-shortcuts').innerHTML.includes('tape-chip-badges')); // Labels vary by exchange session
assert(dom('tape-symbol-list').innerHTML.includes('tape-session-badge'));
vm.runInContext(`tapeQuickStep(1)`,context);
assert.equal(vm.runInContext('T.symbol',context),'NVDA');
vm.runInContext(`tapeQuickStep(-1)`,context);
assert.equal(vm.runInContext('T.symbol',context),'AAPL');
assert(dom('tape-market-status').textContent.includes('MARKET')||dom('tape-market-status').textContent.includes('HOURS')||dom('tape-market-status').textContent.includes('PRE-')||dom('tape-market-status').textContent.includes('AFTER')||dom('tape-market-status').textContent.includes('OVERNIGHT')||dom('tape-market-status').textContent.includes('SESSION')); 
assert(dom('tape-chart-no-data').textContent.includes('No confirmed trades'));
const t=Date.now();
vm.runInContext(`T.events=[{t:${t-20000},p:110,v:100,receivedAt:${t-19000}},{t:${t-10000},p:111,v:200,receivedAt:${t-9900}}];tapeRender();`,context);
assert.equal(dom('tape-metric-count').textContent,'2');
assert.equal(dom('tape-metric-volume').textContent,'300');
assert(dom('tape-metric-vwap').textContent.includes('110.67'));
assert(dom('tape-metric-move').textContent.includes('0.91%'));
assert(/TRADE|RECORDED/.test(dom('tape-trades-body').innerHTML),'trade rows label TRADE or RECORDED');
vm.runInContext('tapeTogglePause()',context);assert.equal(dom('tape-pause')['aria-pressed'],'true');
vm.runInContext('tapeTogglePause()',context);assert.equal(dom('tape-pause')['aria-pressed'],'false');
vm.runInContext('tapeExpand(true)',context);assert(dom('tape-chart-panel').classList.contains('tape-expanded'));
vm.runInContext('tapeEscape()',context);assert(!dom('tape-chart-panel').classList.contains('tape-expanded'));
vm.runInContext(`tapeSetRange('5m')`,context);assert.equal(vm.runInContext('T.range',context),'5m');
console.log('Live Tape DOM fixture: 17 interactive, chart, market status and switching assertions passed');

vm.runInContext(`T.range='1h';T.follow=true;T.events=[{t:${t-20000},p:110,v:100,id:1},{t:${t-10000},p:112,v:200,id:2},{t:${t-10000},p:109,v:30,id:3}];`,context);
const candle=vm.runInContext('JSON.stringify(tapeCandles(T.events,300000))',context);
const bars=JSON.parse(candle);
assert.equal(bars.reduce((sum,b)=>sum+b.size,0),330);
assert.equal(bars.at(-1).close,109);
assert.equal(bars.at(-1).low,109);
vm.runInContext('tapeTogglePause();const frozenCount=tapeVisible().length;T.events.push({t:nowMs()-1,p:120,v:80});',context);
assert.equal(vm.runInContext('tapeVisible().length===frozenCount',context),true);
vm.runInContext('tapeTogglePause();T.minSize=150;tapeRenderTrades(tapeVisible());',context);
assert.equal(dom('tape-record-count').textContent,'1');
vm.runInContext(`if(typeof applyStockDirectory==='function')applyStockDirectory([{symbol:'TTWO',name:'Take-Two',category:'Games',exchange:'NASDAQ',currency:'USD'}]); else {DIRECTORY_BY_SYMBOL=Object.freeze({TTWO:{symbol:'TTWO'}});STOCK_DIRECTORY=Object.freeze([{symbol:'TTWO'}]);}`,context);
assert.equal(vm.runInContext("tapeCanOpen('TTWO') && !E.watch.includes('TTWO')",context),true);

// Marquee must rebuild when the DOM was wiped even if the symbol signature matches.
vm.runInContext(`E.demoMode=true;E.view='tape';E.quotes.set('AAPL',{quote:{c:100,pc:99,t:Math.floor(Date.now()/1000)},receivedAt:Date.now(),demoMode:true});E.quotes.set('NVDA',{quote:{c:200,pc:190,t:Math.floor(Date.now()/1000)},receivedAt:Date.now(),demoMode:true});`,context);
dom('tape-marquee').innerHTML='<div class="tape-marquee-empty">wiped</div>';
vm.runInContext('T.lastMarqueeSymbols="AAPL|NVDA";tapeRenderMarquee();',context);
assert(dom('tape-marquee').innerHTML.includes('tape-mq-set'),'marquee rebuilds after wiped DOM');
assert(dom('tape-marquee').innerHTML.includes('data-mq="AAPL"'),'marquee includes AAPL');
assert(dom('tape-marquee').innerHTML.includes('mq-sym'),'marquee uses symbol hierarchy class');
assert(dom('tape-marquee').innerHTML.includes('mq-stack'),'marquee stacks last + % hierarchy');
assert(dom('tape-marquee').innerHTML.includes('SNAPSHOT')||dom('tape-marquee').innerHTML.includes('mq-demo'),'marquee stamps honest DEMO/SNAPSHOT badge');
vm.runInContext(`T.minSize=0;T.events=[{t:${t-20000},p:110,v:100,id:1},{t:${t-5000},p:111,v:50,id:2}];tapeRenderHealth();tapeRenderMetrics(tapeVisible());tapeRenderTrades(tapeVisible());tapeRenderCadence();`,context);
assert(dom('tape-feed-pill').textContent.includes('DEMO TAPE'),'demo feed pill stays DEMO TAPE');
assert(dom('tape-feed-pill').className.includes('tape-pill-demo'),'demo feed pill uses demo class');
assert(dom('tape-metric-price-note').textContent.includes('DEMO REPLAY'),'metric note names DEMO replay');
assert(dom('tape-trades-body').innerHTML.includes('DEMO'),'trade rows label DEMO feed');
assert(dom('tape-trades-body').innerHTML.includes('tape-row-new'),'newest trade row marked for flash hierarchy');
const cadenceCopy=String(dom('tape-cadence').innerHTML||dom('tape-cadence').textContent||'');
assert(cadenceCopy.length>10,'cadence strip renders honesty line');
assert(/DEMO|SNAPSHOT|CACHED|Finnhub|QUOTES|TRADES/i.test(cadenceCopy),'cadence names DEMO/SNAPSHOT/CACHED honestly');
assert(dom('tape-shortcuts').innerHTML.includes('tape-chip-quote'),'chips show last + % hierarchy');
// Loading state must not look like a stuck empty rebuild while a symbol switch is in flight.
vm.runInContext(`T.loading=true;T.events=[];T.lastTradeSignature='';tapeRenderTrades([]);tapeRenderHealth();`,context);
assert(/Loading (recorded trades|DEMO replay rows)/.test(dom('tape-trades-body').innerHTML),'loading row while tape reloads');
assert(dom('tape-feed-pill').textContent.includes('DEMO TAPE')||dom('tape-feed-pill').textContent.includes('LOADING'),'loading/demo pill while waiting');
vm.runInContext(`T.loading=false;T.events=[{t:${t-20000},p:110,v:100,id:1},{t:${t-5000},p:111,v:50,id:2}];tapeRenderTrades(tapeVisible());tapeRenderHealth();`,context);
assert(dom('tape-trades-body').innerHTML.includes('DEMO'),'rows restore after load');
assert(dom('tape-trades-body').innerHTML.includes('DEMO REPLAY'),'restored rows keep DEMO REPLAY feed label');
// Empty-placeholder class alone must force a rebuild even when signature matches.
dom('tape-marquee').innerHTML='<div class="tape-marquee-empty">still empty</div>';
vm.runInContext('T.lastMarqueeSymbols="AAPL|NVDA#2";tapeRenderMarquee();',context);
assert(dom('tape-marquee').innerHTML.includes('tape-mq-set'),'marquee rebuilds from empty placeholder class');
assert(!dom('tape-marquee').innerHTML.includes('tape-marquee-empty'),'empty placeholder cleared after rebuild');
// Breadth: professional mode can request the full free-tier quote cap (16).
vm.runInContext(`document.body.dataset.edition='professional';E.watch=['AAPL','NVDA','MSFT','GOOGL','AMZN','META','TSLA','AMD','PLTR','JPM','KO','DIS','NFLX','BA','TSM','TTWO'];`,context);
assert.equal(vm.runInContext('tapeMarqueeLimit()',context),16,'pro marquee breadth uses PUBLIC_QUOTE_MAX');
vm.runInContext(`document.body.dataset.edition='signal';`,context);
assert.ok(vm.runInContext('tapeMarqueeLimit()',context)<=14,'standard marquee stays calmer than pro max');
// Overnight schedule badge stays separate from Finnhub feed honesty.
vm.runInContext(
  `if(typeof applyStockDirectory==='function')applyStockDirectory([{symbol:'AAPL',name:'Apple',listingName:'Apple',category:'Technology',exchange:'Nasdaq',currency:'USD'}]);
   else DIRECTORY_BY_SYMBOL=Object.freeze({AAPL:{symbol:'AAPL',exchange:'Nasdaq',name:'Apple'}});
   const overnightAt=new Date('2026-12-09T05:00:00Z');
   const overnightInd=tapeSymbolIndicators('AAPL',overnightAt);
   __overnightSummary=tapeSessionSummary(overnightInd);
   __overnightLabel=overnightInd.market.label;
   __overnightState=overnightInd.market.state;`,
  context
);
assert.equal(vm.runInContext('__overnightState', context), 'overnight');
assert.equal(vm.runInContext('__overnightLabel', context), 'OVERNIGHT');
assert.equal(
  vm.runInContext('__overnightSummary', context),
  'Overnight session · no live trades received'
);
assert.ok(!String(vm.runInContext('__overnightSummary', context)).includes('Market closed'));
assert.ok(!/^Live\b/i.test(vm.runInContext('__overnightSummary', context)));

// Shared LIVE gate: connection / quote / demo / zero-size never count.
vm.runInContext(
  `E.demoMode=false;E.configured=true;E.wsOpen=true;E.subscribed=new Set(['AAPL']);
   E.trades.clear();E.quotes.set('AAPL',{quote:{c:100,pc:99,t:Math.floor(Date.now()/1000)},receivedAt:Date.now(),live:true});
   __liveNone=tapeFreshLiveTrade('AAPL');
   const now=Date.now();
   E.trades.set('AAPL',{t:now-1000,p:101,v:0,receivedAt:now-900,s:'AAPL'});
   __liveZero=tapeFreshLiveTrade('AAPL');
   E.trades.set('AAPL',{t:now-1000,p:101,v:25,receivedAt:now-900,s:'AAPL'});
   __liveOk=tapeFreshLiveTrade('AAPL');
   E.wsOpen=false;
   __liveDisc=tapeFreshLiveTrade('AAPL');
   E.wsOpen=true;E.demoMode=true;
   __liveDemo=tapeFreshLiveTrade('AAPL');`,
  context
);
assert.equal(vm.runInContext('__liveNone', context), null, 'quote/connection alone is not LIVE');
assert.equal(vm.runInContext('__liveZero', context), null, 'size 0 is not LIVE');
assert.ok(vm.runInContext('__liveOk', context), 'fresh size>0 Finnhub trade is LIVE');
assert.equal(vm.runInContext('__liveDisc', context), null, 'disconnected memory print is not LIVE');
assert.equal(vm.runInContext('__liveDemo', context), null, 'demo mode never LIVE');

// Public demo: main layout/labels — status stack hidden; DEMO pill; no Mac feed wording.
vm.runInContext(
  `E.demoMode=true;E.configured=false;E.wsOpen=false;E.subscribed=new Set();E.trades.clear();
   T.symbol='AAPL';T.events=[{t:${t}-20000,p:110,v:100,id:1},{t:${t}-5000,p:111,v:50,id:2}];T.lastSeenTrade=T.events[1];T.loading=false;
   tapeRenderHealth();tapeRenderTrades(tapeVisible());`,
  context
);
assert.equal(dom('tape-status-stack').hidden, true, 'status stack hidden on public demo');
assert.equal(dom('tape-health-session-row').hidden, true, 'Mac session row hidden on public demo');
assert.match(dom('tape-feed-pill').textContent, /DEMO TAPE · BUNDLED REPLAY/);
assert.equal(dom('tape-ws-status-label').textContent, 'Live feed');
assert.equal(dom('tape-health-trade-label').textContent, 'Latest confirmed trade');
assert.match(dom('tape-ws-status').textContent, /BUNDLED REPLAY/);
assert.match(dom('tape-health-trade').textContent, /DEMO REPLAY/);
assert.ok(!/CONNECTED · NO FRESH TRADES/i.test(dom('tape-feed-pill').textContent));
assert.ok(!/FEED CONNECTED/i.test(dom('tape-feed-pill').textContent));

// Mac desk: status stack visible; connected-but-no-fresh-trades; LIVE only via tapeFreshLiveTrade.
vm.runInContext(
  `E.demoMode=false;E.configured=true;E.wsOpen=true;E.subscribed=new Set(['AAPL']);E.trades.clear();
   T.symbol='AAPL';T.events=[];T.lastSeenTrade=null;T.loading=false;
   const parts=tapeStatusParts(new Date('2026-12-09T15:00:00Z'));
   __statusSession=parts.session;__statusFeed=parts.feed;__statusLast=parts.lastTrade;
   tapeRenderHealth();`,
  context
);
assert.equal(dom('tape-status-stack').hidden, false, 'status stack shown on Mac');
assert.equal(dom('tape-health-session-row').hidden, false);
assert.match(String(vm.runInContext('__statusFeed', context)), /CONNECTED/i);
assert.match(String(vm.runInContext('__statusLast', context)), /Connected · no fresh trades for AAPL/i);
assert.match(dom('tape-feed-pill').textContent, /CONNECTED · NO FRESH TRADES/i);
assert.equal(dom('tape-ws-status-label').textContent, 'Feed connection');
assert.equal(dom('tape-health-trade-label').textContent, 'Last real trade');
assert.equal(dom('tape-status-feed').textContent, vm.runInContext('__statusFeed', context));
assert.equal(dom('tape-status-last-trade').textContent, vm.runInContext('__statusLast', context));
vm.runInContext(
  `const liveAt=Date.now();
   E.trades.set('AAPL',{t:liveAt-800,p:112.5,v:40,receivedAt:liveAt-700,s:'AAPL'});
   T.events=[{t:liveAt-800,p:112.5,v:40,receivedAt:liveAt-700,id:9}];
   tapeRenderHealth();tapeRenderMetrics(tapeVisible());`,
  context
);
assert.match(dom('tape-feed-pill').textContent, /FEED CONNECTED/);
assert.match(dom('tape-status-last-trade').textContent, /^LIVE ·/);
assert.match(dom('tape-last-source').textContent, /VERIFIED LIVE TRADE/);

// Disconnect keeps recorded rows labelled on Mac; Retry re-probes /api/status.
vm.runInContext(
  `E.wsOpen=false;E.configured=true;T.events=[{t:${t}-5000,p:111,v:50,id:2}];T.lastSeenTrade=T.events[0];E.trades.clear();
   tapeRenderTrades(tapeVisible());tapeRenderHealth();`,
  context
);
assert.match(dom('tape-trades-body').innerHTML, /RECORDED/);
assert.match(dom('tape-trades-banner').textContent, /FEED DISCONNECTED/i);
assert.equal(dom('tape-trades-banner').hidden, false);
assert.match(String(dom('tape-trades-mode-badge').textContent), /DISCONNECTED/i);
assert.equal(vm.runInContext(`tapeFreshLiveTrade('AAPL')`, context), null);
assert.match(fs.readFileSync(path.join(dirname,'tape.js'),'utf8'), /async function tapeReconnect/);
assert.match(fs.readFileSync(path.join(dirname,'tape.js'),'utf8'), /function tapeFreshLiveTrade/);
assert.match(fs.readFileSync(path.join(dirname,'tape.js'),'utf8'), /api\('\/api\/status'\)/);
assert.match(fs.readFileSync(path.join(dirname,'index.html'),'utf8'), /tape-status-stack/);
assert.match(fs.readFileSync(path.join(dirname,'index.html'),'utf8'), /tape-mac-only/);
assert.match(fs.readFileSync(path.join(dirname,'app.js'),'utf8'), /tapeOnConnection\(\)/);
vm.runInContext(
  `E.view='tape';E.demoMode=false;E.wsOpen=false;E.configured=true;T.setup=true;T.pause=false;
   let hits=0; const prev=tapeScheduleRefresh; tapeScheduleRefresh=()=>{hits++;};
   syncConnectionUI(); __connHits=hits; tapeScheduleRefresh=prev;`,
  context
);
assert.ok(vm.runInContext('__connHits', context) >= 1, 'syncConnectionUI invokes tapeOnConnection → tapeScheduleRefresh');
console.log('Live Tape marquee rebuild + DEMO honesty + Live Horizons Mac/public + LIVE gate assertions passed');
