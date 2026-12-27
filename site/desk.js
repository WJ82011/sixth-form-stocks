/* Market Desk v2.7. Original overview: saved evidence, simple wording and visible limits. */
const DeskMath=(()=>{
 'use strict';const DAY=86400000,finite=x=>typeof x==='number'&&Number.isFinite(x),positive=x=>finite(x)&&x>0&&x<=1e9;
 function quote(row,now=Date.now()){
  const t=row?.quoteTime;
  if(!positive(row?.price)||!positive(row?.previousClose)||!finite(t)||t<946684800000||t>now)return {usable:false,reason:'Needs a valid price, previous close and source date'};
  if(now-t>3*DAY)return {usable:false,reason:'Quote is more than 3 days old'};
  return {usable:true,t,price:row.price,change:(row.price/row.previousClose-1)*100,old:now-t>15*60000};
 }
 function briefing(rows,now=Date.now()){
  const available=rows.map(row=>({row,...quote(row,now)})).filter(x=>x.usable),up=available.filter(x=>x.change>0),down=available.filter(x=>x.change<0);
  return {total:rows.length,available:available.length,up:up.length,down:down.length,flat:available.length-up.length-down.length,missing:rows.length-available.length,
   older:available.filter(x=>x.old).length,rise:up.sort((a,b)=>b.change-a.change)[0]||null,fall:down.sort((a,b)=>a.change-b.change)[0]||null};
 }
 function rangeState(range,info={},massive=false,finnhub=false,now=Date.now()){
  const days=range==='YTD'
    ?Math.max(1,Math.ceil((now-Date.UTC(new Date(now).getUTCFullYear(),0,1))/DAY))
    :({'5D':7,'1W':7,'1M':30,'3M':90,'6M':183,'1Y':365,'2Y':730,'5Y':1826,'10Y':3653}[range]);
  if(range==='1H'||range==='1D')return {label:info.intraday?.count>1?'Local records':'Recordings needed',detail:'Only timestamped observations recorded while this Mac was running. Gaps stay visible.'};
  const source=info.imported||info.daily,imported=Boolean(info.imported);
  // Match Overview dailyChartWindow: hang the calendar length off the last close so
  // a weekend / EOD-cache lag does not claim 1W has no intersecting saved sessions.
  const asOf=finite(source?.last)&&source.last<=now?source.last:now;
  const start=asOf-days*DAY;
  const intersects=source?.count>1&&finite(source.first)&&finite(source.last)&&source.first<=asOf&&source.last>=start;
  if(intersects){
   if(source.last<now-10*DAY)return {label:imported?'Old file':'Old saved data',detail:'The last saved daily price is more than 10 days old. Check the actual dates before comparing.'};
   if(source.first>start+14*DAY)return {label:imported?'Partial file':'Partial saved data',detail:'The saved series starts after this range begins. Earlier prices are missing; source-date coverage does not guarantee every trading day.'+(!imported&&days>730?' Import a longer daily-price file for a full '+range+' series.':'')};
   return {label:imported?'Saved file':'Saved daily data',detail:'Saved prices reach this range’s start and recent end. Internal gaps may remain; check the plotted dates.'};
  }
  if(imported)return {label:'File outside range',detail:'The imported file has no usable pair of dates in this period. Replace it or choose another range.'};
  if(days>730)return {label:massive||!finnhub?'Import needed':'Check access / import',detail:'Free Massive history reaches about 2 years. A full '+range+' series needs a longer imported file or historical access on your Finnhub plan.'};
  return {label:massive?'Can load daily data':finnhub?'Check plan access':'Connect or import',detail:massive?'Request daily history within the existing free-plan window. Opening a chart or selecting a period may request daily history through the provider cache.':finnhub?'Daily history depends on your Finnhub plan. If access is unavailable, import a suitable daily-price file.':'Add a historical data connection in Settings, or import a suitable daily-price file.'};
 }
 function headlines(items,now=Date.now(),limit=6){
  const seen=new Set();return (Array.isArray(items)?items:[]).filter(x=>{
   const ts=x?.datetime*1000;let u;try{u=new URL(x?.url)}catch{return false}
   if(!['http:','https:'].includes(u.protocol)||u.username||u.password||!x.headline||!x.source||!finite(ts)||ts>now||ts<now-7*DAY||seen.has(u.href))return false;
   seen.add(u.href);return true;
  }).sort((a,b)=>b.datetime-a.datetime).slice(0,limit);
 }
 function companyHeadlines(items,symbol,name,now=Date.now()){
  const terms=[name,...(symbol==='TTWO'?['Take-Two','Take Two','Rockstar','GTA VI','GTA 6']:[])].filter(x=>typeof x==='string'&&x.length>=3).map(x=>x.toLowerCase());
  return headlines(items,now,36).filter(x=>{const title=x.headline.toLowerCase();const token=String(symbol).toUpperCase();const ticker=x.headline.split(/[^A-Za-z0-9.:-]+/).includes(token);return ticker||terms.some(term=>title.includes(term));}).slice(0,6);
 }
 return {quote,briefing,rangeState,headlines,companyHeadlines};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=DeskMath;
/* Assign to window.Desk (not a bare const) so terminal/app can resolve during boot
   without hitting a temporal-dead-zone ReferenceError while setup() runs. */
if(typeof window!=='undefined')window.Desk=(()=>{
 'use strict';if(typeof document==='undefined')return {};
 const $=id=>document.getElementById(id),esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),DAY=86400000;
 const NOTES={
  AAPL:'Apple makes devices such as iPhone and Mac, develops their software and sells digital services.',
  NVDA:'NVIDIA designs graphics processors and computing platforms used in gaming, data centres and artificial intelligence.',
  MSFT:'Microsoft develops software and provides cloud computing, business tools and gaming products.',
  GOOGL:'Alphabet is the parent company of Google, whose businesses include search, advertising, YouTube and cloud services.',
  AMZN:'Amazon operates online retail and marketplace services, alongside cloud computing through Amazon Web Services.',
  META:'Meta operates social and messaging services including Facebook, Instagram and WhatsApp.',
  TSLA:'Tesla makes electric vehicles and develops energy storage and related products.',
  AMD:'AMD designs processors and graphics chips used in computers, gaming systems and data centres.',
  PLTR:'Palantir develops software that helps organisations work with and analyse data.',
  JPM:'JPMorgan Chase provides banking, investment and other financial services.',
  KO:'The Coca-Cola Company owns and markets beverage brands, with products distributed through its bottling system.',
  DIS:'Disney operates entertainment businesses including films, television, streaming services and theme parks.',
  NFLX:'Netflix provides a streaming service and produces and licenses entertainment.',
  BA:'Boeing designs and makes commercial aircraft, defence products and space systems.',
  TSM:'Taiwan Semiconductor Manufacturing Company makes semiconductor chips for other companies.',
  TTWO:'Take-Two Interactive publishes video games through businesses including Rockstar Games and 2K. Rockstar is part of Take-Two; it does not have its own separately listed stock.'
 };
 let mode='briefing',data=null,ready=false,sequence=0,busy=false,lastLoad=0,request=null,pickerKey='',pickerFilter='',pickerActive=-1,pickerOpen=false,typeaheadBuf='',typeaheadTimer=0,watchKey='',watchLoadedKey='',lastRenderKey='',refreshAttempts=new Map();
 const date=t=>typeof t==='number'&&Number.isFinite(t)&&t>0?new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'Not available';
 const time=t=>typeof t==='number'&&Number.isFinite(t)&&t>0?new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZoneName:'short'}):'Not available';
 const signed=n=>(n>0?'+':'')+n.toFixed(2)+'%',tone=n=>n>0?'desk-up':n<0?'desk-down':'desk-flat';
 const currency=r=>r.listingCurrency||'',money=(r,n)=>Number.isFinite(n)?n.toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})+(currency(r)?' '+currency(r):' · currency unreported'):'Not available';
 function safeScroll(node){if(!node)return;const reduced=document.body.dataset.motion==='off'||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;node.scrollIntoView({block:'start',behavior:reduced?'instant':'smooth'});}
 function rows(){
  const saved=new Map((data?.rows||[]).map(r=>[r.symbol,r]));
  return (E.watch||[]).map(sym=>{
   let row={symbol:sym,name:typeof safeName==='function'?safeName(sym):sym,listingCurrency:typeof DIRECTORY_BY_SYMBOL!=='undefined'?DIRECTORY_BY_SYMBOL[sym]?.currency:'',...saved.get(sym)};
   const q=E.quotes.get(sym)?.quote;
   if(q&&q.t*1000>=(row.quoteTime||0))row={...row,price:q.c,previousClose:q.pc,quoteTime:q.t*1000};
   return row;
  });
 }
 function imported(sym){return data?.imports?.items?.find(x=>x.symbol===sym)||null;}
 function historyInfo(sym){
  const result={...(data?.history?.[sym]||{}),imported:imported(sym)};if(result.daily)result.daily={...result.daily,provider:'massive'};
  const hist=E.candles.get(sym),pts=hist?.points;
  if(hist?.status==='ok'&&pts?.length>1){const ext={first:pts[0].t,last:pts.at(-1).t,count:pts.length};if(hist.provider==='imported')result.imported={...hist,...result.imported,...ext,splitAdjusted:hist.split_adjusted,importedAt:hist.imported_at};else if(hist.provider==='massive'&&result.daily?.count)result.daily={first:Math.min(result.daily.first,ext.first),last:Math.max(result.daily.last,ext.last),count:Math.max(result.daily.count,ext.count),provider:'massive'};else result.daily={...ext,provider:hist.provider};}
  return result;
 }
 function renderRanges(){
  if(!ready)return;const info=historyInfo(E.selected),now=Date.now();
  document.querySelectorAll('#overview-ranges button[data-range]').forEach(button=>{
   let caption=button.querySelector('.desk-range-caption');if(!caption){caption=document.createElement('span');caption.className='desk-range-caption';button.appendChild(caption)}
   const state=DeskMath.rangeState(button.dataset.range,info,E.massiveConfigured,E.configured,now);
   // Let the button text supply its name. The availability caption can be
   // hidden visually in Overview but remains part of the description.
   caption.textContent=state.label;
   caption.id='desk-range-status-'+button.dataset.range;
   caption.setAttribute('aria-hidden','true');
   button.title=state.detail;
   button.setAttribute('aria-describedby',caption.id+' desk-range-hint');
  });
  const current=DeskMath.rangeState(E.range,info,E.massiveConfigured,E.configured,now);
  $('desk-range-hint').textContent=E.savedSession?E.range+' · Last saved session ending '+time(E.chartDomain.to)+'. Older recorded prices, not the current hour or day.':E.range+' · '+current.label+'. '+current.detail;
  if(E.heatmapWindow)$('desk-range-hint').textContent='Heatmap · '+E.heatmapWindow.label+' · '+E.heatmapWindow.start+' → '+E.heatmapWindow.end+'. Completed-session closing prices. Choose a chart range above to leave this comparison.';
  if(E.sessionReplay)$('desk-range-hint').textContent='Massive minute history · '+E.sessionReplay.day+' New York date. Choose a range to return to the recorded chart.';
  const quote=typeof quoteFor==='function'?quoteFor(E.selected):null;
  $('desk-quote-date').textContent=quote?'Latest recorded '+(quote.type==='live'?'stream trade':'quote')+' · '+time(quote.t)+'. This quote is separate from the past-price line.':'A valid quote is needed before a latest-price line can be shown. Historical prices, when available, remain separate below.';
  $('desk-import-target').textContent='Importing for '+(E.selected||'no selected stock')+' · '+(typeof safeName==='function'?safeName(E.selected):'')+'. This replaces only this stock’s imported file.';
 }
 function pickerLabel(sym){
  const name=typeof safeName==='function'?safeName(sym):'';
  return name&&name!==sym?sym+' · '+name:sym||'';
 }
 function pickerChoices(){
  const all=typeof companyChoices==='function'?companyChoices():(E.watch||[]);
  const watch=new Set(E.watch||[]);
  return [...all].sort((a,b)=>{
   const aw=watch.has(a)?0:1,bw=watch.has(b)?0:1;
   if(aw!==bw)return aw-bw;
   return a.localeCompare(b);
  });
 }
 function pickerFiltered(){
  const q=pickerFilter.trim().toUpperCase();
  const all=pickerChoices();
  if(!q)return all;
  return all.filter(sym=>{
   const name=String(typeof safeName==='function'?safeName(sym):sym).toUpperCase();
   return sym.includes(q)||name.includes(q);
  });
 }
 function pickerOptionId(index){return 'desk-stock-option-'+index;}
 function syncPickerActive(options){
  const list=$('desk-stock-list'),trigger=$('desk-stock-trigger'),filter=$('desk-stock-filter');
  if(!list||!trigger)return;
  const rows=[...list.querySelectorAll('[role="option"]')];
  if(!rows.length){
   pickerActive=-1;
   trigger.removeAttribute('aria-activedescendant');
   filter?.removeAttribute('aria-activedescendant');
   return;
  }
  if(pickerActive<0||pickerActive>=rows.length)pickerActive=Math.max(0,options.findIndex(sym=>sym===E.selected));
  if(pickerActive<0)pickerActive=0;
  rows.forEach((row,index)=>{
   const on=index===pickerActive;
   row.setAttribute('aria-selected',String(on));
   row.classList.toggle('is-active',on);
   if(on){
    trigger.setAttribute('aria-activedescendant',row.id);
    filter?.setAttribute('aria-activedescendant',row.id);
    row.scrollIntoView({block:'nearest'});
   }
  });
 }
 function paintPickerList(force=false){
  const list=$('desk-stock-list'),empty=$('desk-stock-empty'),trigger=$('desk-stock-trigger'),value=$('desk-stock-value');
  if(!list||!trigger||!value)return;
  const choices=pickerChoices(),options=pickerFiltered();
  const key=JSON.stringify([choices.map(s=>[s,safeName(s)]),pickerFilter]);
  if(force||key!==pickerKey){
   pickerKey=key;
   list.replaceChildren();
   options.forEach((sym,index)=>{
    const li=document.createElement('li');
    li.id=pickerOptionId(index);
    li.setAttribute('role','option');
    li.dataset.symbol=sym;
    li.setAttribute('aria-selected','false');
    const mark=document.createElement('strong');mark.textContent=sym;
    const name=document.createElement('span');name.textContent=typeof safeName==='function'?safeName(sym):sym;
    const badge=document.createElement('em');
    if((E.watch||[]).includes(sym)){badge.textContent='Watch';badge.className='desk-stock-watch-mark';}
    else{badge.textContent='Directory';badge.className='desk-stock-dir-mark';}
    li.append(mark,name,badge);
    list.appendChild(li);
   });
  }
  if(empty)empty.hidden=options.length>0;
  list.hidden=options.length===0;
  const selected=choices.includes(E.selected)?E.selected:(choices[0]||'');
  value.textContent=selected?pickerLabel(selected):(choices.length?'Choose a company':'No companies yet');
  trigger.disabled=!choices.length;
  if(pickerOpen){
   if(pickerActive<0||pickerActive>=options.length)pickerActive=Math.max(0,options.findIndex(sym=>sym===selected));
   syncPickerActive(options);
  }else trigger.removeAttribute('aria-activedescendant');
 }
 function closeStockPicker(restoreFocus=false){
  const panel=$('desk-stock-panel'),trigger=$('desk-stock-trigger'),filter=$('desk-stock-filter');
  if(!panel||panel.hidden)return;
  panel.hidden=true;pickerOpen=false;pickerActive=-1;pickerFilter='';
  if(filter){filter.value='';filter.removeAttribute('aria-activedescendant');filter.setAttribute('aria-expanded','false');}
  if(trigger){trigger.setAttribute('aria-expanded','false');trigger.removeAttribute('aria-activedescendant');}
  paintPickerList(true);
  if(restoreFocus&&trigger&&!trigger.disabled)trigger.focus({preventScroll:true});
 }
 function openStockPicker(){
  const panel=$('desk-stock-panel'),trigger=$('desk-stock-trigger'),filter=$('desk-stock-filter');
  if(!panel||!trigger||trigger.disabled)return;
  panel.hidden=false;pickerOpen=true;trigger.setAttribute('aria-expanded','true');
  if(filter)filter.setAttribute('aria-expanded','true');
  const options=pickerFiltered();
  pickerActive=Math.max(0,options.findIndex(sym=>sym===E.selected));
  paintPickerList(true);
  requestAnimationFrame(()=>{filter?.focus({preventScroll:true});filter?.select?.();});
 }
 function toggleStockPicker(){if(pickerOpen)closeStockPicker();else openStockPicker();}
 function commitStockPicker(sym){
  if(!sym||typeof safeSymbol==='function'&&!safeSymbol(sym))return;
  closeStockPicker(true);
  // Stay on Overview Company & chart: setSelected loads quotes/chart without bouncing to Home.
  if(typeof setSelected==='function')setSelected(sym);
  else if(typeof openStock==='function')openStock(sym);
 }
 function moveStockPicker(delta){
  const options=pickerFiltered();if(!options.length)return;
  if(!pickerOpen){openStockPicker();return;}
  pickerActive=(pickerActive+delta+options.length)%options.length;
  syncPickerActive(options);
 }
 function typeaheadStockPicker(char){
  const options=pickerChoices();if(!options.length)return;
  clearTimeout(typeaheadTimer);
  typeaheadBuf=(typeaheadBuf+char).toUpperCase();
  typeaheadTimer=setTimeout(()=>{typeaheadBuf='';},700);
  const match=options.find(sym=>sym.startsWith(typeaheadBuf)||String(typeof safeName==='function'?safeName(sym):'').toUpperCase().startsWith(typeaheadBuf));
  if(!match)return;
  if(pickerOpen){
   const filtered=pickerFiltered();
   const index=filtered.indexOf(match);
   if(index>=0){pickerActive=index;syncPickerActive(filtered);}
  }else commitStockPicker(match);
 }
 function renderPicker(){paintPickerList(false);}
 function renderBrief(all,now){
  const b=DeskMath.briefing(all,now);
  const demo=Boolean(E.demoMode||window.MarketDeskHost?.demoMode);
  const overview=window.HomeMarketOverview?.buildMarketOverview
   ?window.HomeMarketOverview.buildMarketOverview(all,now,{demoMode:demo,quoteSource:window.MarketDeskHost?.quoteSource,snapshot:demo})
   :null;
  const honesty=overview?.honesty||(window.MarketDeskHost?.quoteSource==='live'?'LIVE·CACHED':demo?'DEMO':'SNAPSHOT');
  const depth=overview?.paragraph?.text||'';
  const asOf=overview?.latestQuoteTime?time(overview.latestQuoteTime):'No quote time yet';
  $('desk-brief-title').textContent=b.available?`${b.up} rising. ${b.down} falling. ${b.flat} unchanged.`:b.total?'Your briefing is waiting for prices.':'Your next idea starts with a company.';
  $('desk-brief-sub').textContent=b.total?`${b.available} of ${b.total} watched stocks have a usable comparison. ${b.missing} ${b.missing===1?'needs':'need'} newer or more complete data. ${b.older} usable quotes are over 15 minutes old.`:'Add companies in Stock Browser to create your own briefing.';
  $('desk-brief-story').innerHTML=`<div><span class="desk-eyebrow">YOUR WATCHLIST / ${(overview?.window?.label||'AVAILABLE QUOTES').toUpperCase()}</span><strong>${b.available}<small> / ${b.total}</small></strong><p>Prices with a valid previous close and quote date · ${esc(honesty)}.</p>${depth?`<p class="desk-brief-depth">${esc(depth)}</p>`:''}<p class="desk-brief-asof">As of ${esc(asOf)} · Source ${esc(honesty)}. Window labelled <span class="desk-brief-window">${esc(overview?.window?.label||'Awaiting usable watchlist quotes')}</span> — never implied live tape.</p></div><div class="desk-story-note"><span class="desk-mini-dot" aria-hidden="true"></span><p>${b.older?'Some quotes are older. Read the time on each card before comparing.':'Each card shows its provider quote time.'} Counts describe this watchlist only.</p></div>`;
  if(window.MoversBoard){window.MoversBoard.bind();(window.MoversBoard.refreshWithLiveHistory||window.MoversBoard.refresh)();}
  else $('desk-movers').innerHTML=[['Largest available rise',b.rise,'↑'],['Largest available fall',b.fall,'↓']].map(([label,item,arrow])=>item?`<button type="button" class="desk-mover ${tone(item.change)}" data-desk-stock="${esc(item.row.symbol)}"><span>${label}</span><strong>${esc(item.row.name)} <i>${arrow}</i></strong><b>${signed(item.change)}</b><small>${esc(item.row.symbol)} · quote ${esc(time(item.t))}${item.old?' · older quote':''}</small></button>`:`<div class="desk-mover"><span>${label}</span><strong>No ${arrow==='↑'?'rise':'fall'} to show</strong><p>No matching usable quote in this watchlist.</p></div>`).join('');
  // Avoid replacing a keyboard-focused watch card when nothing relevant changed.
  const key=JSON.stringify(all.map(r=>[r.symbol,r.name,r.price,r.previousClose,r.quoteTime,DeskMath.quote(r,now).old,honesty,depth]));
  if(key!==watchKey){watchKey=key;const active=$('desk-watch').contains(document.activeElement)?document.activeElement?.dataset?.deskStock:null;
   $('desk-watch').innerHTML=all.map(r=>{
     const q=DeskMath.quote(r,now);
     const spark=typeof sparklineSVG==='function'?sparklineSVG(typeof sparkCloses==='function'?sparkCloses(r.symbol,36):[]):'';
     return `<button type="button" class="desk-watch-card" data-desk-stock="${esc(r.symbol)}"><span class="desk-watch-symbol">${esc(r.symbol)} <i aria-hidden="true">↗</i></span><strong>${esc(r.name)}</strong><div class="desk-watch-spark" aria-hidden="true">${spark}</div><b class="${q.usable?tone(q.change):''}">${q.usable?signed(q.change):'Needs data'}</b><small>${q.usable?esc(money(r,q.price))+' · vs previous close':esc(q.reason)}</small><small>${r.quoteTime?'Quote '+esc(time(r.quoteTime)): 'No quote saved'}${q.old?' · older quote':''}</small></button>`;
   }).join('')||'<div class="desk-empty"><h3>Your watchlist is empty.</h3><p>Choose Manage watchlist to add your first company.</p></div>';
   if(active){const button=[...$('desk-watch').querySelectorAll('[data-desk-stock]')].find(x=>x.dataset.deskStock===active);button?.focus({preventScroll:true})}
  }
 }
 function renderHeadlines(target,scope,label){
  const source=data?.news?.[scope];
  // Symbol-scoped /api/news feeds are already filtered by ticker — skip title matching.
  const items=scope==='general'||source?.symbolScoped
    ?DeskMath.headlines(source?.items||[])
    :DeskMath.companyHeadlines(source?.items||[],scope,safeName(scope));
  const node=$(target);
  const modeLabel=source?.live||source?.mode==='live'?'LIVE':(source?.mode==='snapshot'||(source?.items||[]).some(x=>x?.demo||/DEMO/i.test(String(x?.label||x?.source||'')))?'DEMO DATA':'');
  node.innerHTML=items.length?items.map(item=>{
    const liveItem=Boolean(item.live&&!item.demo&&!item.demoMode);
    const demoItem=Boolean(item.demo||item.demoMode||/DEMO/i.test(String(item.label||'')));
    const badge=liveItem?'LIVE':demoItem?'DEMO DATA':'';
    // Avoid "DEMO DATA DEMO DATA" when the publisher string already carries the label.
    const publisher=String(item.source||'Unspecified source').replace(/\s*·?\s*DEMO DATA\s*$/i,'').trim()||'Unspecified source';
    return `<article class="desk-headline"><p>${esc(publisher)}${badge?` <span class="news-mode-badge ${badge==='LIVE'?'is-live':'is-demo'}">${badge}</span>`:''} <span>· published ${esc(time(item.datetime*1000))}</span></p><h3><a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${esc(item.headline)} <span aria-hidden="true">↗</span></a></h3><small>Publisher’s report · read the original article for context.</small></article>`;
  }).join(''):`<div class="desk-empty"><h3>${scope==='general'?'No recent linked headlines saved.':'No recent company headlines saved.'}</h3><p>${scope==='general'?'Refresh the briefing':'Choose Update this company & news'} to request headlines. Provider access and availability can vary.</p></div>`;
  $(label).textContent=source?.fetchedAt?(modeLabel?modeLabel+' · ':'')+'Headline list retrieved '+time(source.fetchedAt)+'. '+(scope==='general'||source?.symbolScoped?'Showing recent linked reports for this desk.':'Showing company-name or ticker title matches from the past seven days; relevant reports may be missed.'):'No saved headline retrieval date. Nothing has been inferred from the chart.';
 }
 function renderCompany(all){
  const sym=E.selected,row=all.find(x=>x.symbol===sym)||data?.rows?.find(x=>x.symbol===sym)||DIRECTORY_BY_SYMBOL[sym],profile=data?.profiles?.[sym],p=profile?.data||{},name=row?.name||safeName(sym)||'Choose a company';
  $('desk-company-symbol').textContent=sym?sym+' / COMPANY OVERVIEW':'YOUR SELECTED COMPANY';$('desk-company-symbol').hidden=Boolean(sym);$('desk-company-name').textContent=sym?(name&&name!==sym?name+' · '+sym:sym):(name||'Choose a company');$('desk-company-mark').textContent=sym?sym.slice(0,2):'↗';
  $('desk-company-about').textContent=!sym?'Add a company to your watchlist to start exploring.':NOTES[sym]||(p.finnhubIndustry?name+' is listed by Finnhub in the '+p.finnhubIndustry+' industry. A detailed business description is not saved.':name+' is available to explore. A business description is not saved yet. Open full company research or update its details.');
  $('desk-company-description-source').textContent=NOTES[sym]?'Directory description · written for Market Desk. General background, not an explanation of a price move.':p.finnhubIndustry?'Based on Finnhub’s saved industry field · retrieved '+time(profile.fetchedAt)+'.':'Missing company descriptions are left open rather than generated.';
  $('desk-company-details').innerHTML=`<dl class="desk-company-fields">${[['Stock symbol',sym],['Listing currency',row?.listingCurrency],['Exchange',p.exchange||row?.exchange],['Provider industry',p.finnhubIndustry],['Profile retrieved',profile?.fetchedAt?time(profile.fetchedAt):null]].map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value||'Not saved')}</dd></div>`).join('')}</dl><p class="desk-source">Profile retrieval is not a financial reporting date. Full company research retains the original financial figures and source notes.</p>`;
  $('desk-refresh-company').disabled=busy||!sym;renderHeadlines('desk-company-headlines',sym,'desk-company-news-date');renderHistory();
 }
 function renderHistory(){
  const sym=E.selected,info=historyInfo(sym),file=info.imported,items=data?.imports?.items||[],d=info.daily;
  $('desk-history-selected').textContent=(sym||'No stock selected')+' · '+(file?'Daily chart source: your imported file. Provider bars remain separate.':'Daily chart source: provider history, when available.');
  $('desk-history-sources').innerHTML=`<div class="desk-saved-source"><strong>${file?'Imported daily prices':'Saved provider daily prices'}</strong><p>${file?`${esc(file.source||'User-provided file')} · ${file.count} prices · ${date(file.first)} – ${date(file.last)} · ${file.splitAdjusted?'marked split-adjusted':'not split-adjusted; splits can cause jumps'}`:d?.count?`${d.count} saved ${d.provider==='finnhub'?'Finnhub':'Massive'} daily bars · ${date(d.first)} – ${date(d.last)}. Other Finnhub daily bars may be held temporarily in the browser.`:'No Massive daily bars saved for this stock. You can request provider history by selecting a range, or add a daily-price file.'}</p>${file?`<small>Imported ${time(file.importedAt)} · not independently verified.</small>`:''}</div>`;
  $('desk-download-import').disabled=!file;$('desk-open-import').disabled=!sym;
  $('desk-import-library').innerHTML=items.length?items.map(x=>`<article class="desk-import-row"><div><strong>${esc(x.symbol)}</strong><p>${esc(x.source)} · ${x.count} prices · ${date(x.first)} – ${date(x.last)}</p><small>${x.splitAdjusted?'Marked split-adjusted':'Unadjusted; splits may cause jumps'} · imported ${time(x.importedAt)}</small></div><button type="button" class="ghost-btn" data-desk-import="${esc(x.symbol)}">${x.symbol===sym?'Review selected file':'Review file ↗'}</button></article>`).join('')+(data.imports.total>items.length?'<p>Showing the 200 most recently stored files. Select a stock to access its source.</p>':''):'<p class="desk-source">No imported files are saved. Your original provider records are available separately.</p>';
 }
 function memory(){
  if(!ready||typeof E==='undefined')return;
  const symbols=browseSymbols().join(',');if(symbols!==watchLoadedKey){watchLoadedKey=symbols;Promise.resolve().then(()=>reload(true));}
  renderPicker();renderRanges();if($('desk-follow')){$('desk-follow').textContent=E.watch.includes(E.selected)?'Following this company':'Follow this company';$('desk-follow').disabled=!E.selected||E.watch.includes(E.selected);}
  const quoteSource=window.MarketDeskHost?.quoteSource||document.documentElement?.dataset?.quoteSource||'';
  const all=rows(),key=JSON.stringify([all,E.selected,E.configured,Math.floor(Date.now()/60000),data?.asOf,quoteSource]);
  if(key===lastRenderKey)return;lastRenderKey=key;
  const snapshotOnly=data?.demoMode && quoteSource==='snapshot' && Number.isFinite(data.asOf) && data.asOf>0;
  renderBrief(all,snapshotOnly?Math.min(data.asOf,Date.now()):Date.now());renderCompany(all);renderHeadlines('desk-headlines','general','desk-news-date');
 }
 async function reload(force=false){
  if(!ready)return;if(request&&!force)return request;
  const symbols=browseSymbols().join(','),id=++sequence;lastLoad=Date.now();
  let task;task=(async()=>{try{if(typeof api!=='function'){if(id===sequence)$('desk-status').textContent='Waiting for Market Desk API…';return}const r=await api('/api/desk?symbols='+encodeURIComponent(symbols));if(id!==sequence||symbols!==browseSymbols().join(','))return;
    const priorNews=data?.news||{};
    data=r;
    // Keep LIVE news already adopted from /api/news; fill gaps from the desk snapshot pack.
    data.news={...(r.news||{})};
    for(const [key,value] of Object.entries(priorNews)){
     if(value?.live||(value?.items||[]).some(item=>item&&item.live&&!item.demo))data.news[key]=value;
    }
    for(const row of r.rows||[]){
      if(!browseSymbols().includes(row.symbol)||!Number.isFinite(row.price)||row.price<=0||row.price>1e9||
         !Number.isInteger(row.quoteTime)||row.quoteTime<946684800000||row.quoteTime>Date.now())continue;
      const t=Math.floor(row.quoteTime/1000);
      const current=E.quotes.get(row.symbol);
      if((current?.quote?.t||0)>=t)continue;
      const demo=Boolean(r.demoMode);
      if(demo&&current?.quote&&!current.demoMode&&current.live===true)continue;
      const pc=row.previousClose;
      const dp=Number.isFinite(pc)&&pc>0?(row.price/pc-1)*100:null;
      E.quotes.set(row.symbol,{
        symbol:row.symbol,quote:{c:row.price,pc,t,dp},cached:true,
        ...(demo?{demoMode:true,live:false,mode:'snapshot'}:{}),
        source:demo?'Portfolio demo bundle':'Finnhub saved quote snapshot',
        receivedAt:row.quoteFetchedAt
      });
    }
    // Public host: upgrade DEMO desk headlines to LIVE /api/news without waiting for a manual refresh.
    const publicHost=Boolean(E.demoMode||window.MarketDeskHost?.demoMode);
    if(publicHost){
     try{
      const liveNews=await fetchPublicNews(mode==='stock'?'company':'briefing',mode==='stock'?[E.selected]:browseSymbols().slice(0,8));
      if(id===sequence)adoptNews(liveNews);
     }catch(_){/* keep labelled DEMO desk pack if Finnhub news fails */}
    }
    lastRenderKey='';memory();renderAll();if(!busy)$('desk-status').textContent='Desk checked '+time(Date.now())+'. Source dates stay visible on each card.';}catch(error){if(id===sequence)$('desk-status').textContent='Saved briefing data could not be read: '+error.message;}finally{if(request===task)request=null}})();request=task;return task;
 }
 function setMode(next){
  if(!['briefing','stock','advanced'].includes(next))return;
  if($('main-chart-panel')?.classList.contains('is-expanded'))toggleExpandedChart(false);
  mode=next;document.body.dataset.deskMode=next;$('desk-page-title').innerHTML=next==='briefing'?'Daily briefing':next==='stock'?'Company overview':'Research workspace';$('desk-briefing').hidden=next!=='briefing';$('desk-stock').hidden=next!=='stock';$('desk-legacy').hidden=next!=='advanced';
  document.querySelectorAll('button[data-desk-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.deskMode===next)));
  window.dispatchEvent(new CustomEvent('marketdesk:edition-change',{detail:{edition:document.body.dataset.edition}}));
  window.Look43?.refresh?.();
  memory();requestAnimationFrame(()=>{if(next!=='briefing')drawChart()});
 }
 function selected(){if(!ready)return;if(mode!=='advanced')setMode('stock');reload();if(E.configured&&Date.now()-(refreshAttempts.get(E.selected)||0)>600000)Promise.resolve().then(()=>refresh('company'));}
 function open(){if(!ready)return;memory();reload();}
 function historyChanged(){if(!ready)return;renderRanges();renderHistory();}
 function chartMount(){return mode==='advanced'?null:$('desk-chart-mount');}
 function adoptQuotes(items){
  for(const item of items||[]){const sym=item.symbol,q=item.quote;if(!browseSymbols().includes(sym)||!q||!Number.isFinite(q.c)||q.c<=0||q.c>1e9||!Number.isInteger(q.t)||q.t<946684800||q.t*1000>Date.now()+60000)continue;
   if((E.quotes.get(sym)?.quote?.t||0)>q.t)continue;E.quotes.set(sym,{...item,receivedAt:Date.now()});E.quoteFailures.delete(sym);E.quoteChecks.set(sym,{busy:false,checkedAt:Date.now(),cached:Boolean(item.cached)});E.lastGoodQuoteAt=Date.now();
  }
 }
 function adoptNews(packet){
  if(!packet||typeof packet!=='object')return;
  if(!data)data={};
  data.news={...(data.news||{})};
  for(const [key,value] of Object.entries(packet)){
   if(!value||typeof value!=='object')continue;
   data.news[key]={
    items:Array.isArray(value.items)?value.items:(Array.isArray(value)?value:[]),
    fetchedAt:value.fetchedAt||Date.now(),
    symbolScoped:Boolean(value.symbolScoped||(key!=='general')),
    live:Boolean(value.live||value.mode==='live'),
    mode:value.mode||(value.live?'live':'snapshot'),
   };
  }
  lastRenderKey='';
 }
 async function fetchPublicNews(modeName,chosen){
  const news={};
  const stamp=Date.now();
  if(modeName==='company'){
   const sym=chosen[0];
   const result=await api('/api/news?symbol='+encodeURIComponent(sym));
   news[sym]={items:result.items||[],fetchedAt:stamp,symbolScoped:true,live:Boolean(result.live),mode:result.live?'live':(result.mode||'snapshot')};
   return news;
  }
  const general=await api('/api/news');
  news.general={items:general.items||[],fetchedAt:stamp,live:Boolean(general.live),mode:general.live?'live':(general.mode||'snapshot')};
  if(E.selected){
   try{
    const company=await api('/api/news?symbol='+encodeURIComponent(E.selected));
    news[E.selected]={items:company.items||[],fetchedAt:stamp,symbolScoped:true,live:Boolean(company.live),mode:company.live?'live':(company.mode||'snapshot')};
   }catch(_){/* keep general headlines even if company news fails */}
  }
  return news;
 }
 async function refresh(modeName){
  const publicHost=Boolean(E.demoMode||window.MarketDeskHost?.demoMode);
  if(busy)return;if(!E.configured&&!publicHost){$('desk-status').textContent='Add your Finnhub connection in Settings to request prices and news. Saved history can still be viewed.';return}
  const all=rows(),chosen=modeName==='company'?[E.selected]:all.slice().sort((a,b)=>Math.max(a.quoteFetchedAt||0,refreshAttempts.get(a.symbol)||0)-Math.max(b.quoteFetchedAt||0,refreshAttempts.get(b.symbol)||0)).slice(0,8).map(r=>r.symbol);
  if(!chosen.length||(modeName==='company'&&!E.selected)){$('desk-status').textContent='Add a company to your watchlist first.';return}
  busy=true;$('desk-refresh-brief').disabled=true;$('desk-refresh-company').disabled=true;chosen.forEach(sym=>refreshAttempts.set(sym,Date.now()));$('desk-status').textContent='Requesting '+chosen.join(', ')+(modeName==='company'?' details and company news…':' prices and market headlines…');
  try{
   let warnings=[];
   if(publicHost){
    // Prefer serverless /api/quotes + /api/news on the public host (LIVE when keys exist).
    try{
     const quoteRes=await api('/api/quotes?symbols='+encodeURIComponent(chosen.join(',')));
     adoptQuotes(quoteRes.items);
    }catch(error){warnings.push('Quotes: '+error.message)}
    try{adoptNews(await fetchPublicNews(modeName,chosen))}catch(error){warnings.push('News: '+error.message)}
    try{
     const fallback=await post('/api/desk/refresh',{mode:modeName,symbols:chosen});
     if(!data?.news||!Object.keys(data.news).length)adoptNews(fallback.news);
     if(!(E.quotes&&E.quotes.size))adoptQuotes(fallback.quotes);
     if(fallback.warnings?.length)warnings=warnings.concat(fallback.warnings);
    }catch(_){/* snapshot desk refresh is best-effort beside live proxies */}
   }else{
    const result=await post('/api/desk/refresh',{mode:modeName,symbols:chosen});
    adoptQuotes(result.quotes);adoptNews(result.news);warnings=result.warnings||[];
   }
   await reload(true);
   $('desk-status').textContent=warnings.length?'Some data could not be updated: '+[...new Set(warnings)].slice(0,2).join(' · '):'Requested '+chosen.length+' stock'+(chosen.length===1?'':'s')+'. Check source dates; cached or older data may be returned.';
   renderAll();if(modeName==='company'&&E.selected===chosen[0])loadChart(false);
  }catch(error){$('desk-status').textContent='Update unavailable: '+error.message;}finally{busy=false;$('desk-refresh-brief').disabled=false;$('desk-refresh-company').disabled=!E.selected;}
 }
 async function downloadImport(){
  const sym=E.selected;try{const result=await api('/api/imported-history?symbol='+encodeURIComponent(sym));if(result.status!=='ok')throw Error('No imported prices saved for '+sym);
   const heading=result.price_column?.toLowerCase().includes('adj')?'Adj Close':'Close';const csv=['Date,'+heading+',Symbol',...result.points.map(x=>`${new Date(x.t).toISOString().slice(0,10)},${x.p},${sym}`)].join('\r\n');
   const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='MarketDesk-'+sym+'-imported-daily-prices.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('desk-status').textContent='Downloaded the imported daily prices for '+sym+'. Keep your original source and adjustment notes too.';
  }catch(error){$('desk-status').textContent=error.message;}
 }
 function showImport(){setMode('stock');$('history-import-panel').open=true;safeScroll($('history-import-panel'));$('history-import-file').focus({preventScroll:true});}
 function setup(){
  if(!$('desk-start'))return;ready=true;document.body.classList.add('desk-v27');$('desk-today').textContent=new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  document.querySelectorAll('button[data-desk-mode]').forEach(button=>button.addEventListener('click',()=>setMode(button.dataset.deskMode)));
  const follow=document.createElement('button');follow.id='desk-follow';follow.className='ghost-btn';follow.type='button';follow.textContent='Follow this company';follow.addEventListener('click',()=>{addStock(E.selected,safeName(E.selected));memory()});$('desk-refresh-company').after(follow);
  const trigger=$('desk-stock-trigger'),filter=$('desk-stock-filter'),list=$('desk-stock-list');
  if(trigger){trigger.setAttribute('role','combobox');trigger.setAttribute('aria-autocomplete','list');}
  trigger?.addEventListener('click',()=>toggleStockPicker());
  trigger?.addEventListener('keydown',event=>{
   if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();if(!pickerOpen)openStockPicker();else moveStockPicker(event.key==='ArrowDown'?1:-1);return;}
   if(event.key==='Enter'||event.key===' '){event.preventDefault();if(pickerOpen){const options=pickerFiltered();commitStockPicker(options[pickerActive]||options[0]);}else openStockPicker();return;}
   if(event.key==='Escape'){if(pickerOpen){event.preventDefault();closeStockPicker(true);}return;}
   if(event.key.length===1&&!event.ctrlKey&&!event.metaKey&&!event.altKey){event.preventDefault();typeaheadStockPicker(event.key);}
  });
  filter?.addEventListener('input',()=>{pickerFilter=filter.value;pickerActive=0;paintPickerList(true);});
  filter?.addEventListener('keydown',event=>{
   if(event.key==='ArrowDown'){event.preventDefault();moveStockPicker(1);return;}
   if(event.key==='ArrowUp'){event.preventDefault();moveStockPicker(-1);return;}
   if(event.key==='Enter'){event.preventDefault();const options=pickerFiltered();commitStockPicker(options[pickerActive]||options[0]);return;}
   if(event.key==='Escape'){event.preventDefault();closeStockPicker(true);return;}
   if(event.key==='Tab')closeStockPicker(false);
  });
  list?.addEventListener('click',event=>{
   const option=event.target.closest('[role="option"]');if(!option)return;
   commitStockPicker(option.dataset.symbol);
  });
  list?.addEventListener('mousemove',event=>{
   const option=event.target.closest('[role="option"]');if(!option||!pickerOpen)return;
   const options=pickerFiltered();const index=options.indexOf(option.dataset.symbol);
   if(index>=0&&index!==pickerActive){pickerActive=index;syncPickerActive(options);}
  });
  document.addEventListener('click',event=>{
   if(!pickerOpen)return;
   if(event.target.closest('#desk-stock-picker'))return;
   closeStockPicker(false);
  });
  document.addEventListener('keydown',event=>{
   if(event.key!=='Escape'||!pickerOpen)return;
   if(event.target.closest('#desk-stock-picker'))return;
   closeStockPicker(true);
  });
  $('desk-refresh-brief').addEventListener('click',()=>refresh('briefing'));$('desk-refresh-company').addEventListener('click',()=>refresh('company'));
  $('desk-open-heat').addEventListener('click',()=>changeView('heatmap'));$('desk-manage-watch').addEventListener('click',()=>{changeView('markets');switchMarketsTab('watch')});$('desk-all-news').addEventListener('click',()=>changeView('news'));
  $('desk-history-link').addEventListener('click',()=>{$('desk-history-manager').open=true;safeScroll($('desk-history-manager'))});$('desk-open-import').addEventListener('click',showImport);$('desk-download-import').addEventListener('click',downloadImport);
  $('view-overview').addEventListener('click',event=>{
   const stock=event.target.closest('[data-desk-stock]');if(stock){openStock(stock.dataset.deskStock);return}
   const file=event.target.closest('[data-desk-import]');if(file){const sym=file.dataset.deskImport;openStock(sym);$('desk-history-manager').open=true;safeScroll($('desk-history-manager'));}
  });
  setMode('stock');reload();setInterval(()=>{if(document.visibilityState==='visible'&&E.view==='overview'){if(Date.now()-lastLoad>25000)reload();else memory()}},10000);
 }
 // Defer setup until after window.Desk is assigned — setMode dispatches edition-change,
 // and terminal.js moveChart must see a finished Desk (not a TDZ / missing binding).
 // IMPORTANT: do not name this binding `api` — that shadows the global fetch helper
 // used by reload()/downloadImport() and caused "api is not a function" on Overview.
 const deskApi={open,memory,selected,reload,historyChanged,chartMount,setMode,revealSelected:()=>safeScroll(mode==='advanced'?$('main-chart-panel'):$('desk-company-name'))};
 const boot=()=>{if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else setup();};
 queueMicrotask(boot);
 return deskApi;
})();
