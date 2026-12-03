// Live Tape 1.2.0 upgrades: denser hierarchy, cadence honesty, breadth caps.
'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const dirname=path.resolve(__dirname,'../site'),elements=new Map();
const canvasContext=()=>({setTransform(){},clearRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fillText(){},fillRect(){},fill(){},save(){},restore(){},closePath(){},arc(){},setLineDash(){},createLinearGradient(){return {addColorStop(){}}}});
const cls=()=>{let set=new Set();return {add(k){set.add(k)},remove(k){set.delete(k)},toggle(k,force){if(force===true)set.add(k);else if(force===false)set.delete(k);else set.has(k)?set.delete(k):set.add(k);return set.has(k)},contains(k){return set.has(k)}}};
function dom(id){if(!elements.has(id))elements.set(id,{id,value:'',textContent:'',innerHTML:'',style:{},className:'',width:0,height:0,dataset:{},classList:cls(),events:{},setAttribute(k,v){this[k]=v;if(String(k).startsWith('data-'))this.dataset[String(k).slice(5)]=v},removeAttribute(k){delete this[k]},getAttribute(k){return this[k]},addEventListener(k,cb){this.events[k]=cb},querySelectorAll(){return []},querySelector(){return null},getBoundingClientRect(){return id==='tape-canvas'?{width:900,height:320,left:0}:{width:100,height:40}},getContext(){return canvasContext()},blur(){},setPointerCapture(){}});return elements.get(id)}
const body=Object.assign(dom('body'),{dataset:{edition:'signal'}});
const context={Date,Math,Number,JSON,Object,Array,Set,Map,RegExp,String,Promise,Intl,console,
 window:{devicePixelRatio:1,addEventListener(){},WebSocket:{OPEN:1}},
 document:{readyState:'loading',body,documentElement:{dataset:{}},getElementById:dom,addEventListener(){},querySelectorAll(){return []}},
 localStorage:{getItem(){return null},setItem(){}},
 requestAnimationFrame(fn){fn();return 1},setTimeout(){return 1},clearTimeout(){},setInterval(){return 2},clearInterval(){},URL,Blob};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(dirname,'market-hours.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(dirname,'app.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(dirname,'tape.js'),'utf8'),context);
vm.runInContext(`E.watch=['AAPL','NVDA','MSFT','GOOGL','AMZN','META','TSLA','AMD','PLTR','JPM','KO','DIS','NFLX','BA','TSM','TTWO'];E.configured=false;E.view='tape';E.demoMode=true;`,context);
vm.runInContext('tapeSetup();',context);

assert.equal(vm.runInContext('tapeMarqueeLimit()',context),14,'standard breadth caps below pro max');
vm.runInContext(`document.body.dataset.edition='professional';`,context);
assert.equal(vm.runInContext('tapeMarqueeLimit()',context),16,'professional uses full free quote cap');
assert.match(fs.readFileSync(path.join(dirname,'tape.js'),'utf8'),/LIVE · CACHED|DEMO REPLAY|tapeRenderCadence/);
assert.match(fs.readFileSync(path.join(dirname,'tape.css'),'utf8'),/tape-cadence|mq-stack|mq-flash-up|tape-stage/);
assert.match(fs.readFileSync(path.join(dirname,'index.html'),'utf8'),/id="tape-cadence"/);
assert.match(fs.readFileSync(path.join(dirname,'index.html'),'utf8'),/id="tape-stage"|class="tape-stage"/);
assert.match(fs.readFileSync(path.join(dirname,'app.js'),'utf8'),/ticker-flash-up|tick-stack|PUBLIC_QUOTE_MAX/);
assert.doesNotMatch(fs.readFileSync(path.join(dirname,'tape.js'),'utf8'),/fake trade|Math\.random\(\)\s*\*\s*(price|p)\b/i);
assert.match(fs.readFileSync(path.join(dirname,'tape.js'),'utf8'),/no invented ticks/i,'honesty copy still forbids invented ticks');
console.log('Live Tape upgrades: breadth, cadence, denser CSS, honesty assertions passed');
