/* Live Tape chart form + verify: DEMO cadence, honest caption, green/red path, sleep gaps stay split. */
'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const dirname=path.resolve(__dirname,'../site');
const tapeSrc=fs.readFileSync(path.join(dirname,'tape.js'),'utf8');
const tapeCss=fs.readFileSync(path.join(dirname,'tape.css'),'utf8');
const loader=fs.readFileSync(path.join(dirname,'view-loader.js'),'utf8');
const cloud=fs.readFileSync(path.join(dirname,'cloud-host.js'),'utf8');
const indexHtml=fs.readFileSync(path.join(dirname,'index.html'),'utf8');
const chartResearch=fs.readFileSync(path.join(dirname,'chart-research.js'),'utf8');

assert.match(tapeSrc,/function tapeGapThreshold/);
assert.match(tapeSrc,/tapeGapThreshold\(duration\)/);
assert.match(tapeSrc,/function tapeChartCaption/);
assert.match(tapeSrc,/function tapeAxisTime/);
assert.match(tapeSrc,/tapeSyncIntegrityCopy/);
assert.doesNotMatch(tapeSrc,/Math\.max\(10000,Math\.min\(300000,duration\/20\)\)/);
assert.match(tapeSrc,/typeof Chart43!=='undefined'/);
assert.match(tapeSrc,/chartApi\.strokeSeries/);
assert.match(tapeSrc,/chartApi\.fillSeries/);
assert.match(tapeSrc,/#3dd68c/);
assert.match(tapeSrc,/#ff5d73/);
assert.doesNotMatch(tapeSrc,/#7aafff/);
assert.match(tapeSrc,/volH|volumeTop/);
assert.match(tapeSrc,/rawSpan|margin/);
assert.match(tapeSrc,/no invented ticks/i);
assert.match(tapeSrc,/Mark each observed print|observed print/i);
assert.match(tapeSrc,/rgba\(255,93,115/);
assert.match(tapeCss,/#3dd68c/);
assert.match(tapeCss,/\.tape-legend-line\.is-down/);
assert.match(loader,/tape\.js\?v=5\.2\.0/);
assert.match(loader,/tape\.css\?v=5\.2\.0/);
assert.match(indexHtml,/id="tape-integrity-copy"/);
assert.match(cloud,/DEMO REPLAY · bundled sample/);
assert.doesNotMatch(cloud,/coverage:\s*\{\s*label:\s*'Demo partial tape',\s*gaps:\s*0\s*\}/);

const elements=new Map();
const canvasContext=()=>({
  setTransform(){},clearRect(){},beginPath(){},moveTo(){},lineTo(){},bezierCurveTo(){},
  stroke(){},fillText(){},fillRect(){},fill(){},save(){},restore(){},closePath(){},
  arc(){},setLineDash(){},createLinearGradient(){return {addColorStop(){}}}
});
const cls=()=>{let set=new Set();return {add(k){set.add(k)},remove(k){set.delete(k)},toggle(k,force){if(force===true)set.add(k);else if(force===false)set.delete(k);else set.has(k)?set.delete(k):set.add(k);return set.has(k)},contains(k){return set.has(k)}}};
function dom(id){
  if(!elements.has(id))elements.set(id,{
    id,value:'',textContent:'',innerHTML:'',style:{},className:'',width:0,height:0,dataset:{},
    classList:cls(),events:{},
    setAttribute(k,v){this[k]=v;if(String(k).startsWith('data-'))this.dataset[String(k).slice(5)]=v},
    removeAttribute(k){delete this[k]},getAttribute(k){return this[k]},
    addEventListener(k,cb){this.events[k]=cb},querySelectorAll(){return []},querySelector(){return null},
    getBoundingClientRect(){return id==='tape-canvas'?{width:960,height:360,left:0}:{width:100,height:40}},
    getContext(){return canvasContext()},blur(){},setPointerCapture(){}
  });
  return elements.get(id);
}
const context={Date,Math,Number,JSON,Object,Array,Set,Map,RegExp,String,Promise,Intl,console,
  window:{devicePixelRatio:1,addEventListener(){},WebSocket:{OPEN:1},Chart43:null},
  document:{readyState:'loading',body:Object.assign(dom('body'),{dataset:{}}),documentElement:{dataset:{}},getElementById:dom,addEventListener(){},querySelectorAll(){return []},querySelector(sel){if(sel==='#view-tape .tape-legend-line')return dom('tape-legend-line');return null}},
  localStorage:{getItem(){return null},setItem(){}},
  requestAnimationFrame(fn){fn();return 1},setTimeout(){return 1},clearTimeout(){},setInterval(){return 2},clearInterval(){},URL,Blob
};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(dirname,'market-hours.js'),'utf8'),context);
vm.runInContext(chartResearch,context);
vm.runInContext(fs.readFileSync(path.join(dirname,'app.js'),'utf8'),context);
vm.runInContext(tapeSrc,context);
vm.runInContext(`E.watch=['AAPL'];E.configured=false;E.view='tape';E.demoMode=true;`,context);
vm.runInContext('tapeSetup();',context);

const gap1h=vm.runInContext('tapeGapThreshold(3600000)',context);
assert.ok(gap1h>=240000,'1h gap must clear DEMO 4-minute sample spacing');
assert.ok(gap1h<=30*60000,'1h gap still splits multi-hour sleep holes');

const now=Date.now();
// Exact DEMO cadence: 15 prints, 4 minutes apart (mirrors site/demo/snapshot.json AAPL tape).
const demoEvents=[];
for(let i=14;i>=0;i--)demoEvents.push({t:now-i*240000,p:352+Math.sin(i/3)*.4,v:20+i,id:15-i});
const segs=vm.runInContext(`tapeSegments(${JSON.stringify(demoEvents)},tapeGapThreshold(3600000))`,context);
assert.equal(segs.length,1,'DEMO 4m cadence stays one continuous segment on 1h');
assert.equal(segs[0].length,15);

// A 2-hour Mac-sleep hole must still split — no invented bridge.
const sleepHole=[
  {t:now-3*3600000,p:350,v:10},{t:now-3*3600000+60000,p:350.2,v:12},
  {t:now-60000,p:351,v:11},{t:now-1000,p:351.1,v:9}
];
const sleepSegs=vm.runInContext(`tapeSegments(${JSON.stringify(sleepHole)},tapeGapThreshold(3600000))`,context);
assert.equal(sleepSegs.length,2,'multi-hour sleep gap remains two segments');

vm.runInContext(`T.range='1h';T.follow=true;T.events=${JSON.stringify(demoEvents)};tapeDraw(tapeVisible());`,context);
assert.equal(dom('tape-chart-no-data').classList.contains('hidden'),true,'chart note hides when DEMO prints exist');

// Malformed DEMO host coverage must never surface Charts "Source not labelled" copy.
vm.runInContext(`T.coverage={label:'Demo partial tape',gaps:0};T.events=${JSON.stringify(demoEvents)};tapeRenderMetrics(tapeVisible());`,context);
const caption=dom('tape-point-count').textContent;
assert.match(caption,/DEMO sample/);
assert.match(caption,/remapped clock/);
assert.match(caption,/not live Finnhub prints/i);
assert.doesNotMatch(caption,/Source not labelled/i);
assert.doesNotMatch(caption,/timestamp unavailable/i);
assert.match(dom('tape-integrity-copy').textContent,/DEMO REPLAY/i);

const axis1m=vm.runInContext('tapeAxisTime('+now+',60000)',context);
assert.match(axis1m,/\d{2}:\d{2}:\d{2}/,'1M axis keeps seconds');
const axis1h=vm.runInContext('tapeAxisTime('+now+',3600000)',context);
assert.match(axis1h,/^\d{2}:\d{2}$/,'1H axis stays HH:MM');

console.log('Live Tape chart form: gap, DEMO cadence, sleep split, honest caption, axis time assertions passed');
