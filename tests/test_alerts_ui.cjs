const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path');
const nodes=new Map(),toasts=[],requests=[],monitors=[];
function el(id){
 if(!nodes.has(id)){
  const node={value:'',textContent:'',hidden:false,disabled:false,_html:'',events:{},dataset:{},className:'',parentElement:{hidden:false},classList:{_s:new Set(),toggle(n,on){if(on)this._s.add(n);else this._s.delete(n);node.className=[...this._s].join(' ')},contains(n){return this._s.has(n)}},get innerHTML(){return this._html},set innerHTML(v){this._html=v;if(id==='alerts-list'){monitors.length=0;for(const match of v.matchAll(/data-alert-monitor="([^"]+)"/g)){const n=el('monitor-'+match[1]);n.dataset.alertMonitor=match[1];monitors.push(n)}}if(id==='alerts-help-body'){/* allow honesty copy */}},addEventListener(k,v){this.events[k]=v},setAttribute(k,v){this[k]=v},focus(){this.focused=true}};
  nodes.set(id,node);
 }
 return nodes.get(id);
}
const ident='a'.repeat(32),now=1793700000000;
const alert={id:ident,symbol:'AAPL',direction:'above',target:200,unit:'USD',status:'armed',created_at:now,armed_at:now,arm:1,last_received:null};
let state={revision:1,alerts:[alert],events:[],serverTime:now},fail=false;
const clone=x=>JSON.parse(JSON.stringify(x));
const ctx={document:{getElementById:el,documentElement:{dataset:{}},querySelectorAll:s=>s==='[data-alert-monitor]'?monitors:[],createElement:()=>({click(){},innerHTML:'',insertBefore(){}})},E:{watch:['AAPL','TTWO'],configured:true,wsOpen:false,demoMode:false},DIRECTORY_BY_SYMBOL:{AAPL:{currency:'USD'},TTWO:{currency:'USD'}},safeName:s=>s==='AAPL'?'<img src=x onerror=bad>':s,toast:t=>toasts.push(t),navigator:{onLine:true},window:{confirm:()=>true},Date,Number,JSON,Set,Map,Object,Array,String,Promise,URL,Blob,setTimeout(){},setInterval(){},fetch:async(url,options)=>{requests.push({url,options});if(fail)throw Error('Local service stopped');if(options.method==='POST'){const body=JSON.parse(options.body);if(body.action==='create'){state.revision++;state.alerts.push({...alert,id:'b'.repeat(32),target:body.target});}else if(body.action==='pause'){state.revision++;state.alerts.find(a=>a.id===body.id).status='paused';}}return {ok:true,json:async()=>clone(state)}}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(__dirname,'../site/alerts.js'),'utf8')+'\nglobalThis.alertUI=PriceAlerts;',ctx);
el('alerts-filter').value='all';el('alerts-direction').value='above';
// Pre-seed rule controls so showRule can toggle parentElement.hidden in the mock.
['alerts-kind','alerts-frequency','alerts-reference','alerts-target','alerts-rule-note','alerts-page-intro','alerts-host-badge','alerts-create-note','alerts-history-intro','alerts-history-title','alerts-help-body','alerts-monitor'].forEach(el);
el('alerts-kind').value='level';
globalThis.alertUiTestResult=(async()=>{
 await ctx.alertUI.open();assert(el('alerts-list').innerHTML.includes('At or above 200 USD'));assert(el('alerts-list').innerHTML.includes('&lt;img'));assert(!el('alerts-list').innerHTML.includes('<img'));assert.equal(toasts.length,0);assert(el('alerts-monitor-title').textContent.includes('Waiting for a new'));
 el('alerts-target').value='0';await el('alerts-form').events.submit({preventDefault(){}});assert(el('alerts-feedback').textContent.includes('above zero'));assert.equal(requests.filter(x=>x.options.method==='POST').length,0);
 el('alerts-target').value='250';await el('alerts-form').events.submit({preventDefault(){}});const posted=JSON.parse(requests.find(x=>x.options.method==='POST').options.body);assert.equal(posted.symbol,'AAPL');assert.equal(posted.target,250);assert.equal(posted.unit,'USD');assert.equal(posted.action,'create');assert(requests.every(x=>x.url==='/api/alerts'),'No provider requests');
 const old=clone(state);state.revision++;state.alerts[0].status='triggered';state.events=[{id:1,alert_id:ident,arm:1,symbol:'AAPL',direction:'above',target:200,unit:'USD',price:205,price_ts:now+1000,received_at:now+1100,source:'finnhub_quote'}];
 await ctx.alertUI.refresh();assert.equal(toasts.length,1);assert(el('alerts-history').innerHTML.includes('Observed 205 USD'));assert(el('alerts-history').innerHTML.includes('Price recorded'));assert(el('alerts-history').innerHTML.includes('not the exact time'));assert.equal(el('alerts-nav-count').textContent,'1');await ctx.alertUI.refresh();assert.equal(toasts.length,1,'Same event does not notify twice');
 state=old;await ctx.alertUI.refresh();assert.equal(el('alerts-nav-count').textContent,'1','Late old response cannot undo triggered status');assert(el('alerts-list').innerHTML.includes('Triggered'));
 state.revision=10;state.alerts[0].status='armed';await ctx.alertUI.refresh();ctx.E.configured=false;await ctx.alertUI.refresh();assert(el('alerts-monitor-title').textContent.includes('Waiting for a data connection'));
 ctx.E.watch=[];await ctx.alertUI.refresh();assert(el('alerts-monitor-title').textContent.includes('not on the watchlist'));assert(el('alerts-list').innerHTML.includes('Add to watchlist'));
 state.revision=11;state.events=Array.from({length:30},(_,i)=>({id:30-i,alert_id:ident,arm:i+1,symbol:'AAPL',direction:'above',target:200,unit:'USD',price:205,price_ts:now+i,received_at:now+i,source:'finnhub_quote'}));await ctx.alertUI.refresh();assert.equal((el('alerts-history').innerHTML.match(/class="alert-event"/g)||[]).length,25);el('alerts-history-next').events.click();assert.equal((el('alerts-history').innerHTML.match(/class="alert-event"/g)||[]).length,5);assert(el('alerts-history-page').textContent.includes('Page 2 of 2'));
 fail=true;await ctx.alertUI.refresh();assert(el('alerts-monitor-title').textContent.includes('cannot be confirmed'));assert(el('alerts-list').innerHTML.includes('At or above'));

 // A8 — public DEMO host: armed stubs, evidence cards, never "triggered live".
 fail=false;ctx.E.watch=['AAPL','TTWO'];ctx.E.configured=true;ctx.E.demoMode=true;
 state={revision:20,alerts:[{...alert,status:'armed',evaluation_note:'Armed stub · not evaluated against quotes on the public host.'}],events:[{id:99,alert_id:ident,arm:1,symbol:'TTWO',direction:'above',target:155,unit:'USD',price:158.2,price_ts:now,received_at:now+100,source:'saved_daily_close',rule_text:'At or above 155 USD'}],serverTime:now,demoMode:true,evaluatedLive:false};
 toasts.length=0;await ctx.alertUI.refresh();
 assert(el('alerts-monitor-title').textContent.includes('not evaluated live'),'demo monitor titles armed≠evaluated');
 assert(el('alerts-monitor-detail').textContent.includes('not “triggered live”')||(el('alerts-monitor-detail').textContent.includes('not')&&el('alerts-monitor-detail').textContent.includes('live')),'demo detail denies live triggers');
 assert(el('alerts-list').innerHTML.includes('Armed · not evaluated'));
 assert(monitors.some((m)=>String(m.textContent||'').includes('Armed stub')),'per-card note says armed stub');
 assert(el('alerts-summary').innerHTML.includes('Armed · saved stubs'));
 assert(el('alerts-history').innerHTML.includes('DEMO EVIDENCE'));
 assert(el('alerts-history').innerHTML.includes('not a live push'));
 assert.equal(el('alerts-host-badge').hidden,false);
 assert(el('alerts-host-badge').textContent.includes('ARMED STUBS'));
 assert(el('alerts-page-intro').textContent.includes('not evaluated'));
 assert(!el('alerts-monitor-title').textContent.includes('Waiting for a new, recent price'),'demo must not imply Mac evaluation wait');
 assert(el('alerts-monitor').classList.contains('is-demo'));

 console.log('Alerts UI: targets, validation, escaped names, observed history, local-only requests, one toast per event, revision races, offline states, A8 demo honesty PASS');return true;
})();
