// Live Tape 1.3.0 polish: DEMO trades unmistakable, quote hero LIVE·CACHED, cadence chips.
'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const dirname=path.resolve(__dirname,'../site'),elements=new Map();
const canvasContext=()=>({setTransform(){},clearRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fillText(){},fillRect(){},fill(){},save(){},restore(){},closePath(){},arc(){},setLineDash(){},createLinearGradient(){return {addColorStop(){}}}});
const cls=()=>{let set=new Set();return {add(k){set.add(k)},remove(k){set.delete(k)},toggle(k,force){if(force===true)set.add(k);else if(force===false)set.delete(k);else set.has(k)?set.delete(k):set.add(k);return set.has(k)},contains(k){return set.has(k)}}};
function dom(id){if(!elements.has(id))elements.set(id,{id,value:'',textContent:'',innerHTML:'',style:{},className:'',width:0,height:0,hidden:false,dataset:{},classList:cls(),events:{},setAttribute(k,v){this[k]=v;if(String(k).startsWith('data-'))this.dataset[String(k).slice(5)]=v},removeAttribute(k){delete this[k]},getAttribute(k){return this[k]},addEventListener(k,cb){this.events[k]=cb},querySelectorAll(){return []},querySelector(){return null},getBoundingClientRect(){return id==='tape-canvas'?{width:900,height:320,left:0}:{width:100,height:40}},getContext(){return canvasContext()},blur(){},setPointerCapture(){}});return elements.get(id)}
const body=Object.assign(dom('body'),{dataset:{edition:'signal'}});
const context={Date,Math,Number,JSON,Object,Array,Set,Map,RegExp,String,Promise,Intl,console,
 window:{devicePixelRatio:1,addEventListener(){},WebSocket:{OPEN:1},MarketDeskHost:{demoMode:true,quoteSource:'live'}},
 document:{readyState:'loading',body,documentElement:{dataset:{}},getElementById:dom,addEventListener(){},querySelectorAll(){return []},querySelector(sel){if(sel==='#view-tape .tape-health-rows > div:first-child strong')return dom('tape-provider-label');return null}},
 localStorage:{getItem(){return null},setItem(){}},
 requestAnimationFrame(fn){fn();return 1},setTimeout(){return 1},clearTimeout(){},setInterval(){return 2},clearInterval(){},URL,Blob};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(dirname,'market-hours.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(dirname,'app.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(dirname,'tape.js'),'utf8'),context);
vm.runInContext(`E.watch=['AAPL','NVDA'];E.configured=false;E.view='tape';E.demoMode=true;E.quotes.set('AAPL',{quote:{c:345.75,pc:351,o:348,h:352,l:344,t:Math.floor(Date.now()/1000),dp:-1.5},receivedAt:Date.now(),demoMode:false,live:true,session:'open',mode:'live'});`,context);
vm.runInContext('tapeSetup();',context);

const t=Date.now();
vm.runInContext(`T.events=[{t:${t-20000},p:352.5,v:100,id:1},{t:${t-5000},p:352.1,v:50,id:2}];tapeRender();`,context);

assert.match(dom('tape-trades-title').textContent,/Demo replay trades/i,'trades panel title names DEMO replay');
assert.match(dom('tape-trades-eyebrow').textContent,/DEMO REPLAY/i,'trades eyebrow impossible to miss');
assert.equal(dom('tape-trades-banner').hidden,false,'DEMO banner shown');
assert.match(dom('tape-trades-banner').textContent,/NOT LIVE PRINTS/i,'banner forbids live prints reading');
assert.match(dom('tape-trades-mode-badge').textContent,/DEMO REPLAY/i,'panel badge says DEMO REPLAY');
assert.match(dom('tape-trades-body').innerHTML,/DEMO REPLAY/,'row feed labels DEMO REPLAY');
assert.match(dom('tape-trades-body').innerHTML,/tape-trade-demo/,'demo rows get demo class');
assert.match(dom('tape-metric-price-label').textContent,/LAST DEMO REPLAY PRINT/i,'metric label not LAST CONFIRMED TRADE');
assert.match(dom('tape-metric-price-note').textContent,/NOT LIVE|remapped/i,'metric note denies live age');
assert.match(dom('tape-table-foot').textContent,/remapped DEMO|not Finnhub trade stamps/i,'footer not Finnhub-false');
assert.match(dom('tape-event-age').textContent,/DEMO remapped/i,'health age labelled remapped');
assert.match(dom('tape-cadence').innerHTML,/tape-cadence-chip/,'cadence uses chips');
assert.match(dom('tape-cadence').innerHTML,/TRADES · DEMO REPLAY/,'cadence separates DEMO trades');
assert.match(dom('tape-quote-hero-last').textContent,/345/);
assert.match(dom('tape-quote-hero-badge').textContent,/LIVE · CACHED|LIVE·CACHED|LIVE/i,'quote hero is live signal');
assert.match(dom('tape-quote-hero-kicker').textContent,/LIVE · CACHED QUOTE/i,'kicker matches LIVE·CACHED mode');
assert.match(dom('tape-quote-hero-range').textContent,/O |H |L |PC /,'day fields from cached Finnhub quote');
assert.match(dom('tape-quote-hero-meta').textContent,/not a recorded trade|hero live signal/i,'hero meta separates quote from trades');
// Hero must ignore WS trade prints even when quoteFor would prefer them.
vm.runInContext(`E.wsOpen=true;E.subscribed.add('AAPL');E.trades.set('AAPL',{p:999.99,t:Date.now(),v:10,receivedAt:Date.now()});tapeRenderQuoteHero();`,context);
assert.doesNotMatch(dom('tape-quote-hero-last').textContent,/999/,'hero stays on REST last, not WS trade');
assert.match(dom('tape-quote-hero-last').textContent,/345/);
vm.runInContext(`E.quotes.set('AAPL',{quote:{c:100,pc:99,o:98,h:101,l:97,t:Math.floor(Date.now()/1000),dp:1},receivedAt:Date.now(),demoMode:true,live:false,mode:'snapshot'});tapeRenderQuoteHero();`,context);
assert.match(dom('tape-quote-hero-kicker').textContent,/SNAPSHOT|DEMO/i,'kicker is not LIVE on snapshot quotes');

assert.match(fs.readFileSync(path.join(dirname,'index.html'),'utf8'),/id="tape-quote-hero"/);
assert.match(fs.readFileSync(path.join(dirname,'index.html'),'utf8'),/id="tape-trades-banner"/);
assert.match(fs.readFileSync(path.join(dirname,'index.html'),'utf8'),/class="tape-stage"/,'quote stream wrapped in desk stage');
assert.match(fs.readFileSync(path.join(dirname,'index.html'),'utf8'),/tape-stage-stream|tape-stage-focus/,'stage has stream + focus zones');
assert.match(fs.readFileSync(path.join(dirname,'index.html'),'utf8'),/data-tape-layout="page-match"|overview-masthead|page-title tape-intro|tape-instruments|tape-quote-panel|dashboard-grid tape-grid|tape-rail/,'page-match shared desk chrome present');
assert.match(fs.readFileSync(path.join(dirname,'index.html'),'utf8'),/ghost-btn tape-btn|primary-btn tape-btn|surface tape-panel|section-tag tape-label|panel-head|range-switch tape-range/,'shared buttons/surfaces/labels/range present');
assert.match(fs.readFileSync(path.join(dirname,'index.html'),'utf8'),/<details class="surface tape-panel tape-guide-panel">/,'guide is footer details, not sidebar card');
assert.match(fs.readFileSync(path.join(dirname,'index.html'),'utf8'),/tape-feed-status/,'feed status folded into watchlist rail');
assert.doesNotMatch(fs.readFileSync(path.join(dirname,'index.html'),'utf8'),/Watchlist dock|DESK STREAM \/ 02|class="tape-board"|tape-toolbar|data-tape-layout="desk-3"|tape-btn-accent|data-tape-layout="desk-4"/,'no bolted dock / mega board / lime accent / desk-4 private chrome');
assert.match(fs.readFileSync(path.join(dirname,'tape.css'),'utf8'),/tape-quote-hero|tape-trades-banner|tape-cadence-chip/);
assert.match(fs.readFileSync(path.join(dirname,'tape.css'),'utf8'),/\.tape-stage\{|page-match 5\.[0-9]/,'page-match stage CSS present');
assert.match(fs.readFileSync(path.join(dirname,'tape.css'),'utf8'),/mq-up\{|overview-masthead|page-title|tape-instruments/,'shared masthead + page-title + instruments CSS present');
assert.match(fs.readFileSync(path.join(dirname,'tape.css'),'utf8'),/--tape-surf:var\(--surf|shared Market Desk chrome|tape-quote-panel/,'page-match token alias CSS present');
assert.match(fs.readFileSync(path.join(dirname,'tape.css'),'utf8'),/Pro strip replaces Standard metrics/,'Professional no longer duplicates metrics');
assert.doesNotMatch(fs.readFileSync(path.join(dirname,'tape.css'),'utf8'),/--tape-lime|#d8fc78|tape-btn-accent/,'lime Demo Tape accent removed');
assert.match(fs.readFileSync(path.join(dirname,'modern.css'),'utf8'),/border-radius:7px!important/,'soft desk badges not full pills');
assert.match(fs.readFileSync(path.join(dirname,'modern.css'),'utf8'),/Live Tape page-match/,'modern.css peer title scale for tape');
assert.match(fs.readFileSync(path.join(dirname,'tape.js'),'utf8'),/tapeRenderQuoteHero|DEMO REPLAY · NOT LIVE PRINTS/);
assert.doesNotMatch(fs.readFileSync(path.join(dirname,'tape.js'),'utf8'),/fake trade|Math\.random\(\)\s*\*\s*(price|p)\b/i);
assert.match(fs.readFileSync(path.join(dirname,'app.js'),'utf8'),/day fields from the same cached Finnhub quote|Pass through Finnhub quote day fields/);
assert.match(fs.readFileSync(path.join(dirname,'pro.js'),'utf8'),/DEMO replay rows \(window\)|tapeVisible/);

console.log('Live Tape polish: DEMO honesty, quote hero, cadence chips assertions passed');
