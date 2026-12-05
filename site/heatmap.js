/* Visual-only interpretation of saved quote pairs. No invented prices or weights. */
const HeatmapMath=(()=>{
 const finite=v=>typeof v==='number'&&Number.isFinite(v);
 function eligible(r,hours,now){return ScreenFilters.quoteOK(r,{quoteHours:String(hours)},now)&&finite(r.change);}
 function rows(all,watch,options){const set=new Set(watch),q=String(options.search||'').trim().toLowerCase();return all.filter(r=>(options.scope==='directory'?r.inDirectory:set.has(r.symbol))&&(!options.category||r.category===options.category)&&(!q||(r.symbol+' '+r.name+' '+r.category+(r.symbol==='TTWO'?' Rockstar Take Two GTA VI':'')).toLowerCase().includes(q)));}
 function tone(r,hours,now){if(!eligible(r,hours,now))return 'unknown';if(r.change===0)return 'flat';const magnitude=Math.abs(r.change),level=magnitude<.5?1:magnitude<1?2:magnitude<2?3:magnitude<4?4:5;return (r.change>0?'up-':'down-')+level;}
 function percent(value){if(!finite(value))return 'No price change';if(value===0)return '0.00%';return (value>0?'↑ ':'↓ ')+(Math.abs(value)<.01?'<0.01':Math.abs(value).toFixed(2))+'%';}
 function summary(list,hours,now){const available=list.filter(r=>eligible(r,hours,now)),up=available.filter(r=>r.change>0).length,down=available.filter(r=>r.change<0).length;return {total:list.length,available:available.length,up,down,flat:available.length-up-down,missing:list.length-available.length,latest:available.length?Math.max(...available.map(r=>r.quoteTime)):null};}
 function next(list,limit=8){return [...list].sort((a,b)=>(finite(a.quoteFetchedAt)?a.quoteFetchedAt:0)-(finite(b.quoteFetchedAt)?b.quoteFetchedAt:0)||a.symbol.localeCompare(b.symbol)).slice(0,Math.max(0,Math.min(8,limit))).map(r=>r.symbol);}
 function signedAvg(value){if(!finite(value))return 'n/a';const abs=Math.abs(value),body=abs<.01?'<0.01':abs.toFixed(2);return (value>0?'+':value<0?'−':'')+(value===0?'0.00':body)+'%';}
 function clusterStats(list){
  const usable=(Array.isArray(list)?list:[]).filter(r=>finite(r?.change));
  const up=usable.filter(r=>r.change>0).length,down=usable.filter(r=>r.change<0).length;
  const avg=usable.length?usable.reduce((sum,r)=>sum+r.change,0)/usable.length:null;
  return {name:list?.[0]?.category||'',n:usable.length,total:Array.isArray(list)?list.length:0,avg,up,down,flat:usable.length-up-down};
 }
 function clusterMap(all){
  const buckets=new Map();
  for(const row of Array.isArray(all)?all:[]){
   if(!row?.category)continue;
   if(!buckets.has(row.category))buckets.set(row.category,[]);
   buckets.get(row.category).push(row);
  }
  return [...buckets.entries()].map(([name,list])=>({...clusterStats(list),name,list}));
 }
 function whyCluster(category,all,periodLabel='selected period'){
  const name=String(category||'').trim();
  if(!name)return {text:'',stats:null};
  const stats=clusterStats((Array.isArray(all)?all:[]).filter(r=>r.category===name));
  if(!stats.n){
   return {
    text:`Why this cluster: ${name} has no usable labelled period returns in the current heatmap snapshot — missing stays missing.`,
    stats
   };
  }
  const avg=signedAvg(stats.avg);
  return {
    text:`Why this cluster: ${name} category average ${avg} across ${stats.n} name${stats.n===1?'':'s'} with usable ${periodLabel} returns (${stats.up} up · ${stats.down} down · ${stats.flat} flat). Labelled average from heatmap snapshot rows — not a market index and not invented ticks.`,
    stats
  };
 }
 return {eligible,rows,tone,percent,summary,next,clusterStats,clusterMap,whyCluster,signedAvg};
})();

 const Heatmap=(()=>{
 'use strict';
 const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let ready=false,packet=null,visible=[],sequence=0,running=false,timer=0,activeStep=false;
 const labels={'1D':'1 day','3D':'3 days','1W':'1 week'};
 const LIVE_DEPTH_CAP=12;
 async function request(path,body){const response=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json','X-MD-Request':'1'},body:JSON.stringify(body)}:{cache:'no-store'}),d=await response.json();if(!response.ok||d.error)throw Error(d.error||'Saved data is unavailable.');return d;}
 const period=()=>['1D','3D','1W'].includes($('heat-period').value)?$('heat-period').value:'1D';
 const pausedKey=()=> 'md-heat37-paused-'+new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 function spark(points){if(!points?.length)return '';const prices=points.map(p=>p.price),lo=Math.min(...prices),span=Math.max(...prices)-lo;return '<svg viewBox="0 0 140 30" aria-hidden="true" focusable="false"><polyline fill="none" stroke="currentColor" stroke-width="2" points="'+prices.map((p,i)=>(i/(prices.length-1)*140).toFixed(2)+','+(span?27-(p-lo)/span*24:15).toFixed(2)).join(' ')+'"/></svg>';}
 function liveDepthSymbols(){
  // Bounded visible-page allowlist for LIVE marks — never flood Finnhub with the full directory.
  const rows=visible.length?visible:(packet?.rows||[]);
  const ordered=[...new Set([...(E.watch||[]),...rows.map(r=>r.symbol)])].filter(Boolean);
  return ordered.slice(0,LIVE_DEPTH_CAP);
 }
 function controls(){ $('heat-refresh').textContent=running?'Loading all companies…':packet?.nextDay?'Load all company history':'Company history is up to date';$('heat-refresh').disabled=running||!packet?.nextDay;$('heat-pause').hidden=!running;$('heat-progress').value=packet?.completed||0;$('heat-progress').max=6;$('heat-progress-text').textContent=(packet?.completed||0)+' of 6 daily market files saved';const quoteBtn=$('heat-refresh-quotes');if(quoteBtn){const live=E.demoMode&&window.MarketDeskHost?.quoteSource==='live';quoteBtn.hidden=false;quoteBtn.textContent=live?'↻ Refresh live marks':'↻ Refresh quotes';quoteBtn.title=live?'Refresh allowlisted LIVE · CACHED marks (REST, not WebSocket ticks).':'Reload labelled SNAPSHOT quotes on this public portfolio.';}}
 function paintClusterWhy(category){
  const whyNode=$('heat-cluster-why');
  const clearBtn=$('heat-clear-category');
  const why=HeatmapMath.whyCluster(category,packet?.rows||[],labels[period()]);
  if(whyNode){
   whyNode.hidden=!category;
   whyNode.textContent=why.text||'';
  }
  if(clearBtn)clearBtn.hidden=!category;
  const filterBits=[category, $('heat-search').value].filter(Boolean);
  $('heat-filter-state').hidden=!filterBits.length;
  $('heat-filter-state').textContent=filterBits.join(' · ')+(category?' · company list filtered to this cluster':'');
 }
 function render(){if(!packet)return;const opt={scope:$('heat-scope').value,search:$('heat-search').value,category:$('heat-category').value};visible=HeatmapMath.rows(packet.rows,E.watch,opt);const sort=$('heat-sort').value;
  visible.sort((a,b)=>sort==='symbol'?a.symbol.localeCompare(b.symbol):a.change===null?b.change===null?a.symbol.localeCompare(b.symbol):1:b.change===null?-1:(sort==='best'?b.change-a.change:a.change-b.change)||a.symbol.localeCompare(b.symbol));
  const good=visible.filter(r=>Number.isFinite(r.change)),up=good.filter(r=>r.change>0).length,down=good.filter(r=>r.change<0).length;
  $('heat-coverage').textContent=good.length+' of '+visible.length+' companies have this full period';$('heat-date').textContent=packet.start+' → '+packet.end+' · '+(packet.stale?'Older saved period; latest available session is '+packet.latestAvailableSession:'Latest completed sessions');
  $('heat-story').textContent=!good.length?'Your companies are ready. Let’s load their history.':up>down?'More companies rose over this period.':down>up?'More companies fell over this period.':'A mixed picture over this period.';
  $('heat-story-detail').textContent=up+' up · '+down+' down · '+(good.length-up-down)+' unchanged · '+(visible.length-good.length)+' need history. '+labels[period()]+' = '+({'1D':1,'3D':3,'1W':5}[period()])+' completed trading day'+(period()==='1D'?'':'s')+'.';
  paintClusterWhy(opt.category);$('heat-empty').hidden=visible.length>0;
  const tile=r=>{const available=Number.isFinite(r.change),tone=available?(r.change>0?'up':r.change<0?'down':'flat'):'unknown',level=available?Math.min(5,Math.abs(r.change)<.5?1:Math.abs(r.change)<1?2:Math.abs(r.change)<2?3:Math.abs(r.change)<4?4:5):'';const mark=r.liveMark?window.MarketDeskHost?.liveMarks?.[r.symbol]:null;const liveBadge=r.liveMark?(mark?.stale||mark?.mode==='stale'?'STALE · CACHED':'LIVE · CACHED'):'';const liveCls=r.liveMark?(mark?.stale||mark?.mode==='stale'?'is-stale':'is-live'):'';return '<button type="button" class="heat-tile heat-'+tone+(level&&tone!=='flat'?'-'+level:'')+(r.liveMark?' heat-has-live':'')+'" data-heat-symbol="'+esc(r.symbol)+'" aria-label="Open '+esc(r.name)+' ('+esc(r.symbol)+') chart. '+esc(available?HeatmapMath.percent(r.change)+' over '+labels[period()]:'History not loaded')+(liveBadge?'. '+liveBadge+' REST quote, not a WebSocket tick':'')+'"><strong>'+esc(r.symbol)+' <i aria-hidden="true">↗</i></strong>'+(liveBadge?'<em class="heat-live-badge '+liveCls+'" title="Cached Finnhub REST quote · not a WebSocket tick">'+esc(liveBadge)+'</em>':'')+'<span>'+esc(r.name)+'</span><b>'+esc(available?HeatmapMath.percent(r.change):'Needs history')+'</b>'+spark(r.points)+'<small>'+esc(Number.isFinite(r.price)?r.price.toLocaleString('en-GB',{maximumFractionDigits:2})+' '+r.listingCurrency+' · '+packet.end:'Open company chart')+'</small></button>';};
  const focus=document.activeElement?.dataset?.heatSymbol||document.activeElement?.dataset?.heatCategory;$('heat-grid').classList.toggle('heat-ungrouped',!$('heat-grouped').checked);
  if($('heat-grouped').checked){
   const groups=new Map();
   for(const row of visible){if(!groups.has(row.category))groups.set(row.category,[]);groups.get(row.category).push(row);}
   $('heat-grid').innerHTML=[...groups].map(([name,list])=>{
    const stats=HeatmapMath.clusterStats(list);
    const avgLabel=Number.isFinite(stats.avg)?HeatmapMath.signedAvg(stats.avg)+' avg':'No avg yet';
    const tone=Number.isFinite(stats.avg)?(stats.avg>0.05?'up':stats.avg<-0.05?'down':'flat'):'flat';
    const jumpLabel=opt.category===name?'Showing this company list':'Open company list for '+name;
    return '<section class="heat-group heat-group-wide heat-group-'+tone+'"><header><button type="button" class="heat-group-jump" data-heat-category="'+esc(name)+'" aria-pressed="'+String(opt.category===name)+'" aria-label="'+esc(jumpLabel)+'"><h3>'+esc(name)+'</h3><span>'+list.length+' companies · '+esc(avgLabel)+'</span></button></header><div class="heat-group-tiles">'+list.map(tile).join('')+'</div></section>';
   }).join('');
  }else $('heat-grid').innerHTML=visible.map(tile).join('');
  if(focus)[...$('heat-grid').querySelectorAll('[data-heat-symbol],[data-heat-category]')].find(x=>(x.dataset.heatSymbol||x.dataset.heatCategory)===focus)?.focus({preventScroll:true});
  document.querySelectorAll('[data-heat-period]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.heatPeriod===period())));controls();
 }
 function focusCategory(category,options={}){
  setup();
  const name=String(category||'').trim();
  if($('heat-scope')&&options.scope){const next=options.scope==='watch'?'watch':'directory';$('heat-scope').value=next;}
  if($('heat-grouped')&&options.grouped!==false)$('heat-grouped').checked=true;
  if($('heat-search')&&options.clearSearch!==false)$('heat-search').value='';
  const select=$('heat-category');
  if(select&&name){
   const exists=[...select.options].some(op=>op.value===name);
   if(!exists){
    const op=document.createElement('option');
    op.value=name;op.textContent=name;select.appendChild(op);
   }
   select.value=name;
  }else if(select)select.value='';
  remember();
  if(packet)render();
  else read();
  return name;
 }
 function clearCategory(){
  if($('heat-category'))$('heat-category').value='';
  remember();
  if(packet)render();
 }
 // Cluster filter is in-DOM session state — clear on Standard↔Professional so mode switches don't surprise.
 function onEditionChange(){
  if($('heat-category')?.value)clearCategory();
 }
 async function read(){const id=++sequence,chosen=period();try{const d=await request('/api/v3/heatmap?period='+chosen+'&symbols='+encodeURIComponent(E.watch.join(',')));if(id!==sequence||chosen!==period())return;packet=d;const curated=Array.isArray(d.rows)?d.rows.length:0;if(E.demoMode||d.cloudDemo){const liveCount=Number(d.liveMarks)||0;const live=d.quoteSource==='live'&&liveCount>0;$('heat-sync-status').textContent=live?'Public portfolio · live marks (cached REST) where allowlisted · not WebSocket ticks · directory listings stay bundled. Load all company history stays on your Mac.':'Portfolio demo bundle · '+curated+' curated names with labelled period changes. Load all company history is a Mac-only action.';$('heat-status').textContent=d.notice||(live?'Live marks (cached) overlaid on the 1D heatmap for allowlisted symbols — not live ticks. Multi-day periods stay on the bundled snapshot.':'Bundled snapshot · not live Massive downloads. Grey tiles mean missing period data in the bundle.');}else if(!running&&!d.nextDay)$('heat-sync-status').textContent='Saved history is ready across the directory. Open any company chart; no need to follow it first.';const category=$('heat-category').value;$('heat-category').innerHTML='<option value="">All browsing groups</option>'+[...new Set(d.rows.map(r=>r.category))].sort().map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('');$('heat-category').value=category;render();if(!E.demoMode&&!d.cloudDemo)$('heat-status').textContent='Saved daily closing prices from Massive · adjusted for splits · not live data. Missing history stays gray.';}catch(error){if(id===sequence)$('heat-status').textContent=error.message;}}
 function refreshAfterQuotes(){if(E.view==='heatmap'&&period()==='1D')read();}
 function pause(){running=false;clearTimeout(timer);saveJSON(pausedKey(),true);$('heat-sync-status').textContent='Paused. Saved files stay on this Mac; Load all company history resumes from the next missing day. An in-progress request may finish.';controls();}
 async function step(){if(!running||activeStep)return;activeStep=true;try{const d=await request('/api/v3/heatmap-sync',{symbols:E.watch});if(d.status==='progress'||d.status==='complete')E.candles.clear();await read();if(!running)return;if(d.status==='complete'){running=false;$('heat-sync-status').textContent='History saved for the full directory where the provider supplied every required bar. Choose any company to open its chart.';}
   else if(d.status==='progress'||d.status==='waiting'){$('heat-sync-status').textContent=d.message||'Saved '+d.day+' · '+d.companies+' companies. Continuing within the free request allowance…';timer=setTimeout(step,Math.max(16,Math.min(120,d.retryAfter||16))*1000);}
   else {running=false;$('heat-sync-status').textContent=d.message||'Update unavailable. Saved data is preserved; try again later.';saveJSON(pausedKey(),true);}
  }catch(error){running=false;saveJSON(pausedKey(),true);$('heat-sync-status').textContent=error.message;}finally{activeStep=false;controls();}}
 function start(){if(running||activeStep)return;saveJSON(pausedKey(),false);running=true;controls();$('heat-sync-status').textContent='Loading genuine end-of-day prices across the directory. Six shared daily files; usually about two minutes. Your watchlist is unchanged.';step();}
 function download(){if(!packet)return;const cell=x=>'"'+String(x??'').replace(/"/g,'""')+'"';const fields=['symbol','name','period','start','end','changePct','close','currency','source'];const lines=[fields.join(','),...visible.map(r=>[r.symbol,r.name,r.period,r.start,r.end,r.change,r.price,r.listingCurrency,packet.source].map(cell).join(','))];const url=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv'})),a=document.createElement('a');a.href=url;a.download='MarketDesk-heatmap-'+period()+'-'+packet.end+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function remember(){saveJSON('md-heat37-view',{period:period(),sort:$('heat-sort').value,grouped:$('heat-grouped').checked,scope:$('heat-scope').value});}
 function setup(){if(ready)return;ready=true;const pref=savedJSON('md-heat37-view',{});if(['1D','3D','1W'].includes(pref.period))$('heat-period').value=pref.period;if(['best','worst','symbol'].includes(pref.sort))$('heat-sort').value=pref.sort;if(['watch','directory'].includes(pref.scope))$('heat-scope').value=pref.scope;if(typeof pref.grouped==='boolean')$('heat-grouped').checked=pref.grouped;
  for(const id of ['heat-scope','heat-category','heat-sort','heat-grouped'])$(id).addEventListener('change',()=>{remember();render()});$('heat-map-options').addEventListener('toggle',()=>{$('heat-controls').classList.toggle('heat-options-open',$('heat-map-options').open)});$('heat-search').addEventListener('input',render);$('heat-period').addEventListener('change',()=>{remember();window.Move44?.clear();read()});document.querySelectorAll('[data-heat-period]').forEach(b=>b.addEventListener('click',()=>{$('heat-period').value=b.dataset.heatPeriod;remember();window.Move44?.clear();read()}));
  $('heat-read').addEventListener('click',read);$('heat-refresh').addEventListener('click',start);$('heat-pause').addEventListener('click',pause);$('heat-export').addEventListener('click',download);$('heat-clear-category')?.addEventListener('click',()=>{clearCategory();});
  $('heat-grid').addEventListener('click',event=>{
   const cluster=event.target.closest('[data-heat-category]');
   if(cluster?.dataset?.heatCategory){
    event.preventDefault();
    const name=cluster.dataset.heatCategory;
    if($('heat-category').value===name)clearCategory();
    else focusCategory(name,{clearSearch:true,grouped:true,scope:$('heat-scope').value});
    const why=$('heat-cluster-why');
    if(why&&!why.hidden&&typeof why.scrollIntoView==='function')why.scrollIntoView({block:'nearest',behavior:document.body?.dataset?.motion==='off'?'auto':'smooth'});
    return;
   }
   const button=event.target.closest('[data-heat-symbol]');
   if(button){
    const row=(packet?.rows||[]).find(item=>item.symbol===button.dataset.heatSymbol);
    E.range='1W';
    openStock(button.dataset.heatSymbol,{start:row?.start||packet.start,end:row?.end||packet.end,period:period(),label:labels[period()]});
    document.querySelectorAll('#overview-ranges button').forEach(b=>b.classList.remove('active'));
    if(row?.start&&row?.end&&window.Move44)Move44.open({symbol:row.symbol,start:row.start,end:row.end});
   }
  });
  $('heat-to-screener').addEventListener('click',()=>changeView('screener'));$('heat-connect').addEventListener('click',()=>changeView('settings'));$('overview-heatmap')?.addEventListener('click',()=>changeView('heatmap'));
  window.addEventListener('marketdesk:edition-change',onEditionChange);
  setInterval(()=>{if(E.view==='heatmap'&&document.visibilityState==='visible'&&!activeStep)read()},20000);
 }
 async function open(){setup();await read();if(E.demoMode)return;if(packet?.configured&&packet.nextDay&&!savedJSON(pausedKey(),false)&&!running)start();}
 document.addEventListener('DOMContentLoaded',setup);
 return {open,liveDepthSymbols,refreshAfterQuotes,focusCategory,clearCategory};
})();
