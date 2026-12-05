/* Synthetic prices test navigation and race controls, not real stock performance. */
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert/strict');const nodes=new Map(),requests=[],actions=[],saved={},timers=[];
function el(id){if(!nodes.has(id))nodes.set(id,{value:'',innerHTML:'',textContent:'',hidden:false,disabled:false,checked:false,events:{},dataset:{},classList:{add(){},remove(){},toggle(){}},addEventListener(k,f){this.events[k]=f},setAttribute(k,v){this[k]=v},querySelectorAll(){return []},focus(){}});return nodes.get(id)}
const rows=[{symbol:'AAPL',name:'<img src=x onerror=bad()>',category:'Tech',inDirectory:true,price:110,change:10,points:[{price:100},{price:110}],listingCurrency:'USD'},{symbol:'TTWO',name:'Take Two',category:'Games',inDirectory:true,change:null,price:null,points:[]},{symbol:'MSFT',name:'Microsoft',category:'Tech',inDirectory:true,change:0,price:100,points:[{price:100},{price:100}]}];
let packet={rows,period:'1D',start:'2026-11-04',end:'2026-11-05',latestAvailableSession:'2026-11-05',completed:0,required:6,nextDay:'2026-11-05',configured:false,notice:'Synthetic fixture'};
const winListeners={};
const ctx={document:{addEventListener(){},createElement:(tag)=>({tagName:String(tag).toUpperCase(),value:'',textContent:'',appendChild(){}}),getElementById:el,querySelectorAll(){return []},visibilityState:'visible',activeElement:null,body:{dataset:{}}},E:{watch:['AAPL'],view:'heatmap',candles:new Map()},savedJSON:(k,d)=>saved[k]??d,saveJSON:(k,v)=>saved[k]=v,Date,Number,Set,Map,Math,Array,Object,String,JSON,Promise,Intl,setInterval(){},setTimeout:f=>(timers.push(f),timers.length),clearTimeout(){},openStock:s=>actions.push('chart:'+s),changeView:v=>actions.push(v),Event:class{constructor(type,init={}){this.type=type;this.detail=init.detail}},fetch:async(url,opts)=>{requests.push({url,opts});return {ok:true,json:async()=>url.endsWith('heatmap-sync')?{status:'waiting',retryAfter:65,message:'Synthetic allowance'}:packet}}};
ctx.window=ctx;ctx.globalThis=ctx;ctx.window.addEventListener=(type,fn)=>{winListeners[type]=fn};ctx.window.dispatchEvent=(ev)=>{winListeners[ev.type]?.(ev);return true};vm.createContext(ctx);for(const file of ['screener.js','heatmap.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../site/'+file),'utf8'),ctx);vm.runInContext('globalThis.map=Heatmap;',ctx);el('heat-scope').value='directory';el('heat-period').value='1D';el('heat-sort').value='symbol';el('heat-grouped').checked=true;el('heat-category').value='';el('heat-category').options=[{value:''},{value:'Tech'},{value:'Games'}];const flush=async()=>{for(let i=0;i<90;i++)await Promise.resolve()};
globalThis.heatmapUiTestResult=(async()=>{
 await ctx.map.open();assert.equal(requests.length,1,'No provider load without a connection');assert(el('heat-grid').innerHTML.includes('&lt;img'));assert(!el('heat-grid').innerHTML.includes('<img'));assert(el('heat-grid').innerHTML.includes('heat-unknown'));assert(el('heat-grid').innerHTML.includes('heat-flat'));assert(el('heat-grid').innerHTML.includes('data-heat-category="Tech"'));assert(el('heat-coverage').textContent.includes('2 of 3'));assert(el('heat-date').textContent.includes('2026-11-04'));
 el('heat-grid').events.click({target:{closest:(sel)=>sel.includes('heat-category')?null:{dataset:{heatSymbol:'TTWO'}},preventDefault(){}}});assert(actions.includes('chart:TTWO'));assert.deepEqual(ctx.E.watch,['AAPL'],'Browsing never follows a company');
 el('heat-grid').events.click({preventDefault(){},target:{closest:(sel)=>sel.includes('heat-category')?{dataset:{heatCategory:'Games'}}:null}});
 assert.equal(el('heat-category').value,'Games');
 assert(el('heat-cluster-why').textContent.includes('Why this cluster'));
 assert.equal(el('heat-cluster-why').hidden,false);
 assert.equal(el('heat-clear-category').hidden,false);
 el('heat-period').value='3D';el('heat-period').events.change();await flush();assert(requests.at(-1).url.includes('period=3D'));assert(saved['md-heat37-view'].period==='3D');
 el('heat-sort').value='best';el('heat-sort').events.change();
 packet={...packet,configured:true};await ctx.map.open();await flush();assert(requests.some(r=>r.url.endsWith('heatmap-sync')));assert.equal(timers.length,1,'Rate limits schedule one paced retry');assert(el('heat-sync-status').textContent.includes('allowance'));
 el('heat-pause').events.click();assert(el('heat-sync-status').textContent.includes('Paused'));const before=requests.length;await timers[0]();await flush();assert.equal(requests.length,before,'Pause prevents another request');await ctx.map.open();assert.equal(requests.filter(r=>r.url.endsWith('heatmap-sync')).length,1,'Paused state survives reopening');
 el('heat-search').value='Rockstar';el('heat-search').events.input();assert(el('heat-grid').innerHTML.includes('TTWO'));assert(!el('heat-grid').innerHTML.includes('data-heat-symbol="AAPL"'));
 ctx.map.focusCategory('Tech',{scope:'directory'});assert.equal(el('heat-category').value,'Tech');assert(el('heat-cluster-why').textContent.includes('Technology')||el('heat-cluster-why').textContent.includes('Tech'));
 // Stress P2 — edition switch clears persisted cluster filter (Pro→Standard surprise).
 el('heat-category').value='Games';
 ctx.window.dispatchEvent(new ctx.Event('marketdesk:edition-change',{detail:{edition:'signal'}}));
 assert.equal(el('heat-category').value,'');
 assert.equal(el('heat-cluster-why').hidden,true);
})();
