/* Server-owned alert state. This module never polls a market-data provider. */
const PriceAlerts=(()=>{
'use strict';
let data=null,pending=null,ready=false,editing='',known=null,listKey='',historyKey='',pickerKey='',saving=false,historyPage=0;
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stamp=t=>Number.isFinite(t)?new Date(t).toLocaleString('en-GB',{timeZoneName:'short'}):'Not yet';
const number=v=>Number(v).toLocaleString('en-GB',{maximumSignificantDigits:12});
const label=a=>a.rule_text||a.ruleText||(a.kind==='cross'?`Crosses ${a.direction==='above'?'above':'below'} ${number(a.target)} ${a.unit}`:a.kind==='percent'?`${a.direction==='above'?'Up':'Down'} ${number(a.target)}% from the close on ${a.reference_date||'a saved date'}`:a.kind==='unusual'?`Unusually large session · sample ${a.sample_size||0}`:`${a.direction==='above'?'At or above':'At or below'} ${number(a.target)} ${a.unit}`);
const unit=sym=>typeof DIRECTORY_BY_SYMBOL!=='undefined'&&DIRECTORY_BY_SYMBOL[sym]?.currency==='USD'?'USD':'provider units';
const demoHost=()=>Boolean(data?.demoMode||E.demoMode||(typeof document!=='undefined'&&document.documentElement?.dataset?.demoMode==='true')||(typeof window!=='undefined'&&window.MarketDeskHost?.demoMode));
async function request(body){const options=body?{method:'POST',headers:{'Content-Type':'application/json','X-MD-Request':'1'},body:JSON.stringify(body)}:{};const r=await fetch('/api/alerts',{...options,cache:'no-store'});let d;try{d=await r.json()}catch{throw Error('The local alerts service did not return a valid response.')}if(!r.ok||d.error)throw Error(d.error||'Could not load alerts.');return d;}
function feedback(message){$('alerts-feedback').textContent=message;}
function statusLabel(a){
 if(demoHost()){
  if(a.status==='armed')return 'Armed · not evaluated';
  if(a.status==='paused')return 'Paused';
  return 'Sample · DEMO';
 }
 return a.status==='armed'?'Armed':a.status==='paused'?'Paused':'Triggered';
}
function populate(){
 const key=JSON.stringify([E.watch,editing]);if(key===pickerKey)return;pickerKey=key;
 const box=$('alerts-symbol'),current=box.value,edit=data?.alerts.find(a=>a.id===editing),symbols=[...new Set([...E.watch,...(edit?[edit.symbol]:[])])];
 box.innerHTML=symbols.length?symbols.map(s=>`<option value="${esc(s)}">${esc(s)} · ${esc(safeName(s))}${E.watch.includes(s)?'':' (not watched)'}</option>`).join(''):'<option value="">Add a stock to your watchlist first</option>';
 box.value=symbols.includes(current)?current:edit?.symbol||symbols[0]||'';$('alerts-submit').disabled=!symbols.length;showUnit();
}
function showUnit(){const s=$('alerts-symbol').value;$('alerts-unit').textContent=s?'Target in '+unit(s)+'. Use the same units as the stock’s quoted price. No currency conversion.':'Add a stock in Stock Browser to create an alert.';}
function hostCopy(){
 const demo=demoHost();
 const intro=$('alerts-page-intro');
 if(intro)intro.textContent=demo
  ?'On this public host, armed means the rule is saved for the DEMO — it is not evaluated against live or cached quotes. Evidence cards below are bundled DEMO history from recorded closes, not live triggers. On your Mac with server.py, armed alerts evaluate against recorded quotes.'
  :'Set a level, a crossing, a percent move or an unusual session. The saved evidence card keeps the price and time Market Desk saw.';
 const badge=$('alerts-host-badge');
 if(badge){
  badge.hidden=!demo;
  badge.textContent='DEMO · ARMED STUBS';
  badge.className='source-tag alert-host-badge'+(demo?' is-demo':'');
 }
 const createNote=$('alerts-create-note');
 if(createNote)createNote.textContent=demo
  ?'Public DEMO: saving arms a stub rule in this browser session. Market Desk does not check it against quotes here, and never invents a live trigger. On your Mac, a level alert triggers once on the first new recorded price that meets the target after arming.'
  :'Triggers once on the first new price that meets your target after arming. It does not have to cross the target from the other side. Prices from before arming, over five minutes old, ahead of this Mac’s clock, or earlier than a price already checked are skipped.';
 const historyIntro=$('alerts-history-intro');
 if(historyIntro)historyIntro.textContent=demo
  ?'These cards are bundled DEMO evidence from recorded closes (or Mac evaluations you export). They are not proof that this public host triggered an alert live. Missed periods are not filled in.'
  :'Each record keeps its target, the observed price, provider time and received time. Missed periods are not filled in.';
 const historyTitle=$('alerts-history-title');
 if(historyTitle)historyTitle.textContent=demo?'DEMO evidence cards':'Triggered history';
 const help=$('alerts-help-body');
 if(help){
  help.innerHTML=demo
   ?'<p><strong>Armed vs evaluated.</strong> On this public Vercel host, an armed alert is a saved stub instruction only. Market Desk does not continuously evaluate it against Finnhub or Massive quotes here, and never fakes a live trigger.</p><p><strong>Evidence cards stay honest.</strong> History below is bundled DEMO data from recorded closes (or records you bring from the Mac path). Each card keeps its price, comparison and times — it does not update when later quotes arrive.</p><p><strong>Mac path.</strong> With server.py on your Mac, armed alerts evaluate against recorded quotes while the server runs, even if this tab is closed. A stale or missing price is not evaluated. A condition seen only after a gap is not called a crossing. No push notifications, emails or brokerage orders.</p>'
   :'<p>Keep Market Desk and its browser tab open, with a working data connection. Watchlist quotes rotate in small groups; live trades depend on your feed. Larger watchlists can miss short moves between checks. An armed alert is a saved instruction, not proof that prices are arriving.</p><p>Removing a stock from your watchlist stops its regular checks. A final in-flight price may still arrive and be checked. Old or delayed prices may never be recent enough to trigger an alert on your plan. After sleep or a disconnect, only newly received qualifying prices are checked; the app cannot tell you when a target may have been reached during the gap.</p><p>Alerts are stored in the private price database on this Mac, separately from research JSON backups. Download alert records to keep a readable copy; it is not an automatic restore file. Up to 100 alerts and the latest 2,000 trigger records are kept. Deleting an alert keeps its trigger history. No emails, desktop notifications, real trades or extra paid services are used.</p>';
 }
}
function monitoring(){
 if(!data)return;
 const demo=demoHost();
 const armed=data.alerts.filter(a=>a.status==='armed'),watched=armed.filter(a=>E.watch.includes(a.symbol)),stocks=new Set(watched.map(a=>a.symbol)),recent=new Set(watched.filter(a=>a.last_received&&Date.now()-a.last_received<300000).map(a=>a.symbol));
 let title;
 const monitor=$('alerts-monitor');
 if(monitor)monitor.classList.toggle('is-demo',demo);
 if(demo){
  title=armed.length
   ?('Public DEMO · '+armed.length+' alert'+(armed.length===1?'':'s')+' armed · not evaluated live')
   :'Public DEMO · no armed alerts · rules stay stubs until you arm one';
  $('alerts-monitor-title').textContent=title;
  $('alerts-monitor-detail').textContent='Armed means the rule is saved for admissions DEMO — this host does not evaluate it against live or cached quotes. Evidence cards are bundled DEMO history from recorded closes, not “triggered live”. On your Mac with server.py, armed alerts evaluate against recorded quotes while the server runs.';
  document.querySelectorAll('[data-alert-monitor]').forEach(node=>{
   const a=data.alerts.find(x=>x.id===node.dataset.alertMonitor);if(!a)return;
   const note=(a.evaluation_note||'').trim();
   if(a.status==='paused'){
    node.textContent=note||'Paused on the public DEMO · resume keeps it a saved stub, still not evaluated here.';
   }else if(a.status==='triggered'){
    node.textContent=(note?note+' ':'')+'Sample DEMO state only · not a live push from this host.';
   }else{
    // Prefer the API/snapshot evaluation_note; avoid repeating “Armed stub” twice.
    node.textContent=note||'Armed stub · Market Desk is not checking this rule against quotes on the public host.';
   }
  });
  return;
 }
 if(!armed.length)title='No armed alerts · add or re-arm a target to begin';
 else if(!stocks.size)title='Regular checks are off · your armed stocks are not on the watchlist';
 else if(!E.configured&&!E.wsOpen)title='Waiting for a data connection · no new prices are being checked here';
 else if(typeof navigator!=='undefined'&&navigator.onLine===false)title='Browser offline · monitoring is waiting for new data';
 else if(E.lastQuoteError&&!E.wsOpen&&!recent.size)title='Price checks are failing · waiting for a working connection';
 else title=recent.size?'Recent prices received for '+recent.size+' of '+stocks.size+' watched alert stocks':'Waiting for a new, recent price after arming';
 $('alerts-monitor-title').textContent=title;
 $('alerts-monitor-detail').textContent='The local server checks alerts while it is running, even if this tab is closed. A stale or missing price is not evaluated. A condition seen only after a gap is not called a crossing.';
 document.querySelectorAll('[data-alert-monitor]').forEach(node=>{const a=data.alerts.find(x=>x.id===node.dataset.alertMonitor);if(!a)return;node.textContent=(a.evaluation_note?a.evaluation_note+' ':'')+(a.status==='paused'?'Paused by you. Resume to start a new check.':a.status==='triggered'?'Triggered once. Re-arm when you want to monitor this target again.':!E.watch.includes(a.symbol)?'Not on your watchlist · regular price checks are off.':a.last_received?'Last qualifying price: '+number(a.last_price)+' '+a.unit+' · recorded '+stamp(a.last_ts)+' · received '+stamp(a.last_received):'Waiting for a new price dated after '+stamp(a.armed_at)+'.');});
}
function render(){
 if(!data)return;populate();hostCopy();
 const demo=demoHost();
 const counts={armed:0,paused:0,triggered:0};data.alerts.forEach(a=>counts[a.status]++);
 const summaryLabels=demo
  ?[['Armed · saved stubs',counts.armed],['Paused stubs',counts.paused],['Sample triggers',counts.triggered],['DEMO evidence cards',data.events.length]]
  :[['Armed targets',counts.armed],['Paused targets',counts.paused],['Triggered targets',counts.triggered],['Saved history records',data.events.length]];
 $('alerts-summary').innerHTML=summaryLabels.map(([name,count])=>`<article><span>${esc(name)}</span><strong>${count}</strong></article>`).join('');
 const badge=$('alerts-nav-count');badge.textContent=String(counts.triggered);badge.hidden=counts.triggered===0;badge.setAttribute('aria-label',counts.triggered+' triggered alerts');
 const filter=$('alerts-filter').value||'all',key=JSON.stringify([data.alerts.map(a=>[a.id,a.symbol,a.direction,a.target,a.unit,a.status,a.arm,a.kind,a.frequency,a.sample_size,a.evaluation_note]),filter,E.watch,demo]);
 if(key!==listKey){listKey=key;const rows=data.alerts.filter(a=>filter==='all'||a.status===filter);$('alerts-list').innerHTML=rows.length?rows.map(a=>`<article class="alert-card${demo?' alert-card-demo':''}"><div class="alert-card-head"><div><strong>${esc(a.symbol)} · ${esc(safeName(a.symbol))}</strong><h3>${esc(label(a))}</h3></div><span class="alert-state alert-state-${esc(a.status)}${demo&&a.status==='armed'?' alert-state-stub':''}">${esc(statusLabel(a))}</span></div><p data-alert-monitor="${esc(a.id)}"></p><div class="alert-card-actions">${a.status==='armed'?`<button class="ghost-btn" type="button" data-alert-action="pause" data-alert-id="${esc(a.id)}">Pause</button>`:`<button class="ghost-btn" type="button" data-alert-action="rearm" data-alert-id="${esc(a.id)}">Resume</button>`}<label class="alerts-small">Frequency <select data-alert-frequency="${esc(a.id)}" ${a.kind==='level'||!a.kind?'disabled':''}><option value="once" ${a.frequency!=='repeat'?'selected':''}>Once</option><option value="repeat" ${a.frequency==='repeat'?'selected':''}>Repeat after it resets</option></select></label><button class="ghost-btn" type="button" data-alert-action="edit" data-alert-id="${esc(a.id)}">Edit target</button><button class="ghost-btn" type="button" data-alert-action="delete" data-alert-id="${esc(a.id)}">Delete alert</button>${!E.watch.includes(a.symbol)?`<button class="ghost-btn" type="button" data-add="${esc(a.symbol)}" data-name="${esc(safeName(a.symbol))}">Add to watchlist</button>`:''}</div></article>`).join(''):'<div class="alerts-empty"><h3>No '+(filter==='all'?'saved':esc(filter))+' alerts yet</h3><p>'+(demo?'Choose a watched stock and a rule to arm a DEMO stub. It will not be evaluated against quotes on this public host.':'Choose a watched stock and a rule. Level alerts trigger once. Crossing alerts wait until the price moves from outside the rule to inside it.')+'</p><button type="button" class="ghost-btn" data-market-tab-link="explore">Explore stocks ↗</button></div>';}
 const pages=Math.max(1,Math.ceil(data.events.length/25));historyPage=Math.max(0,Math.min(historyPage,pages-1));$('alerts-history-page').textContent='Page '+(historyPage+1)+' of '+pages+' · '+data.events.length+(demo?' DEMO evidence cards':' saved records');$('alerts-history-prev').disabled=historyPage===0;$('alerts-history-next').disabled=historyPage+1>=pages;
 const hkey=JSON.stringify([historyPage,data.events,demo]);if(hkey!==historyKey){historyKey=hkey;$('alerts-history').innerHTML=data.events.length?data.events.slice(historyPage*25,(historyPage+1)*25).map(e=>`<article class="alert-event${demo?' alert-event-demo':''}" data-alert-symbol="${esc(e.symbol)}" data-alert-range="${esc(e.chart_range||'1M')}" data-alert-start="${esc(e.start_date||'')}" data-alert-end="${esc(e.end_date||'')}" data-alert-price="${esc(e.price)}" data-alert-compare="${e.comparison_price==null?'':esc(e.comparison_price)}" data-alert-source="${esc(e.source||'')}" data-alert-when="${esc(e.price_ts||'')}" data-alert-rule="${esc(e.rule_text||label(e))}"><div><strong>${esc(e.symbol)} · ${esc(e.rule_text||label(e))}</strong><h3>Observed ${esc(number(e.price))} ${esc(e.unit==='percent'?'':e.unit)}</h3><span>${esc(e.match_type==='crossing'?'Recorded crossing':e.match_type==='after_gap'?'Already met after a gap. This was not a watched crossing.':'Observed match')}</span>${demo?'<span class="alert-evidence-badge">DEMO EVIDENCE</span>':''}</div><div><p>Comparison: ${e.comparison_price==null?'Not saved':esc(number(e.comparison_price))}</p><p>Source time: ${esc(stamp(e.price_ts))}</p><p>${demo?'Bundled / recorded detection':'Detected by Market Desk'}: ${esc(stamp(e.received_at))}</p><p>Source: ${esc(e.source||'recorded')}</p><button class="ghost-btn" type="button" data-alert-open="1">Open chart</button><button class="ghost-btn" type="button" data-alert-ask="1">Ask about this</button><button class="ghost-btn" type="button" data-journal="alert">Save to research</button><small>Record #${e.id}. ${demo?'Bundled DEMO evidence card · not a live push from this host. ':'Price recorded · detection time is when Market Desk saw it, not the exact time of a trade print. This saved card does not change when later prices arrive.'}</small></div></article>`).join(''):'<div class="alerts-empty">'+(demo?'No DEMO evidence cards in this bundle yet. When the Mac path records a match against a recorded quote, that evidence can appear here — this public host never invents a live trigger.':'No alerts have triggered. When one does, its price, comparison and times stay here.')+'</div>';}
 monitoring();
}
function apply(d){
 if(!d||!Number.isInteger(d.revision)||!Array.isArray(d.alerts)||!Array.isArray(d.events))throw Error('The local alerts response is incomplete.');
 if(data&&d.revision<data.revision)return;
 if(known===null)known=new Set(d.events.map(e=>e.id));else{const fresh=d.events.filter(e=>!known.has(e.id));if(fresh.length){const latest=fresh[0];const demo=Boolean(d.demoMode||demoHost());toast(fresh.length===1?(demo?'DEMO evidence updated: '+latest.symbol+' · '+(latest.rule_text||label(latest)):(latest.match_type==='after_gap'?latest.symbol+' is already past an alert. Market Desk did not record the crossing.':'Price alert: '+latest.symbol+' · '+ (latest.rule_text||label(latest)))):(demo?fresh.length+' DEMO evidence cards changed. Open Price Alerts to review.':fresh.length+' price alerts changed. Open Price Alerts to see the records.'));}known=new Set(d.events.map(e=>e.id));}
 data=d;render();
}
async function refresh(){if(pending)return pending;pending=(async()=>{try{apply(await request());}catch(e){$('alerts-monitor-title').textContent='Alerts service unavailable · status cannot be confirmed';$('alerts-monitor-detail').textContent=e.message+' Showing the last saved results, if any.';}finally{pending=null;}})();return pending;}
function ensureExtra(){if($('alerts-kind'))return;const host=document.createElement('div');host.innerHTML='<label for="alerts-kind">Rule<select id="alerts-kind"><option value="level">Price at or above / below a level</option><option value="cross">Price crosses a level</option><option value="percent">Percent move from a saved close</option><option value="unusual">Unusually large completed session</option></select></label><label for="alerts-frequency">How often<select id="alerts-frequency"><option value="once">Once, then stop</option><option value="repeat">Again after the condition clears</option></select></label><label for="alerts-reference">Saved close date<input id="alerts-reference" type="date"></label><p id="alerts-rule-note" class="alerts-small"></p>';$('alerts-form').insertBefore(host,$('alerts-form').firstChild);$('alerts-kind').addEventListener('change',showRule);}
function showRule(){
 const kind=$('alerts-kind')?.value||'level';
 const setHidden=(id,hidden)=>{const n=$(id);if(n&&n.parentElement)n.parentElement.hidden=hidden;};
 setHidden('alerts-reference',kind!=='percent');
 setHidden('alerts-target',kind==='unusual');
 setHidden('alerts-frequency',kind==='level');
 setHidden('alerts-direction',kind==='unusual');
 const note=$('alerts-rule-note');
 if(note)note.textContent=kind==='unusual'?'A completed session counts when its absolute move is above the 90th percentile of earlier valid moves. At least 20 earlier moves are required. The sample size is shown on the alert. A split-sized jump is skipped and saved prices are not changed.':kind==='cross'?'This records a crossing only after a price was outside the level and a later price reaches it. The first price, or a price after a gap, is labelled separately.':kind==='percent'?'The percentage uses one saved close on the date you choose. If that close is missing, the alert is not armed.':'A level alert triggers once when a fresh quote is already at the target.';
}
function cancel(){editing='';pickerKey='';$('alerts-form-title').textContent='Create an alert';$('alerts-submit').textContent='Save and arm alert';$('alerts-cancel').hidden=true;$('alerts-target').value='';$('alerts-direction').value='above';if($('alerts-kind')){$('alerts-kind').value='level';$('alerts-frequency').value='once';$('alerts-reference').value='';showRule();}populate();}
async function submit(e){
 e.preventDefault();if(saving)return;const symbol=$('alerts-symbol').value,kind=$('alerts-kind')?.value||'level',target=Number($('alerts-target').value),direction=$('alerts-direction').value,frequency=$('alerts-frequency')?.value||'once',referenceDate=$('alerts-reference')?.value||'';
 if(!symbol||(!editing&&!E.watch.includes(symbol))){feedback('Add this stock to your watchlist first.');return;}
 if(kind!=='unusual'&&(!Number.isFinite(target)||target<=0||target>1e9)){feedback('Enter a target above zero and no more than 1 billion.');return;}
 if(kind==='percent'&&!referenceDate){feedback('Choose the date of the saved close.');return;}
 const button=$('alerts-submit');saving=true;button.disabled=true;
 try{const result=await request({action:editing?'update':'create',...(editing?{id:editing}:{}),symbol,target:kind==='unusual'?90:target,direction,kind,frequency,referenceDate,unit:kind==='percent'||kind==='unusual'?'percent':unit(symbol)});apply(result);cancel();feedback(demoHost()?'Alert armed as a DEMO stub. This public host will not evaluate it against quotes or invent a live trigger.':'Alert saved. The local server can check it while this tab is closed.');}
 catch(error){feedback(error.message);}finally{saving=false;button.disabled=!$('alerts-symbol').value;}
}
async function action(e){const button=e.target.closest('[data-alert-action]');if(!button)return;const id=button.dataset.alertId,a=data?.alerts.find(x=>x.id===id);if(!a)return;const name=button.dataset.alertAction;
 if(name==='edit'){editing=id;pickerKey='';populate();$('alerts-symbol').value=a.symbol;$('alerts-direction').value=a.direction;$('alerts-target').value=String(a.target);if($('alerts-kind')){$('alerts-kind').value=a.kind||'level';$('alerts-frequency').value=a.frequency||'once';$('alerts-reference').value=a.reference_date||'';showRule();}showUnit();$('alerts-form-title').textContent='Edit and re-arm target';$('alerts-submit').textContent='Save changes and re-arm';$('alerts-cancel').hidden=false;$('alerts-target').focus();feedback(demoHost()?'Saving keeps this a DEMO stub · still not evaluated on the public host.':'Saving changes starts a new arming. Existing trigger history is kept.');return;}
 if(name==='delete'&&!window.confirm('Delete this alert? Its trigger history will stay saved.'))return;
 button.disabled=true;try{apply(await request({action:name,id}));if(editing===id)cancel();feedback(name==='delete'?'Alert deleted. Its trigger history is kept.':name==='pause'?(data.alerts.find(x=>x.id===id)?.status==='paused'?(demoHost()?'Alert paused · still a stub on the public DEMO.':'Alert paused.'):'This alert has already triggered. Re-arm it to start again.'):(demoHost()?'Alert re-armed as a stub · not evaluated live on this host.':'Alert re-armed. Check its current status below.'));}catch(error){feedback(error.message);button.disabled=false;}
}
function download(){if(!data){feedback('Load your alerts first.');return;}const b=new Blob([JSON.stringify({format:'MarketDesk-Alert-Records',version:1,exportedAt:new Date().toISOString(),host:demoHost()?'public-demo':'mac',...data},null,2)],{type:'application/json'}),url=URL.createObjectURL(b),a=document.createElement('a');a.href=url;a.download='MarketDesk-Alert-Records-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
let openSeq=0;
function setup(){if(ready)return;ready=true;ensureExtra();showRule();hostCopy();$('alerts-form').addEventListener('submit',submit);$('alerts-symbol').addEventListener('change',showUnit);$('alerts-filter').addEventListener('change',render);$('alerts-list').addEventListener('click',action);$('alerts-list').addEventListener('change',async e=>{const box=e.target.closest('[data-alert-frequency]');if(!box)return;try{apply(await request({action:'frequency',id:box.dataset.alertFrequency,frequency:box.value}));feedback(demoHost()?'Frequency saved on this DEMO stub.':'Frequency saved for this alert.');}catch(error){feedback(error.message);}});$('alerts-history').addEventListener('click',e=>{const card=e.target.closest('[data-alert-symbol]');if(!card||(!e.target.closest('[data-alert-open]')&&!e.target.closest('[data-alert-ask]')))return;if(e.target.closest('[data-alert-ask]')&&window.Ask48){Ask48.openFrom({symbol:card.dataset.alertSymbol,range:card.dataset.alertRange||'1M',start:card.dataset.alertStart||'',end:card.dataset.alertEnd||''});return;}const seq=++openSeq,symbol=card.dataset.alertSymbol;setSelected(symbol);if(seq!==openSeq)return;if(typeof setChartRange==='function')setChartRange(card.dataset.alertRange||'1M');if(seq!==openSeq)return;if(card.dataset.alertStart&&card.dataset.alertEnd&&window.Move44)Move44.open({symbol,start:card.dataset.alertStart,end:card.dataset.alertEnd});});$('alerts-refresh').addEventListener('click',refresh);$('alerts-cancel').addEventListener('click',()=>{cancel();feedback('Edit cancelled.');});$('alerts-export').addEventListener('click',download);$('alerts-history-prev').addEventListener('click',()=>{historyPage--;render();});$('alerts-history-next').addEventListener('click',()=>{historyPage++;render();});populate();refresh();setInterval(()=>{if(!editing)populate();refresh();},5000);}
function open(){setup();populate();render();return refresh();}
return {setup,open,refresh};
})();
