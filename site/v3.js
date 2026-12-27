/* Market Desk 3: original research workbench. Local data, explicit actions, no synthetic markets. */
const V3Math=(()=>{
 const finite=x=>typeof x==='number'&&Number.isFinite(x);
 function url(v){try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
 function treemap(rows,width=1000,height=360){
  const items=rows.filter(x=>finite(x.value)&&x.value>0).map(x=>({...x})).sort((a,b)=>b.value-a.value);const out=[];
  function place(list,x,y,w,h){if(!list.length)return;if(list.length===1){out.push({...list[0],x,y,w,h});return}const total=list.reduce((s,a)=>s+a.value,0);let sum=0,k=0;while(k<list.length-1&&(k===0||sum<total/2))sum+=list[k++].value;const part=sum/total;if(w>=h){place(list.slice(0,k),x,y,w*part,h);place(list.slice(k),x+w*part,y,w*(1-part),h)}else{place(list.slice(0,k),x,y,w,h*part);place(list.slice(k),x,y+h*part,w,h*(1-part))}}
  place(items,0,0,width,height);return out;
 }
 function path(points,w=900,h=250){const good=points.filter(p=>finite(p.index));if(!good.length)return '';const lo=Math.min(100,...good.map(p=>p.index)),hi=Math.max(100,...good.map(p=>p.index)),span=hi-lo||1,first=Date.parse(good[0].date),last=Date.parse(good.at(-1).date);let previous=null;return good.map(p=>{const t=Date.parse(p.date),x=28+(t-first)/(last-first||1)*(w-56),y=20+(hi-p.index)/span*(h-50),start=!previous||t-previous>4*86400000;previous=t;return (start?'M':'L')+x.toFixed(2)+','+y.toFixed(2)}).join(' ')}
 return {finite,url,treemap,path};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=V3Math;
const V3=(()=>{
 'use strict';if(typeof document==='undefined')return {};
 const KEY='md-reborn-v3',$=id=>document.getElementById(id),finite=V3Math.finite;
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=(x,c='USD')=>finite(x)?new Intl.NumberFormat('en-GB',{style:'currency',currency:c,maximumFractionDigits:2}).format(x):'Unavailable';
 const compact=(x,c='USD')=>finite(x)?new Intl.NumberFormat('en-GB',{style:'currency',currency:c,notation:'compact',maximumFractionDigits:2}).format(x):'Unavailable';
 const stamp=x=>finite(x)?new Date(x).toLocaleString('en-GB'):'Not retrieved';
 const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'UTC'}),uid=()=>crypto.randomUUID().replaceAll('-','');
 const link=(u,label)=>V3Math.url(u)?'<a href="'+esc(V3Math.url(u))+'" target="_blank" rel="noopener noreferrer">'+esc(label||u)+' ↗</a>':esc(u||label);
 const button=(title,view,cls='ghost-btn')=>'<button type="button" class="'+cls+'" data-v3-view="'+view+'">'+esc(title)+'</button>';
 const field=(label,name,type='text',extra='')=>'<label>'+label+'<input name="'+name+'" type="'+type+'" '+extra+'></label>';
 const heading=(eyebrow,title,description,actions='')=>'<div class="v3-heading"><div><p class="desk-eyebrow">'+eyebrow+'</p><h1>'+title+'</h1><p>'+description+'</p></div><div class="v3-actions">'+actions+'</div></div>';
 let state=null,model=null,ready=null,stateSeq=0,homeSeq=0,busy=false,homeData=null,accountData=null,statementSeq=0,listingSeq=0,screenData=[],comparison=null,listingIndex=null,listingIndexPromise=null,homeQuoteList=[],homeQuotePromise=null;
 const labels={watchlist:'Your companies',portfolio:'Practice portfolio',events:'What is coming up',economy:'Economic context',research:'Your research'};
 async function request(path,body){const r=await fetch(path,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json','X-MD-Request':'1'},body:JSON.stringify(body)});const d=await r.json();if(!r.ok||d.error)throw Error(d.error||'This request could not be completed.');return d}
 function message(id,text){const el=$(id);if(el)el.textContent=text}
 async function loadHomeQuotes(){
  if(homeQuoteList.length)return homeQuoteList;
  if(!homeQuotePromise){
   homeQuotePromise=fetch('/market-quotes.json',{cache:'force-cache'})
    .then(r=>r.ok?r.json():[])
    .then(data=>Array.isArray(data)?data:[])
    .catch(()=>[])
    .then(items=>{homeQuoteList=items;return homeQuoteList;});
  }
  return homeQuotePromise;
 }
 function homeOverviewCard(watchRows){
  const helper=window.HomeMarketOverview;
  const demo=Boolean(E.demoMode||window.MarketDeskHost?.demoMode);
  const summary=helper?.buildMarketOverview?helper.buildMarketOverview(watchRows||[],Date.now(),{demoMode:demo,quoteSource:window.MarketDeskHost?.quoteSource,snapshot:demo}):{window:{label:'Awaiting usable watchlist quotes'},count:0,up:0,down:0,flat:0,meanChangePct:null,latestQuoteTime:null,tone:'flat',paragraph:{text:'No usable watchlist comparisons yet.',honesty:'SNAPSHOT'},honesty:'SNAPSHOT'};
  const avg=finite(summary.meanChangePct)?(summary.meanChangePct>0?'+':'')+summary.meanChangePct.toFixed(2)+'%':'No average yet';
  const asOf=summary.latestQuoteTime?new Date(summary.latestQuoteTime).toLocaleString('en-GB',{timeZoneName:'short'}):'No saved quote time yet';
  const honesty=summary.honesty||summary.paragraph?.honesty||(window.MarketDeskHost?.quoteSource==='live'?'LIVE·CACHED':demo?'DEMO':'SNAPSHOT');
  const mode=honesty==='LIVE·CACHED'?'LIVE · CACHED quotes via host proxy':honesty==='DEMO'?'DEMO · labelled portfolio bundle':'SNAPSHOT · saved quote snapshots';
  const depth=summary.paragraph?.text||'';
  const cls=summary.tone==='up'?'is-up':summary.tone==='down'?'is-down':'is-flat';
  return {
   summary,
   html:'<section class="v3-card v3-home-overview '+cls+'" aria-label="Market overview banner"><p class="desk-eyebrow">MARKET OVERVIEW / WATCHLIST SNAPSHOT</p><div class="v3-home-overview-head"><h2>'+esc(summary.window.label)+'</h2><span class="v3-home-overview-chip">'+esc(honesty)+' · '+esc(summary.count+' stocks with usable comparison')+'</span></div><div class="v3-home-overview-grid"><div><span>Up</span><strong>'+summary.up+'</strong></div><div><span>Down</span><strong>'+summary.down+'</strong></div><div><span>Flat</span><strong>'+summary.flat+'</strong></div><div><span>Average move</span><strong>'+esc(avg)+'</strong></div></div>'+(depth?'<p class="v3-home-overview-depth">'+esc(depth)+'</p>':'')+'<p class="v3-home-overview-foot">As of '+esc(asOf)+' · Source: '+esc(mode)+' ('+esc(honesty)+'). Labels are explicit: this card shows <strong>'+esc(summary.window.label)+'</strong>, never implied live tape or invented ticks.</p></section>'
  };
 }
 function homeQuoteCard(summary){
  const helper=window.HomeMarketOverview;
  const quote=helper?.pickQuote?helper.pickQuote(homeQuoteList,summary?.window?.label+'-'+(summary?.latestQuoteTime||Date.now())):{text:'Read source times before drawing conclusions.',author:'Market Desk',source:'Built-in fallback',fallback:true};
  const fallbackNote=quote.fallback?'Allowed quote list unavailable in this mode, so the built-in fallback was used.':'Curated in-repo quote list only. No scraping or generated attribution.';
  return '<section class="v3-card v3-home-quote" aria-label="Professional market quote"><p class="desk-eyebrow">MARKET NOTE / CURATED QUOTE</p><blockquote>“'+esc(quote.text)+'”</blockquote><p class="v3-home-quote-meta">— '+esc(quote.author)+' · '+esc(quote.source)+'</p><p class="v3-note">'+esc(fallbackNote)+'</p></section>';
 }
 function download(name,text,type='application/json'){const u=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
 function accept(d){
  try{localStorage.setItem(KEY,JSON.stringify(d.state))}catch{throw Error('Browser storage could not save this change. No V3 change was accepted. Export a research backup and check browser storage before trying again.')}
  state=d.state;model=d;queueWorkspaceBackup();window.dispatchEvent(new Event('marketdesk:v3-saved'));
 }

 async function loadState(){const id=++stateSeq;try{const raw=savedJSON(KEY,null)||((await request('/api/v3/state')).state);const d=await request('/api/v3/calculate',{state:raw});if(id!==stateSeq)return;state=d.state;model=d;renderPortfolio();message("v3-p-status","Your saved V3 records are ready. All trades are hypothetical.");renderLayout();if(E.view==='home')home();if(E.view==='calendar')calendar()}catch(e){message('v3-global-status','V3 workspace could not be loaded: '+e.message);message('v3-p-status',e.message)}}
 async function action(kind,payload={},status='v3-p-status'){
  if(busy||!state){message(status,busy?'Another save is running. Please retry in a moment.':'Your workspace is still loading.');return false}busy=true;document.querySelectorAll('[data-v3-submit]').forEach(b=>b.disabled=true);
  try{const before=localStorage.getItem(KEY),latest=before?JSON.parse(before):state;const d=await request('/api/v3/calculate',{state:latest,action:kind,...payload});if(localStorage.getItem(KEY)!==before){await loadState();window.dispatchEvent(new Event('marketdesk:v3-saved'));throw Error('The workspace changed in another window during this save. Retry after reviewing the latest records.');}accept(d);renderPortfolio();renderLayout();if(E.view==='home')home();if(E.view==='calendar')calendar();if(E.view==='company')renderManual();message(status,'Saved in this browser. The private workspace backup is queued.');return true}catch(e){message(status,e.message);return false}finally{busy=false;document.querySelectorAll('[data-v3-submit]').forEach(b=>b.disabled=false)}
 }
 function mount(){
  const rel=(typeof MarketDeskRelease!=='undefined'&&MarketDeskRelease.version)||'6.8.0';
  $('v3-home').innerHTML=heading('MARKET DESK / '+rel,'Your desk.<span> Your way.</span>','A calmer place to follow companies, test ideas and build research.',button('Sources & data health','sources')+button('Open company chart','overview'))+'<p id="v3-global-status" role="status">Reading your saved workspace…</p><details class="v3-layout"><summary>Arrange your home screen</summary><p>Choose the cards you want and move them into your preferred order. Your layout is included in the research backup.</p><div id="v3-layout-controls"></div></details><div id="v3-home-modules" class="v3-home-grid"></div>';
  mountPortfolio();mountCalendar();mountStatements();mountDiscovery();mountMacro();mountComparison();mountValuation();
  $('v3-sources').innerHTML=heading('EVIDENCE / CONNECTIONS / LIMITS','Know what you are seeing.','Coverage, source dates and the limits behind your workspace.',button('Connections & backups','settings'))+'<div id="v3-source-output"></div>';
  const guides=document.createElement('div');guides.className='v3-entry-links';guides.innerHTML=button('Company calendar','calendar')+button('Source health','sources')+button('Practice portfolio','portfolio');$('desk-start').append(guides);
 }
 function mountPortfolio(){
  const view=$('view-portfolio'),legacy=document.createElement('details');legacy.className='v3-legacy';const sum=document.createElement('summary');sum.textContent='Your original V2 USD paper-portfolio tool';legacy.append(sum);while(view.firstChild)legacy.append(view.firstChild);view.append(legacy);
  const panel=document.createElement('section');panel.id='v3-portfolio';view.prepend(panel);
  panel.innerHTML=heading('PRACTICE / NEVER REAL ORDERS','Build experience.<span> Keep the evidence.</span>','Track hypothetical holdings, cash flows, fees and income. No brokerage connection or real trading.', '<button type="button" class="ghost-btn" id="v3-p-export">Export V3 records</button>')+'<p id="v3-p-status" role="status">Reading your ledger…</p><div id="v3-p-summary" class="v3-metrics"></div><div id="v3-p-holdings"></div><div id="v3-p-insights"></div><div class="v3-two">'+
   '<details class="v3-card" open><summary>Add a ledger record</summary><form id="v3-ledger-form" class="v3-form"><label>Record type<select name="kind" id="v3-ledger-kind">'+['DEPOSIT','BUY','SELL','DIVIDEND','WITHDRAW','FEE','SPLIT'].map(k=>'<option>'+k+'</option>').join('')+'</select></label>'+field('Date · same-day records follow entry order','date','date','required')+'<div data-v3-kinds="BUY SELL DIVIDEND SPLIT">'+field('Asset symbol','symbol','text','maxlength="24" placeholder="TTWO"')+'</div><div data-v3-kinds="DEPOSIT WITHDRAW DIVIDEND FEE">'+field('Amount · deposits, withdrawals & fees are USD','amount','number','step="any" min="0"')+'</div><div data-v3-kinds="BUY SELL">'+field('Quantity','quantity','number','step="any" min="0"')+field('Price in quote currency','price','number','step="any" min="0"')+'<label>Asset category<select name="assetType"><option>stock</option><option>ETF</option><option>crypto</option><option>other</option></select></label></div><div data-v3-kinds="BUY SELL DIVIDEND"><label>Quote currency<select name="currency">'+['USD','GBP','EUR','CAD','JPY','CHF','AUD','HKD','TWD','INR','SGD'].map(c=>'<option>'+c+'</option>').join('')+'</select></label>'+field('Fees or dividend deductions · same currency','fee','number','value="0" step="any" min="0"')+field('USD per one unit of quote currency · rate on this date','fx','number','value="1" min="0" step="any"')+field('FX source · required for non-USD','fxSource','text','maxlength="600"')+'</div><div data-v3-kinds="SPLIT">'+field('New shares per old share','ratio','number','step="any" min="0" placeholder="2 for a 2-for-1 split"')+'</div>'+field('Source link or explanation','source','text','required maxlength="600" placeholder="Your dated paper-trade record or public source"')+field('Research note · optional','note','text','maxlength="500"')+'<button class="primary-btn" data-v3-submit>Validate & save record</button></form></details>'+
   '<div><details class="v3-card"><summary>Add or replace a dated price mark</summary><p>Marks value the holding; they do not place trades. Non-USD marks require a dated FX source. Replacing a mark does not alter captured checkpoints.</p><form id="v3-mark-form" class="v3-form">'+field('Symbol','symbol','text','required maxlength="24"')+field('Price date','date','date','required')+field('Price','price','number','required step="any" min="0"')+'<label>Currency<select name="currency">'+['USD','GBP','EUR','CAD','JPY','CHF','AUD','HKD','TWD','INR','SGD'].map(c=>'<option>'+c+'</option>').join('')+'</select></label>'+field('USD per currency unit, on this date','fx','number','required value="1" step="any" min="0"')+field('Dated FX source for non-USD','fxSource','text','maxlength="600"')+field('Price source','source','text','required maxlength="600"')+'<button class="primary-btn" data-v3-submit>Save dated mark</button></form></details><article class="v3-card"><h2>Use your saved evidence.</h2><p>Reuse saved USD quotes without making another market-data request. Their actual dates remain visible.</p><button type="button" class="ghost-btn" id="v3-use-quotes">Use saved USD quotes</button></article><details class="v3-card"><summary>Bring in the original V2 ledger</summary><p>The original tool stays intact. Import only into an empty V3 ledger. Review all dates; V2 did not record fees, so imported fees are explicitly assumed zero.</p><form id="v3-legacy-import" class="v3-form">'+field('Date when the starting capital was available','date','date','required')+'<button class="ghost-btn" data-v3-submit>Validate & import V2 copy</button></form></details></div></div>'+
   '<details class="v3-card"><summary>Transaction history & correction</summary><p>Removing an entry revalidates the entire ledger. A correction that would create negative cash or an oversold position is rejected.</p><div id="v3-p-ledger" class="v3-table-wrap"></div></details><section class="v3-card"><div class="v3-section-head"><div><p class="desk-eyebrow">SAME DATES / CLEAR METHOD</p><h2>Review your progress.</h2><p>Capture valuations with same-date marks for every holding. Later edits to earlier ledger entries invalidate affected checkpoints.</p></div></div><div class="v3-two"><form id="v3-checkpoint" class="v3-form">'+field('Closing valuation date','date','date','required')+'<button class="primary-btn" data-v3-submit>Capture complete checkpoint</button></form><form id="v3-benchmark" class="v3-form">'+field('Reference ETF or stock · saved daily prices only','symbol','text','value="SPY" required maxlength="24"')+'<button class="ghost-btn" data-v3-submit>Use benchmark</button></form></div><div id="v3-performance"></div><div id="v3-checkpoints"></div></section>';
  for(const f of panel.querySelectorAll('input[type=date]'))f.value=today();toggleLedger();
 }
 function mountCalendar(){
  $('v3-calendar').innerHTML=heading('DATES / SOURCES / YOUR TIME ZONE','See what is coming.','Keep company events, earnings estimates and actual SEC filing dates in one place. Dates are never generated by AI. DEMO samples stay labelled.','<button type="button" class="ghost-btn" id="v3-events-export">Download calendar (.ics)</button>')+'<p id="v3-event-status" role="status"></p><div class="v3-controls"><label>Show<select id="v3-event-range"><option value="future">Upcoming</option><option value="all">All saved events</option><option value="past">Past events</option></select></label>'+field('Find company or event','v3-event-search','search','id="v3-event-search" placeholder="Take-Two, earnings or TTWO"')+'<label class="v3-check"><input type="checkbox" id="v3-event-watch"> Watchlist symbols only</label></div><div class="v3-two"><details class="v3-card"><summary>Add or revise a sourced event</summary><form id="v3-event-form" class="v3-form"><input name="id" type="hidden">'+field('Event title','title','text','required maxlength="160"')+field('Symbol · optional','symbol','text','maxlength="24"')+field('Date','date','date','required')+field('Local time · leave blank for an all-day event','time','time')+'<label>Time zone<select name="zone"><option>Europe/London</option><option>America/New_York</option><option>UTC</option><option>Asia/Tokyo</option><option>Europe/Paris</option></select></label><label>Status · your source must support it<select name="status"><option value="estimated">Estimated</option><option value="confirmed">Confirmed by your source</option><option value="cancelled">Cancelled</option></select></label>'+field('Source link or description','source','text','required maxlength="600"')+field('Notes','note','text','maxlength="1200"')+'<button class="primary-btn" data-v3-submit>Save event</button><button type="reset" class="ghost-btn">Clear form</button></form></details><article class="v3-card"><h2>Provider dates are estimates.</h2><p>Check earnings access for one company using your existing Finnhub connection. A plan restriction stays visible; no alternate date is invented. Before/after-market windows do not become exact release times.</p><form id="v3-earnings-form" class="v3-form">'+field('Company symbol','symbol','text','required placeholder="TTWO" maxlength="24"')+'<button class="ghost-btn">Request earnings dates</button></form><p>SEC filing dates appear after updating company accounts. They are completed filings, not scheduled earnings calls.</p></article></div><div id="v3-event-list"></div>';
  $('v3-event-form').elements.date.value=today();
 }
 function mountStatements(){
  const section=document.createElement('section');section.id='v3-statements';section.className='v3-card';section.innerHTML='<div class="v3-section-head"><div><p class="desk-eyebrow">THREE STATEMENTS / SOURCED RESEARCH</p><h2>Go deeper into the accounts.</h2><p>Income, balance sheet and cash flow. Choose the accounting basis and currency; missing lines stay missing.</p></div><div class="v3-actions"><button type="button" class="ghost-btn" id="v3-refresh-statements">Update expanded SEC accounts</button><button type="button" class="ghost-btn" id="v3-statement-export">Export statement research</button><button type="button" class="ghost-btn" id="v3-statement-report">Start sourced report</button></div></div><p id="v3-statement-status" role="status"></p><div class="v3-controls"><label>Reporting basis / currency<select id="v3-statement-book"></select></label><label>Statement<select id="v3-statement-group"><option value="income">Income statement</option><option value="balance">Balance sheet</option><option value="cashflow">Cash flow</option></select></label><label>Periods<select id="v3-statement-period"><option value="annual">Reported annual</option><option value="quarterly">Directly reported quarters</option><option value="derivedQuarters">Calculated quarters · YTD differences</option><option value="ttmDirect">TTM · direct quarters only</option><option value="ttmWithDerived">TTM · include calculated quarters</option></select></label></div><div id="v3-statement-output"></div><details class="v3-card"><summary>Custom statement lines & company-specific definitions</summary><p>SEC Company Facts omits custom taxonomy extensions. Add the exact line from a filing with its source, or import a CSV. These rows remain separate and unverified; they do not silently replace SEC facts or train the price model.</p><form id="v3-statement-form" class="v3-form v3-form-wide"><label>Statement<select name="statement"><option value="income">Income</option><option value="balance">Balance sheet</option><option value="cashflow">Cash flow</option></select></label>'+field('Exact line name','label','text','required maxlength="120"')+field('Value in actual currency units','value','number','required step="any"')+field('Currency code','currency','text','required value="USD" pattern="[A-Z]{3}"')+field('Period start · blank for balance sheet','start','date')+field('Period end','end','date','required')+field('Filing source','source','text','required maxlength="600"')+field('Definition or adjustment note','note','text','maxlength="600"')+'<button class="primary-btn" data-v3-submit>Save manual source row</button></form><label class="v3-file">Import custom rows (.csv)<input id="v3-statement-csv" type="file" accept=".csv,text/csv"></label><p>Columns: statement, label, value, currency, start, end, source, note. Maximum 300 rows and 600 KB. The selected company applies to every row.</p><div id="v3-manual-statements"></div></details><details class="v3-card"><summary>How calculations and coverage work</summary><p>Annual and direct-quarter facts retain their source concepts, units and dates. Calculated quarters subtract earlier fiscal year-to-date values from later ones with the same concept, currency and fiscal start. They are labelled calculations and show both inputs. TTM needs four contiguous quarters with matching concepts. No missing quarter is assumed to be zero.</p><p>Latest filed versions can contain revisions. IFRS and US-GAAP profit, borrowing and cash-flow definitions may differ. This is a selected standardized statement view, not every line, segment or note in a filing. No company health score or automatic investment verdict is assigned.</p></details>';
  $('financial-health').after(section);
 }
 function mountDiscovery(){
  const panel=document.createElement('section');panel.className='v3-card';panel.id='v3-discovery';panel.innerHTML='<p class="desk-eyebrow">WIDER DISCOVERY / WITHOUT A QUOTE FLOOD</p><h2>Find more companies.</h2><p>Search the bundled Nasdaq listing index (thousands of tickers on static deploy) or the SEC associations saved on your Mac. Adding a listing does not imply complete financial or live-price coverage.</p><div class="v3-controls"><label>Company name or ticker<input id="v3-listing-search" type="search" placeholder="Take-Two, Nintendo, Apple…" maxlength="80"></label><button type="button" class="ghost-btn" id="v3-listing-refresh">Update SEC listing directory</button></div><p id="v3-listing-status" role="status"></p><div id="v3-listing-results" class="v3-table-wrap"></div>';
  const target=$('view-markets');target.insertBefore(panel,target.children[1]||null);
  const screen=document.createElement('section');screen.className='v3-card';screen.innerHTML='<p class="desk-eyebrow">SAVED OFFICIAL ACCOUNTS / LOCAL SCREEN</p><h2>Screen the business, not just the price.</h2><p>Only companies whose annual USD accounts you loaded are included. Different fiscal dates remain visible. Blank figures do not pass numeric filters.</p><div class="v3-controls"><label>Minimum revenue growth (%)<input type="number" step="any" id="v3-screen-growth" placeholder="No minimum"></label><label>Minimum net margin (%)<input type="number" step="any" id="v3-screen-margin" placeholder="No minimum"></label><label>Profit<select id="v3-screen-profit"><option value="all">Any reported result</option><option value="positive">Positive profit only</option><option value="negative">Reported losses only</option></select></label><button type="button" class="ghost-btn" id="v3-screen-read">Read saved accounts</button><button type="button" class="ghost-btn" id="v3-screen-export">Export filtered CSV</button></div><p id="v3-screen-status" role="status"></p><div id="v3-screen-output" class="v3-table-wrap"></div>';$('view-screener').prepend(screen);
  const cap=document.createElement('details');cap.className='v3-card';cap.innerHTML='<summary>Company sizes · saved market values</summary><p class="desk-eyebrow">COMPANY SIZE / QUALIFIED SNAPSHOTS</p><h2>A sense of scale.</h2><p>Optional market-cap area map using saved USD company profiles. Companies without a usable cap are excluded from the weighted view; the period-return map remains above.</p><button type="button" class="ghost-btn" id="v3-cap-read">Build size map from saved profiles</button><p id="v3-cap-status" role="status"></p><div id="v3-cap-map"></div><details><summary>Included values and source dates</summary><div id="v3-cap-sources" class="v3-table-wrap"></div></details>';$('view-heatmap').append(cap);
 }
 function mountMacro(){const panel=document.createElement('section');panel.id='v3-macro';panel.className='v3-card';panel.innerHTML='<p class="desk-eyebrow">OFFICIAL ECONOMIC CONTEXT / MONTHS & QUARTERS</p><h2>The economy, with its dates.</h2><p>Public US macro series from their original statistical sources via FRED. Monthly averages and quarterly observations are not live rates or release-time forecasts.</p><p id="v3-macro-status" role="status"></p><div id="v3-macro-grid" class="v3-macro-grid"></div>';$('view-macro').prepend(panel)}
 function mountComparison(){
  if($('v3-chart-compare'))return;
  const section=document.createElement('section');
  section.className='v3-card compare-journey';
  section.id='v3-compare-journey';
  section.innerHTML='<p class="desk-eyebrow">ONE COMPARE PATH / DAILY BARS · REBASED TO 100</p><h2>Compare the price journey.</h2><p>Uses the company choices above and the same dailyBars / Massive–Finnhub closes as Overview. Dividends, fees and FX are excluded. Missing dates stay blank — no invented ticks.</p><button type="button" class="ghost-btn" id="v3-chart-compare">Refresh journey chart</button><p id="v3-chart-status" role="status">Pick two companies above — the journey chart updates with those choices.</p><div id="v3-chart-output"></div>';
  const intro=$('view-comparison')?.querySelector('.compare-intro');
  if(intro)intro.after(section);
  else $('fh-compare-output')?.closest('.fh-panel')?.before(section);
 }
 function mountValuation(){const panel=document.createElement('section');panel.className='v3-card';panel.innerHTML='<p class="desk-eyebrow">VALUATION / TRACE YOUR INPUTS</p><h2>Start with the source, then choose the assumptions.</h2><p>Review a sourced cash-flow proxy before building your own scenario. Figures are not silently inserted into an enterprise valuation.</p><form id="v3-valuation-form" class="v3-form"><label>Company symbol<input name="symbol" required maxlength="24" placeholder="TTWO"></label><button class="ghost-btn">Read saved valuation source pack</button></form><div id="v3-valuation-output"></div>';$('view-valuation').prepend(panel)}
 function toggleLedger(){const kind=$('v3-ledger-kind').value;document.querySelectorAll('[data-v3-kinds]').forEach(el=>el.hidden=!el.dataset.v3Kinds.split(' ').includes(kind))}
 function renderLayout(){if(!state)return;const area=$('v3-layout-controls');area.innerHTML=state.home.order.map((m,i)=>'<div><label><input type="checkbox" data-v3-module="'+m+'" '+(!state.home.hidden.includes(m)?'checked':'')+'> '+esc(labels[m])+'</label><button type="button" data-v3-move="'+m+'" data-step="-1" '+(i===0?'disabled':'')+' aria-label="Move '+esc(labels[m])+' up">↑</button><button type="button" data-v3-move="'+m+'" data-step="1" '+(i===state.home.order.length-1?'disabled':'')+' aria-label="Move '+esc(labels[m])+' down">↓</button></div>').join('')}
 async function home(){
  if(document.activeElement?.closest('#v3-home-modules')&&document.activeElement.matches('input,textarea,select'))return;const homeId=++homeSeq,watchKey=E.watch.join(',');
  try{const d=await request('/api/v3/overview');homeData=d;const watch=await request('/api/desk?symbols='+encodeURIComponent(E.watch.join(',')));await loadHomeQuotes();if(!state||homeId!==homeSeq||watchKey!==E.watch.join(','))return;const p=model?.portfolio||d.portfolio,todayDate=today(),future=[...d.events.filter(e=>e.origin!=='user event'),...state.events].filter(e=>e.date>=todayDate&&!['cancelled','completed'].includes(e.status)).slice(0,5),marketOverview=homeOverviewCard(watch.rows||[]),marketQuote=homeQuoteCard(marketOverview.summary);
   const content={
    watchlist:'<div class="v3-section-head"><h2>Your companies.</h2>'+button('Watchlist','markets')+'</div><div class="v3-watch-grid">'+watch.rows.slice(0,6).map(r=>'<button type="button" class="v3-stock" data-v3-stock="'+esc(r.symbol)+'"><span>'+esc(r.symbol)+'</span><strong>'+esc(r.name)+'</strong><b>'+esc(finite(r.price)?(r.listingCurrency?money(r.price,r.listingCurrency):r.price.toLocaleString('en-GB')+' · currency not verified'):'Unavailable')+'</b><small>'+esc(r.quoteTime?'Recorded '+new Date(r.quoteTime).toLocaleString('en-GB'):'No saved price')+'</small></button>').join('')+'</div><p>Saved observations, not a claim that prices are live. Open a company to inspect its chart and source coverage.</p>',
    portfolio:'<p class="desk-eyebrow">PRACTICE / USD BASE</p><h2>'+ (state.ledger.length?(p.complete?money(p.totalValueUSD):'Some holdings need prices'):'Make your first practice record.')+'</h2><p>'+ (state.ledger.length?'Cash '+money(p.cashUSD)+' · realised '+money(p.realisedUSD)+' · '+p.holdings.length+' holdings.':'A private hypothetical ledger with sourced marks, fees, income and currency records.')+'</p>'+button('Open practice portfolio','portfolio'),
    events:'<div class="v3-section-head"><h2>What is coming up.</h2>'+button('Calendar','calendar')+'</div>'+(future.length?future.map(e=>'<div class="v3-event-mini"><strong>'+esc(e.date)+'</strong><span>'+esc(e.title)+'</span><small>'+esc(e.status)+' · '+esc(e.origin)+'</small></div>').join(''):'<p>No future event dates are saved. Add a sourced company event or check provider earnings access.</p>'),
    economy:'<div class="v3-section-head"><h2>Economic context.</h2>'+button('Explore economy','macro')+'</div>'+(d.macro.length?d.macro.map(m=>'<div class="v3-event-mini"><strong>'+esc(m.title)+'</strong><span>'+esc(m.latest.value)+' '+esc(m.unit)+'</span><small>Observation '+esc(m.latest.date)+'</small></div>').join(''):'<p>Update official monthly and quarterly series to add dated economic context.</p>'),
    research:'<p class="desk-eyebrow">YOUR RESEARCH / YOUR JUDGEMENT</p><h2>Keep a clear question.</h2><p>'+esc(state.researchFocus||'What would change your view about the company you are researching?')+'</p><form id="v3-focus-form" class="v3-form"><label>Current research question<textarea name="text" maxlength="2000" rows="3">'+esc(state.researchFocus)+'</textarea></label><button class="ghost-btn" data-v3-submit>Save question</button></form><div class="v3-actions">'+button('Research projects','research')+button('Reports','reports')+button('Intelligence','intelligence')+'</div>'};
   $('v3-home-modules').innerHTML=marketOverview.html+marketQuote+state.home.order.filter(x=>!state.home.hidden.includes(x)).map(x=>'<article class="v3-card v3-home-'+x+'">'+content[x]+'</article>').join('');message('v3-global-status',(typeof E!=='undefined'&&E.demoMode?'Portfolio demo workspace · bundled watchlist and macro · ':'Private research workspace · ')+new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})+' · source dates stay visible.');
  }catch(e){message('v3-global-status',e.message)}
 }
 function concentrationFromHoldings(view,portfolio,shockPct=-10){
  const rows=(view&&view.holdings)||[];
  const priced=rows.filter(row=>finite(row.valueUSD));
  const base={status:'withheld',shockPct,label:'HYPOTHETICAL',cashUnchanged:true,notice:'Need a saved mark (within seven days) for at least one open holding before this concentration scenario can run. Missing prices stay missing.'};
  if(!priced.length)return base;
  const largest=priced.slice().sort((a,b)=>b.valueUSD-a.valueUSD||String(a.symbol).localeCompare(String(b.symbol)))[0];
  const impact=largest.valueUSD*shockPct/100;
  const total=finite(view.recordedValueUSD)?view.recordedValueUSD:(finite(portfolio?.totalValueUSD)?portfolio.totalValueUSD:null);
  const complete=Boolean((view.complete??portfolio?.complete)&&finite(total)&&total>0);
  return {
    status:complete?'ok':'partial',
    shockPct,
    label:'HYPOTHETICAL',
    cashUnchanged:true,
    symbol:largest.symbol,
    holdingValueUSD:largest.valueUSD,
    weightPct:finite(largest.sharePct)?largest.sharePct:null,
    impactUSD:impact,
    portfolioImpactPct:complete?impact/total*100:null,
    stressedTotalUSD:complete?total+impact:null,
    priceDate:largest.priceDate||null,
    priceNote:largest.priceNote||'',
    notice:complete
      ?('Hypothetical only · not a forecast and not a placed order. Applies '+shockPct+'% to the largest holding that already has a usable dated mark. Cash is unchanged. Other holdings and missing marks are left as recorded.')
      :('Hypothetical only · not a forecast and not a placed order. Applies '+shockPct+'% to the largest holding that already has a usable dated mark. Cash is unchanged. Other holdings and missing marks are left as recorded. Portfolio percentage impact is withheld until every open holding has a usable mark.')
  };
 }
 function pnlStoryFromAccount(view,portfolio){
  const p=portfolio||{};
  const compare=(view&&view.comparison)||{};
  const complete=Boolean(p.complete??view?.complete);
  const realised=finite(p.realisedUSD)?p.realisedUSD:(finite(view?.realisedUSD)?view.realisedUSD:0);
  const unrealised=complete?(finite(p.knownUnrealisedUSD)?p.knownUnrealisedUSD:(finite(view?.unrealisedUSD)?view.unrealisedUSD:null)):null;
  let totalPnL=complete&&finite(p.gainAfterCashFlowsUSD)?p.gainAfterCashFlowsUSD:null;
  if(totalPnL==null&&complete&&finite(unrealised))totalPnL=realised+unrealised;
  const totalReturnPct=compare.status==='ok'&&finite(compare.modifiedDietzPct)?compare.modifiedDietzPct:null;
  const asOf=p.asOf||view?.asOf||null;
  let notice='Hypothetical practice P&L · deposits are recorded cash, not return. Realised comes from closed lots; unrealised uses dated marks within seven days. Total % uses Modified Dietz only when marked history supports it; otherwise —. Missing marks stay missing.';
  if(!complete)notice+=' Unrealised and total P&L stay withheld while any open holding lacks a usable mark.';
  if(totalReturnPct==null)notice+=' Total return % is unavailable until two supported marked valuations exist.';
  return {
    status:complete?'ok':'partial',
    label:'HYPOTHETICAL',
    asOf,
    depositsUSD:finite(p.depositsUSD)?p.depositsUSD:0,
    withdrawalsUSD:finite(p.withdrawalsUSD)?p.withdrawalsUSD:0,
    netContributionsUSD:finite(p.netContributionsUSD)?p.netContributionsUSD:0,
    realisedUSD:realised,
    unrealisedUSD:unrealised,
    totalPnLUSD:totalPnL,
    totalReturnPct,
    totalReturnMethod:totalReturnPct==null?null:'modifiedDietz',
    day:(view&&view.pnlStory&&view.pnlStory.day)||{
      status:'withheld',
      date:asOf,
      priorDate:null,
      pnlUSD:null,
      returnPct:null,
      notice:'Day P&L needs complete marked valuations on consecutive calendar days. Missing marks stay missing — no invented fills.'
    },
    notice:(view&&view.pnlStory&&view.pnlStory.notice)||notice
  };
 }
 function signedMoney(value){
  if(!finite(value))return '—';
  if(value>0)return '+'+money(value);
  return money(value);
 }
 function signedPct(value){
  if(!finite(value))return '—';
  const body=Math.abs(value).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
  if(value>0)return '+'+body;
  if(value<0)return '−'+body;
  return body;
 }
 function toneClass(value){
  if(!finite(value)||value===0)return '';
  return value>0?'up':'down';
 }
 function renderPortfolio(){
  if(!model||!$('v3-p-summary'))return;const p=model.portfolio;
  const view=model.insights||{};
  if(!view.concentration)view.concentration=concentrationFromHoldings(view,p);
  if(!view.pnlStory)view.pnlStory=pnlStoryFromAccount(view,p);
  $('v3-p-summary').innerHTML=[['Open cost',money(view.openCostUSD)],['Recorded value',p.complete?money(p.totalValueUSD):'Incomplete marks'],['Realised gain / loss',money(p.realisedUSD)],['Unrealised gain / loss',p.complete?money(p.knownUnrealisedUSD):'Incomplete marks']].map(([k,v])=>'<article class="v3-metric"><span>'+k+'</span><strong>'+v+'</strong></article>').join('');
  $('v3-p-holdings').innerHTML=p.holdings.length?'<div class="v3-table-wrap"><table><caption>Your hypothetical holdings · FIFO cost basis in USD</caption><thead><tr><th>Asset</th><th>Quantity</th><th>Cost basis</th><th>Dated value</th><th>Unrealised gain/loss</th><th>Weight</th><th>Price evidence</th></tr></thead><tbody>'+p.holdings.map(h=>'<tr><th>'+esc(h.symbol)+'</th><td>'+h.quantity+'</td><td>'+money(h.costBasisUSD)+'</td><td>'+money(h.valueUSD)+'</td><td>'+money(h.unrealisedUSD)+'</td><td>'+esc(finite(h.weightPct)?h.weightPct.toFixed(1)+'%':'Unavailable')+'</td><td>'+(h.mark?'<details><summary>'+esc(h.mark.date+' · '+h.mark.currency)+(h.staleMark?' · old':'')+'</summary><p>'+esc(h.mark.source)+'</p>'+(h.mark.fxSource?'<p>FX: '+esc(h.mark.fxSource)+'</p>':'')+'<p>'+esc((view.holdings||[]).find(row=>row.symbol===h.symbol)?.priceNote||'')+'</p></details>':'No saved price. Left out of the total.')+'</td></tr>').join('')+'</tbody></table></div><p class="v3-note">'+esc(p.notice)+'</p>':'<div class="v3-empty"><h2>No open holdings.</h2><p>Record hypothetical starting cash before your first trade. If cash is already saved above, you are ready to practise. No demonstration trades are inserted into your ledger.</p></div>';
  $('v3-p-ledger').innerHTML='<table><thead><tr><th>Date / type</th><th>Asset / amount</th><th>Evidence</th><th>Correction</th></tr></thead><tbody>'+state.ledger.slice().reverse().map(e=>'<tr><td>'+esc(e.date)+'<br>'+esc(e.kind)+'</td><td>'+esc(e.symbol||'USD')+' · '+esc(e.quantity??e.amount??e.ratio)+(e.price?' @ '+money(e.price,e.currency):'')+'</td><td>'+esc(e.source)+(e.fxSource?'<br>FX '+esc(e.fx)+' · '+esc(e.fxSource):'')+'</td><td><button type="button" class="link-btn" data-v3-remove-ledger="'+esc(e.id)+'">Remove & revalidate</button></td></tr>').join('')+'</tbody></table>';
  const box=$('v3-p-insights');
  if(box){
    const bars=rows=>rows.length?rows.map(row=>'<div class="p46-row'+(row.large?' p46-large':'')+'"><span>'+esc(row.label)+(row.large?' · Large exposure':'')+'</span><b>'+(Number.isFinite(row.sharePct)?row.sharePct.toFixed(1)+'%':'—')+'</b><i style="width:'+Math.max(0,Math.min(100,row.sharePct||0)).toFixed(1)+'%"></i></div>').join(''):'<p>No open holdings to chart.</p>';
    const lines=(view.holdings||[]).map(row=>'<li><strong>'+esc(row.symbol)+'</strong> · cost '+money(row.costBasisUSD)+' · value '+(row.valueUSD==null?'unavailable':money(row.valueUSD))+' · contribution '+(row.contributionUSD==null?'unavailable':money(row.contributionUSD))+' · '+esc(row.priceNote)+'</li>').join('');
    const compare=view.comparison||{};
    const spy=compare.status==='ok'?(Number.isFinite(compare.modifiedDietzPct)?compare.modifiedDietzPct.toFixed(2)+'% after cash flows':'')+' · SPY '+(Number.isFinite(compare.benchmarkPriceChangePct)?compare.benchmarkPriceChangePct.toFixed(2)+'%':'not available on both dates'):'';
    const shock=view.concentration||concentrationFromHoldings(view,p);
    const story=view.pnlStory&&view.pnlStory.status!=null?view.pnlStory:pnlStoryFromAccount(view,p);
    const demo=Boolean(typeof E!=='undefined'&&(E.demoMode||E.demo)||window.MarketDeskHost?.demoMode||model?.demoMode);
    const honesty=demo?'DEMO DATA':'HYPOTHETICAL';
    const honestyCls=demo?'is-demo':'is-recorded';
    const day=story.day||{};
    const dayTone=toneClass(day.pnlUSD);
    const totalTone=toneClass(story.totalPnLUSD);
    const unrealTone=toneClass(story.unrealisedUSD);
    const realTone=toneClass(story.realisedUSD);
    const pnlHtml='<section class="v3-card" id="v3-p-pnl"><p class="desk-eyebrow">P&amp;L STORY / PRACTICE</p><h2>Day vs total.</h2><p class="desk-eyebrow"><span class="news-mode-badge '+honestyCls+'">'+esc(honesty)+'</span> · <span class="news-mode-badge is-recorded">HYPOTHETICAL</span></p><p>Deposits stay separate from gains. Percent returns appear only when marked history supports them.</p><div class="v3-metrics p46-pnl-metrics"><article class="v3-metric"><span>Day P&amp;L</span><strong class="'+dayTone+'">'+esc(signedMoney(day.pnlUSD))+'</strong><small>'+esc(day.date?('As of '+day.date):'Marked day')+'</small></article><article class="v3-metric"><span>Day return</span><strong class="'+toneClass(day.returnPct)+'">'+esc(signedPct(day.returnPct))+'</strong><small>'+esc(day.status==='ok'?'Prior marked day':'Withheld')+'</small></article><article class="v3-metric"><span>Total P&amp;L</span><strong class="'+totalTone+'">'+esc(signedMoney(story.totalPnLUSD))+'</strong><small>After recorded cash flows</small></article><article class="v3-metric"><span>Total return</span><strong class="'+toneClass(story.totalReturnPct)+'">'+esc(signedPct(story.totalReturnPct))+'</strong><small>'+esc(story.totalReturnMethod==='modifiedDietz'?'Modified Dietz':'Marked history needed')+'</small></article></div><div class="v3-metrics p46-pnl-breakdown"><article class="v3-metric"><span>Deposits</span><strong>'+money(story.depositsUSD)+'</strong><small>Recorded cash in</small></article><article class="v3-metric"><span>Realised gains</span><strong class="'+realTone+'">'+esc(signedMoney(story.realisedUSD))+'</strong><small>Closed lots</small></article><article class="v3-metric"><span>Unrealised gains</span><strong class="'+unrealTone+'">'+esc(story.unrealisedUSD==null?'—':signedMoney(story.unrealisedUSD))+'</strong><small>'+esc(story.unrealisedUSD==null?'Incomplete marks':'Open holdings')+'</small></article><article class="v3-metric"><span>Net contributions</span><strong>'+money(story.netContributionsUSD)+'</strong><small>Deposits − withdrawals</small></article></div><p class="v3-note">'+esc(story.notice||'')+'</p><p class="v3-note">'+esc(day.notice||'')+'</p></section>';
    let shockHtml='<p class="v3-note">'+esc(shock.notice||'Concentration scenario unavailable.')+'</p>';
    if(shock.status==='ok'||shock.status==='partial'){
      const impactPct=Number.isFinite(shock.portfolioImpactPct)?((shock.portfolioImpactPct>0?'+':'')+shock.portfolioImpactPct.toFixed(2)+'%'):'Withheld';
      const weight=Number.isFinite(shock.weightPct)?shock.weightPct.toFixed(1)+'% of portfolio':'Weight unavailable';
      shockHtml='<div class="p46-shock'+(shock.status==='partial'?' is-partial':'')+'"><p class="desk-eyebrow"><span class="news-mode-badge '+honestyCls+'">'+esc(honesty)+'</span> · <span class="news-mode-badge is-recorded">HYPOTHETICAL</span></p><h3>If '+esc(shock.symbol)+' falls 10%</h3><p class="p46-shock-lead">Largest marked holding · '+esc(weight)+' · mark '+(shock.priceDate?esc(shock.priceDate):'dated')+'</p><div class="v3-metrics p46-shock-metrics"><article class="v3-metric"><span>Holding impact</span><strong class="down">'+money(shock.impactUSD)+'</strong></article><article class="v3-metric"><span>Portfolio impact</span><strong class="'+(Number.isFinite(shock.portfolioImpactPct)&&shock.portfolioImpactPct<0?'down':Number.isFinite(shock.portfolioImpactPct)&&shock.portfolioImpactPct>0?'up':'')+'">'+esc(impactPct)+'</strong></article><article class="v3-metric"><span>Stressed total</span><strong>'+(shock.stressedTotalUSD==null?'Withheld':money(shock.stressedTotalUSD))+'</strong></article><article class="v3-metric"><span>Cash</span><strong>Unchanged</strong><small>'+money(view.cashUSD??p.cashUSD)+'</small></article></div><p class="v3-note">'+esc(shock.notice||'')+'</p></div>';
    }else{
      shockHtml='<div class="p46-shock is-withheld"><p class="desk-eyebrow"><span class="news-mode-badge '+honestyCls+'">'+esc(honesty)+'</span> · <span class="news-mode-badge is-recorded">HYPOTHETICAL</span></p><h3>Largest-holding −10% scenario</h3><p class="v3-note">'+esc(shock.notice||'')+'</p></div>';
    }
    box.innerHTML=pnlHtml+'<section class="v3-card" id="v3-p-concentration"><p class="desk-eyebrow">CONCENTRATION / WEIGHT BARS</p><h2>Portfolio concentration.</h2><p>'+esc(view.notice||'')+'</p>'+shockHtml+'<div class="v3-two"><div><h3>'+(view.shareBasis==='value'?'By company · % of recorded portfolio value':'By company · % of open cost')+'</h3>'+bars(view.companies||[])+'</div><div><h3>By sector</h3>'+bars(view.sectors||[])+'</div></div><ul>'+lines+'</ul></section><section class="v3-card"><h2>SPY comparison</h2><p>'+esc(spy||compare.notice||'')+'</p><p>'+esc(compare.explanation||compare.spyNote||'')+'</p><p>'+esc(compare.spyNote||'')+'</p></section>';
  }
  const f=model.performance;$('v3-benchmark').elements.symbol.value=state.benchmark;
  $('v3-performance').innerHTML=f.status==='ok'?'<div class="v3-metrics"><article class="v3-metric"><span>Modified Dietz · portfolio approximation</span><strong>'+f.modifiedDietzPct.toFixed(2)+'%</strong></article><article class="v3-metric"><span>'+esc(state.benchmark)+' · price-only reference</span><strong>'+esc(finite(f.benchmarkPriceChangePct)?f.benchmarkPriceChangePct.toFixed(2)+'%':'Matching dates needed')+'</strong></article></div><p>'+esc(f.start.date)+' to '+esc(f.end.date)+'</p><p class="v3-note">'+esc(f.notice)+'</p>':'<p class="v3-note">'+esc(f.notice)+'</p>';
  $('v3-checkpoints').innerHTML=state.checkpoints.map(c=>'<p>'+esc(c.date)+' · '+money(c.equityUSD)+' <button type="button" class="link-btn" data-v3-remove-checkpoint="'+esc(c.date)+'">Remove checkpoint</button></p>').join('');
  window.renderWorkspacePortfolio?.(p,view,state.checkpoints);
 }
 function calendarHonesty(e){
  const demo=Boolean(e.demoMode||e.demo||/demo|synthetic|labelled|portfolio demo/i.test(String(e.origin||'')+' '+String(e.source||'')+' '+String(e.note||'')+' '+String(e.label||'')));
  if(demo)return {text:(e.label&&/DEMO|SNAPSHOT/i.test(String(e.label)))?e.label:'DEMO DATA',cls:'is-demo'};
  if(e.live||e.mode==='live'||/LIVE/i.test(String(e.label||'')))return {text:e.label||'LIVE · CACHED',cls:'is-live'};
  return {text:e.label||'RECORDED',cls:'is-recorded'};
 }
 async function calendar(){if(!state)return;try{const d=await request('/api/v3/events');const all=[...d.events.filter(e=>e.origin!=='user event'),...state.events],range=$('v3-event-range').value,q=$('v3-event-search').value.toLowerCase(),watchOnly=$('v3-event-watch')?.checked,day=today();const shown=all.filter(e=>(range==='all'||(range==='future'?(e.date>=day&&e.status!=='completed'):(e.date<day||e.status==='completed')))&&(!q||[e.title,e.symbol,e.note].join(' ').toLowerCase().includes(q))&&(!watchOnly||(e.symbol&&E.watch.includes(String(e.symbol).toUpperCase())))).sort((a,b)=>range==='future'?a.date.localeCompare(b.date):b.date.localeCompare(a.date));
  const asOf=d.asOf||d.fetchedAt||d.events?.find(e=>e.fetchedAt)?.fetchedAt;
  const demoHost=Boolean(E.demoMode||window.MarketDeskHost?.demoMode||d.demoMode);
  message('v3-event-status',(demoHost?'DEMO DATA calendar · labelled samples or saved provider dates. ':'')+(asOf?'As of '+stamp(asOf)+'. ':'')+(d.notice||'')+' Grouped by day · open a symbol to jump to its chart.');
  if(!shown.length){$('v3-event-list').innerHTML='<div class="v3-empty"><h2>No matching dates saved.</h2><p>Use a public company source or an explicitly labelled provider estimate. The calendar does not fill missing dates with AI guesses.</p></div>';return;}
  const groups=new Map();
  for(const e of shown.slice(0,200)){if(!groups.has(e.date))groups.set(e.date,[]);groups.get(e.date).push(e);}
  const days=[...groups.keys()];
  $('v3-event-list').innerHTML=days.map(date=>{
    const rows=groups.get(date).map(e=>{
      const honesty=calendarHonesty(e);
      const sym=e.symbol?String(e.symbol).toUpperCase():'';
      const symBtn=sym?`<button type="button" class="link-btn v3-event-symbol" data-select="${esc(sym)}">${esc(sym)} ↗</button>`:`<span>YOUR CALENDAR</span>`;
      return '<article class="v3-event"><div class="v3-event-date"><strong>'+esc(e.date)+'</strong><small>'+esc(e.time?e.time+' '+e.zone:e.window||'Date only · '+e.zone)+'</small></div><div><p class="desk-eyebrow">'+symBtn+' · '+esc(e.origin)+' · <span class="news-mode-badge '+honesty.cls+'">'+esc(honesty.text)+'</span></p><h2>'+esc(e.title)+'</h2><span class="v3-badge">'+esc(e.status)+'</span><p>'+esc(e.note)+'</p><p>'+link(e.source,'Source')+(e.fetchedAt?' · retrieved '+stamp(e.fetchedAt):'')+(asOf&&!e.fetchedAt?' · list as of '+stamp(asOf):'')+'</p>'+(e.history?.length?'<details><summary>'+e.history.length+' earlier revisions</summary>'+e.history.map(h=>'<p>'+esc(h.date)+' '+esc(h.time)+' '+esc(h.zone)+' · '+esc(h.status)+' · '+esc(h.changedAt)+'</p>').join('')+'</details>':'')+'</div>'+(e.origin==='user event'?'<div class="v3-actions"><button type="button" class="ghost-btn" data-v3-edit-event="'+esc(e.id)+'">Revise</button><button type="button" class="link-btn" data-v3-remove-event="'+esc(e.id)+'">Remove</button></div>':'')+'</article>';
    }).join('');
    return '<section class="v3-event-day" aria-label="'+esc(date)+'"><h3 class="v3-event-day-heading">'+esc(date)+'</h3>'+rows+'</section>';
  }).join('');
 }catch(e){message('v3-event-status',e.message)}}
 async function readStatements(){const sym=$('company-select').value||E.selected,id=++statementSeq;accountData=null;message('v3-statement-status','Reading saved statement research for '+sym+'…');$('v3-statement-output').textContent='';try{const d=await request('/api/v3/statements?symbol='+encodeURIComponent(sym));if(id!==statementSeq||sym!==($('company-select').value||E.selected))return;accountData=d;$('v3-statement-book').innerHTML=d.books.map((b,i)=>'<option value="'+i+'">'+esc(b.taxonomy+' · '+b.currency)+'</option>').join('');renderStatements();renderManual();message('v3-statement-status',d.books.length?'Saved statement books · original fetch '+stamp(d.fetchedAt):d.notice)}catch(e){if(id===statementSeq)message('v3-statement-status',e.message)}}
 function selectedBook(){return accountData?.books?.[Number($('v3-statement-book').value)||0]}
 function inputs(f){if(!f)return '';const values=f.inputs?.length?f.inputs:[f];return values.map(x=>'<p>'+esc(x.start||'At')+' → '+esc(x.end)+' · '+esc(x.value)+' '+esc(x.unit||f.unit)+' · '+esc(x.tag||f.tag)+'<br>'+ (x.url?link(x.url,'Filing source'):'')+(x.inputs?inputs(x):'')+'</p>').join('')}
 function renderStatements(){const b=selectedBook(),out=$('v3-statement-output');if(!b){out.innerHTML='<div class="v3-empty"><h2>Expanded accounts have not been loaded.</h2><p>Update SEC accounts to build the standard statement books available for this issuer. Custom tags and unsupported reporting remain explicit gaps.</p></div>';return}const kind=$('v3-statement-period').value,periodLabel=$('v3-statement-period').selectedOptions[0]?.textContent||kind,group=$('v3-statement-group').value,periods=(b[kind]||[]).slice(-3),keys=Object.keys(b.groups).filter(k=>b.groups[k]===group);
  if(!periods.length){out.innerHTML='<p>No supported '+esc(periodLabel)+' windows are available. No missing quarter has been invented.</p>';return}
  out.innerHTML='<p class="v3-note">'+esc(b.notice)+'</p><div class="v3-table-wrap"><table><caption>'+esc(b.taxonomy)+' · '+esc(b.currency)+' · '+esc(periodLabel)+' · latest '+periods.length+' available windows</caption><thead><tr><th>Reported line / concept</th>'+periods.map(p=>'<th>'+esc(p.start)+'<br>to '+esc(p.end)+'</th>').join('')+'</tr></thead><tbody>'+keys.map(k=>'<tr><th scope="row">'+esc(b.labels[k])+'</th>'+periods.map(p=>{const f=p.metrics?.[k];return '<td>'+(finite(f?.value)?'<strong>'+compact(f.value,b.currency)+'</strong><small>'+esc(f.derived?'CALCULATED':'REPORTED')+'</small><details><summary>Exact value & inputs</summary><p>'+money(f.value,b.currency)+'</p>'+inputs(f)+'</details>':'<span class="v3-note">Not supplied for this window</span>')+'</td>'}).join('')+'</tr>').join('')+'</tbody></table></div>';
 }
 function renderManual(){if(!state)return;const sym=$('company-select').value||E.selected,rows=state.manualStatements.filter(r=>r.symbol===sym);$('v3-manual-statements').innerHTML=rows.map(r=>'<article class="v3-manual"><strong>'+esc(r.label)+' · '+money(r.value,r.currency)+'</strong><p>'+esc(r.start||'At')+' → '+esc(r.end)+' · '+esc(r.statement)+' · user supplied, unverified</p><p>'+link(r.source)+' · '+esc(r.note)+'</p><button type="button" class="link-btn" data-v3-remove-statement="'+esc(r.id)+'">Remove row</button></article>').join('')||'<p>No manual source rows for this company.</p>'}
 function renderListingRows(rows){$('v3-listing-results').innerHTML='<table><thead><tr><th>Symbol</th><th>Company</th><th>Your workspace</th></tr></thead><tbody>'+rows.map(r=>'<tr><th>'+esc(r.symbol)+'</th><td>'+esc(r.name)+'</td><td><button type="button" class="ghost-btn" data-v3-add-stock="'+esc(r.symbol)+'" data-name="'+esc(r.name)+'">'+(E.watch.includes(r.symbol)?'Open company':'Add to watchlist')+'</button></td></tr>').join('')+'</tbody></table>'}
 async function listingIndexData(){
  if(listingIndex)return listingIndex;
  // Share the public-host in-flight fetch so Search and Stock Browser / V3 don't download twice.
  // Clear listingIndexPromise on failure (incl. Mac fallback) so a later call can retry after 503.
  if(!listingIndexPromise){
   if(window.MarketDeskHost&&typeof window.MarketDeskHost.ensureListingsIndex==='function'){
    listingIndexPromise=window.MarketDeskHost.ensureListingsIndex().then(d=>{
     if(d){listingIndex=d;return d;}
     listingIndexPromise=null;
     return null;
    });
   }else{
    listingIndexPromise=fetch('/listings-index.json',{cache:'force-cache'})
     .then(r=>{if(!r.ok)throw new Error('Listings index unavailable ('+r.status+')');return r.json();})
     .then(d=>{if(!d){listingIndexPromise=null;return null;}listingIndex=d;return d;})
     .catch(()=>{listingIndexPromise=null;return null;});
   }
  }
  return listingIndexPromise;
 }
 function staticListingSearch(query,limit=100){
  if(!listingIndex?.rows?.length)return null;
  const q=String(query||'').trim().toLowerCase();
  const rows=!q?listingIndex.rows.slice(0,limit):listingIndex.rows.filter(r=>(r.symbol+' '+r.name).toLowerCase().includes(q)).slice(0,limit);
  return {total:listingIndex.total,checkedAt:listingIndex.checkedAt,source:'Bundled Nasdaq Trader listing index',rows,notice:listingIndex.notice};
 }
 async function listings(){const id=++listingSeq,q=$('v3-listing-search').value;try{const d=await request('/api/v3/listings?q='+encodeURIComponent(q));if(id!==listingSeq)return;message('v3-listing-status',d.source+' · '+d.total.toLocaleString()+' saved associations · showing up to 100 matches. '+(d.checkedAt?'Checked '+stamp(d.checkedAt):'Offline directory until an explicit SEC update.'));renderListingRows(d.rows)}catch(e){
  const index=await listingIndexData();const fallback=staticListingSearch(q);if(id!==listingSeq)return;
  if(fallback){message('v3-listing-status',fallback.source+' · '+fallback.total.toLocaleString()+' bundled listings · showing up to 100 matches. '+stamp(fallback.checkedAt)+' · no prices implied. '+(E.demoMode?'Public demo uses this index when the Mac API is unavailable.':''));renderListingRows(fallback.rows);return}
  message('v3-listing-status',e.message+(index?'':' · bundled listing index could not be loaded.'));
 }}
 function filteredScreen(){const minG=$('v3-screen-growth').value,minM=$('v3-screen-margin').value,profit=$('v3-screen-profit').value;return screenData.filter(r=>(minG===''||finite(r.growth)&&r.growth>=Number(minG))&&(minM===''||finite(r.margin)&&r.margin>=Number(minM))&&(profit==='all'||finite(r.profit)&&(profit==='positive'?r.profit>0:r.profit<0)))}
 function renderScreen(){
  const rows=filteredScreen();
  const showDollars=screenData.some(r=>finite(r.revenue)||finite(r.profit));
  const profitFilter=$('v3-screen-profit');
  if(profitFilter)profitFilter.closest('label').hidden=!showDollars;
  const head=showDollars
    ?'<th>Company</th><th>Annual sales</th><th>Net profit/loss</th><th>Margin</th><th>Sales growth</th><th>Actual period / source</th>'
    :'<th>Company</th><th>Margin</th><th>Sales growth</th><th>Source</th>';
  const body=rows.map(r=>{
    const company='<th><button type="button" class="link-btn" data-v3-stock="'+esc(r.symbol)+'">'+esc(r.symbol)+'</button><small>'+esc(r.name)+'</small></th>';
    const ratios='<td>'+esc(finite(r.margin)?r.margin.toFixed(1)+'%':'Unavailable')+'</td><td>'+esc(finite(r.growth)?r.growth.toFixed(1)+'%':'Unavailable')+'</td>';
    if(showDollars){
      return '<tr>'+company+'<td>'+compact(r.revenue)+'</td><td>'+compact(r.profit)+'</td>'+ratios+'<td>'+esc(r.start)+' → '+esc(r.end)+'<br>'+link(r.source,'Filing')+'</td></tr>';
    }
    return '<tr>'+company+ratios+'<td>'+esc(r.source||'Demo TTM ratios')+'</td></tr>';
  }).join('');
  $('v3-screen-output').innerHTML='<table><thead><tr>'+head+'</tr></thead><tbody>'+body+'</tbody></table>';
  const base=rows.length+' of '+screenData.length+(showDollars?' loaded annual USD account records match. This is not a whole-market scan.':' demo TTM ratio rows match. Annual sales and net profit need SEC accounts on your Mac.');
  message('v3-screen-status',(screenNotice?screenNotice+' ':'')+base);
 }
 let screenNotice='';
 async function screen(){try{const d=await request('/api/v3/screen');screenData=d.rows;screenNotice=d.notice||'';renderScreen()}catch(e){message('v3-screen-status',e.message)}}
 async function macro(){try{const d=await request('/api/v3/macro');$('v3-macro-grid').innerHTML=Object.entries(d.available).map(([id,definition])=>{const m=d.series.find(x=>x.id===id);return '<article class="v3-card"><p class="desk-eyebrow">'+esc(definition.source)+'</p><h2>'+esc(definition.title)+'</h2><strong class="v3-big">'+esc(m?m.latest.value:'Not loaded')+'</strong><p>'+esc(definition.unit)+'</p><p>'+(m?'Observation '+esc(m.latest.date)+' · '+esc(m.frequency)+'<br>Retrieved '+stamp(m.fetchedAt):'No observation saved yet.')+'</p>'+(finite(m?.yearAgoChangePct)?'<p>Calculated year-ago change: '+m.yearAgoChangePct.toFixed(2)+'%</p>':'')+'<button type="button" class="ghost-btn" data-v3-macro="'+id+'">Update this series</button><p>'+link('https://fred.stlouisfed.org/series/'+id,'Official series and definition')+'</p><small>'+esc(m?.notice||definition.adjustment)+'</small></article>'}).join('')}catch(e){message('v3-macro-status',e.message)}}
 async function sources(){try{const d=await request('/api/v3/sources');const matrix=Array.isArray(d.matrix)&&d.matrix.length?d.matrix:(d.demoMode?[{provider:'Finnhub',uses:'Quotes · news · profile · metric',honesty:'LIVE · CACHED when key present · else SNAPSHOT',asOf:d.snapshotAsOf||'—'},{provider:'Massive',uses:'EOD daily bars / chart history',honesty:'LIVE · CACHED EOD when key present · else bundled SNAPSHOT closes',asOf:d.snapshotAsOf||'—'},{provider:'Coinbase',uses:'Crypto spot + candles (Crypto page)',honesty:'LIVE when browser can reach Coinbase · labelled separately',asOf:'session'},{provider:'FRED / World Bank',uses:'Official macro series (Economy)',honesty:'Bundled or Mac-loaded · missing stays blank',asOf:d.macro?.[0]?.date||'Not loaded'},{provider:'Bundled snapshot',uses:'Public portfolio fallback',honesty:'SNAPSHOT · DEMO DATA',asOf:d.snapshotAsOf||'—'}]:[]);const matrixHtml=matrix.length?'<section class="v3-card" id="sources-matrix"><h2>Source matrix</h2><p class="desk-eyebrow">What feeds this desk · badges stay honest</p><div class="sources-matrix">'+matrix.map(row=>'<article class="sources-matrix-row"><strong>'+esc(row.provider)+'</strong><span>'+esc(row.uses)+'</span><em>'+esc(row.honesty)+'</em><small>As of '+esc(row.asOf||'—')+'</small></article>').join('')+'</div><p>Publisher names on headlines (for example Yahoo) are the <strong>original publisher</strong> via Finnhub — Market Desk does not scrape Yahoo.</p></section>':'';$('v3-source-output').innerHTML=matrixHtml+'<div class="v3-metrics"><article class="v3-metric"><span>Saved SEC issuers</span><strong>'+d.accounts.count+'</strong><small>Latest retrieval '+stamp(d.accounts.latestFetch)+'</small></article><article class="v3-metric"><span>Directory / heatmap associations</span><strong>'+d.listings.count.toLocaleString()+'</strong><small>'+stamp(d.listings.checkedAt)+'</small></article></div><section class="v3-card"><h2>The boundaries matter.</h2>'+d.limits.map(x=>'<p>'+esc(x)+'</p>').join('')+'</section><section class="v3-card"><h2>Official macro coverage</h2>'+(d.macro.length?d.macro.map(m=>'<p>'+link(m.url,m.id)+' · observation '+esc(m.date)+' · retrieved '+stamp(m.fetchedAt)+'</p>').join(''):'<p>No official macro series loaded on this host yet. Open Economy on your Mac with server.py, or rely on the bundled DEMO sample when present.</p>')+'</section><p class="disclaimer-line">Educational research desk only — not investment advice. Missing figures stay missing.</p>'}catch(e){$('v3-source-output').textContent=e.message}}
 async function chartCompare(){try{const syms=['compare-a','compare-b','compare-c'].map(id=>$(id).value).filter(Boolean);const d=await request('/api/v3/chart-compare?symbols='+encodeURIComponent(syms.join(',')));comparison=d;message('v3-chart-status',d.notice);if(d.status!=='ok'){$('v3-chart-output').textContent='No compatible comparison to plot.';return}const all=d.rows.flatMap(r=>r.points),lo=Math.min(100,...all.map(p=>p.index)),hi=Math.max(100,...all.map(p=>p.index)),span=hi-lo||1,start=Date.parse(d.dates[0]),end=Date.parse(d.dates.at(-1));
  const axisDay=day=>{const t=Date.parse(String(day)+'T12:00:00Z');return Number.isFinite(t)?new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):String(day||'');};
  const sharedSpan=axisDay(d.dates[0])+' → '+axisDay(d.dates.at(-1));
  message('v3-chart-status',(d.notice?d.notice+' · ':'')+'Shared closes '+sharedSpan+' · missing peer dates stay blank');
  const series=d.rows.map((r,i)=>{let prev=null;const path=r.points.map(p=>{const t=Date.parse(p.date),x=28+(t-start)/(end-start||1)*844,y=20+(hi-p.index)/span*200,m=!prev||t-prev>4*86400000;prev=t;return (m?'M':'L')+x.toFixed(2)+','+y.toFixed(2)}).join(' ');return '<path d="'+path+'" class="v3-line v3-line-'+i+'"/>'}).join('');$('v3-chart-output').innerHTML='<div class="v3-legend">'+d.rows.map((r,i)=>'<span class="v3-series-'+i+'">'+esc(r.symbol)+' · '+((r.points.at(-1).index-100)).toFixed(2)+'% price-series change</span>').join('')+'</div><p>'+esc(d.coverage&&typeof ChartResearch!=='undefined'?ChartResearch.describeCoverage(d.coverage):'')+'</p><svg viewBox="0 0 900 270" role="img" aria-label="Matched-date price comparison, rebased to one hundred"><line x1="28" x2="872" y1="'+(20+(hi-100)/span*200)+'" y2="'+(20+(hi-100)/span*200)+'" class="v3-grid-line"/>'+series+'<text x="28" y="260">'+esc(axisDay(d.dates[0]))+'</text><text x="872" y="260" text-anchor="end">'+esc(axisDay(d.dates.at(-1)))+'</text></svg>';
 }catch(e){message('v3-chart-status',e.message)}}
 async function capMap(){try{const d=await request('/api/screener?symbols='+encodeURIComponent(E.watch.join(',')));const now=Date.now(),rows=d.rows.filter(r=>E.watch.includes(r.symbol)&&r.marketCapCurrency==='USD'&&finite(r.marketCapMillions)&&r.marketCapMillions>0&&finite(r.marketCapFetchedAt)&&now-r.marketCapFetchedAt<=30*86400000);const boxes=V3Math.treemap(rows.map(r=>({...r,value:r.marketCapMillions})));message('v3-cap-status',boxes.length+' of '+E.watch.length+' watched companies have a usable USD cap profile up to 30 days old. Area represents this covered subset only; valuation timestamps may differ.');
  $('v3-cap-map').innerHTML=boxes.length?'<svg viewBox="0 0 1000 360" role="img" aria-label="Area map proportional to saved company market capitalization">'+boxes.map(b=>{const tone=finite(b.change)&&finite(b.quoteTime)&&now-b.quoteTime<=3*86400000?(b.change>0?'up':b.change<0?'down':'flat'):'unknown';return '<g role="button" tabindex="0" data-v3-stock="'+esc(b.symbol)+'" aria-label="'+esc(b.name)+' · cap '+compact(b.value*1e6)+'"><rect x="'+(b.x+2)+'" y="'+(b.y+2)+'" width="'+Math.max(0,b.w-4)+'" height="'+Math.max(0,b.h-4)+'" rx="10" class="v3-cap-'+tone+'"/><title>'+esc(b.symbol+' · '+b.name+' · '+compact(b.value*1e6)+' USD cap · profile retrieved '+stamp(b.marketCapFetchedAt))+'</title>'+(b.w>80&&b.h>45?'<text x="'+(b.x+15)+'" y="'+(b.y+29)+'">'+esc(b.symbol)+'</text>':'')+'</g>'}).join('')+'</svg>':'<p>Open and refresh company profiles to save genuine market-cap figures. No default weights are assigned.</p>';
  $('v3-cap-sources').innerHTML='<table><thead><tr><th>Company</th><th>Cap · USD</th><th>Source retrieval</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.symbol)+'</td><td>'+money(r.marketCapMillions*1e6)+'</td><td>'+stamp(r.marketCapFetchedAt)+' · '+link(r.profileUrl,'Finnhub profile')+'</td></tr>').join('')+'</tbody></table>';
 }catch(e){message('v3-cap-status',e.message)}}
 function startReport(){const b=selectedBook(),sym=$('company-select').value||E.selected,p=b?.annual?.at(-1);if(!p){message('v3-statement-status','Load a supported annual statement book first.');return}const current=reportGetEditor();if(current.title)reportSave();reportReset();const metrics=Object.entries(p.metrics).filter(([,f])=>finite(f?.value));reportFillEditor({symbol:sym,title:sym+' · sourced financial research',status:'Draft',financial:'Reported '+b.taxonomy+' · '+b.currency+' · '+p.start+' to '+p.end+'\n'+metrics.map(([k,f])=>(b.labels[k]||k)+': '+money(f.value,b.currency)+'; '+f.tag+'; filed '+f.filed).join('\n'),sources:[...new Set(metrics.map(([,f])=>f.url).filter(Boolean))].join('\n'),risks:'Review accounting definitions, missing statement lines, revisions, company risks and alternative explanations. These sourced figures alone do not establish a valuation or investment conclusion.'});changeView('reports')}
 async function open(view){if(ready)await ready;if(view==='home')home();if(view==='portfolio')renderPortfolio();if(view==='calendar')calendar();if(view==='company')readStatements();if(view==='markets')listings();if(view==='screener')screen();if(view==='macro')macro();if(view==='sources')sources()}
 function bind(){
  document.addEventListener('click',async e=>{
   const target=e.target.closest('[data-v3-view]');if(target){changeView(target.dataset.v3View);return}
   const stock=e.target.closest('[data-v3-stock]');if(stock){const sym=stock.dataset.v3Stock;openStock(sym);return}
   const add=e.target.closest('[data-v3-add-stock]');if(add){const sym=add.dataset.v3AddStock;if(!E.watch.includes(sym))addStock(sym,add.dataset.name);else openStock(sym);listings();return}
   const move=e.target.closest('[data-v3-move]');if(move&&state){const order=[...state.home.order],i=order.indexOf(move.dataset.v3Move),j=i+Number(move.dataset.step);if(j>=0&&j<order.length){[order[i],order[j]]=[order[j],order[i]];action('home',{home:{...state.home,order}},'v3-global-status')}return}
   for(const [attribute,kind,key] of [['data-v3-remove-ledger','ledger.remove','id'],['data-v3-remove-event','event.remove','id'],['data-v3-remove-statement','statement.remove','id'],['data-v3-remove-checkpoint','checkpoint.remove','date']]){const b=e.target.closest('['+attribute+']');if(b){action(kind,{[key]:b.getAttribute(attribute)},kind.startsWith('event')?'v3-event-status':kind.startsWith('statement')?'v3-statement-status':'v3-p-status');return}}
   const edit=e.target.closest('[data-v3-edit-event]');if(edit){const r=state.events.find(x=>x.id===edit.dataset.v3EditEvent),form=$('v3-event-form');if(r){for(const key of ['id','title','symbol','date','time','zone','status','source','note'])form.elements[key].value=r[key]||'';form.closest('details').open=true;form.elements.title.focus()}return}
   const macroButton=e.target.closest('[data-v3-macro]');if(macroButton){macroButton.disabled=true;message('v3-macro-status','Requesting '+macroButton.dataset.v3Macro+' from its public source…');try{await request('/api/v3/macro-refresh',{id:macroButton.dataset.v3Macro});await macro();message('v3-macro-status','Series updated or reused from its six-hour cache. Observation dates remain visible.')}catch(error){message('v3-macro-status',error.message)}finally{macroButton.disabled=false}}
  });
  document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('g[data-v3-stock]')){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))}});
  document.addEventListener('change',e=>{if(e.target.matches('[data-v3-module]')&&state){const hidden=[...$('v3-layout-controls').querySelectorAll('input:not(:checked)')].map(x=>x.dataset.v3Module);action('home',{home:{...state.home,hidden}},'v3-global-status')}});
  document.addEventListener('submit',e=>{if(e.target.id==='v3-focus-form'){e.preventDefault();action('focus',{text:new FormData(e.target).get('text')},'v3-global-status')}});
  $('v3-ledger-kind').addEventListener('change',toggleLedger);
  for(const id of ['v3-ledger-form','v3-mark-form']){const form=$(id);form.elements.currency?.addEventListener('change',()=>{const usd=form.elements.currency.value==='USD';form.elements.fx.value=usd?'1':'';form.elements.fxSource.required=!usd;if(usd)form.elements.fxSource.value=''});}
  $('v3-ledger-form').addEventListener('submit',async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.target));for(const key of ['amount','quantity','price','fee','fx','ratio'])if(data[key]!=='')data[key]=Number(data[key]);if(await action('ledger.add',{event:{...data,id:uid()}}))e.target.elements.note.value=''});
  $('v3-mark-form').addEventListener('submit',e=>{e.preventDefault();const m=Object.fromEntries(new FormData(e.target));m.price=Number(m.price);m.fx=Number(m.fx);action('mark.add',{mark:m})});
  $('v3-checkpoint').addEventListener('submit',e=>{e.preventDefault();action('checkpoint.add',{date:e.target.elements.date.value})});
  $('v3-benchmark').addEventListener('submit',e=>{e.preventDefault();action('benchmark',{symbol:e.target.elements.symbol.value})});
  $('v3-legacy-import').addEventListener('submit',e=>{e.preventDefault();action('legacy.import',{date:e.target.elements.date.value,portfolio:savedJSON('md-reborn-portfolio',{})})});
  $('v3-use-quotes').addEventListener('click',async()=>{if(busy||!state){message('v3-p-status','Your workspace is loading or another save is running.');return}busy=true;try{const before=localStorage.getItem(KEY),latest=before?JSON.parse(before):state;const d=await request('/api/v3/marks-from-quotes',{state:latest});const checked=await request('/api/v3/calculate',{state:d.state});if(localStorage.getItem(KEY)!==before)throw Error('Workspace changed in another window. Retry after reviewing it.');accept(checked);renderPortfolio();message('v3-p-status',d.added.length+' marks added. '+d.notice)}catch(e){message('v3-p-status',e.message)}finally{busy=false}});
  $('v3-p-export').addEventListener('click',()=>{if(state)download('MarketDesk-V3-practice-ledger.json',JSON.stringify({format:'MarketDesk-V3-Practice',version:3,ledger:state.ledger,marks:state.marks,checkpoints:state.checkpoints,benchmark:state.benchmark},null,2))});
  $('v3-event-form').addEventListener('submit',async e=>{e.preventDefault();const item=Object.fromEntries(new FormData(e.target));item.id=item.id||uid();if(await action('event.add',{event:item},'v3-event-status')){e.target.reset();e.target.elements.date.value=today()}});
  for(const id of ['v3-event-range','v3-event-search','v3-event-watch'])$(id)?.addEventListener(id.endsWith('search')?'input':'change',calendar);
  $('v3-event-list')?.addEventListener('click',event=>{
    const btn=event.target.closest('[data-select]');
    if(!btn)return;
    const sym=String(btn.dataset.select||'').toUpperCase();
    if(!sym)return;
    if(typeof openStock==='function')openStock(sym);
    else if(typeof setSelected==='function'){setSelected(sym);if(typeof changeView==='function')changeView('overview');}
  });
  $('v3-earnings-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{const d=await request('/api/v3/events-refresh',{symbol:e.target.elements.symbol.value.toUpperCase()});message('v3-event-status',d.events.length+' provider dates saved. '+d.notice);calendar()}catch(error){message('v3-event-status',error.message+' Earlier saved or personal events remain unchanged.')}finally{b.disabled=false}});
  $('v3-events-export').addEventListener('click',async()=>{try{const d=await request('/api/v3/events-export',{state});download('MarketDesk-company-calendar.ics',d.ics,'text/calendar;charset=utf-8')}catch(e){message('v3-event-status',e.message)}});
  for(const id of ['v3-statement-book','v3-statement-group','v3-statement-period'])$(id).addEventListener('change',renderStatements);
  $('company-select').addEventListener('change',readStatements);window.addEventListener('marketdesk:accounts-updated',readStatements);
  $('v3-refresh-statements').addEventListener('click',async e=>{e.target.disabled=true;try{await request('/api/financials/refresh',{symbol:$('company-select').value||E.selected});await readStatements();if(typeof FinancialHealth!=='undefined')FinancialHealth.load();message('v3-statement-status','Expanded SEC accounts updated. Review exact dates, basis and coverage.')}catch(error){message('v3-statement-status',error.message)}finally{e.target.disabled=false}});
  $('v3-statement-export').addEventListener('click',()=>{if(accountData)download('MarketDesk-'+accountData.symbol+'-statement-research.json',JSON.stringify({...accountData,manualRows:state.manualStatements.filter(r=>r.symbol===accountData.symbol)},null,2))});$('v3-statement-report').addEventListener('click',startReport);
  $('v3-statement-form').addEventListener('submit',e=>{e.preventDefault();const row=Object.fromEntries(new FormData(e.target));row.value=Number(row.value);row.id=uid();row.symbol=$('company-select').value||E.selected;action('statement.add',{row},'v3-statement-status')});
  $('v3-statement-csv').addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;if(!/\.csv$/i.test(file.name)||file.size>600000){message('v3-statement-status','Choose a CSV under 600 KB.');return}try{if(busy)return;busy=true;const d=await request('/api/v3/calculate',{state,action:'statement.import',symbol:$('company-select').value||E.selected,csv:await file.text()});accept(d);renderManual();message('v3-statement-status','Custom rows imported separately as unverified research.')}catch(error){message('v3-statement-status',error.message)}finally{busy=false;e.target.value=''}});
  let timer; $('v3-listing-search').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(listings,250)});
  $('v3-listing-refresh').addEventListener('click',async e=>{e.target.disabled=true;message('v3-listing-status','Requesting the official SEC ticker directory…');try{await request('/api/v3/listings-refresh',{});await listings()}catch(error){message('v3-listing-status',error.message+' The curated offline directory is still available.')}finally{e.target.disabled=false}});
  $('v3-screen-read').addEventListener('click',screen);for(const id of ['v3-screen-growth','v3-screen-margin','v3-screen-profit'])$(id).addEventListener('input',renderScreen);
  $('v3-screen-export').addEventListener('click',()=>{const q=x=>{let s=String(x??'');if(typeof x==='string'&&/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};const rows=filteredScreen();download('MarketDesk-saved-accounts-screen.csv',[['symbol','name','currency','start','end','revenue','profit','margin_pct','growth_pct','source'],...rows.map(r=>[r.symbol,r.name,r.currency,r.start,r.end,r.revenue,r.profit,r.margin,r.growth,r.source])].map(r=>r.map(q).join(',')).join('\r\n'),'text/csv')});
  $('v3-valuation-form').addEventListener('submit',async e=>{e.preventDefault();try{const d=await request('/api/v3/valuation-source?symbol='+encodeURIComponent(e.target.elements.symbol.value.toUpperCase()));$('v3-valuation-output').innerHTML=d.status==='ok'?'<p>'+esc(d.symbol)+' · '+esc(d.start)+' → '+esc(d.end)+' · '+esc(d.taxonomy)+' · '+esc(d.currency)+'</p><div class="v3-metrics"><article class="v3-metric"><span>Cash from operations</span><strong>'+compact(d.operatingCash?.value,d.currency)+'</strong></article><article class="v3-metric"><span>Purchases of PPE</span><strong>'+compact(d.capex?.value,d.currency)+'</strong></article><article class="v3-metric"><span>Calculated cash-flow proxy</span><strong>'+compact(d.cashFlowProxy,d.currency)+'</strong></article></div><p class="v3-note">'+esc(d.notice)+'</p><details><summary>Exact inputs and sources</summary>'+inputs(d.operatingCash)+inputs(d.capex)+'</details>':'<p>'+esc(d.notice)+'</p>'}catch(error){$('v3-valuation-output').textContent=error.message}});
  $('v3-chart-compare').addEventListener('click',chartCompare);$('v3-cap-read').addEventListener('click',capMap);
  // Keep journey chart in sync with the shared company pickers (one compare path).
  ['compare-a','compare-b','compare-c'].forEach(id=>{
    $(id)?.addEventListener('change',()=>{if(E.view==='comparison')chartCompare();});
  });
 }
 function setup(){mount();bind();ready=loadState();window.addEventListener('marketdesk:workspace-restored',()=>{ready=loadState()});window.addEventListener('storage',e=>{if(e.key===KEY&&!busy)ready=loadState().then(()=>window.dispatchEvent(new Event('marketdesk:v3-saved')))});setInterval(()=>{if(document.visibilityState==='visible'&&E.view==='home'&&!busy)home()},30000)}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else setup();
 return {open,readStatements,renderStatements,renderPortfolio,chartCompare,whenReady:()=>ready,workspace:()=>state?JSON.parse(JSON.stringify(state)):null,update:action};
})();
