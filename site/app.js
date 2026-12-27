/* Market Desk Reborn — real-data-only UI, no third-party JS packages. */
'use strict';
const $ = (id) => document.getElementById(id);
const escapeHtml = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DEFAULT_STOCKS = ['AAPL','NVDA','MSFT','GOOGL','AMZN','META','TSLA','AMD','PLTR','JPM','KO','DIS','NFLX','BA','TSM','TTWO'];
const STOCK_NAMES = {TTWO:'Take-Two Interactive',AAPL:'Apple',NVDA:'NVIDIA',MSFT:'Microsoft',GOOGL:'Alphabet',AMZN:'Amazon',META:'Meta Platforms',TSLA:'Tesla',AMD:'AMD',PLTR:'Palantir',JPM:'JPMorgan',KO:'Coca-Cola',DIS:'Disney',NFLX:'Netflix',BA:'Boeing',TSM:'Taiwan Semiconductor','BRK.B':'Berkshire Hathaway',V:'Visa',MA:'Mastercard',WMT:'Walmart',INTC:'Intel'};
// Curated listings ship in /stock-directory.json (cacheable, not in app.js).
// Deferred until Search / Stock Browser / look43 need it — not on cold Overview.
let STOCK_DIRECTORY = Object.freeze([]);
let DIRECTORY_BY_SYMBOL = Object.freeze({});
let stockDirectoryReady = null;
let stockDirectoryLoaded = false;
let stockDirectoryError = null;
function applyStockDirectory(rows) {
  STOCK_DIRECTORY = Object.freeze(Array.isArray(rows) ? rows : []);
  DIRECTORY_BY_SYMBOL = Object.freeze(Object.fromEntries(STOCK_DIRECTORY.map(x => [x.symbol, x])));
  Object.assign(STOCK_NAMES, Object.fromEntries(STOCK_DIRECTORY.map(x => [x.symbol, x.name])));
  stockDirectoryLoaded = true;
  stockDirectoryError = null;
  return STOCK_DIRECTORY;
}
function loadStockDirectory() {
  if (stockDirectoryLoaded) return Promise.resolve(STOCK_DIRECTORY);
  if (!stockDirectoryReady) {
    stockDirectoryError = null;
    stockDirectoryReady = fetch('/stock-directory.json', { cache: 'force-cache' })
      .then(r => { if (!r.ok) throw new Error('Stock directory could not be loaded.'); return r.json(); })
      .then(rows => {
        // Empty or non-array must not mark a sticky success that Look43 confuses with "not loaded".
        if (!Array.isArray(rows)) throw new Error('Stock directory response was malformed.');
        if (!rows.length) throw new Error('Stock directory was empty.');
        applyStockDirectory(rows);
        refreshStockDirectoryUi();
        return STOCK_DIRECTORY;
      })
      .catch(err => {
        stockDirectoryReady = null;
        stockDirectoryLoaded = false;
        stockDirectoryError = err;
        refreshStockDirectoryUi();
        throw err;
      });
  }
  return stockDirectoryReady;
}
async function fetchListingsRows(){
  try{
    if(window.MarketDeskHost?.ensureListingsIndex){
      const data=await window.MarketDeskHost.ensureListingsIndex();
      return Array.isArray(data?.rows)?data.rows:null;
    }
    const res=await fetch('/listings-index.json',{credentials:'same-origin',cache:'force-cache'});
    if(!res.ok)return null;
    const data=await res.json();
    return Array.isArray(data?.rows)?data.rows:null;
  }catch{return null}
}
async function resolveRequestedCompanySymbol(raw){
  const sym=String(raw||'').trim().toUpperCase();
  if(!safeSymbol(sym))return {kind:'invalid',sym,raw:String(raw||'').trim()};
  await loadStockDirectory().catch(()=>{});
  if(Object.hasOwn(DIRECTORY_BY_SYMBOL,sym))return {kind:'ok',sym,name:DIRECTORY_BY_SYMBOL[sym].name};
  const rows=await fetchListingsRows();
  const listing=rows?.find(row=>row.symbol===sym);
  if(listing)return {kind:'ok',sym,name:String(listing.name||sym).slice(0,110),listingOnly:true};
  return {kind:'unknown',sym};
}
function companyDeepLinkNotice(resolved,raw){
  const label=resolved.kind==='invalid'?String(raw||'').trim():resolved.sym;
  return resolved.kind==='invalid'
    ?`“${label}” is not a valid ticker symbol. Showing your saved watchlist instead.`
    :`${resolved.sym} is not in this demo’s saved company list. Listing discovery does not include bundled prices — showing your saved watchlist instead.`;
}
function rebuildDirectoryCategories() {
  const select = $('directory-category');
  if (!select) return;
  const current = select.value || 'All';
  select.innerHTML = '';
  const all = document.createElement('option');
  all.value = 'All';
  all.textContent = 'All categories';
  select.appendChild(all);
  for (const name of [...new Set(STOCK_DIRECTORY.map(x => x.category))]) {
    const op = document.createElement('option');
    op.value = name;
    op.textContent = name;
    select.appendChild(op);
  }
  if ([...select.options].some(op => op.value === current)) select.value = current;
}
function refreshStockDirectoryUi() {
  const status = $('directory-status');
  if (status) {
    if (stockDirectoryError) {
      status.innerHTML =
        'Curated directory could not be loaded. <button type="button" class="link-btn" id="directory-retry">Retry</button>';
      $('directory-retry')?.addEventListener('click', () => {
        status.textContent = 'Retrying curated directory…';
        loadStockDirectory().catch(() => {});
      });
    } else if (!stockDirectoryLoaded && stockDirectoryReady) {
      status.textContent = 'Loading curated directory…';
    } else {
      status.textContent = '';
    }
  }
  if (stockDirectoryLoaded) {
    rebuildDirectoryCategories();
    directoryRenderKey = '';
    renderStockDirectory();
  }
}

const E = {quotes:new Map(), quoteFailures:new Map(), quoteChecks:new Map(), trades:new Map(), subscribed:new Set(), names:{...STOCK_NAMES}, watch:[], view:'overview',selected:'AAPL',range:'1Y',chartPoints:[],chartSource:'',chartDomain:null,savedSession:false,chartForecast:null,forecastEnabled:true,forecastNews:new Map(),forecastPinned:[],chartHover:null,chartUpdating:false,chartStale:false,compareSymbol:'',comparePoints:[],compareSource:'',keyStatsSymbol:'', ws:null,wsOpen:false, verifiedAt:0, wsRetry:0, wsRetryTimer:null, wsManualClose:false, key:'', configured:false, massiveConfigured:false, news:null, newsMeta:null, newsFilter:'all', fundamentals:new Map(), candles:new Map(), notes:[], refreshStep:0, busy:false, fetching:false, lastQuoteError:'', lastHistoryStatus:'', lastCandleError:'', tooltip:'', probe:null, probing:false, wsError:'', lastGoodQuoteAt:0,lastQuoteRefreshAt:0,storageError:'',workspaceWarning:'',droppedTicks:0,demoMode:Boolean(typeof MarketDeskHost!=='undefined'&&MarketDeskHost.demoMode)};
/** Recent daily closes for sparklines — snapshot first, then any cached candle series. No invented ticks. */
function sparkCloses(sym,n=48){
  const want=String(sym||'').toUpperCase();
  if(!want)return[];
  const bars=window.MarketDeskHost?.snapshot?.dailyBars?.[want];
  if(bars?.c?.length)return bars.c.slice(-n).map(Number).filter(Number.isFinite);
  for(const [key,state] of E.candles){
    if(!(String(key)===want||String(key).startsWith(want+'|')))continue;
    const pts=Array.isArray(state?.points)?state.points:[];
    if(pts.length>2)return pts.slice(-n).map(p=>Number(p.p)).filter(Number.isFinite);
  }
  return[];
}
function sparklineSVG(closes){
  if(!closes||closes.length<2)return'<span class="spark-empty" aria-hidden="true"></span>';
  const w=72,h=28,min=Math.min(...closes),max=Math.max(...closes),span=Math.max(max-min,max*0.002,0.01);
  const pts=closes.map((p,i)=>{
    const x=(i/(closes.length-1))*w;
    const y=h-((p-min)/span)*(h-4)-2;
    return x.toFixed(1)+','+y.toFixed(1);
  }).join(' ');
  const up=closes[closes.length-1]>=closes[0];
  return `<svg class="sparkline ${up?'up':'down'}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><polyline fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="${pts}"/></svg>`;
}
function fmtMarketCap(millions,currency){
  const n=Number(millions);if(!Number.isFinite(n)||n<=0)return'Unavailable';
  const code=String(currency||'USD').toUpperCase();
  const prefix=code==='USD'?'$':code+' ';
  const bn=n/1000;
  if(bn>=1000)return prefix+(bn/1000).toFixed(2)+'tn';
  if(bn>=1)return prefix+bn.toFixed(2)+'bn';
  return prefix+n.toFixed(0)+'m';
}
function fmtChartStamp(ms,range){
  if(!(Number.isFinite(ms)&&ms>0))return'Unavailable';
  const daily=!range||!['1H','1D'].includes(range);
  if(daily)return new Date(ms).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'})+' UTC';
  return new Date(ms).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
}
function rangeBar52(sym,hi,lo,last){
  const high=Number(hi),low=Number(lo),price=Number(last);
  if(!(high>low)||!Number.isFinite(price))return'';
  const pct=Math.max(0,Math.min(1,(price-low)/(high-low)));
  return `<div class="overview-range52" role="img" aria-label="Last price position in 52-week range"><span class="overview-range52-lo">${escapeHtml(fmtUnit(sym,low))}</span><span class="overview-range52-track"><i style="left:${(pct*100).toFixed(1)}%"></i></span><span class="overview-range52-hi">${escapeHtml(fmtUnit(sym,high))}</span></div>`;
}
function keyStatsHonesty(){
  if(E.demoMode||window.MarketDeskHost?.demoMode){
    const asOf=window.MarketDeskHost?.snapshotGenerated||window.MarketDeskHost?.label||'';
    const day=(String(asOf).match(/(\d{4}-\d{2}-\d{2})/)||[])[1];
    // Public host can show LIVE·CACHED quotes while fundamentals stay bundled.
    // Keep the as-of chip about key stats — never imply the live quote is DEMO.
    const live=window.MarketDeskHost?.quoteSource==='live';
    if(live)return day?('KEY STATS · DEMO BUNDLE · AS OF '+day):'KEY STATS · DEMO BUNDLE';
    return day?('SNAPSHOT · DEMO DATA · AS OF '+day):'SNAPSHOT · DEMO DATA';
  }
  const badge=typeof quoteModeBadge==='function'?quoteModeBadge(E.selected):null;
  return badge?.text||'LIVE·CACHED / RECORDED';
}
function renderKeyStats(sym,data){
  const pane=$('overview-key-stats');if(!pane)return;
  if(!sym){pane.innerHTML='<div class="overview-key-stats-empty">Choose a stock to see key statistics.</div>';return}
  if(!data){pane.innerHTML='<div class="overview-key-stats-empty">Loading key stats…</div>';return}
  const p=data.profile||{},m=data.metrics?.metric||{};
  const pe=m.peBasicExclExtraTTM??m.peTTM;
  const last=quoteFor(sym)?.p;
  const cells=[
    ['Market cap',p.marketCapitalization?fmtMarketCap(p.marketCapitalization,p.currency||'USD'):'Unavailable'],
    ['P/E (TTM)',pe==null||pe===''?'Unavailable':Number(pe).toFixed(1)+'×'],
    ['52-week high',m['52WeekHigh']!=null?fmtUnit(sym,m['52WeekHigh']):'Unavailable'],
    ['52-week low',m['52WeekLow']!=null?fmtUnit(sym,m['52WeekLow']):'Unavailable'],
    ['Rev. growth',m.revenueGrowthTTMYoy==null||m.revenueGrowthTTMYoy===''?'Unavailable':(Number(m.revenueGrowthTTMYoy)>=0?'+':'')+Number(m.revenueGrowthTTMYoy).toFixed(1)+'%'],
    ['Net margin',m.netProfitMarginTTM==null||m.netProfitMarginTTM===''?'Unavailable':Number(m.netProfitMarginTTM).toFixed(1)+'%'],
    ['Industry',p.finnhubIndustry||'Unavailable']
  ];
  // Honesty lives once in the as-of chip — avoid a truncated duplicate "Honesty" cell (#82).
  const honesty=(E.demoMode||window.MarketDeskHost?.demoMode)?keyStatsHonesty():(data.label||keyStatsHonesty());
  const note=data.demoMode
    ? 'These figures come from the demo snapshot. The 52-week range uses saved daily bars. Updating the quote leaves these figures unchanged.'
    : 'The market cap is provider-reported and may lag the latest quote.';
  const range=rangeBar52(sym,m['52WeekHigh'],m['52WeekLow'],last);
  pane.innerHTML=`<div class="overview-key-stats-head"><span class="section-tag">KEY STATS</span><span class="overview-key-stats-asof" title="${escapeHtml(honesty)}">${escapeHtml(honesty)}</span></div><div class="overview-key-stats-grid">${cells.map(([label,value])=>`<div class="overview-key-stat"><span>${escapeHtml(label)}</span><strong title="${escapeHtml(String(value))}">${escapeHtml(String(value))}</strong></div>`).join('')}</div>${range}<p class="overview-key-stats-note">${note}${data.metrics_error?' '+escapeHtml(data.metrics_error):''}</p>`;
}
async function loadKeyStats(sym){
  const want=String(sym||E.selected||'').toUpperCase();
  const pane=$('overview-key-stats');
  if(!want){renderKeyStats('',null);return}
  E.keyStatsSymbol=want;
  if(E.fundamentals.has(want)){renderKeyStats(want,E.fundamentals.get(want));return}
  if(pane)pane.innerHTML='<div class="overview-key-stats-empty">Loading key stats…</div>';
  try{
    if(!E.configured&&!E.demoMode&&!window.MarketDeskHost?.demoMode){
      renderKeyStats(want,{profile:{},metrics:{metric:{}},metrics_error:'Connect Finnhub on your Mac, or open the public DEMO host.',label:'NOT CONFIGURED'});
      return;
    }
    const data=await api('/api/company?symbol='+encodeURIComponent(want));
    if(E.keyStatsSymbol!==want)return;
    data.retrievedAt=Number(data.retrieved_at)||Date.now();
    E.fundamentals.set(want,data);
    if(data.profile?.name)E.names[want]=data.profile.name;
    renderKeyStats(want,data);
  }catch(err){
    if(E.keyStatsSymbol===want)renderKeyStats(want,{profile:{},metrics:{metric:{}},metrics_error:err.message,label:'UNAVAILABLE'});
  }
}
function fillComparePicker(){
  const sel=$('chart-compare-symbol');if(!sel)return;
  const prev=E.compareSymbol||sel.value||'';
  const options=['<option value="">Off</option>'].concat(
    (E.watch||[]).filter(s=>s&&s!==E.selected).map(s=>`<option value="${escapeHtml(s)}">${escapeHtml(s)} · ${escapeHtml(safeName(s))}</option>`)
  );
  sel.innerHTML=options.join('');
  sel.value=(E.watch||[]).includes(prev)&&prev!==E.selected?prev:'';
  E.compareSymbol=sel.value||'';
}
async function loadCompareSeries(){
  const sym=String(E.compareSymbol||'').toUpperCase();
  if(!sym||['1H','1D'].includes(E.range)){E.comparePoints=[];E.compareSource='';return}
  try{
    const state=await historicalFor(sym,E.range,true,false);
    if(E.compareSymbol!==sym)return;
    const pts=Array.isArray(state?.points)?state.points.filter(p=>Number.isFinite(p.t)&&Number.isFinite(p.p)):[];
    const from=E.chartDomain?.from||(E.chartPoints[0]?.t);
    const to=E.chartDomain?.to||(E.chartPoints.at?.(-1)?.t);
    E.comparePoints=pts.filter(p=>(!from||p.t>=from)&&(!to||p.t<=to));
    E.compareSource=state?.label||state?.source||(E.demoMode?'SNAPSHOT · DEMO DATA':'RECORDED CLOSES');
  }catch{
    if(E.compareSymbol===sym){E.comparePoints=[];E.compareSource='Compare history unavailable';}
  }
}
function exportChartCsv(){
  const points=(E.chartPoints||[]).filter(p=>Number.isFinite(p.t)&&Number.isFinite(p.p));
  if(points.length<1){toast('No plotted prices to export for this range.');return}
  const last=points.at(-1);
  const asOf=last?.t?new Date(last.t).toISOString().slice(0,10):'';
  const honesty=(E.chartSource||keyStatsHonesty()).replace(/[\r\n]+/g,' ');
  const lines=[
    '# Market Desk chart export',
    '# symbol='+E.selected,
    '# range='+E.range,
    '# honesty='+honesty,
    '# asOf='+asOf,
    '# notice=Displayed points only. Not a full vendor history dump. Missing sessions stay missing.',
    'date,close'
  ];
  for(const p of points){
    lines.push(new Date(p.t).toISOString().slice(0,10)+','+Number(p.p));
  }
  const blob=new Blob([lines.join('\n')+'\n'],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;a.download='MarketDesk-'+E.selected+'-'+E.range+'-'+asOf+'.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
  toast('Exported '+points.length+' plotted closes · '+honesty);
}
function chartWrapEl(){return document.querySelector('#main-chart-panel .chart-wrap')||document.querySelector('.chart-wrap')}
function setChartUpdating(on,message){
  E.chartUpdating=Boolean(on);
  const wrap=chartWrapEl();
  if(wrap){
    wrap.classList.toggle('is-updating',E.chartUpdating);
    wrap.setAttribute('aria-busy',E.chartUpdating?'true':'false');
  }
  if(on&&message){
    const cov=$('chart-data-coverage');
    if(cov)cov.textContent=message;
  }
}
function pulseChartSeriesSwap(){
  if(window.Chart43?.reduced?.())return;
  const wrap=chartWrapEl();
  if(!wrap||document.body?.dataset?.motion==='off')return;
  wrap.classList.remove('series-swap');
  void wrap.offsetWidth;
  wrap.classList.add('series-swap');
  clearTimeout(pulseChartSeriesSwap._t);
  pulseChartSeriesSwap._t=setTimeout(()=>wrap.classList.remove('series-swap'),320);
}
// Company aliases identify the listed parent; they are not separate securities.
const STOCK_ALIASES = {TTWO:['Take Two','Take-Two','Take Two Interactive','Rockstar','Rockstar Games','GTA','GTA VI','GTA 6','Grand Theft Auto','Grand Theft Auto VI','Grand Theft Auto 6']};
function localStockMatches(query){
 const normal=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');const q=normal(query);if(!q)return [];
 const rank=s=>normal(s)===q?0:normal(s).startsWith(q)?1:2;
 return Object.entries({...STOCK_NAMES,...E.names}).filter(([symbol,name])=>[symbol,name,...(STOCK_ALIASES[symbol]||[])].some(x=>normal(x).includes(q)))
 .sort(([a],[b])=>rank(a)-rank(b)||a.localeCompare(b))
 .map(([symbol,description])=>({symbol,description,type:symbol==='TTWO'?'Listed parent of Rockstar Games · Nasdaq · USD':DIRECTORY_BY_SYMBOL[symbol]?DIRECTORY_BY_SYMBOL[symbol].category+' · '+DIRECTORY_BY_SYMBOL[symbol].exchange+' · USD':'Known company',displaySymbol:symbol})).slice(0,18);
}
let directoryPage=0,directoryRenderKey='';
function directoryMatches(query='',category='All'){
 const q=String(query).trim().toUpperCase();const aliasSymbols=new Set(q?localStockMatches(q).map(x=>x.symbol):[]);
 return STOCK_DIRECTORY.filter(x=>(category==='All'||x.category===category)&&(!q||aliasSymbols.has(x.symbol)||[x.symbol,x.name,x.listingName,x.category].some(v=>v.toUpperCase().includes(q))));
}
function renderStockDirectory(){
 const grid=$('directory-results');if(!grid)return;
 const query=$('directory-search').value,category=$('directory-category').value||'All',rows=directoryMatches(query,category),size=18;
 directoryPage=Math.max(0,Math.min(directoryPage,Math.max(0,Math.ceil(rows.length/size)-1)));
 const renderKey=JSON.stringify([query,category,directoryPage,E.watch]);if(renderKey===directoryRenderKey)return;directoryRenderKey=renderKey;
 const shown=rows.slice(directoryPage*size,(directoryPage+1)*size);
 $('directory-count').textContent=rows.length+' matching stocks · '+STOCK_DIRECTORY.length+' in the directory';
 grid.innerHTML=shown.length?shown.map(x=>`<article class="directory-stock"><div><strong>${escapeHtml(x.symbol)}</strong><h3>${escapeHtml(x.name)}</h3><p>${escapeHtml(x.category)} · ${escapeHtml(x.exchange)} · USD${x.depositary?' · depositary shares':''}</p></div><button type="button" class="ghost-btn" data-select="${escapeHtml(x.symbol)}">Open chart ↗</button><button type="button" class="link-btn" data-add="${escapeHtml(x.symbol)}" data-name="${escapeHtml(x.name)}">${E.watch.includes(x.symbol)?'Following':'+ Follow'}</button></article>`).join(''):'<p>No matches. Try another name or category, or use the Finnhub search below.</p>';
 $('directory-page').textContent='Page '+(directoryPage+1)+' of '+Math.max(1,Math.ceil(rows.length/size));
 $('directory-prev').disabled=directoryPage===0;$('directory-next').disabled=(directoryPage+1)*size>=rows.length;
}
function setupStockDirectory(){
 const select=$('directory-category');if(!select)return;
 rebuildDirectoryCategories();
 const reset=()=>{directoryPage=0;renderStockDirectory();};select.addEventListener('change',reset);$('directory-search').addEventListener('input',reset);
 $('directory-prev').addEventListener('click',()=>{directoryPage--;renderStockDirectory();});$('directory-next').addEventListener('click',()=>{directoryPage++;renderStockDirectory();});
 refreshStockDirectoryUi();
 renderStockDirectory();
}

let marketTab='watch',marketRowsKey='',nextQuoteCycleAt=0,watchSort={key:'watch',dir:1};
const QUOTE_CYCLE_MS=25000;
/** Client batch size — stays under serverless MAX_SYMBOLS (16) and free Finnhub pacing. */
const QUOTE_BATCH_SIZE=8;
const PUBLIC_QUOTE_MAX=16;
function publicLiveQuotes(){return Boolean(E.demoMode&&window.MarketDeskHost?.quoteSource==='live')}
function watchQuoteMix(){
  let live=0,snapshot=0,stale=0,missing=0;
  const onLive=publicLiveQuotes();
  for(const sym of E.watch){
    const q=quoteFor(sym),item=E.quotes.get(sym);
    if(!q){missing+=1;continue;}
    if(q.stale||q.type==='stale'){stale+=1;continue;}
    if(onLive&&item&&!item.demoMode&&item.live!==false) live+=1;
    else snapshot+=1;
  }
  return {live,snapshot,stale,missing};
}
function syncQuoteRefreshStatus(){
  const el=$('quotes-refresh-status');
  if(!el)return;
  const mix=watchQuoteMix();
  const when=E.lastQuoteRefreshAt
    ?('Last refreshed '+fmtDateTime(E.lastQuoteRefreshAt)+' · '+elapsed(E.lastQuoteRefreshAt))
    :'Quotes · waiting for first refresh';
  let mode;
  if(publicLiveQuotes()){
    mode=mix.live+' LIVE · CACHED · '+mix.snapshot+' SNAPSHOT · '+mix.stale+' STALE · not WebSocket ticks';
  }else if(E.demoMode){
    mode=(mix.snapshot+mix.stale)+' SNAPSHOT · DEMO DATA · refresh reloads the labelled bundle';
  }else{
    mode=mix.stale?'Includes STALE quotes · check freshness column':'Finnhub quote snapshots';
  }
  if(mix.missing) mode+=' · '+mix.missing+' waiting';
  el.textContent=when+' · '+mode;
}
async function manualRefreshQuotes(origin='overview'){
  if(E.fetching){toast('A quote refresh is already running.');return;}
  if(!E.configured&&!E.demoMode){toast('Connect Finnhub in Settings before refreshing quotes.');return;}
  const batch=[...new Set([E.selected,...E.watch].filter(safeSymbol))].slice(0,PUBLIC_QUOTE_MAX);
  if(!batch.length){toast('Add a stock to your watchlist first.');return;}
  if(E.demoMode&&!publicLiveQuotes()){
    await loadQuotes(batch);
    E.lastQuoteRefreshAt=nowMs();
    syncQuoteRefreshStatus();
    if(origin==='heatmap'&&typeof Heatmap!=='undefined'&&typeof Heatmap.refreshAfterQuotes==='function')Heatmap.refreshAfterQuotes();
    toast('Reloaded labelled SNAPSHOT quotes · not a live Finnhub feed.');
    return;
  }
  await loadQuotes(batch);
  E.lastQuoteRefreshAt=nowMs();
  syncQuoteRefreshStatus();
  if((origin==='heatmap'||E.view==='heatmap')&&typeof Heatmap!=='undefined'&&typeof Heatmap.refreshAfterQuotes==='function')Heatmap.refreshAfterQuotes();
  toast(publicLiveQuotes()
    ?'Refreshed LIVE · CACHED quotes (short TTL) · not WebSocket ticks.'
    :'Refreshed watchlist quotes.');
}
function quoteModeBadge(sym){
  const q=quoteFor(sym);
  const item=E.quotes.get(sym);
  if(!q)return {text:'NO DATA',cls:'is-empty'};
  if(q.type==='live')return {text:'LIVE TRADE',cls:'is-live'};
  if(q.stale||q.type==='stale')return {text:'STALE',cls:'is-stale'};
  if(publicLiveQuotes()&&item&&!item.demoMode&&item.live!==false)return {text:'LIVE · CACHED',cls:'is-live'};
  if(E.demoMode)return {text:item?.mode==='snapshot'||item?.demoMode?'SNAPSHOT':'DEMO',cls:'is-snapshot'};
  return {text:'QUOTE',cls:'is-quote'};
}
function switchMarketsTab(tab,focus=false){
 if(!['watch','explore'].includes(tab))return;marketTab=tab;
 for(const name of ['watch','explore']){const active=name===tab,button=$('market-tab-'+name),panel=$('market-panel-'+name);if(!button||!panel)continue;button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;panel.hidden=!active;if(active&&focus)button.focus();}
 if(tab==='explore'){
   renderStockDirectory();
   refreshStockDirectoryUi();
   // Do not auto-retry after a failed/empty load — Retry button clears the error.
   if(!stockDirectoryError)loadStockDirectory().catch(()=>{});
 }else renderMarkets();
}
function setupMarketTabs(){
 document.querySelectorAll('[data-market-tab]').forEach(button=>{button.addEventListener('click',()=>switchMarketsTab(button.dataset.marketTab));button.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const tab=e.key==='Home'?'watch':e.key==='End'?'explore':marketTab==='watch'?'explore':'watch';switchMarketsTab(tab,true);});});
 switchMarketsTab('watch');
}
function normaliseWatchlist(stored){return Array.isArray(stored)?[...new Set(stored.map(s=>String(s).toUpperCase()).filter(safeSymbol))].slice(0,60):DEFAULT_STOCKS.slice();}
function nextQuoteCheck(sym,at=nowMs()){
 if(!E.watch.includes(sym))return 'Not on your watchlist';
 if(!E.configured)return 'Add a Finnhub key to check prices';
 if(typeof navigator!=='undefined'&&navigator.onLine===false)return 'Browser offline · waiting to retry';
 if(E.quoteChecks.get(sym)?.busy)return 'Checking this stock now';
 if(E.fetching)return 'Waiting for the current price requests';
 if(!nextQuoteCycleAt)return 'Waiting for the first scheduled check';
 if(nextQuoteCycleAt<=at)return 'Planned check delayed · waiting for the app';
 const length=E.watch.length,start=E.refreshStep%length,index=E.watch.indexOf(sym),offset=(index-start+length)%length;
 const seconds=Math.ceil((nextQuoteCycleAt+Math.floor(offset/QUOTE_BATCH_SIZE)*QUOTE_CYCLE_MS-at)/1000);
 return 'Next planned check in about '+seconds+'s · provider delays are possible';
}
function freshnessInfo(sym,at=nowMs()){
 const q=quoteFor(sym),check=E.quoteChecks.get(sym),badge=quoteModeBadge(sym);
 let label=!q?'No price received':q.type==='live'?'Recent confirmed trade':q.stale?'Old price · not live':'Price quote · not a confirmed trade';
 if(E.demoMode){
  if(!q)label='No price received';
  else if(q.stale||q.type==='stale')label='STALE · provider stamp old while the US session is open · not a live tick';
  else if(publicLiveQuotes()&&!E.quotes.get(sym)?.demoMode)label='LIVE · CACHED Finnhub REST quote · latest print, not a recorded trade tape';
  else label='SNAPSHOT · labelled demo / bundled quote';
 }
 const age=q?Math.max(0,at-q.t):null;
 const recorded=q?'Recorded '+fmtDateTime(q.t)+' · '+(q.t>at?'provider time is ahead of this Mac':age<60000?Math.floor(age/1000)+'s ago':age<3600000?Math.floor(age/60000)+'m ago':age<86400000?Math.floor(age/3600000)+'h ago':Math.floor(age/86400000)+'d ago'):'No recorded price time yet';
 const checked=check?.checkedAt?'Last successful quote check '+elapsed(check.checkedAt)+(check.cached?' · provider returned saved data':''):'No successful quote check this session';
 const warning=check?.error||E.quoteFailures.get(sym)||'';
 return {q,label,recorded,checked,next:nextQuoteCheck(sym,at),warning,badge};
}
function freshnessHTML(sym){const f=freshnessInfo(sym);return `<strong class="freshness-state ${f.q?.stale?'is-old':''}">${escapeHtml(f.label)}</strong><small>${escapeHtml(f.recorded)}</small><small>${escapeHtml(f.checked)}</small><small>${escapeHtml(f.next)}</small>${f.warning?`<small class="freshness-warning">${escapeHtml(f.warning)}</small>`:''}`;}
function refreshWatchFreshness(){
 document.querySelectorAll('[data-watch-symbol]').forEach(row=>{const sym=row.dataset.watchSymbol,f=freshnessInfo(sym),price=row.querySelector('.m-price'),change=row.querySelector('.m-change'),source=row.querySelector('.m-source');if(price)price.textContent=f.q?fmtUnit(sym,f.q.p):'—';if(change){change.textContent=f.q?fmtPct(f.q.change):'—';change.className='m-change '+(f.q?signClass(f.q.change):'neutral');}if(source)source.innerHTML=freshnessHTML(sym);});
 const label=$('research-stock-name'),fresh=$('research-stock-freshness');if(label)label.textContent=E.selected?E.selected+' · '+safeName(E.selected):'Choose a stock';if(fresh){const f=freshnessInfo(E.selected);fresh.textContent=f.label+(f.q?' · '+fmtDateTime(f.q.t):'');}
}
function openStock(sym,heatmapWindow=null){if(!safeSymbol(sym))return;E.heatmapWindow=heatmapWindow;setSelected(sym);renderPickers();refreshWatchFreshness();const professional=document.body.dataset.edition==='professional';changeView(professional?'overview':(document.getElementById('home43-chart')?'home':'overview'));setTimeout(()=>{const pane=$('main-chart-panel');if(pane?.scrollIntoView)pane.scrollIntoView({block:'nearest',behavior:'smooth'});},0);}
function openStockResearch(view){if(!['company','intelligence'].includes(view))return;renderPickers();if($('company-select'))$('company-select').value=E.selected;changeView(view);}

const nowMs = () => Date.now();
const safeSymbol = s => /^[A-Z0-9][A-Z0-9.\-:_]{0,23}$/.test(s);
const fmtPrice = (x, digits=2) => Number.isFinite(+x) && +x>0 ? Number(x).toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits}) : '—';
const fmtNum = (x, digits=1) => Number.isFinite(+x) ? Number(x).toLocaleString('en-US',{maximumFractionDigits:digits}):'—';
const fmtPct = x => x!==null && x!==undefined && x!=='' && Number.isFinite(+x) ? `${x>=0?'+':''}${(+x).toFixed(2)}%` : '—';
const signClass = x => Number(x)>0?'positive':Number(x)<0?'negative':'neutral';
const fmtUnit = (sym,p) => {const c=DIRECTORY_BY_SYMBOL[sym]?.currency||String(E.fundamentals.get(sym)?.profile?.currency||'').toUpperCase();const val=fmtPrice(p);if(c==='USD'||(!c&&DEFAULT_STOCKS.includes(sym)))return '$'+val;if(c==='GBP')return '£'+val;if(c==='GBX')return val+'p';if(c==='EUR')return '€'+val;return c?val+' '+c:val};
const fmtDate = ms => Number.isFinite(ms) && ms>0?new Date(ms).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hour12:false}):'Unavailable';
const fmtDateTime = ms => Number.isFinite(ms) && ms>0?new Date(ms).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'Unavailable';
const elapsed = ms => {if(!ms)return '—';let s=Math.max(0,Math.floor((nowMs()-ms)/1000));return s<60?`${s}s ago`:s<3600?`${Math.floor(s/60)}m ago`:s<86400?`${Math.floor(s/3600)}h ago`:`${Math.floor(s/86400)}d ago`};
const validHttpLink = raw => {try{const u=new URL(raw);return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}};
const savedJSON=(key,fallback)=>{try{const v=JSON.parse(localStorage.getItem(key));return v??fallback}catch{return fallback}};
const BACKUP_KEYS=['md-analyst-drafts-v35','md-reborn-watch','md-reborn-names','md-reborn-notes','md-reborn-reports','md-reborn-portfolio','md-reborn-workstation-v1','md-tape-symbol','md-reborn-v3','md-reborn-journal'];
let backupTimer=0,backupReady=false,backupSaving=false,backupAgain=false;
function recoveryDrafts(allowDamaged=false){try{const raw=localStorage.getItem('md-analyst-drafts-v35'),d=raw?JSON.parse(raw):{version:1,records:[]};if(!d||!Array.isArray(d.records)||d.records.length>10)throw Error();return d;}catch{if(allowDamaged)return {version:1,records:[]};throw Error('Draft recovery data needs checking. Download its raw copy in Intelligence. Existing backup data was not replaced.');}}
function snapshotWorkspace(allowDamagedDrafts=false){return {analystDrafts:recoveryDrafts(allowDamagedDrafts),watch:savedJSON('md-reborn-watch',DEFAULT_STOCKS),names:savedJSON('md-reborn-names',{}),notes:savedJSON('md-reborn-notes',[]),journal:savedJSON('md-reborn-journal',[]),reports:savedJSON('md-reborn-reports',[]),portfolio:savedJSON('md-reborn-portfolio',{capital:10000,trades:[]}),preferences:savedJSON('md-reborn-workstation-v1',{}),design:savedJSON('md-reborn-design-v28',{}),v3:savedJSON('md-reborn-v3',{}),tapeSymbol:savedJSON('md-tape-symbol','AAPL')}}
async function sendWorkspaceBackup(){
  if(!backupReady)return;
  if(backupSaving){backupAgain=true;return}
  backupSaving=true;
  try{
    const data=await post('/api/workspace',{snapshot:snapshotWorkspace()});
    localStorage.setItem('md-workspace-server-synced',String(data.updated_at));
    const info=$('workspace-backup-status');if(info)info.textContent='✓ Watchlist, notes, reports, paper portfolio and preferences backed up to this Mac · '+fmtDateTime(data.updated_at)+(E.workspaceWarning?' · Recovery notice: '+E.workspaceWarning:'');
  }catch(err){
    const info=$('workspace-backup-status');if(info)info.textContent='Backup failed: '+err.message+' · Browser copies remain available';
    console.warn('Workspace backup failed:',err.message);
  }finally{backupSaving=false;if(backupAgain){backupAgain=false;queueWorkspaceBackup()}}
}
function queueWorkspaceBackup(){if(!backupReady)return;clearTimeout(backupTimer);backupTimer=setTimeout(sendWorkspaceBackup,200)}
const saveJSON=(key,val)=>{try{localStorage.setItem(key,JSON.stringify(val));if(BACKUP_KEYS.includes(key))queueWorkspaceBackup()}catch{toast('Local browser storage unavailable.')}};
function commitBrowserRecords(records){
  const entries=Object.entries(records).filter(([,v])=>v!==undefined&&v!==null).map(([k,v])=>[k,JSON.stringify(v)]);
  const previous=new Map(entries.map(([key])=>[key,localStorage.getItem(key)]));
  try{for(const [key,value] of entries)localStorage.setItem(key,value)}
  catch(error){
    // Release only the attempted keys before restoring them: a quota failure
    // must not leave half an imported workspace accepted as a successful save.
    try{for(const [key] of entries)localStorage.removeItem(key);for(const [key,value] of previous)if(value!==null)localStorage.setItem(key,value)}
    catch{throw Error('Browser storage failed during recovery. Keep this page open and export your current research before retrying.');}
    throw Error('Browser storage is full or unavailable. The previous records were restored; no import was accepted.');
  }
}
async function restoreWorkspace(){
  try{
    const {snapshot,updated_at:remoteStamp,warning:recoveryWarning}=await api('/api/workspace');
    E.workspaceWarning=recoveryWarning||'';
    if(recoveryWarning){const info=$('workspace-backup-status');if(info)info.textContent=recoveryWarning;}
    if(snapshot){
      const lastSynced=Number(localStorage.getItem('md-workspace-server-synced')||0);
      const current=snapshotWorkspace(true);
      const localWatch=localStorage.getItem('md-reborn-watch')!==null;
      const useServer=remoteStamp>lastSynced && lastSynced>0;
      const merged={...snapshot};
      if(!useServer && localWatch){
        // Migrate earlier Market Desk versions, keeping local notes and watched stocks.
        merged.watch=normaliseWatchlist(current.watch); // Keep local removals, including an intentionally empty list.
        merged.names={...(snapshot.names||{}),...(current.names||{})};
        const notes=[...(Array.isArray(current.notes)?current.notes:[]),...(snapshot.notes||[])];
        const ids=new Set();merged.notes=notes.filter(n=>{const id=JSON.stringify([n.title,n.date,n.thesis]);if(ids.has(id))return false;ids.add(id);return true}).slice(0,250);
        merged.journal=(typeof Journal49!=='undefined'?Journal49.merge(current.journal,snapshot.journal):snapshot.journal||current.journal||[]);
        merged.reports=typeof mergeReportArchives==='function'?mergeReportArchives(current.reports,snapshot.reports):(Array.isArray(current.reports)&&current.reports.length?current.reports:(snapshot.reports||[]));
        merged.portfolio=localStorage.getItem('md-reborn-portfolio')!==null?current.portfolio:snapshot.portfolio;
        merged.v3=localStorage.getItem('md-reborn-v3')!==null?current.v3:snapshot.v3;
        merged.design=localStorage.getItem('md-reborn-design-v28')!==null?current.design:snapshot.design;
        merged.preferences=localStorage.getItem('md-reborn-workstation-v1')!==null?current.preferences:snapshot.preferences;
        merged.tapeSymbol=localStorage.getItem('md-tape-symbol')!==null?current.tapeSymbol:snapshot.tapeSymbol;
      }
      merged.reports=typeof mergeReportArchives==='function'?mergeReportArchives(current.reports,snapshot.reports):(Array.isArray(current.reports)&&current.reports.length?current.reports:(snapshot.reports||[]));
      merged.portfolio=localStorage.getItem('md-reborn-portfolio')!==null?current.portfolio:snapshot.portfolio;
      merged.analystDrafts=localStorage.getItem('md-analyst-drafts-v35')!==null?current.analystDrafts:snapshot.analystDrafts;
      merged.journal=(typeof Journal49!=='undefined'?Journal49.merge(current.journal,snapshot.journal):snapshot.journal||current.journal||[]);
      // Always keep local appearance/edition prefs when present. Public demo /api/workspace
      // returns empty preferences {}, which must not wipe Standard/Professional after reload.
      if(localStorage.getItem('md-reborn-workstation-v1')!==null)merged.preferences=current.preferences;
      if(localStorage.getItem('md-reborn-design-v28')!==null)merged.design=current.design;
      const mapping={'md-analyst-drafts-v35':merged.analystDrafts,'md-reborn-watch':merged.watch,'md-reborn-names':merged.names,'md-reborn-notes':merged.notes,'md-reborn-journal':merged.journal,'md-reborn-reports':merged.reports,'md-reborn-portfolio':merged.portfolio,'md-reborn-workstation-v1':merged.preferences,'md-reborn-design-v28':merged.design,'md-reborn-v3':merged.v3,'md-tape-symbol':merged.tapeSymbol};
      if(localStorage.getItem('md-analyst-drafts-v35')!==null)delete mapping['md-analyst-drafts-v35'];
      commitBrowserRecords(mapping);
      window.dispatchEvent(new Event('marketdesk:workspace-restored'));
    }
    backupReady=true;
    queueWorkspaceBackup();
  }catch(e){
    console.warn('Backup not accessible; browser data remains available:',e.message);
    const info=$('workspace-backup-status');if(info)info.textContent='Backup unavailable; existing browser data remains accessible. '+e.message;
    backupReady=true;
  }
}

async function api(path, options={}){const resp=await fetch(path,{cache:'no-store',...options});let data;try{data=await resp.json()}catch{throw new Error(E.demoMode?'Demo data could not be read for '+path+'.':'Invalid response from the local server.')}if(!resp.ok)throw new Error(data.error||'Request failed (HTTP '+resp.status+').');return data}
async function post(path, data){return api(path,{method:'POST',headers:{'Content-Type':'application/json','X-MD-Request':'1'},body:JSON.stringify(data)})}
let toastTimer;function toast(msg){const el=$('toast');el.textContent=msg;el.classList.remove('hidden');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.add('hidden'),5000)}
function alertBanner(msg){const el=$('global-alert');if(!msg){el.classList.add('hidden');return;}el.textContent=msg;el.classList.remove('hidden')}
function safeName(sym){return E.names[sym]||sym}
function quoteFor(sym){
  const t=E.trades.get(sym),q=E.quotes.get(sym),time=nowMs();
  if(E.wsOpen&&t&&t.v>0&&time-t.receivedAt<180000&&time-t.t<300000&&t.t<=time+60000&&(!q||t.t>=(q.quote?.t||0)*1000))
    return {p:t.p,t:t.t,source:'VERIFIED FINNHUB TRADE',type:'live',receivedAt:t.receivedAt,change:q?.quote?.pc?100*(t.p-q.quote.pc)/q.quote.pc:null};
  if(q?.quote){
    const providerTime=q.quote.t>0?q.quote.t*1000:null;
    const snapshot=q.demoMode||q.mode==='snapshot';
    const age=time-providerTime;
    const livePublic=publicLiveQuotes()&&!q.demoMode&&q.live!==false;
    let stale;
    if(snapshot)stale=false;
    else if(livePublic){
      // Trust serverless session-aware freshness — overnight last-close is LIVE · CACHED, not STALE.
      stale=Boolean(q.stale||q.mode==='stale');
    }else{
      const sessionOpen=typeof marketSessionFor==='function'?Boolean(marketSessionFor(sym,new Date(time)).isOpen):true;
      stale=sessionOpen&&age>15*60000;
    }
    const source=snapshot?'SNAPSHOT · DEMO DATA':livePublic
      ?(stale?'STALE FINNHUB QUOTE':'LIVE · CACHED FINNHUB QUOTE')
      :(stale?'STALE FINNHUB QUOTE':'FINNHUB QUOTE');
    // Pass through Finnhub quote day fields already in the cached payload (no extra calls / no invented ticks).
    return {
      p:q.quote.c,t:providerTime,source,type:stale?'stale':'quote',change:q.quote.dp,receivedAt:q.receivedAt,stale,
      session:q.session||q.sessionLabel||'',
      o:!q.syntheticOhlc&&Number.isFinite(q.quote.o)?q.quote.o:null,
      h:!q.syntheticOhlc&&Number.isFinite(q.quote.h)?q.quote.h:null,
      l:!q.syntheticOhlc&&Number.isFinite(q.quote.l)?q.quote.l:null,
      pc:Number.isFinite(q.quote.pc)?q.quote.pc:null
    };
  }
  return null;
}
function currentMode(){
  if(E.demoMode)return 'quotes';
  if(!E.configured)return 'nokey';
  if(E.wsOpen&&E.verifiedAt && nowMs()-E.verifiedAt<180000)return 'live';
  if(E.lastGoodQuoteAt && nowMs()-E.lastGoodQuoteAt<180000)return 'quotes';
  if(E.wsOpen)return 'waiting';
  // Collector poll active or recovering — not the same as a missing key.
  if(streamPoll||E.collectorDown||E.wsError)return 'connecting';
  return 'connecting';
}
function syncConnectionUI(){
  if(E.demoMode){
    const live=window.MarketDeskHost?.quoteSource==='live';
    const stamp=(String(window.MarketDeskHost?.snapshotGenerated||window.MarketDeskHost?.label||'').match(/(\d{4}-\d{2}-\d{2})/)||[])[1]||'';
    for(const id of ['connection-dot','top-dot']){const el=$(id);if(el)el.className=live?'status-dot green':'status-dot amber'}
    $('top-status').textContent=live?'LIVE QUOTES (CACHED)':(stamp?'SNAPSHOT · '+stamp:'SNAPSHOT · DEMO DATA');
    $('connection-label').textContent=live?'Live quotes (cached)':'Snapshot portfolio data';
    $('connection-sub').textContent=live
      ?'Live quotes via host proxy · short cache · snapshot fallback ready'
      :(stamp?'Public portfolio · snapshot refreshed '+stamp+' · not a live Finnhub feed':'Bundled snapshot · not live Finnhub');
    $('diag-server').textContent='Static portfolio host';
    $('diag-probe').textContent=live?'✓ Live quotes proxy':'✓ Demo bundle';
    $('diag-message').textContent=live
      ?'Public portfolio · live quotes via serverless proxy. Snapshot remains the fallback.'
      :'Public admissions demo. Run the Mac server for Finnhub, SEC accounts and live research.';
    $('diag-message').className='diag-result good';
    $('key-state').textContent='NOT ON THIS HOST';
    $('massive-key-state').textContent='NOT ON THIS HOST';
    if(typeof tapeOnConnection==='function')tapeOnConnection();
    return;
  }
  const mode=currentMode();
  const captions={live:'VERIFIED TRADE FEED',quotes:'QUOTE SNAPSHOTS',waiting:'STREAM OPEN · NO CONFIRMED TRADE',connecting:'CONNECTING TO FINNHUB',nokey:'NO FINNHUB KEY',error:'QUOTES UNAVAILABLE'};
  const colors={live:'green',quotes:'amber',waiting:'amber',connecting:'amber',nokey:'red',error:'red'};
  for(const id of ['connection-dot','top-dot'])$(id).className='status-dot '+colors[mode];
  $('top-status').textContent=captions[mode];
  $('connection-label').textContent=mode==='live'?'Verified trade data':mode==='quotes'?'Finnhub quotes received':mode==='waiting'?'Waiting for genuine trades':mode==='connecting'?'Connecting to Finnhub':mode==='nokey'?'Finnhub key missing':'Quote connection not verified';
  $('connection-sub').textContent=mode==='live'?'Provider WebSocket trade':mode==='quotes'?'Snapshots, not live ticks':mode==='waiting'?'Socket transport only':mode==='connecting'?(E.wsError||'Opening local collector · auto-retry on'):mode==='nokey'?'Add a Finnhub key in Settings':'Run the Connection Check';
  $('integrity-stream').textContent=mode==='live'?'Verified trade · '+elapsed(E.verifiedAt):'No recent verified tick';
  $('diag-ws').textContent=E.wsError|| (E.wsOpen?'Connected · awaiting verified tick':mode==='nokey'?'No Finnhub key · stream idle':mode==='connecting'?'Connecting · auto-reconnect on':'Not connected');
  $('diag-trades').textContent=mode==='live'?'Latest '+elapsed(E.verifiedAt):E.verifiedAt?'Last tick '+elapsed(E.verifiedAt):'None confirmed';
  $('diag-rest').textContent=E.probe?(E.probe.ok?'Fresh test passed · '+fmtDateTime(E.probe.checked_at):'Test failed · '+E.probe.kind.replaceAll('_',' ')):E.lastQuoteError?'Quote request failed':E.lastGoodQuoteAt?'Quote snapshots received':'Not tested';
  $('key-state').textContent=E.configured?'SAVED LOCALLY':'NOT CONFIGURED';
  $('massive-key-state').textContent=E.massiveConfigured?'SAVED PRIVATELY':'NOT CONFIGURED';
  $('diag-server').textContent='Running locally';
  const feed=$('look43-feed');
  if(feed&&!E.demoMode){
    feed.textContent=mode==='live'?'LIVE · verified trade':mode==='quotes'?'QUOTE SNAPSHOTS':mode==='waiting'?'CONNECTED · awaiting trade':mode==='connecting'?'Connecting to Finnhub…':mode==='nokey'?'No Finnhub key in Settings':captions[mode];
  }
  // Live Tape status stack (session / feed / last trade) refreshes when collector state flips.
  if(typeof tapeOnConnection==='function')tapeOnConnection();
}

function moveFocusAfterViewChange(){
  const active=document.activeElement;
  if(!active||active===document.body)return;
  const inChrome=active.closest('.sidebar,.focus-top,.topbar,.focus-nav,.focus-actions')||active.classList.contains('nav-btn')||active.hasAttribute('data-focus-view');
  if(!inChrome)return;
  const main=$('main-content');
  if(main)main.focus({preventScroll:true});
}
function syncOverviewChartLabel(){
  const canvas=$('overview-chart');
  if(!canvas)return;
  const sym=E.selected||'';
  const q=sym?quoteFor(sym):null;
  const range=E.range||'';
  const price=q?fmtUnit(sym,q.p):'no price yet';
  const name=sym?safeName(sym):'selected stock';
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label',(sym?`${name} (${sym}) past-price chart, ${range}, ${price}`:'Past-price chart for the selected stock')+(E.demoMode?(window.MarketDeskHost?.quoteSource==='live'?' · LIVE QUOTES (CACHED)':' · SNAPSHOT · DEMO DATA'):''));
}
const tutorStepsMac = [
  {view:'overview', title:'Overview', prompt:'Pick a stock and check the chart’s source and the quote’s recorded time.'},
  {view:'tape', title:'Live Tape', prompt:'Read the feed badge to see what the tape is showing. Check the timestamp on any available activity.'},
  {view:'comparison', title:'Compare', prompt:'Choose companies to compare. Check the source and reporting period for a figure, and look for gaps.'},
  {view:'sources', title:'Sources', prompt:'Review the data providers and what the desk shows when a feed is unavailable.'}
];
const tutorStepsAdmissions = [
  {view:'overview', title:'Overview', prompt:'Pick a stock and check the chart’s source badge and the quote’s recorded time. LIVE · CACHED and SNAPSHOT / DEMO DATA stay labelled — never treat them as a live tick tape.'},
  {view:'heatmap', title:'Heatmap', prompt:'Scan the Market Heatmap for breadth. Tile colours follow verified moves; missing tiles stay blank rather than inventing a print.'},
  {view:'markets', title:'Stock Browser', prompt:'Open Stock Browser, pick a company, and note the source on any event or quote you read.'},
  {view:'forecast', title:'Forecast Lab', prompt:'Forecast Lab withholds a purple path when verified daily closes are too thin or the learned path does not beat an unchanged price on later tests. That is honesty — the desk never invents a forecast. This step opens AMD as a labelled withheld example.'}
];
function activeTutorSteps(){
  return E.demoMode ? tutorStepsAdmissions : tutorStepsMac;
}
let tutorStep = -1;
let tutorRequest = null;

function syncTutorStartLabel(){
  const btn=$('tutor-start');
  if(!btn)return;
  if(E.demoMode){
    btn.textContent=tutorStep===-1?'Start guided demo':'Restart guided demo';
    btn.setAttribute('aria-label', btn.textContent);
  }else{
    btn.textContent='Start tutor walkthrough';
    btn.setAttribute('aria-label','Start tutor walkthrough');
  }
}

function revealDemoTutorStart(opts={}){
  const start=$('tutor-start');
  if(!start || start.hidden || start.getAttribute('aria-hidden')==='true') return false;
  if(E.demoMode && document.body?.classList?.contains?.('look43-on')){
    const top=document.getElementById('look43-top');
    const cover=top ? top.getBoundingClientRect().bottom : 0;
    const clearance=Math.max(148, Math.ceil(cover + 8));
    start.style.scrollMarginTop=clearance+'px';
    start.scrollIntoView({block:'start', inline:'nearest'});
    const box=start.getBoundingClientRect();
    if(box.top < cover + 4){
      const scroller=$('main-content');
      if(scroller) scroller.scrollTop += (cover + 8 - box.top);
    }
  }
  if(opts.focus){
    start.focus({preventScroll:true});
  }
  return true;
}

function closeTutorWalkthrough(restoreFocus = false){
  tutorRequest = null;
  tutorStep = -1;
  $('tutor-guide').hidden = true;
  $('tutor-start').hidden = false;
  syncTutorStartLabel();
  window.MarketDeskDemo?.syncTutorEntry?.();
  if(restoreFocus){
    revealDemoTutorStart({focus:true});
  }
}

async function prepareTutorForecastStep(){
  if(!E.demoMode)return;
  const pick=$('forecast-select');
  const pane=$('forecast-content');
  if(pick && [...pick.options].some(o=>o.value==='AMD')){
    pick.value='AMD';
  }
  if(pane){
    delete pane.dataset.demoHydrated;
    await hydrateDemoForecast('AMD');
  }
}

function showTutorStep(index){
  const steps = activeTutorSteps();
  const step = steps[index];
  tutorStep = index;
  $('tutor-start').hidden = true;
  $('tutor-guide').hidden = false;
  syncTutorStartLabel();
  $('tutor-step').textContent = `Step ${index + 1} of ${steps.length} · ${step.title}`;
  $('tutor-prompt').textContent = step.prompt;
  $('tutor-back').disabled = index === 0;
  $('tutor-next').textContent = steps[index + 1] ? `Next · ${steps[index + 1].title}` : 'Finish walkthrough';
  $('main-content').scrollTop = 0;
  $('tutor-step').focus({preventScroll:true});
  if(step.view==='forecast'){
    Promise.resolve(prepareTutorForecastStep()).catch(()=>{});
  }
  window.MarketDeskDemo?.syncTutorEntry?.();
}

async function openTutorStep(index){
  const step = activeTutorSteps()[index];
  if(!step || tutorRequest) return;
  const request = {index};
  tutorRequest = request;
  try{
    await changeView(step.view, request);
  }catch{
    if(tutorRequest === request) toast('Could not open ' + step.title + '. Try again.');
  }finally{
    if(tutorRequest === request) tutorRequest = null;
  }
}

let navigationStarted = false;
async function changeView(view, request, stillCurrent = () => true){
  navigationStarted = true;
  if(!request){
    tutorRequest = null;
    if(tutorStep !== -1 && view !== activeTutorSteps()[tutorStep]?.view) closeTutorWalkthrough();
  }
  if(window.MarketDeskViews) await MarketDeskViews.ensureView(view);
  const commit = () => {
    if(request && tutorRequest !== request) return;
    if (!stillCurrent()) return;
    commitView(view);
    if(request){
      tutorRequest = null;
      showTutorStep(request.index);
    }else if(tutorStep !== -1 && view !== activeTutorSteps()[tutorStep]?.view){
      closeTutorWalkthrough();
    }
  };
  if(request && tutorRequest !== request) return;
  if (!stillCurrent()) return;
  if(typeof AppDesign !== 'undefined') return AppDesign.page(view, commit);
  return commit();
}
function commitView(view){if(!$("view-"+view))return;const previousView=E.view;E.view=view;if(typeof Crypto38!=='undefined'&&previousView!==view){if(previousView==='crypto')Crypto38.close();if(view==='crypto')Crypto38.open();}if(previousView!==view&&(['overview','tape'].includes(previousView)||['overview','tape'].includes(view)))resubscribe();document.querySelectorAll('.view').forEach(el=>el.classList.toggle('active',el.id==='view-'+view));document.querySelectorAll('.nav-btn').forEach(el=>el.classList.toggle('active',el.dataset.view===view));$('breadcrumb-current').textContent=({home:'Home',calendar:'Company calendar',sources:'Sources & health',heatmap:'Market Heatmap',learning:'Learning & offline',crypto:'Crypto',screener:'Stock Screener',intelligence:'Market Desk Intelligence',alerts:'Price Alerts',overview:'Overview',markets:'Stock Browser',company:'Company Overview',forecast:'Price Forecasts',news:'Market News',research:'Research projects',comparison:'Compare Companies',reports:'Research Reports',macro:'Economy Overview',accuracy:'Forecast Results',settings:'Settings & Checks',tape:'Live Tape',indicators:'Chart Indicators',valuation:'Company Valuation',portfolio:'Practice Portfolio'})[view];$('sidebar').classList.remove('open');if(view==='learning'&&typeof Workbench40!=='undefined')Workbench40.open();if(view==='heatmap')Heatmap.open();if(view==='screener')Screener.open();if(view==='alerts')PriceAlerts.open();if(view==='intelligence')MDI.open();if(view==='markets'){renderMarkets();if(marketTab==='explore'&&!stockDirectoryError)loadStockDirectory().catch(()=>{});}if(view==='comparison'&&typeof compareOnView==='function')compareOnView();if(['indicators','valuation','portfolio'].includes(view)&&typeof v19OnView==='function')v19OnView(view);if(view==='reports'&&typeof reportsOnView==='function')reportsOnView();if(view==='macro'&&typeof macroOnView==='function')macroOnView();if(view==='accuracy'&&typeof accuracyOnView==='function')accuracyOnView();if(view==='tape' && typeof tapeOnView==='function')tapeOnView();if(view==='company'){if(typeof FinancialHealth!=='undefined')FinancialHealth.open();else loadCompany()}if(view==='news')loadNews();if(view==='research')renderNotes();if(view==='settings'){runDiagnostics();runLocalAudit()}if(view==='overview'){if(typeof window.Desk!=='undefined')window.Desk.open();setTimeout(drawChart,80);}if(view==='forecast'&&E.demoMode)hydrateDemoForecast();if(view==='home'){loadChart(false);window.Look43?.refresh?.();setTimeout(drawChart,80);}if(typeof V3!=='undefined')V3.open(view);if(typeof Projects32!=='undefined')Projects32.open(view);if(typeof Briefing33!=='undefined')Briefing33.open(view);if(typeof Analyst34!=='undefined')Analyst34.open(view);window.scrollTo(0,0);moveFocusAfterViewChange()}
function toggleExpandedChart(force){
  const pane=$('main-chart-panel');
  const expanded=typeof force==='boolean'?force:!pane.classList.contains('is-expanded');
  if(expanded&&typeof AppDesign!=='undefined')AppDesign.flush();
  pane.classList.toggle('is-expanded',expanded);
  $('chart-expand').textContent=expanded?'✕ Close full-screen':'⤢ Expand chart';
  $('chart-expand').setAttribute('aria-expanded',String(expanded));
  document.body.classList.toggle('chart-modal-open',expanded);
  setTimeout(drawChart,80);
}
function followInvestigation(previous,sym){
  const same=element=>element&&(!element.value||String(element.value).toUpperCase()===String(previous||'').toUpperCase());
  const scenario=$('scenario53-symbol');if(same(scenario))scenario.value=sym;
  const pack=$('pack59-symbol');if(same(pack))pack.value=sym;
  const compare=$('compare-a');if(same(compare))compare.value=sym;
  const dates=E.investigation;
  if(dates&&dates.symbol===sym){
    const start=$('compare52-start'),end=$('compare52-end');
    if(start&&!start.value)start.value=dates.start||'';
    if(end&&!end.value)end.value=dates.end||'';
  }
}
function setSelected(sym){
  if(!safeSymbol(sym))return;
  resetSessionReplay();
  const previous=E.selected;
  const changed=E.selected!==sym;
  if(changed&&window.Practice67?.active)Practice67.onSymbol(sym);
  else if(changed&&window.Replay43?.active)Chart43.backToLive();
  E.selected=sym;
  followInvestigation(previous,sym);
  E.selectionSeq=(E.selectionSeq||0)+1;
  if(changed){
    E.forecastFocus=false;E.chartForecast=null;E.chartHover=null;E.chartSource='Loading recorded prices';
    if(E.compareSymbol===sym){E.compareSymbol='';E.comparePoints=[];E.compareSource='';fillComparePicker._key='';}
    // Keep the previous path dimmed while the next symbol loads — blanking the
    // canvas first is what made symbol switches feel janky.
    E.chartStale=E.chartPoints.length>0;
    setChartUpdating(true,'Loading '+sym+'…');
    drawChart();
  }
  renderPickers();if($('company-select'))$('company-select').value=sym;
  if($('forecast-select'))$('forecast-select').value=sym;
  if(changed&&E.view==='overview')resubscribe();
  if(changed&&E.view==='news')loadNews(false);
  if(changed&&E.view==='company'){if(window.Events42?.open)Events42.open();if(window.FinancialHealth?.load)FinancialHealth.load();}
  if(changed){forecastRunId++;const pane=$('forecast-content');if(pane)pane.innerHTML='<div class="empty-state"><h3>Research follows '+escapeHtml(sym)+'</h3><p>The previous forecast was cleared so a late result cannot replace this company.</p></div>';window.Move44?.clear()}
  if(typeof window.Desk!=='undefined')window.Desk.selected();renderOverview();loadChart();window.Look43?.refresh();
  // Public demo / REST rotation only fills six symbols per cycle — fetch the
  // newly selected ticker immediately so Overview does not stay on "No saved price".
  // Briefing ?company= can select a directory symbol that is not on the watchlist.
  if(E.configured&&safeSymbol(sym)&&!quoteFor(sym)) loadQuotes([sym]);
}
function companyChoices(){return [...new Set([...STOCK_DIRECTORY.map(x=>x.symbol),...E.watch,...(E.selected?[E.selected]:[])])]}
function browseSymbols(){return [...new Set([...(E.selected?[E.selected]:[]),...E.watch])].slice(0,60)}
function renderPickers(){if(typeof researchUpdatePickers==='function')researchUpdatePickers();for(const el of [$('company-select'),$('forecast-select')]){let current=el.id==='company-select'&&E.selected?E.selected:el.value;el.replaceChildren();for(const s of companyChoices()){let op=document.createElement('option');op.value=s;op.textContent=safeName(s)===s?s:`${s}  /  ${safeName(s)}`;el.appendChild(op)}el.value=companyChoices().includes(current)?current:(E.selected||E.watch[0]||'')}}
function addStock(symbol,name){const sym=String(symbol||'').trim().toUpperCase();if(!safeSymbol(sym)){toast('Invalid ticker symbol.');return}if(E.watch.includes(sym)){openStock(sym);return}if(E.watch.length>=60){toast('Watchlist limit is 60 stocks. Remove a symbol first.');return}E.watch.push(sym);if(name)E.names[sym]=name;saveJSON('md-reborn-watch',E.watch);saveJSON('md-reborn-names',E.names);renderAll();loadQuotes([sym]);resubscribe();toast(sym+' added to watchlist')}
function removeStock(sym){
  const wasSelected=E.selected===sym;
  E.watch=E.watch.filter(s=>s!==sym);
  saveJSON('md-reborn-watch',E.watch);
  E.quoteChecks.delete(sym);E.quoteFailures.delete(sym);
  if(wasSelected){E.selected='';if(E.watch.length)setSelected(E.watch[0]);else{E.chartPoints=[];E.chartForecast=null;E.chartSource='No stock selected';drawChart()}}
  renderAll();resubscribe();toast(sym+' removed');
}
function heroHTML(sym){const q=quoteFor(sym),badge=quoteModeBadge(sym),closes=sparkCloses(sym,40);return `<div class="hero-card" data-select="${escapeHtml(sym)}" role="button" tabindex="0" aria-label="Open ${escapeHtml(safeName(sym))} (${escapeHtml(sym)}) chart${q?`, price ${escapeHtml(fmtUnit(sym,q.p))}, ${escapeHtml(fmtPct(q.change))}`:''}. ${escapeHtml(badge.text)}"><div class="hero-top"><span class="hero-symbol">${escapeHtml(sym)}</span><span class="hero-name">${escapeHtml(safeName(sym).slice(0,23))}</span><span class="quote-mode-badge ${badge.cls}" title="Cached REST quotes are not WebSocket ticks">${escapeHtml(badge.text)}</span></div><div class="hero-price-row"><div class="hero-price">${q?fmtUnit(sym,q.p):'—'}</div>${sparklineSVG(closes)}</div><div class="hero-bottom"><span class="hero-change ${q?signClass(q.change):'neutral'}">${q?fmtPct(q.change):'Waiting for a price'}</span><span class="hero-age">${q?elapsed(q.t):'NO DATA'}</span></div></div>`}
function plottedCloseIso(stamp){
  const t=Number(stamp);
  if(!Number.isFinite(t)||t<=0)return '';
  const ms=t<1e12?t*1000:t;
  const iso=new Date(ms).toISOString().slice(0,10);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso)?iso:'';
}
function chartSourceDisplay(raw,asOfBit=''){
  const series=String(raw||'');
  if(/^Loading\b/i.test(series)||!series)return series||'Loading recorded prices';
  const asOf=(series.match(/AS OF\s+(\d{4}-\d{2}-\d{2})/i)||[])[1];
  const bit=asOf?(' · AS OF '+asOf):(asOfBit||'');
  if(/CHART · LIVE CACHED EOD|LIVE (FINNHUB|MASSIVE).*DAILY CLOSES|LIVE · CACHED DAILY CLOSES/i.test(series))return 'CHART · LIVE CACHED EOD CLOSES'+bit;
  if(/BUNDLED DEMO DAILY|CHART · BUNDLED DEMO DAILY/i.test(series))return 'CHART · BUNDLED DEMO DAILY CLOSES'+bit;
  if(/BUNDLED DEMO OBSERVATIONS|demo_tape|demo_daily|demo_fixture/i.test(series))return 'CHART · BUNDLED DEMO OBSERVATIONS'+bit;
  if(/^CHART ·/i.test(series))return series.includes('AS OF')||!bit?series:series+bit;
  return series.includes('AS OF')||!bit?series:series+bit;
}
function renderOverview(){if(typeof window.Desk!=='undefined')window.Desk.memory();const isPro=document.body?.dataset?.edition==='professional';const featuredCount=isPro?8:4;let featured=E.watch.slice(0,featuredCount);$('overview-hero').innerHTML=featured.map(heroHTML).join('');const watchLimit=isPro?Math.min(Math.max(E.watch.length,16),24):12;
  const sortedWatch=(function(){
    const list=E.watch.slice();
    const key=watchSort.key,dir=watchSort.dir||1;
    if(key==='symbol')list.sort((a,b)=>a.localeCompare(b)*dir);
    else if(key==='price')list.sort((a,b)=>((quoteFor(a)?.p||0)-(quoteFor(b)?.p||0))*dir);
    else if(key==='change')list.sort((a,b)=>((quoteFor(a)?.change||-Infinity)-(quoteFor(b)?.change||-Infinity))*dir);
    return list;
  })();
  const watchShown=sortedWatch.slice(0,watchLimit);
  const mix=watchQuoteMix();
  const headBadge=publicLiveQuotes()
    ?(mix.live?'LIVE · CACHED':'SNAPSHOT')
    :(E.demoMode?'SNAPSHOT · DEMO DATA':'QUOTE');
  const headBadgeCls=publicLiveQuotes()&&mix.live?'is-live':(E.demoMode?'is-snapshot':'is-quote');
  const watchPanel=$('overview-watchlist')?.closest('.watch-panel');
  if(watchPanel){
    const head=watchPanel.querySelector('.panel-head');
    if(head&&!head.querySelector('.watch-head-meta')){
      const meta=document.createElement('div');
      meta.className='watch-head-meta';
      head.append(meta);
    }
    const meta=head?.querySelector('.watch-head-meta');
    if(meta){
      meta.innerHTML=`<span class="quote-mode-badge ${headBadgeCls}" title="One badge for the sheet · cached REST quotes are not WebSocket ticks">${escapeHtml(headBadge)}</span><span class="watch-spark-hint" title="Sparklines use snapshot / Massive daily closes">Spark · daily closes</span>`;
    }
  }
  const sortArrow=key=>watchSort.key===key?(watchSort.dir>0?' ↑':' ↓'):'';
  const headers=`<div class="watch-header-row" role="row"><button type="button" class="watch-sort" data-watch-sort="symbol" aria-pressed="${watchSort.key==='symbol'}">Symbol${sortArrow('symbol')}</button><span class="watch-sort-label">Spark</span><button type="button" class="watch-sort" data-watch-sort="price" aria-pressed="${watchSort.key==='price'}">Last${sortArrow('price')}</button><button type="button" class="watch-sort" data-watch-sort="change" aria-pressed="${watchSort.key==='change'}">Day %${sortArrow('change')}</button></div>`;
  $('overview-watchlist').innerHTML=headers+(watchShown.length?watchShown.map(sym=>{let q=quoteFor(sym),closes=sparkCloses(sym,32);return `<div class="watch-row${isPro?' watch-row-dense':''}${sym===E.selected?' is-selected':''}" data-select="${escapeHtml(sym)}" role="button" tabindex="0" aria-label="Open ${escapeHtml(safeName(sym))} (${escapeHtml(sym)}) chart${q?`, price ${escapeHtml(fmtUnit(sym,q.p))}, ${escapeHtml(fmtPct(q.change))}`:''}."><div class="watch-company"><span class="symbol-avatar">${escapeHtml(sym.slice(0,2))}</span><div style="min-width:0"><div class="watch-name">${escapeHtml(safeName(sym))}</div><div class="watch-ticker">${escapeHtml(sym)}</div></div></div><span class="watch-spark" aria-hidden="true">${sparklineSVG(closes)}</span><span class="watch-value">${q?fmtUnit(sym,q.p):'—'}</span><span class="watch-change ${q?signClass(q.change):'neutral'}">${q?fmtPct(q.change):'—'}</span></div>`}).join(''):'<div class="watch-empty"><h3>Your watchlist is empty</h3><p>Add companies from Explore stocks.</p></div>');
  const watchFoot=$('overview-watchlist')?.closest('.watch-panel')?.querySelector('.watch-foot');if(watchFoot){watchFoot.innerHTML=`Showing ${watchShown.length} of ${E.watch.length} · ${escapeHtml(headBadge)} · Source: Finnhub. Sparklines from daily closes. <span>No made-up prices.</span>${isPro?' <span class="watch-foot-pro">Professional denser sheet.</span>':''}`;}
  const selected=quoteFor(E.selected);$('overview-chart-name').innerHTML=E.selected?`${escapeHtml(safeName(E.selected))} <span>${escapeHtml(E.selected)}</span>`:'Choose a stock to see its chart';{const priceEl=$('overview-chart-price');if(priceEl){if(!selected){priceEl.innerHTML='—';priceEl.className='big-price chart-price-block'}else{const badge=quoteModeBadge(E.selected);const ch=selected.change;priceEl.className='big-price chart-price-block';priceEl.innerHTML=`<span class="chart-price-main">${escapeHtml(fmtUnit(E.selected,selected.p))}</span><span class="chart-price-meta"><span class="chart-price-change ${signClass(ch)}">${escapeHtml(fmtPct(ch))}</span><span class="quote-mode-badge ${badge.cls}" title="Cached REST quotes are not WebSocket ticks">${escapeHtml(badge.text)}</span></span>`;}}}{const loading=Boolean(E.chartUpdating||E.chartStale)||/^Loading\b/i.test(String(E.chartSource||''));const lastIso=(!loading)?plottedCloseIso(E.chartPoints?.at?.(-1)?.t):'';const asOf=lastIso?(' · AS OF '+lastIso):'';const compareNote=E.compareSymbol&&E.comparePoints.length>1?(' · COMPARE % '+E.compareSymbol):'';$('overview-chart-source').textContent=loading?(E.chartSource||'Loading recorded prices'):(E.chartPoints.length>1?(chartSourceDisplay(E.chartSource,asOf)+compareNote):(selected?selected.source:'AWAITING DATA'));}$('integrity-history').textContent=E.lastHistoryStatus||'Not checked yet';
  const compareKey=(E.watch||[]).join('|')+'#'+(E.selected||'');
  if(compareKey!==fillComparePicker._key){fillComparePicker._key=compareKey;fillComparePicker()}
  if(E.selected){
    if(E.fundamentals.has(E.selected))renderKeyStats(E.selected,E.fundamentals.get(E.selected));
    else loadKeyStats(E.selected);
  }
  window.Annotate60?.mount?.();
  syncOverviewChartLabel()}
function renderMarkets(){
 $('watch-count').textContent=E.watch.length;const tab=$('market-tab-watch');if(tab)tab.textContent='My watchlist ('+E.watch.length+')';
 const key=JSON.stringify(E.watch.map(sym=>[sym,safeName(sym)]));
 if(key!==marketRowsKey){marketRowsKey=key;$('markets-table').innerHTML=E.watch.length?E.watch.map(sym=>{const q=quoteFor(sym);return `<div class="market-row data-row" data-watch-symbol="${escapeHtml(sym)}"><div class="market-company" data-select="${escapeHtml(sym)}" role="button" tabindex="0" aria-label="Open ${escapeHtml(safeName(sym))} chart and research"><span class="symbol-avatar">${escapeHtml(sym.slice(0,2))}</span><div><div class="m-company">${escapeHtml(safeName(sym))}</div><div class="watch-ticker">${escapeHtml(sym)} · Open chart ↗</div></div></div><div class="m-price">${q?fmtUnit(sym,q.p):'—'}</div><div class="m-change ${q?signClass(q.change):'neutral'}">${q?fmtPct(q.change):'—'}</div><div class="m-source">${freshnessHTML(sym)}</div><button class="remove-btn" data-remove="${escapeHtml(sym)}" aria-label="Remove ${escapeHtml(sym)}">×</button></div>`;}).join(''):'<div class="watch-empty"><h3>Your watchlist is empty</h3><p>Choose Explore stocks to find companies and add the ones you want to follow. Your empty list will stay empty when you reopen the app.</p><button class="primary-btn" data-market-tab-link="explore">Explore stocks ↗</button></div>';}
 $('market-update-status').textContent=E.lastQuoteError?'Provider: '+E.lastQuoteError.slice(0,160):'Background quotes rotate across the watchlist · larger lists take longer';
 refreshWatchFreshness();if(marketTab==='explore')renderStockDirectory();
}

let tickerSymbols='',tickerProgress=0,tickerLast=new Map(),tickerFlashTimers=new Map();
const TICKER_MARQUEE_MS=58000;
function tickerMarqueeProgress(track){
  try{
    if(typeof getComputedStyle!=='function'||!track)return tickerProgress||0;
    const transform=getComputedStyle(track).transform;
    if(!transform||transform==='none')return tickerProgress||0;
    const parts=transform.match(/matrix(?:3d)?\(([^)]+)\)/);
    if(!parts)return tickerProgress||0;
    const values=parts[1].split(',').map(Number);
    const tx=transform.startsWith('matrix3d')?values[12]:values[4];
    const width=Math.max(1,track.scrollWidth||track.offsetWidth||1);
    const loop=width/2;
    if(!(loop>0)||!Number.isFinite(tx))return tickerProgress||0;
    tickerProgress=(((-tx)%loop)+loop)%loop/loop;
    return tickerProgress;
  }catch{return tickerProgress||0}
}
function tickerFlash(row,up,key){
  if(!row||document.documentElement?.dataset?.motion==='off')return;
  const prev=tickerFlashTimers.get(key);if(prev)clearTimeout(prev);
  row.classList.remove('ticker-flash','ticker-flash-up','ticker-flash-down');
  void row.offsetWidth;
  row.classList.add('ticker-flash',up?'ticker-flash-up':'ticker-flash-down');
  tickerFlashTimers.set(key,setTimeout(()=>{row.classList.remove('ticker-flash','ticker-flash-up','ticker-flash-down');tickerFlashTimers.delete(key)},640));
}
function updateTicker(){
  const limit=typeof PUBLIC_QUOTE_MAX==='number'?PUBLIC_QUOTE_MAX:16;
  const quotes=E.watch.slice(0,limit).map(s=>({s,q:quoteFor(s)})).filter(x=>x.q);
  const track=$('ticker-track');
  if(!track)return;
  if(!quotes.length){
    tickerSymbols='';track.classList.remove('moving');track.style.animationDelay='';
    track.innerHTML='<span class="ticker-intro">MARKET PULSE <span>●</span></span><span class="ticker-placeholder">Finnhub prices appear here when a genuine response arrives. No sample data.</span>';
    return;
  }
  const key=quotes.map(x=>x.s).join('|')+'#'+limit;
  if(key!==tickerSymbols){
    const progress=/ticker-item/.test(String(track.innerHTML||''))?tickerMarqueeProgress(track):(tickerProgress||0);
    tickerSymbols=key;
    const html=quotes.map(({s})=>`<span class="ticker-item" data-pulse="${escapeHtml(s)}"><b class="tick-sym">${escapeHtml(s)}</b><span class="tick-stack"><span class="tick-price">—</span><strong class="tick-pct">—</strong></span><span class="ticker-label">QUOTE</span></span>`).join('');
    const block='<span class="ticker-intro">MARKET PULSE <span>●</span></span>'+html;
    track.style.animation='none';
    track.innerHTML=block+block;
    void track.offsetWidth;
    track.style.animation='';
    track.style.animationDelay=`-${(progress*TICKER_MARQUEE_MS/1000).toFixed(3)}s`;
    track.classList.add('moving');
  }
  // Update text nodes in place; never reset the animation on every trade tick.
  track.querySelectorAll('[data-pulse]').forEach(row=>{
    const sym=row.dataset.pulse,q=quoteFor(sym);if(!q)return;
    const prev=tickerLast.get(sym);
    if(prev!=null&&prev!==q.p)tickerFlash(row,q.p>prev,sym+':'+row.getAttribute('aria-hidden'));
    tickerLast.set(sym,q.p);
    const priceEl=row.querySelector('.tick-price');if(priceEl)priceEl.textContent=fmtUnit(sym,q.p);
    const change=row.querySelector('.tick-pct')||row.querySelector('strong');
    if(change){change.textContent=fmtPct(q.change);change.className='tick-pct '+signClass(q.change)}
    const badge=quoteModeBadge(sym);
    const label=row.querySelector('.ticker-label');
    if(label)label.textContent=badge.text;
  });
}

function renderAll(){renderOverview();renderMarkets();renderPickers();updateTicker();syncConnectionUI();if(typeof tapeOnMarketData==='function')tapeOnMarketData()}
async function loadQuotes(symbols){
 if(!E.configured||!symbols?.length||E.fetching)return;
 // Watchlist always; keep the selected company even when briefing opened it off-watch.
 // On LIVE public host also allow a bounded heatmap depth set (not unbounded floods).
 const heatApi=typeof Heatmap!=='undefined'?Heatmap:null;
 const heatDepth=heatApi&&typeof heatApi.liveDepthSymbols==='function'?heatApi.liveDepthSymbols():[];
 const heatAllow=new Set(publicLiveQuotes()?heatDepth:[]);
 const keepQuote=sym=>E.watch.includes(sym)||sym===E.selected;
 symbols=[...new Set(symbols.filter(sym=>safeSymbol(sym)&&(keepQuote(sym)||heatAllow.has(sym))))].slice(0,PUBLIC_QUOTE_MAX);
 if(!symbols.length)return;
 E.fetching=true;const errors=[];
 try{
  for(let i=0;i<symbols.length;i+=QUOTE_BATCH_SIZE){
   const chunk=symbols.slice(i,i+QUOTE_BATCH_SIZE);for(const sym of chunk)E.quoteChecks.set(sym,{...E.quoteChecks.get(sym),busy:true,attemptedAt:nowMs()});
   try{
    const data=await api('/api/quotes?symbols='+encodeURIComponent(chunk.join(','))),items=new Map((data.items||[]).map(item=>[item.symbol,item]));
    for(const sym of chunk){
     const onWatch=E.watch.includes(sym),kept=keepQuote(sym);
     if(!kept&&!heatAllow.has(sym)){E.quoteChecks.delete(sym);continue;}
     const item=items.get(sym),q=item?.quote,valid=q&&Number.isFinite(q.c)&&q.c>0&&q.c<=1e9&&Number.isInteger(q.t)&&q.t>=946684800&&q.t*1000<=nowMs()+60000;
     if(valid){
      if(kept){
       const older=(E.quotes.get(sym)?.quote?.t||0)>q.t;
       if(!older)E.quotes.set(sym,{...item,receivedAt:nowMs()});
       E.quoteChecks.set(sym,{busy:false,attemptedAt:E.quoteChecks.get(sym)?.attemptedAt,checkedAt:nowMs(),cached:Boolean(item.cached),error:older?'Provider returned an older quote; keeping the later recorded price.':''});
       E.quoteFailures.delete(sym);E.lastGoodQuoteAt=nowMs();
      }else{
       E.quoteChecks.set(sym,{busy:false,attemptedAt:E.quoteChecks.get(sym)?.attemptedAt,checkedAt:nowMs(),cached:Boolean(item.cached),error:''});
      }
     }else{const message=item?.error||'No valid price was returned for this stock.';if(kept){E.quoteFailures.set(sym,message);errors.push(sym+': '+message);}E.quoteChecks.set(sym,{...E.quoteChecks.get(sym),busy:false,error:message});}
    }
   }catch(e){for(const sym of chunk){if(!keepQuote(sym)&&!heatAllow.has(sym)){E.quoteChecks.delete(sym);continue;}E.quoteFailures.set(sym,e.message);E.quoteChecks.set(sym,{...E.quoteChecks.get(sym),busy:false,error:e.message});}errors.push(e.message);break;}
   if(errors.some(x=>/rate limit|budget|cooldown/i.test(x)))break;
  }
  E.lastQuoteError=errors[0]||'';alertBanner(E.lastQuoteError&&E.quotes.size===0?E.lastQuoteError:'');
  if(!errors.length||E.quotes.size)E.lastQuoteRefreshAt=nowMs();
 }finally{E.fetching=false;renderAll();syncQuoteRefreshStatus();window.Look43?.refresh?.();if(['1H','1D'].includes(E.range)||E.chartPoints.length>0)loadChart(false);if(E.view==='heatmap'&&heatApi&&typeof heatApi.refreshAfterQuotes==='function')heatApi.refreshAfterQuotes();}
}
async function autoQuoteCycle(){
 if(!E.configured||E.fetching||!E.watch.length)return;
 if(E.backgroundCollector){
   E.fetching=true;
   try{
     const symbols=[...new Set([...E.watch,...desiredSubscriptions()])].slice(0,60);
     const data=await api('/api/saved-quotes?symbols='+encodeURIComponent(symbols.join(',')));
     for(const item of data.items||[]){
       if(!E.watch.includes(item.symbol)&&E.selected!==item.symbol)continue;
       const existing=E.quotes.get(item.symbol);
       if(!existing||existing.quote.t<=item.quote.t)E.quotes.set(item.symbol,item);
     }
     renderAll();window.Look43?.refresh?.();if(E.view==='overview')loadChart(false);
   }catch{/* Keep saved quotes and their original timestamps. */}
   finally{E.fetching=false;}
   return;
 }
 // Snapshot/demo hosts: fill missing watch prices first (including TTWO) so Overview is not blank.
 if(E.demoMode){
   const missing=[...new Set([E.selected,...E.watch].filter(sym=>safeSymbol(sym)&&(E.watch.includes(sym)||sym===E.selected)&&!quoteFor(sym)))].slice(0,PUBLIC_QUOTE_MAX);
   if(missing.length){await loadQuotes(missing);return;}
 }
 const visible=E.watch.slice(),start=E.refreshStep%visible.length,batch=[];
 if(safeSymbol(E.selected)&&E.watch.includes(E.selected)) batch.push(E.selected);
 for(let i=0;i<visible.length&&batch.length<QUOTE_BATCH_SIZE;i++){
   const sym=visible[(start+i)%visible.length];
   if(!batch.includes(sym)) batch.push(sym);
 }
 // LIVE public host: fold in a few visible heatmap symbols without flooding Finnhub.
 if(publicLiveQuotes()&&typeof Heatmap!=='undefined'&&typeof Heatmap.liveDepthSymbols==='function'){
   for(const sym of Heatmap.liveDepthSymbols()){
     if(batch.length>=PUBLIC_QUOTE_MAX)break;
     if(!batch.includes(sym)) batch.push(sym);
   }
 }
 E.refreshStep=(start+Math.min(QUOTE_BATCH_SIZE,visible.length))%Math.max(visible.length,1);await loadQuotes(batch);
}

async function setupTokenStatus(){try{if(E.demoMode){const status=await api('/api/status');E.configured=Boolean(status.configured);E.massiveConfigured=Boolean(status.massive_configured);$('diag-budget').textContent='0 / 48';
    // Public host has no Mac intraday collector — land on bundled / Massive daily closes so Overview shows history.
    if(['1H','1D','5D'].includes(E.range)){E.range='1Y';document.querySelectorAll('#overview-ranges button').forEach(b=>b.classList.toggle('active',b.dataset.range==='1Y'));}
    syncConnectionUI();await autoQuoteCycle();loadNews();loadChart();return}if(location.port&&location.port!=='8765')alertBanner('Market Desk is on a different local port ('+location.port+'). If earlier notes appear missing, close older Market Desk Terminal windows and relaunch on port 8765 before importing/migrating.');const status=await api('/api/status');E.configured=Boolean(status.configured);E.massiveConfigured=Boolean(status.massive_configured);if(E.massiveConfigured&&E.forecastEnabled&&['1H','1D','5D'].includes(E.range)){E.range='1Y';document.querySelectorAll('#overview-ranges button').forEach(b=>b.classList.toggle('active',b.dataset.range==='1Y'));}$('diag-budget').textContent=status.api_used_last_60s+' / '+status.api_budget;E.backgroundCollector=Boolean(status.backgroundCollector);syncConnectionUI();if(E.configured){connectWS();await autoQuoteCycle();loadNews();loadChart();}else if(E.massiveConfigured){loadChart();toast('Massive history is ready; Finnhub live quotes are not connected.');}else{alertBanner('Welcome to Market Desk Reborn. Use All tools → Settings to connect market prices. Local research, SEC accounts and practice tools can be used separately.')}}catch(e){alertBanner('Local server error: '+e.message)}}
let tradeDisplayTimer=null, tradeChartTimer=null;
function appendRecordedTrade(){
  if(!['1H','1D'].includes(E.range))return;
  const trade=E.trades.get(E.selected);
  if(!trade||!Number.isFinite(trade.t)||!Number.isFinite(trade.p))return;
  if(E.chartPoints.some(point=>point.t===trade.t))return;
  E.chartPoints.push({t:trade.t,p:trade.p,source:'finnhub_websocket'});
  E.chartPoints.sort((a,b)=>a.t-b.t);
  drawChart();
}
function scheduleTradeRefresh(updateSelected){
  // Preserve smooth interaction even when the exchange emits many trades per second.
  if(!tradeDisplayTimer) tradeDisplayTimer=setTimeout(()=>{tradeDisplayTimer=null;renderAll()},180);
  // A daily chart is closes, not trades. Reloading it here waited on the forecast and hid the line.
  if(updateSelected&&E.view==='overview'&&['1H','1D'].includes(E.range)&&!tradeChartTimer) tradeChartTimer=setTimeout(()=>{
    tradeChartTimer=null;appendRecordedTrade();
  },950);
}
let streamPoll=0,streamGeneration=0;
function stopWS(){
  streamGeneration++;
  clearTimeout(streamPoll);
  streamPoll=0;
  E.wsOpen=false;E.wsError='';E.subscribed.clear();
}
function acceptCollectorPacket(packet){
  E.wsOpen=packet.status?.stream==='Connected';
  E.wsError=E.wsOpen?'':packet.status?.stream||'Waiting for collector';
  E.subscribed=new Set(packet.symbols||[]);
  const received=[];
  const now=nowMs();
  for(const row of packet.events||[]){
    if(!E.subscribed.has(row.s)||!Number.isFinite(row.p)||row.p<=0||row.p>1e9||
       !Number.isFinite(row.v)||row.v<=0||row.v>1e12||!Number.isInteger(row.t)||
       !Number.isInteger(row.receivedAt)||row.receivedAt>now+5000||
       row.t<now-300000||row.t>now+60000)continue;
    if(!E.trades.has(row.s)||E.trades.get(row.s).t<=row.t)E.trades.set(row.s,row);
    E.verifiedAt=Math.max(E.verifiedAt||0,row.receivedAt);
    received.push(row);
  }
  if(received.length){
    scheduleTradeRefresh(received.some(row=>row.s===E.selected));
    if(typeof tapeOnTrades==='function')tapeOnTrades(received);
  }
  const recovered=E.collectorDown;
  E.collectorDown=false;
  if(packet.gap||recovered){
    const feed=$('look43-feed');
    if(feed)feed.textContent=packet.gap?'Collector found a gap. Reading saved prices.':'Collector reconnected. Reading saved prices.';
    if(['1H','1D'].includes(E.range))loadChart(false);
    if(E.view==='tape'&&typeof tapeReload==='function')tapeReload();
  }
  syncConnectionUI();
}
function connectWS(){
  stopWS();
  if(E.demoMode)return;
  if(!E.configured){
    E.wsOpen=false;E.wsError='No Finnhub key';E.subscribed.clear();syncConnectionUI();
    return;
  }
  const generation=streamGeneration;
  let cursor=0,epoch='';
  E.wsError='Connecting to Finnhub…';
  E.collectorDown=false;
  syncConnectionUI();
  async function poll(){
    if(generation!==streamGeneration)return;
    try{
      const priority=E.view==='overview'?E.selected:E.view==='tape'&&typeof tapeSelectedSymbol==='function'?tapeSelectedSymbol():null;
      const packet=await post('/api/collector-pulse',{priority,cursor,epoch});
      if(generation!==streamGeneration)return;
      cursor=packet.cursor||0;epoch=packet.epoch||'';
      acceptCollectorPacket(packet);
      const busy=E.view==='tape'||(packet.events&&packet.events.length);
      streamPoll=setTimeout(poll,document.hidden?8000:busy?1000:3000);
      return;
    }catch{
      if(generation!==streamGeneration)return;
      E.collectorDown=true;E.wsOpen=false;E.wsError='Reconnecting to local collector…';E.subscribed.clear();syncConnectionUI();
    }
    streamPoll=setTimeout(poll,document.hidden?8000:2500);
  }
  poll();
}
function desiredSubscriptions(){
  const priorities=[];
  if(E.view==='overview'&&safeSymbol(E.selected))priorities.push(E.selected);
  const tapeSymbol=typeof tapeSelectedSymbol==='function'?tapeSelectedSymbol():null;
  if(tapeSymbol&&(E.watch.includes(tapeSymbol)||(E.view==='tape'&&DIRECTORY_BY_SYMBOL[tapeSymbol])))priorities.push(tapeSymbol);
  return new Set([...new Set([...priorities,...E.watch])].slice(0,30));
}
function resubscribe(){
  if(E.demoMode)return;
  if(!E.configured){connectWS();return;}
  if(!streamPoll)connectWS();
}
async function runDiagnostics(){
  if(E.probing)return;
  if(E.demoMode){
    $('diag-probe').textContent='✓ Demo bundle';
    $('diag-probe').className='diag-good';
    $('diag-tls').textContent='Static portfolio host';
    $('diag-rest').textContent='Bundled snapshot · not Finnhub live';
    $('diag-ws').textContent='Not used on public demo';
    $('diag-trades').textContent='Sample quotes only';
    $('diag-candles').textContent='Bundled daily bars where available';
    $('diag-storage').textContent='Browser storage only';
    $('diag-budget').textContent='0 / 48';
    $('diag-message').textContent='Public admissions demo. Run the Mac server for Finnhub connection tests.';
    $('diag-message').className='diag-result good';
    syncConnectionUI();
    return;
  }
  E.probing=true;
  const btn=$('diagnostic-refresh');btn.disabled=true;btn.textContent='Checking Finnhub…';
  $('diag-probe').textContent='Testing a fresh AAPL quote…';
  try{
    const probe=await api('/api/diagnose'); E.probe=probe;
    const good=probe.ok;
    $('diag-probe').textContent=good?'✓ Valid quote returned ('+probe.latency_ms+'ms)':'✕ '+probe.kind.replaceAll('_',' ');
    $('diag-probe').className=good?'diag-good':'diag-bad';
    $('diag-tls').textContent=probe.tls_trust||'Unknown';
    $('diag-message').textContent=probe.message+(good&&probe.quote_time_ms?' Provider time: '+fmtDateTime(probe.quote_time_ms)+'.':'');
    $('diag-message').className=good?'diag-result good':'diag-result issue';
    if(good)E.lastGoodQuoteAt=nowMs();
    const status=await api('/api/status');
    $('diag-budget').textContent=status.api_used_last_60s+' / '+status.api_budget;
    $('diag-storage').textContent=E.storageError||('Recording on · '+E.droppedTicks+' dropped events');
    syncConnectionUI();
  }catch(e){
    $('diag-probe').textContent='Local diagnostic failed';
    $('diag-message').textContent=e.message;
    $('diag-message').className='diag-result issue';
  }finally{E.probing=false;btn.disabled=false;btn.textContent='Test connection ↻'}
}

function exportWorkspace(){
 try{
  const data=JSON.stringify({format:'MarketDesk-Research-Backup',version:1,exportedAt:new Date().toISOString(),snapshot:snapshotWorkspace()},null,2);
  const blob=new Blob([data],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='MarketDesk-Research-Backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
  toast('Research backup exported. Your private provider keys are not included.');
 }catch(e){toast('Backup export failed: '+e.message)}
}
async function importWorkspace(file){
  if(!file)return;
  if(file.size>2500000){toast('Backup file is too large; please use an exported Market Desk research backup.');return}
  try{
    const payload=JSON.parse(await file.text());
    if(payload?.format!=='MarketDesk-Research-Backup'||payload.version!==1||!payload.snapshot)throw new Error('Not a recognised Market Desk research backup.');
    const raw=payload.snapshot;
    if(!Array.isArray(raw.watch)||!Array.isArray(raw.notes))throw new Error('Incomplete backup file.');
    const watch=[...new Set(raw.watch.map(v=>String(v).toUpperCase()).filter(safeSymbol))].slice(0,60);
    const notes=raw.notes.slice(0,250).filter(x=>x&&typeof x==='object').map(n=>Object.fromEntries(
      ['title','thesis','risk','evidence','date'].map(k=>[k,String(n[k]??'').slice(0,k==='title'?180:k==='date'?90:8000)])));
    const names={};
    if(raw.names&&typeof raw.names==='object'&&!Array.isArray(raw.names))for(const [k,v] of Object.entries(raw.names).slice(0,100)){
      if(safeSymbol(k)&&typeof v==='string')names[k]=v.slice(0,110);
    }
    if(raw.watch.length&&!watch.length)throw new Error('This backup has no valid watchlist symbols.');
    // Validate optional new paper-trading data BEFORE changing any existing workspace fields.
    let cleanPaper=null;
    if(raw.portfolio!==undefined){
      const paper=raw.portfolio;
      if(!paper||!Array.isArray(paper.trades)||paper.trades.length>250)throw new Error('Invalid paper portfolio in this backup.');
      try{MD19Models.portfolio(paper.capital,paper.trades)}catch(err){throw new Error('Invalid paper portfolio: '+err.message)}
      cleanPaper={capital:Number(paper.capital),trades:paper.trades.slice(0,250).map(t=>({symbol:String(t.symbol).toUpperCase(),side:t.side,qty:Number(t.qty),price:Number(t.price),date:String(t.date||'').slice(0,40)}))};
    }
    let cleanDrafts=null;if(raw.analystDrafts!==undefined)cleanDrafts=await post('/api/v3/drafts-validate',{drafts:raw.analystDrafts});
    let cleanV3=null;if(raw.v3!==undefined){const checked=await post('/api/v3/calculate',{state:raw.v3});cleanV3=checked.state;}
    // No API keys, executable content or third-party files are ever restored.
    const records={'md-reborn-watch':watch,'md-reborn-names':names,'md-reborn-notes':notes,'md-reborn-reports':Array.isArray(raw.reports)?normaliseLocalReports(raw.reports):[]};
    if(cleanV3)records['md-reborn-v3']=cleanV3;
    if(cleanDrafts)records['md-analyst-drafts-v35']=cleanDrafts;
    if(raw.design&&typeof AppDesign!=='undefined')records['md-reborn-design-v28']=AppDesign.normalise(raw.design);
    if(raw.preferences&&typeof raw.preferences==='object')records['md-reborn-workstation-v1']=raw.preferences;
    if(safeSymbol(raw.tapeSymbol||''))records['md-tape-symbol']=raw.tapeSymbol;
    if(cleanPaper)records['md-reborn-portfolio']=cleanPaper;
    commitBrowserRecords(records);
    E.watch=watch;E.names={...STOCK_NAMES,...names};E.notes=notes;E.editIndex=null;
    if(typeof reportsOnView==='function')reportsOnView();
    E.chartPoints=[];E.chartForecast=null;E.candles.clear();E.forecastNews.clear();E.fundamentals.clear();E.news=null;
    E.selected=E.watch[0]||'';renderAll();renderNotes();loadChart();resubscribe();autoQuoteCycle();
    window.dispatchEvent(new Event('marketdesk:workspace-restored'));
    queueWorkspaceBackup();
    toast('Research backup imported. Quotes and trade history will continue to load from Finnhub and local records.');
  }catch(e){toast('Backup import failed: '+e.message)}
  finally{$('import-workspace').value=''}
}
async function runLocalAudit(){
  const btn=$('local-audit-run'),out=$('local-audit-output');
  if(E.demoMode){
    out.replaceChildren();
    for(const check of [{ok:true,name:'Demo snapshot',detail:'Bundled heatmap, quotes and charts'},{ok:true,name:'Website files',detail:'Static portfolio host'},{ok:true,name:'Mac database',detail:'Full integrity check needs server.py on your Mac'}]){
      const line=document.createElement('div');line.className='audit-line';
      const title=document.createElement('strong');title.textContent=(check.ok?'✓ ':'✕ ')+check.name;
      const detail=document.createElement('span');detail.textContent=check.detail;
      line.append(title,detail);out.appendChild(line);
    }
    const note=document.createElement('p');note.textContent='Public demo file check · no Mac database attached.';out.appendChild(note);
    return;
  }
  btn.disabled=true;out.textContent='Checking database, saved files and application assets…';
  try{
    const result=await api('/api/selftest');
    out.replaceChildren();
    for(const check of result.checks){
      const line=document.createElement('div');line.className='audit-line';
      const title=document.createElement('strong');title.textContent=(check.ok?'✓ ':'✕ ')+check.name;
      const detail=document.createElement('span');detail.textContent=check.detail;
      line.append(title,detail);out.appendChild(line);
    }
    const note=document.createElement('p');note.textContent=result.notice;out.appendChild(note);
  }catch(e){out.textContent='Local integrity audit failed: '+e.message}
  finally{btn.disabled=false}
}
let searchTimer,marketSearchRequest=0;
async function searchStocks(q){
 const seq=++marketSearchRequest,pane=$('search-results');q=q.trim();if(!q){pane.classList.add('hidden');return}
 pane.classList.remove('hidden');
 // Immediate results from known names even before stock-directory.json arrives.
 let local=localStockMatches(q);
 const render=(rows,note='')=>{pane.innerHTML=rows.map(x=>{const sym=String(x.symbol).toUpperCase();return `<div class="search-result"><div><strong>${escapeHtml(sym)} · ${escapeHtml(x.description||sym)}</strong><small>${escapeHtml(x.type||'Stock')} · ${escapeHtml(x.displaySymbol||sym)}</small></div><button data-add="${escapeHtml(sym)}" data-name="${escapeHtml(x.description||sym)}">${E.watch.includes(sym)?'OPEN':'+ ADD'}</button></div>`}).join('')+(note?`<p>${escapeHtml(note)}</p>`:'');};
 const waiting=E.demoMode
  ?'Searching the curated shortlist and Nasdaq listings index…'
  :(E.configured?'Searching Finnhub for more stocks…':'Add a Finnhub key in Settings for more search results and prices.');
 render(local,waiting);
 // Share one in-flight directory fetch with Stock Browser / look43.
 const dirP=loadStockDirectory().then(()=>{
  if(seq!==marketSearchRequest)return;
  local=localStockMatches(q);
  if(!searchRemoteDone.has(seq))render(local,waiting);
 }).catch(()=>null);
 if(!E.configured&&!E.demoMode){await dirP;if(seq===marketSearchRequest){local=localStockMatches(q);render(local,local.length?'':'No matching stocks. Check the name or stock symbol.');}return;}
 const alias=local.some(x=>x.symbol==='TTWO')&&(STOCK_ALIASES.TTWO||[]).some(x=>x.toUpperCase()===q.toUpperCase());
 try{
  const data=await api('/api/search?q='+encodeURIComponent(alias?'TTWO':q));
  await dirP;
  searchRemoteDone.add(seq);
  if(seq!==marketSearchRequest)return;
  local=localStockMatches(q);
  const seen=new Set(local.map(x=>x.symbol));
  const remote=(data.result||[]).filter(x=>{const sym=String(x.symbol||'').toUpperCase();if(!safeSymbol(sym)||seen.has(sym))return false;seen.add(sym);return true;});
  const list=[...local,...remote].slice(0,18);
  const note=list.length?(data.notice||(E.demoMode?'Curated shortlist first · wider listings are discovery-only.':'')):'No matching stocks. Check the name or stock symbol.';
  render(list,note);
 }catch(e){
  await dirP;
  searchRemoteDone.add(seq);
  if(seq===marketSearchRequest){local=localStockMatches(q);render(local,'More search results are unavailable: '+e.message);}
 }
}
const searchRemoteDone=new Set();

async function loadNews(force=false){
  const id=++newsReq,sym=safeSymbol(E.selected)?E.selected:'';
  const saved='/api/saved-news'+(sym?'?symbol='+encodeURIComponent(sym):'');
  // Public portfolio + configured Mac: prefer /api/news (serverless Finnhub or snapshot fallback).
  const preferLive=force||E.configured||E.demoMode;
  const live=preferLive?(sym?'/api/news?symbol='+encodeURIComponent(sym):'/api/news'):saved;
  try{
    let result=await api(live).catch(()=>id===newsReq?api(saved):{items:[]});
    if(id!==newsReq||sym!==(safeSymbol(E.selected)?E.selected:''))return;
    E.news=result.items||[];
    E.newsMeta={live:Boolean(result.live&&!result.demoMode),mode:result.mode||(result.demoMode?'snapshot':'live'),notice:result.notice||'',label:result.label||''};
    if(!E.news.length)$('news-content').innerHTML='<div class="empty-state"><h3>No saved headlines'+(sym?' for '+escapeHtml(sym):'')+'</h3><p>'+(sym?'This company has no headlines saved on this Mac. ':'')+'Refresh news asks the free Finnhub feed for the last 7 days. If the plan does not include that company, nothing is invented.</p></div>';
    else renderNews();
  }catch(error){
    if(E.news)renderNews();
    else $('news-content').innerHTML='<p>Saved news could not be read. '+escapeHtml(error.message)+'</p>';
  }
}
function newsModeBadge(n){
  if(n?.live&&!n?.demo&&!n?.demoMode)return {text:n?.label==='LIVE · CACHED'?'LIVE · CACHED':'LIVE · CACHED',cls:'is-live'};
  if(n?.label==='LIVE'||n?.label==='LIVE · CACHED'||n?.mode==='live')return {text:'LIVE · CACHED',cls:'is-live'};
  return {text:(n?.label&&String(n.label).toUpperCase().includes('DEMO'))?n.label:'DEMO DATA',cls:'is-demo'};
}
function newsDayKey(n){
  if(!n?.datetime)return 'Date not provided';
  try{return new Date(n.datetime*1000).toISOString().slice(0,10)}catch{return 'Date not provided'}
}
function newsDayLabel(day){
  if(day==='Date not provided')return day;
  try{
    return new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})+' UTC';
  }catch{return day}
}
function filterNewsItems(items){
  const filter=E.newsFilter||'all';
  return (items||[]).filter(n=>{
    if(!(n.headline&&validHttpLink(n.url)))return false;
    const badge=newsModeBadge(n);
    if(filter==='live')return badge.cls==='is-live';
    if(filter==='demo')return badge.cls==='is-demo';
    return true;
  });
}
function newsCards(items,mini=false){
  const valid=filterNewsItems(items).slice(0,mini?4:40);
  if(!valid.length)return `<div class="empty-state"><span>▤</span><h3>No verified headlines available</h3><p>News may be restricted by your plan, filtered out, or temporarily unavailable. Missing headlines are not invented.</p></div>`;
  if(mini){
    return valid.map(n=>{
      let stamp=n.datetime?fmtDateTime(n.datetime*1000):'Date not provided';
      const publisher=n.source||'Unspecified publisher';
      let src=escapeHtml('via Finnhub · publisher '+publisher),headline=escapeHtml(n.headline),link=escapeHtml(validHttpLink(n.url));
      const badge=newsModeBadge(n);
      const badgeHtml=`<span class="news-mode-badge ${badge.cls}">${escapeHtml(badge.text)}</span>`;
      return `<div class="news-mini-item">${badgeHtml}<small>${src}  ·  ${stamp}</small><a href="${link}" target="_blank" rel="noopener noreferrer">${headline} ↗</a></div>`;
    }).join('');
  }
  const groups=new Map();
  for(const n of valid){
    const day=newsDayKey(n);
    if(!groups.has(day))groups.set(day,[]);
    groups.get(day).push(n);
  }
  const days=[...groups.keys()].sort((a,b)=>{
    if(a==='Date not provided')return 1;
    if(b==='Date not provided')return -1;
    return b.localeCompare(a);
  });
  return days.map(day=>{
    const cards=groups.get(day).map(n=>{
      let stamp=n.datetime?fmtDateTime(n.datetime*1000):'Date not provided';
      const publisher=n.source||'Unspecified publisher';
      let src=escapeHtml('via Finnhub · publisher '+publisher),headline=escapeHtml(n.headline),link=escapeHtml(validHttpLink(n.url));
      const badge=newsModeBadge(n);
      const badgeHtml=`<span class="news-mode-badge ${badge.cls}">${escapeHtml(badge.text)}</span>`;
      const related=safeSymbol(n.symbol||n.related||'')?`<button type="button" class="link-btn news-symbol-link" data-select="${escapeHtml(String(n.symbol||n.related).toUpperCase())}">${escapeHtml(String(n.symbol||n.related).toUpperCase())} ↗</button>`:'';
      return `<article class="news-card"><div class="news-meta">${badgeHtml} ${src}  ·  ${stamp}${related?' · '+related:''}</div><h3>${headline}</h3><p>${escapeHtml((n.summary||'').slice(0,230))}</p><a href="${link}" target="_blank" rel="noopener noreferrer">Open linked source ↗</a></article>`;
    }).join('');
    return `<section class="news-day-group" aria-label="${escapeHtml(newsDayLabel(day))}"><h2 class="news-day-heading">${escapeHtml(newsDayLabel(day))}</h2><div class="news-day-cards">${cards}</div></section>`;
  }).join('');
}
function syncNewsChrome(){
  const asOf=$('news-asof');
  if(asOf){
    const meta=E.newsMeta||{};
    const label=meta.label||(meta.live?'LIVE · CACHED':'DEMO DATA');
    const notice=meta.notice||'';
    const total=Array.isArray(E.news)?E.news.length:0;
    const shown=filterNewsItems(E.news||[]).length;
    const filter=E.newsFilter&&E.newsFilter!=='all'?` · filter ${String(E.newsFilter).toUpperCase()}`:'';
    asOf.textContent=`${label}${filter} · showing ${shown} of ${total} headline${total===1?'':'s'}${notice?' · '+notice:''}`;
  }
  document.querySelectorAll('[data-news-filter]').forEach(btn=>{
    btn.setAttribute('aria-pressed',String(btn.dataset.newsFilter===(E.newsFilter||'all')));
  });
}
function renderNews(){
  if(!E.news)return;
  syncNewsChrome();
  if($('news-content'))$('news-content').innerHTML=newsCards(E.news);
  if($('overview-news'))$('overview-news').innerHTML=newsCards(E.news,true);
}
async function loadCompany(){const id=++companyReq;let sym=$('company-select').value||E.selected;if(!sym){$('company-content').textContent='Add a stock to your watchlist to see company details.';return}if(!E.configured){$('company-content').innerHTML='<div class="empty-state"><h3>Connect Finnhub first</h3></div>';return}if(E.fundamentals.has(sym)){if(id===companyReq)showCompany(sym,E.fundamentals.get(sym));return}$('company-content').innerHTML='<div class="empty-state"><h3>Loading genuine company information…</h3></div>';try{const data=await api('/api/company?symbol='+encodeURIComponent(sym));if(id!==companyReq||($('company-select').value||E.selected)!==sym)return;data.retrievedAt=Number(data.retrieved_at)||Date.now();data.clientReceivedAt=Date.now();E.fundamentals.set(sym,data);showCompany(sym,data)}catch(e){if(id===companyReq&&$('company-select').value===sym)$('company-content').innerHTML=`<div class="empty-state"><h3>Company data unavailable</h3><p>${escapeHtml(e.message)}</p></div>`}}
function showCompany(sym,data){
 if($('company-select').value!==sym)return;
 const p=data.profile||{},metrics=data.metrics?.metric||{},name=p.name||safeName(sym),q=quoteFor(sym);
 if(p.name)E.names[sym]=p.name;
 const badge=quoteModeBadge(sym);
 const changeClass=q?signClass(q.change):'neutral';
 const quoteValue=q?fmtUnit(sym,q.p):'Not received';
 const quoteChange=q?fmtPct(q.change):'Waiting for a price';
 const quoteMeta=q?('Latest quote: '+fmtDateTime(q.t)):'No quote has been received for this company yet.';
 let kv=[['Exchange',p.exchange],['Industry',p.finnhubIndustry],['Website',p.weburl],['IPO date',p.ipo],['Currency',p.currency],['Headquarters',p.country]];
 let metricValues=[['Market cap (provider)',p.marketCapitalization?('$'+fmtNum(p.marketCapitalization/1000,2)+'bn'):'Unavailable'],['P/E ratio',metrics.peBasicExclExtraTTM??metrics.peTTM],['52-week high',metrics['52WeekHigh']],['52-week low',metrics['52WeekLow']],['Dividend yield',metrics.dividendYieldIndicatedAnnual]];
 const logo=validHttpLink(p.logo);
 $('company-content').innerHTML=`<div class="surface company-hero">${logo?`<img class="company-logo" alt="" src="${escapeHtml(logo)}">`:'<span class="symbol-avatar" style="width:60px;height:60px;font-size:18px">'+escapeHtml(sym.slice(0,2))+'</span>'}<div><h2>${escapeHtml(name)}</h2><p>${escapeHtml(sym)}  ·  ${escapeHtml(p.exchange||'Exchange unreported')}  ·  ${escapeHtml(p.finnhubIndustry||'Sector not provided')}</p><div class="company-hero-quote"><strong>${escapeHtml(quoteValue)}</strong><span class="company-hero-change ${changeClass}">${escapeHtml(quoteChange)}</span><span class="quote-mode-badge ${badge.cls}" title="Cached REST quotes are not WebSocket ticks">${escapeHtml(badge.text)}</span></div><p>${escapeHtml(quoteMeta)}</p></div></div><div class="company-metrics">${metricValues.slice(0,4).map(([label,value])=>`<div class="metric-card"><span>${escapeHtml(label)}</span><strong>${value===undefined||value===null||value===''?'Unavailable':escapeHtml(value)}</strong></div>`).join('')}</div><div class="surface company-about"><h3>Company profile</h3><div class="kv">${kv.map(([label,value])=>`<div><span>${escapeHtml(label)}</span><strong>${value?escapeHtml(value):'Not available'}</strong></div>`).join('')}</div><p>Company market value and financial ratios can have different dates from the quote above. Company details may be old or missing from your plan. ${data.metrics_error?'Metrics provider note: '+escapeHtml(data.metrics_error):''}</p><p>Primary source: Finnhub /stock/profile2 and /stock/metric. Missing figures are not guessed.</p></div>`
}
function ytdWindowMs(now=nowMs()){
  const d=new Date(now);
  // Calendar YTD in UTC — Massive EOD stamps are UTC midnights for US sessions.
  const start=Date.UTC(d.getUTCFullYear(),0,1);
  return Math.max(86400000, now-start);
}
function timeWindow(range,now=nowMs()){
  const day=86400000;
  if(range==='YTD')return ytdWindowMs(now);
  // 5D / 1W use ~7 calendar days so weekends still leave ~5 EOD sessions on the plot.
  // Daily Overview ranges re-anchor that window to the last authentic close via
  // ChartResearch.dailyChartWindow — wall-clock alone empties 1W when EOD lags.
  return ({'1H':1/24,'1D':1,'5D':7,'1W':7,'1M':30,'3M':90,'6M':183,'1Y':365,'2Y':730,'5Y':1826,'10Y':3653}[range]||1)*day;
}
function forecastHorizon(range){return ({'1W':5,'1M':10,'3M':20,'YTD':60,'1Y':60,'2Y':60,'5Y':60,'10Y':60,'6M':30,'5D':3})[range]||0}
function setChartRange(range){
  if(!['1H','1D','5D','1W','1M','3M','6M','YTD','1Y','2Y','5Y','10Y'].includes(range))return;
  resetSessionReplay();
  E.heatmapWindow=null;E.forecastFocus=false;E.range=range;E.chartForecast=null;E.chartSource='Loading your chosen period';
  E.chartStale=E.chartPoints.length>0;
  window.Chart43?.backToLive();window.Move44?.clear();
  document.querySelectorAll('#overview-ranges button').forEach(el=>{
    const on=el.dataset.range===range;
    el.classList.toggle('active',on);
    if(on&&typeof el.scrollIntoView==='function')el.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'});
  });
  setChartUpdating(true,'Loading '+range+' past prices…');
  // Keep the last path on screen until loadChart swaps in the new window.
  drawChart();loadChart();
}
let chartReq=0,sessionRequest=0,newsReq=0,companyReq=0;
const macSessionCache=new Map();
/** Live Horizons slice 2: Mac Overview chart chrome only (public demo untouched). */
function chartMacDesk(){return !E.demoMode}
async function fetchMacIntradaySession(sym){
  const hit=macSessionCache.get(sym);
  if(hit&&nowMs()-hit.savedAt<(hit.points?.length?900000:120000))return hit;
  try{
    const data=await api('/api/v3/equity-session?symbol='+encodeURIComponent(sym));
    const points=Array.isArray(data?.points)?data.points:[];
    const row={
      savedAt:nowMs(),symbol:sym,status:data?.status||'unavailable',day:data?.day||'',
      points,coverage:data?.coverage||null,
      notice:data?.notice||(points.length?'':'Free Finnhub + Massive Basic cannot supply a live 1D equity candle series for this stock. Gaps stay empty — no prices are invented.')
    };
    macSessionCache.set(sym,row);return row;
  }catch(error){
    const row={savedAt:nowMs(),symbol:sym,status:'error',day:'',points:[],coverage:null,
      notice:error.message||'Free feed cannot supply 1D bars. Gaps stay empty — no prices are invented.'};
    macSessionCache.set(sym,row);return row;
  }
}
function renderChartMacStatus(opts={}){
  const panel=$('chart-mac-status'),retry=$('chart-mac-retry');
  if(!panel)return;
  const mac=chartMacDesk();
  panel.hidden=!mac;
  if(!mac){if(retry)retry.hidden=true;return}
  const set=(id,text)=>{const el=$(id);if(el)el.textContent=text||'—'};
  set('chart-mac-range',opts.range||E.range||'—');
  set('chart-mac-source',opts.source||E.chartSource||'—');
  set('chart-mac-freshness',opts.freshness||'—');
  set('chart-mac-gaps',opts.gaps||'—');
  const notice=$('chart-mac-notice');
  if(notice)notice.textContent=opts.notice||'';
  if(retry){retry.hidden=!opts.canRetry;retry.disabled=Boolean(E.chartUpdating)}
}
function chartMacRetry(){
  if(!chartMacDesk())return;
  const sym=E.selected;
  if(sym)macSessionCache.delete(sym);
  E.candles.clear();historyRevision++;pendingHistory.clear();
  resetSessionReplay();E.chartForecast=null;
  setChartUpdating(true,'Retrying chart load…');
  loadChart(true,true);
}
function chartSeriesFreshness(packet,points,providerLabel){
  if(packet&&typeof packet==='object'){
    const label={live:'LIVE · CACHED',delayed:'DELAYED',saved:'SAVED'}[packet.freshness]||String(packet.freshness||'SAVED').toUpperCase();
    const when=Number.isFinite(packet.asOf)?new Date(packet.asOf).toLocaleString('en-GB'):'';
    return label+(when?' · AS OF '+when:'')+(providerLabel?' · '+providerLabel:'');
  }
  const last=points?.at?.(-1)?.t;
  if(Number.isFinite(last))return 'AS OF '+new Date(last).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})+(providerLabel?' · '+providerLabel:'');
  return providerLabel||'Unavailable';
}
/** Read-only probe for Chromium / offline harnesses (no secrets). */
if(typeof window!=='undefined')window.MarketDeskChartProbe={
  state(){
    const points=Array.isArray(E.chartPoints)?E.chartPoints:[];
    const research=window.ChartResearch;
    return {
      demo:Boolean(E.demoMode),
      range:E.range||'',
      chartSource:E.chartSource||'',
      points:points.length,
      segments:typeof research?.chartSegments==='function'?research.chartSegments(points,E.range||'1D').length:0,
      gaps:typeof research?.chartGaps==='function'?research.chartGaps(points,E.range||'1D').length:0
    };
  }
};

function resetSessionReplay(){
  sessionRequest++;
  E.sessionReplay=null;
  const button=$('chart-session38'),status=$('chart-session38-status');
  if(button){button.disabled=false;button.textContent='Load last available US date';}
  if(status)status.textContent='';
}

async function toggleSessionReplay(){
  if(E.sessionReplay){resetSessionReplay();loadChart();return;}
  const symbol=E.selected,button=$('chart-session38'),status=$('chart-session38-status');
  if(!DIRECTORY_BY_SYMBOL[symbol]){status.textContent='Choose a company in the US stock directory.';return;}
  const id=++sessionRequest;
  button.disabled=true;status.textContent='Checking saved and available Massive minute bars…';
  try{
    const data=await api('/api/v3/equity-session?symbol='+encodeURIComponent(symbol));
    if(id!==sessionRequest||symbol!==E.selected)return;
    if(!data.points?.length)throw Error(data.notice||'No available minute history.');
    E.sessionReplay=data;E.heatmapWindow=null;
    if(!['1H','1D'].includes(E.range))E.range='1D';
    document.querySelectorAll('#overview-ranges button').forEach(el=>el.classList.toggle('active',el.dataset.range===E.range));
    button.textContent='Return to recorded prices';
    status.textContent='Showing '+data.day+' New York time · '+(data.status==='saved'?'saved ':'')+'Massive minute bars.';
    loadChart();
  }catch(error){
    if(id===sessionRequest)status.textContent=error.message;
  }finally{
    if(id===sessionRequest)button.disabled=false;
  }
}

function renderSessionReplay(replay){
  const rows=ChartResearch.normaliseDaily(replay.points).map(point=>({...point,source:'massive_minute'}));
  const end=rows.at(-1)?.t||Date.now();
  const cutoff=E.range==='1H'?end-3600000:(rows[0]?.t||end)-60000;
  E.chartPoints=rows.filter(point=>point.t>cutoff);
  E.chartDomain={from:cutoff,to:end,range:E.range};
  E.savedSession=false;E.chartForecast=null;E.chartStale=false;setChartUpdating(false);
  E.chartSource='MASSIVE · '+replay.day+' NEW YORK DATE';
  E.lastHistoryStatus='Massive split-adjusted minute history';
  $('chart-data-coverage').textContent=(replay.coverage?ChartResearch.describeCoverage(replay.coverage)+' · ':'')+E.chartPoints.length+' minute closes · '+replay.day+' New York date'+(E.range==='1H'?' · final recorded hour':'');
  $('overview-chart-note').textContent='Completed date from Massive. Includes any extended-hours bars supplied by the provider. The latest Finnhub quote is displayed separately.';
  const analysis=$('mdi-chart');if(analysis)analysis.textContent='';
  forecastStatus('Historical minute closes from Massive.');
  renderOverview();drawChart();if(typeof window.Desk!=='undefined')window.Desk.historyChanged();
}

const pendingHistory=new Map();
let historyRevision=0;
async function historicalFor(sym,range=E.range,useImported=true,refreshDaily=false){
  const years=range==='10Y'?10:range==='5Y'?5:range==='2Y'?2:1;
  const cacheKey=sym+':'+years+(useImported?':chart':':provider'),revision=historyRevision;
  // Reuse the same daily request across ranges with the same required depth.
  // Massive daily EOD takes priority when configured; Finnhub handles live data.
  // A short-lived denied/no-data response also avoids retry storms on free plans.
  const cached=E.candles.get(cacheKey);
  const cacheAge=cached?.status==='ok'?900000:(cached?.kind==='massive_local_budget'||cached?.kind==='massive_rate_limit'?45000:120000);
  if(!refreshDaily&&cached&&nowMs()-cached.savedAt<cacheAge)return cached;
  if(pendingHistory.has(cacheKey))return pendingHistory.get(cacheKey);
  const request=(async()=>{
    try{
      const imported=useImported?await api('/api/imported-history?symbol='+encodeURIComponent(sym)):{status:'no_data'};
      if(imported.status==='ok'){
        const state={...imported,savedAt:nowMs(),points:ChartResearch.normaliseDaily(imported.points),cached:true,message:'User-imported daily prices; not independently verified.'};
        if(revision===historyRevision){E.candles.set(cacheKey,state);if(useImported)E.candles.set(sym,state);}return state;
      }
      // Free Massive clips this request to its two-year entitlement. Longer
      // requests never silently claim to cover five or ten years.
      // Short/medium daily ranges (5D…1Y/YTD) request the full Basic window so
      // Finnhub 403 → Massive EOD still yields dense history for range switches.
      const end=Math.floor(nowMs()/1000),from=end-(years===1?750:Math.ceil(years*365.25)+2)*86400;
      const query=`?symbol=${encodeURIComponent(sym)}&resolution=D&from=${from}&to=${end}${refreshDaily?'&refresh=1':''}`;
      // Chart opening is local-first, even with keys configured. Refresh is explicit.
      // Forecast research keeps its existing provider path and source separation.
      let res;
      if(useImported&&!refreshDaily){
        // Public Vercel: prefer /api/candles so Finnhub history is not shadowed by bundled saved-daily.
        if(E.demoMode){
          try{res=await api('/api/candles'+query)}catch{/* fall through to saved-daily / provider paths */}
        }else{
          try{res=await api('/api/saved-daily'+query)}catch{/* Try the existing provider route only if no saved response is readable. */}
        }
      }
      if(res?.status!=='ok'){
        const historyPath=!E.massiveConfigured&&!E.configured?'/api/saved-daily':'/api/candles';
        try{res=await api(historyPath+query)}catch(error){
          const saved=await api('/api/saved-daily'+query).catch(()=>null);
          if(saved?.status==='ok')res={...saved,refresh_error:error.message};else throw error;
        }
        if(res.status!=='ok'){
          const saved=await api('/api/saved-daily'+query).catch(()=>null);
          if(saved?.status==='ok')res={...saved,refresh_error:res.message||'New prices unavailable'};
        }
      }
      let state={savedAt:nowMs(),status:res.status||'no_data',points:[],message:res.message||'',symbol:sym,provider:res.provider||(E.massiveConfigured?'massive':'finnhub'),source:res.source||'',cached:Boolean(res.cached),refreshError:res.refresh_error||'',notice:res.notice||'',kind:res.kind||'',coverage:res.coverage||null,live:Boolean(res.live),mode:res.mode||'',demoMode:res.demoMode,label:res.label||''};
      if(res.status==='ok'&&res.candles){
        const c=res.candles;
        state.points=ChartResearch.normaliseDaily((c.t||[]).map((ts,i)=>({t:Number(ts)*1000,p:Number(c.c?.[i])})));
        state.status=state.points.length?'ok':'no_data';
      }
      if(revision===historyRevision){E.candles.set(cacheKey,state);if(useImported)E.candles.set(sym,state);}return state;
    }catch(e){const state={savedAt:nowMs(),status:'error',points:[],message:e.message,symbol:sym};if(revision===historyRevision){E.candles.set(cacheKey,state);if(useImported)E.candles.set(sym,state);}return state}
    finally{if(pendingHistory.get(cacheKey)===request)pendingHistory.delete(cacheKey)}
  })();
  pendingHistory.set(cacheKey,request);return request;
}
async function forecastHeadlines(sym){
  // Public portfolio reports configured:true via cloud-host; also allow demoMode so snapshot/serverless news works.
  if(!E.configured&&!E.demoMode)return {items:[],available:false,live:false};
  const hit=E.forecastNews.get(sym);
  if(hit&&nowMs()-hit.savedAt<420000)return hit;
  try{
    const response=await api('/api/news?symbol='+encodeURIComponent(sym));
    const items=(response.items||[]).slice(0,36);
    const live=Boolean(response.live&&!response.demoMode);
    const entry={savedAt:nowMs(),items,message:response.notice||'',available:items.length>0,live,mode:response.mode||(live?'live':'snapshot'),label:response.label||(live?'LIVE':'DEMO DATA')};
    E.forecastNews.set(sym,entry);return entry;
  }catch(e){const entry={savedAt:nowMs(),items:[],message:e.message,available:false,live:false};E.forecastNews.set(sym,entry);return entry}
}
function forecastStatus(note,active=false){const el=$('chart-forecast-legend');if(el){el.textContent=note;el.classList.toggle('active',active)}}
function coverageStatus(points,cutoff,end,rawCount){
  const result=ChartResearch.coverage(points,cutoff,end);
  if(!result.count)return '0 recorded prices in '+E.range;
  const earliest=new Date(result.first).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  const latest=new Date(result.last).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  return `${result.count} recorded prices · ${earliest} – ${latest}${rawCount>result.count?' · filtered for '+(E.heatmapWindow?.label||E.range):''}`;
}
async function loadChart(fetchHistorical=true,refreshDaily=false){
  // A background quote refresh must not invalidate an in-flight daily history load.
  if (!fetchHistorical && E.chartUpdating && !['1H','1D'].includes(E.range)) return;
  if(!E.selected){E.chartPoints=[];E.chartForecast=null;E.chartSource='No stock selected';E.chartStale=false;setChartUpdating(false);drawChart();renderChartMacStatus({range:E.range,source:'No stock selected',freshness:'—',gaps:'—',notice:'',canRetry:false});return}
  const id=++chartReq,sym=E.selected,range=E.range;
  // Only dim the canvas for symbol/range switches — quiet background refreshes stay solid.
  if(!E.chartUpdating&&(E.chartStale||!E.chartPoints.length))setChartUpdating(true,'Loading '+range+' past prices…');
  if(E.sessionReplay?.symbol===sym){renderSessionReplay(E.sessionReplay);renderChartMacStatus({range,source:E.chartSource,freshness:chartSeriesFreshness(E.sessionReplay?.coverage,E.chartPoints,'Massive minute'),gaps:'Missing minutes stay empty',notice:E.sessionReplay?.coverage?.notice||'',canRetry:false});return;}
  let end=nowMs(),cutoff=end-timeWindow(range),savedSession=false;
  if(E.heatmapWindow){cutoff=Date.parse(E.heatmapWindow.start+'T00:00:00Z');end=Date.parse(E.heatmapWindow.end+'T23:59:59Z');}
  E.chartDomain={from:cutoff,to:end,range};
  E.chartForecast=null;
  let local=[],localCoverage=null;
  try{const r=await api('/api/history?symbol='+encodeURIComponent(sym)+'&since='+Math.floor(cutoff));local=r.points||[];localCoverage=r.coverage||null}
  catch(e){console.warn('Local chart records unavailable:',e.message)}
  if(id!==chartReq||sym!==E.selected||range!==E.range)return;
  let historical=E.candles.get(sym);
  if(!['1H','1D'].includes(range) && fetchHistorical)historical=await historicalFor(sym,range,true,refreshDaily);
  if(id!==chartReq||sym!==E.selected||range!==E.range)return;
  // Mac 1D: try real Massive completed-session minutes first. Free feed often cannot
  // supply a live 1D series — say so and leave gaps; never invent fills.
  let macIntraday=null;
  if(chartMacDesk()&&range==='1D'&&!E.sessionReplay){
    macIntraday=await fetchMacIntradaySession(sym);
    if(id!==chartReq||sym!==E.selected||range!==E.range)return;
  }
  const valid=x=>Number.isFinite(x.t)&&Number.isFinite(x.p)&&x.p>0&&x.p<=1e9&&x.t>=cutoff&&x.t<=end+60000;
  let actual=local.map(x=>({t:Number(x.t),p:Number(x.p),source:x.source})).filter(valid);
  let haveMacProvider1D=false;
  if(macIntraday?.points?.length){
    const rows=ChartResearch.normaliseDaily(macIntraday.points).map(point=>({...point,source:'massive_minute'}));
    const sessionEnd=rows.at(-1)?.t||end;
    const sessionCut=E.range==='1H'?sessionEnd-3600000:(rows[0]?.t||sessionEnd)-60000;
    end=sessionEnd;cutoff=sessionCut;E.chartDomain={from:cutoff,to:end,range};
    actual=rows.filter(p=>Number.isFinite(p.t)&&Number.isFinite(p.p)&&p.p>0&&p.t>=cutoff&&p.t<=end+60000);
    haveMacProvider1D=actual.length>0;
  }else if(['1H','1D'].includes(range)&&!actual.length){
    // An empty present-day window after sleep is not deletion. Recover the last
    // recorded session with its real dates; never shift prices to today's time.
    try{
      const saved=await api('/api/history?symbol='+encodeURIComponent(sym)+'&since=0');
      if(id!==chartReq||sym!==E.selected||range!==E.range)return;
      const past=(saved.points||[]).map(x=>({t:Number(x.t),p:Number(x.p),source:x.source})).filter(x=>Number.isFinite(x.t)&&x.t>0&&x.t<=end&&Number.isFinite(x.p)&&x.p>0&&x.p<=1e9).sort((a,b)=>a.t-b.t);
      if(past.length){end=past.at(-1).t;cutoff=end-timeWindow(range);actual=past.filter(valid);local=past;savedSession=true;E.chartDomain={from:cutoff,to:end,range};}
    }catch(error){console.warn('Saved session unavailable:',error.message)}
  }
  const haveDaily=!['1H','1D'].includes(range)&&historical?.status==='ok'&&historical.points?.length;
  let source=E.demoMode?'BUNDLED DEMO OBSERVATIONS':'LOCALLY RECORDED FINNHUB OBSERVATIONS';
  let dailyAnchored=false;
  if(haveMacProvider1D){
    source='MASSIVE · '+(macIntraday.day||'SESSION')+' NEW YORK DATE · COMPLETED SESSION MINUTES';
  }else if(haveDaily){
    // Never splice locally recorded minute-level observations into historical DAILY
    // candles. When the computer sleeps, the local record has gaps; blending the
    // two frequencies previously created spikes/triangles that looked like prices.
    // The separately displayed latest Finnhub quote is intentionally NOT a candle.
    const candleSource=historical.provider==='imported'?'user_imported_daily':historical.provider==='massive'?'massive_daily':'finnhub_candle';
    if(E.heatmapWindow){
      actual=historical.points.filter(valid).map(x=>({...x,source:candleSource}));
    }else{
      // Anchor 5D/1W/… to the last authentic EOD stamp. Wall-clock cutoffs empty
      // short windows when Massive/Finnhub cache or the session calendar lags "now"
      // (weekends, holidays) while 1M/1Y still show — no synthetic fills, no time shift.
      const win=ChartResearch.dailyChartWindow(historical.points,range,end);
      if(win.asOf!=null){
        end=win.to;
        cutoff=win.from;
        E.chartDomain={from:cutoff,to:end,range};
        dailyAnchored=Boolean(win.anchored);
      }
      actual=(win.points||[]).filter(x=>Number.isFinite(x.t)&&Number.isFinite(x.p)&&x.p>0&&x.p<=1e9&&x.t>=cutoff&&x.t<=end+60000)
        .map(x=>({...x,source:candleSource}));
    }
    if(E.demoMode){
      if(historical.live||historical.mode==='live'||(historical.demoMode===false&&(historical.provider==='finnhub'||historical.provider==='massive'))){
        // Tutor-facing: label the *chart series*, not the large quote mark beside it.
        source=historical.provider==='massive'
          ?'CHART · LIVE CACHED EOD CLOSES'
          :'CHART · LIVE CACHED EOD CLOSES';
      }else{
        source='CHART · BUNDLED DEMO DAILY CLOSES';
      }
    }else{
      source=historical.provider==='imported'?'IMPORTED DAILY PRICES · UNVERIFIED':historical.provider==='massive'?'MASSIVE EOD DAILY CLOSES (SPLIT-ADJUSTED)':'FINNHUB HISTORICAL DAILY CLOSES';
      if(historical.provider==='massive'&&historical.cached)source+=' · VERIFIED LOCAL CACHE';
    }
  }else if(['1H','1D'].includes(range)){
    // Finnhub WebSocket trades may extend local 1H/1D observations. Never invent
    // bars across offline gaps. Public DEMO must never splice a LIVE·CACHED REST
    // quote into the path. Mac 1D without provider minutes also skips quote fills.
    const demoSeries=E.demoMode||actual.some(pt=>['demo_fixture','demo_tape','demo_daily'].includes(pt.source));
    const mac1dNoProvider=chartMacDesk()&&range==='1D'&&!haveMacProvider1D;
    if(!demoSeries&&!mac1dNoProvider){
      const lastTrade=E.trades.get(sym);
      if(lastTrade&&lastTrade.t>=cutoff)actual.push({t:lastTrade.t,p:lastTrade.p,source:'finnhub_websocket'});
      if(!chartMacDesk()||range!=='1D'){
        const quote=E.quotes.get(sym)?.quote;
        if(quote&&quote.t*1000>=cutoff)actual.push({t:quote.t*1000,p:quote.c,source:'finnhub_quote'});
      }
    }else if(!demoSeries&&mac1dNoProvider){
      // Genuine WS prints only — never a REST quote fill when free 1D bars are missing.
      const lastTrade=E.trades.get(sym);
      if(lastTrade&&lastTrade.t>=cutoff)actual.push({t:lastTrade.t,p:lastTrade.p,source:'finnhub_websocket'});
    }
    if(E.demoMode){
      const snapAsOf=window.MarketDeskHost?.snapshot?.heatmap?.end||window.MarketDeskHost?.snapshotGenerated||'';
      const asOfBit=snapAsOf&&/^\d{4}-\d{2}-\d{2}/.test(String(snapAsOf))?' · AS OF '+String(snapAsOf).slice(0,10):'';
      // Live quote mark ≠ live intraday candles. Free Massive Basic is EOD-only —
      // never label remapped DEMO tape / fixtures as LIVE candles.
      source=demoSeries||!actual.some(pt=>pt.source==='finnhub_websocket')
        ?('SNAPSHOT · DEMO INTRADAY'+asOfBit+' · NOT LIVE CANDLES')
        :'LIVE FINNHUB TRADE PRINTS (local Mac stream)';
    }else if(mac1dNoProvider){
      source='LOCAL OBSERVATIONS · FREE FEED HAS NO LIVE 1D BARS';
    }
  }
  actual=actual.filter(valid).sort((a,b)=>a.t-b.t);
  const unique=[];
  for(const pt of actual){
    if(unique.length&&unique[unique.length-1].t===pt.t){
      if(pt.source==='finnhub_websocket'||unique[unique.length-1].source!=='finnhub_websocket')unique[unique.length-1]=pt;
    }else unique.push(pt);
  }
  E.savedSession=savedSession;E.chartPoints=unique.slice(-5000);E.chartSource=source+(savedSession?' · LAST SAVED SESSION · NOT CURRENT':'');
  E.chartStale=false;setChartUpdating(false);
  if(window.Chart43&&!Chart43.fits(E.chartPoints)){Chart43.backToLive();E.chartSource+=' · previous window had no prices here, so the full period is shown';}
  E.lastHistoryStatus=haveMacProvider1D?('Massive completed-session minute bars'+(macIntraday.day?' · '+macIntraday.day:'')):
    ['1H','1D'].includes(range)?(chartMacDesk()&&range==='1D'?'Intraday: free feed has no live 1D bars · local observations only · gaps stay empty':'Intraday: local verified observations only'):
    historical?.status==='ok'?(historical.provider==='imported'?'User-imported daily prices (unverified)':historical.provider==='massive'?(historical.live||historical.mode==='live'?'LIVE · CACHED Massive EOD daily closes (REST)':historical.refreshError?'Massive cached history · refresh unavailable':'Massive historical daily bars received (EOD)'):historical.live||historical.mode==='live'?'LIVE · CACHED Finnhub daily closes (REST)':historical.provider==='demo'?'Bundled snapshot daily closes (DEMO)':'Finnhub historical closes received'):
    historical?.status==='entitlement'?'Price history is not included in your plan':
    historical?.status==='error'?'Historical request failed':
    'No verified daily historical candles available';
  $('diag-candles').textContent=E.lastHistoryStatus;
  const segments=ChartResearch.chartSegments(E.chartPoints,range);
  const offlineGapCount=Math.max(0,segments.length-1);
  const coveragePacket=haveMacProvider1D?(macIntraday?.coverage||null):(haveDaily?historical?.coverage:localCoverage);
  $('chart-data-coverage').textContent=(coveragePacket?ChartResearch.describeCoverage(coveragePacket)+' · ':'')+coverageStatus(E.chartPoints,cutoff,end,local.length+(historical?.points?.length||0))+((['1H','1D'].includes(range)||haveMacProvider1D)&&offlineGapCount?' · '+offlineGapCount+' unrecorded gap'+(offlineGapCount===1?'':'s'):'');
  const coverage=ChartResearch.coverage(E.chartPoints,cutoff,end);
  const incomplete=coverage.count<2 || (!['1H','1D'].includes(range)&&(coverage.first>cutoff+14*86400000||coverage.last<end-10*86400000));
  if(incomplete&&!['1H','1D'].includes(range))$('chart-data-coverage').textContent+=' · Partial '+range+' history';
  if(historical?.provider==='imported'&&!['1H','1D'].includes(range))$('chart-data-coverage').textContent+=' · Imported, not independently verified'+(historical.split_adjusted?'':' · Unadjusted: splits may cause jumps');
  let note=coverage.count===0?'No recorded prices are available for this period.':
    coverage.count===1?'One price recorded. More prices are needed to show a trend.':
    historical?.provider==='imported'?'User-imported daily prices from '+historical.source+'. '+(historical.split_adjusted?'You marked these as split-adjusted.':'Not split-adjusted: stock splits can look like price rises or falls.')+' The file is not independently verified. Daily dates are session labels, not intraday timestamps. No provider data or live quotes are mixed into this line.':
    haveMacProvider1D?'Completed New York date minute closes from Massive. Missing minutes stay empty — no invented fills. The Finnhub quote above is separate.':
    (source.startsWith('MASSIVE')&&!haveMacProvider1D)?'Daily closing prices from Massive, adjusted for stock splits. Massive records these even when your Mac is off. The Finnhub price quote above is shown separately.':
    source.startsWith('FINNHUB')?'Daily closing prices from Finnhub. The latest price quote above is separate from this past data.':
    'Hourly and 24-hour charts only record prices while Market Desk is running. When your Mac is off or asleep, missing periods stay as gaps. Choose 1M or 1Y for daily prices recorded by Massive.';
  if(chartMacDesk()&&range==='1D'&&!haveMacProvider1D){
    note=(macIntraday?.notice||'Free Finnhub + Massive Basic cannot supply a live 1D equity candle series for this stock.')+' Gaps stay empty — no prices are invented. Choose 1M or 1Y for provider daily closes. '+note;
  }
  if(['1H','1D'].includes(range)&&offlineGapCount)note+=' '+offlineGapCount+' recording gap'+(offlineGapCount===1?'':'s')+' detected; no intermediate prices invented.';
  if(['1H','1D'].includes(range)&&coverage.count<2&&!(chartMacDesk()&&range==='1D'&&!haveMacProvider1D))note+=' This chart only shows prices recorded while Market Desk was running. Choose 1M or 1Y for daily prices recorded by a provider.';
  if(dailyAnchored&&haveDaily&&!['1H','1D'].includes(range)){
    const asOfLabel=new Date(end).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
    note+=' Window ends on the latest recorded daily close ('+asOfLabel+' UTC session label). No closes are invented for later calendar days.';
  }
  if(incomplete && !['1H','1D'].includes(range))note+=' SOME HISTORY IS MISSING: this is not a complete '+range+' history.';
  if(['5Y','10Y'].includes(range)&&historical?.provider==='massive')note+=' Massive Basic supplies about 2 years. Import a longer daily-price CSV below for this range.';
  if(historical?.notice)note+=' '+historical.notice;
  if(historical?.refreshError)note+=' Showing saved price history because new data could not be loaded. '+historical.refreshError;
  if(!['1H','1D'].includes(range)&&historical?.status!=='ok')note+=' '+(historical?.message||(E.massiveConfigured?'Massive historical data is unavailable. Check Settings.':'Finnhub historical access is unavailable. Add a Massive key in Settings to load real US daily closes.'));
  if(savedSession){note='LAST SAVED SESSION: '+new Date(cutoff).toLocaleString('en-GB')+' to '+new Date(end).toLocaleString('en-GB')+'. No prices were recorded in the current '+(range==='1H'?'hour':'24 hours')+'. These are genuine older recordings, not live prices or a backfill of time while the Mac was off. Intelligence’s current-hour/day overview remains separate. '+note;$('chart-data-coverage').textContent='Last saved session · '+$('chart-data-coverage').textContent;}
  $('overview-chart-note').textContent=note;
  const macFreshness=chartSeriesFreshness(coveragePacket,E.chartPoints,haveMacProvider1D?'Massive minute':haveDaily?(historical?.provider||'provider'):(range==='1D'?'local / free feed':'local'));
  const macGaps=offlineGapCount?(offlineGapCount+' gap'+(offlineGapCount===1?'':'s')+' · left empty'):(haveDaily||haveMacProvider1D?'No plotted gaps in this window':'—');
  const macCanRetry=Boolean(chartMacDesk()&&((!['1H','1D'].includes(range)&&historical?.status&&historical.status!=='ok')||(range==='1D'&&!haveMacProvider1D&&macIntraday&&macIntraday.status!=='ok'&&!macIntraday.points?.length)||Boolean(historical?.refreshError)));
  renderChartMacStatus({
    range,source:E.chartSource,freshness:macFreshness,gaps:macGaps,
    notice:chartMacDesk()&&range==='1D'&&!haveMacProvider1D?(macIntraday?.notice||'Free feed cannot supply live 1D bars.'):'',
    canRetry:macCanRetry
  });
  // Draw the saved closes before the forecast check. The check can take longer than the chart read.
  await loadCompareSeries();
  if(id!==chartReq||sym!==E.selected||range!==E.range)return;
  renderOverview();drawChart();window.Look43?.refresh();
  if(id!==chartReq||sym!==E.selected||range!==E.range)return;
  if(!E.forecastEnabled){forecastStatus('The forecast line is off. Past prices are still shown.');}
  else if(['1H','1D'].includes(range)){forecastStatus('Hourly and 24-hour charts stay DEMO/SNAPSHOT on free Finnhub + Massive Basic (no live equity intraday candles). Choose 1M or 1Y for LIVE · CACHED Massive daily closes.');}
  else if(historical?.provider==='imported'){forecastStatus('Forecast off for imported files: these prices have not been independently verified.');}
  else{
    forecastStatus('Checking saved closes for '+sym+'…');
    try{
      const packet=await api('/api/v3/forecast61?symbol='+encodeURIComponent(sym));
      if(id!==chartReq||sym!==E.selected||range!==E.range)return;
      if(packet.status==='learned'&&packet.rows&&packet.rows.length>1){
        E.chartForecast=packet;
        forecastStatus((packet.anchorDate?'Last close '+packet.anchorDate+'. ':'')+packet.notice,true);
      }else{
        E.chartForecast=null;
        forecastStatus((packet.anchorDate?'Last close '+packet.anchorDate+'. ':'')+(packet.notice||packet.error||'No purple line is drawn.'));
      }
    }catch(error){
      E.chartForecast=null;
      forecastStatus('Forecast check unavailable. '+error.message);
    }
  }
  renderOverview();drawChart();if(typeof window.Desk!=='undefined')window.Desk.historyChanged();if(typeof MDI!=='undefined')MDI.chart();
}
function drawChart(){
  const isLight=document.documentElement?.dataset?.theme==='light';
  const canvas=$('overview-chart');if(!canvas||!canvas.getClientRects().length)return;
  const rect=canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);
  if(rect.width<10)return;
  const pixelWidth=Math.round(rect.width*dpr),pixelHeight=Math.round(rect.height*dpr);
  if(canvas.width!==pixelWidth)canvas.width=pixelWidth;
  if(canvas.height!==pixelHeight)canvas.height=pixelHeight;
  const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);
  const loaded=E.chartPoints.filter(p=>Number.isFinite(p.t)&&Number.isFinite(p.p));
  const replaying=Boolean(window.Replay43?.active);
  const base=replaying?Replay43.prices():loaded;
  const lens=window.Chart43?.lens(base);
  let points=(lens?lens.points:base).filter(p=>Number.isFinite(p.t)&&Number.isFinite(p.p));
  const holdPrevious=Boolean((E.chartUpdating||E.chartStale)&&points.length&&!replaying);
  if(typeof MarketTruth36!=='undefined')MarketTruth36.updateLabel(E.selected);
  let compareSeries=null;
  let yIsPercent=false;
  const pricePoints=points;
  const compareRaw=(E.compareSymbol&&!replaying&&!['1H','1D'].includes(E.range)?(E.comparePoints||[]):[]).filter(p=>Number.isFinite(p.t)&&Number.isFinite(p.p));
  if(compareRaw.length>=2&&points.length>=2){
    // Align on the overlapping daily window so both % series start at the left edge.
    const t0=Math.max(points[0].t,compareRaw[0].t);
    const t1=Math.min(points.at(-1).t,compareRaw.at(-1).t);
    const primary=points.filter(p=>p.t>=t0&&p.t<=t1);
    const secondary=compareRaw.filter(p=>p.t>=t0&&p.t<=t1);
    if(primary.length>=2&&secondary.length>=2){
      yIsPercent=true;
      const baseP=primary[0].p;
      const baseC=secondary[0].p;
      points=primary.map(p=>({t:p.t,p:((p.p/baseP)-1)*100}));
      compareSeries=secondary.map(p=>({t:p.t,p:((p.p/baseC)-1)*100}));
    }
  }
  // Compare % skips TA volume/Ichimoku chrome — do not reserve an empty strip or forward gutter.
  const volPad=(!yIsPercent&&typeof TaDesk!=='undefined')?TaDesk.volumePad():0;
  const volGap=volPad>0?8:0;
  const w=rect.width,h=rect.height,pad={left:14,right:70,top:24,bottom:28+volPad};
  const pw=w-pad.left-pad.right,ph=h-pad.top-pad.bottom;
  ctx.clearRect(0,0,w,h);
  if(pw<=0||ph<=0)return;
  if(holdPrevious){ctx.save();ctx.globalAlpha=0.48}
  const plottedLabel=$('chart-observed-summary');if(plottedLabel){
    if(yIsPercent){
      const last=points.at(-1),cmp=compareSeries?.at?.(-1);
      plottedLabel.textContent=`Compare % mode · ${E.selected} ${last.p>=0?'+':''}${last.p.toFixed(2)}% vs first plotted close`+(cmp?` · ${E.compareSymbol} ${cmp.p>=0?'+':''}${cmp.p.toFixed(2)}%`:'')+` · ${E.compareSource||'recorded closes'} · not a live overlay`;
    }else{
      const first=pricePoints[0],last=pricePoints.at(-1),change=pricePoints.length>1?(last.p/first.p-1)*100:null;
      const date=t=>new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
      plottedLabel.textContent=change!==null?`${E.savedSession?'Last saved session · ':''}${change>=0?'↑ Up':'↓ Down'} ${Math.abs(change).toFixed(2)}% between the displayed prices · ${fmtUnit(E.selected,first.p)} (${date(first.t)}) → ${fmtUnit(E.selected,last.p)} (${date(last.t)}) · ${E.heatmapWindow?'completed-session close-to-close return for the selected heatmap period':'change within this displayed range, NOT the full-session previous-close return'}; no separate dividends added. Missing history is not counted.`:pricePoints.length?'Only one recorded price; no change can be calculated.':'No prices plotted for this period.';
    }
  }
  const forecast=!replaying&&!yIsPercent&&E.forecastEnabled&&!['1H','1D'].includes(E.range)?E.chartForecast:null;
  const focus=Boolean(forecast?.rows?.length&&E.forecastFocus);
  const focusButton=$('chart-forecast-focus');
  if(focusButton){
    const hasRows=Boolean(forecast?.rows?.length);
    focusButton.disabled=!hasRows;
    focusButton.setAttribute('aria-pressed',String(focus));
    focusButton.textContent=focus?'Show full chart and range':'Focus on purple line';
    if(!hasRows){
      focusButton.title=['1H','1D'].includes(E.range)
        ?'Forecast focus needs a daily range (1W or longer) with a purple scenario path.'
        :(!E.forecastEnabled
          ?'Turn on “Show research forecast” to focus the purple path.'
          :'No purple scenario path for this company and range yet. Try TTWO on 1Y for a shown demo path.');
    }else{
      focusButton.title=focus?'Return to the full price chart and range.':'Zoom the chart to the purple research forecast path.';
    }
  }
  if(focus&&plottedLabel){
    const first=forecast.rows[0],last=forecast.rows.at(-1);
    const move=(last.price/first.price-1)*100;
    plottedLabel.textContent='Scenario centre detail · '+fmtPct(move)+' over '+last.day+' sessions. The full chart shows the uncertainty range.';
  }
  // Compare % values can be ≤0; chartSegments filters p>0 for cash prices only.
  // Keep one continuous % path so negatives are not dropped as fake sleep gaps.
  const segments=focus?[]:yIsPercent?(points.length?[points]:[]):ChartResearch.chartSegments(points,E.range);
  // Prefer plotted extent for daily live windows so 1W labels match the 4–5
  // sessions on screen (calendar cutoff + "now" left empty gutters / clipped dates).
  let from=lens?.from??(E.chartDomain?.from||nowMs()-timeWindow(E.range));
  let to=lens?.to??(E.chartDomain?.to||nowMs());
  if(!lens&&!focus&&!replaying&&points.length>=2&&!['1H','1D'].includes(E.range)){
    from=points[0].t;
    to=points.at(-1).t;
  }
  // Date ticks stay on observed closes; Ichimoku lead may extend plot `to` only.
  let labelTo=to;
  if(!focus&&!yIsPercent&&typeof TaDesk!=='undefined'){
    const fwd=TaDesk.forwardMs?.()||0;
    if(fwd>0&&points.length){
      // Full +26 on long windows; cap on 1W/1M so price is not crushed left.
      // Never apply this lead in Compare % — overlays are off and the gutter looked like a misaligned series.
      const span=Math.max(to-from,86400000);
      const lead=Math.min(fwd,Math.max(3*86400000,span*0.18));
      labelTo=points.at(-1).t;
      to=Math.max(to,points.at(-1).t+lead);
    }
  }
  const histW=focus?0:pw*(forecast?.rows?.length ? .68 : 1);
  const X=t=>pad.left+Math.max(0,Math.min(1,(t-from)/(to-from||1)))*histW;
  const divide=forecast?X(forecast.anchor.t):pad.left+histW;
  const FX=d=>divide+(w-pad.right-divide)*d/Math.max(1,forecast?.rows?.at(-1).day||1);
  if(!points.length){
    ctx.fillStyle=isLight?'#31443c':'#b7c5d1';
    ctx.font='14px -apple-system, sans-serif';
    ctx.textAlign='center';
    const message=E.chartUpdating?'Loading recorded prices…':'No recorded prices for '+E.range;
    ctx.fillText(message,w/2,h/2);
    $('overview-tooltip').classList.add('hidden');return;
  }
  const sessionReference=!yIsPercent&&!replaying&&!E.sessionReplay&&typeof MarketTruth36!=='undefined'?MarketTruth36.context(E.selected,pricePoints):null;
  const values=focus?forecast.rows.map(row=>row.price):points.map(p=>p.p);
  if(!focus&&sessionReference)values.push(sessionReference.previous);
  if(!focus&&forecast)for(const row of forecast.rows)values.push(row.low,row.high);
  if(!focus&&compareSeries)for(const p of compareSeries)values.push(p.p);
  const candleBars=!yIsPercent&&!focus&&window.Look43?.candleBars?Look43.candleBars(from,to):null;
  if(candleBars)for(const bar of candleBars)values.push(bar.l,bar.h);
  let min=Math.min(...values),max=Math.max(...values);
  if(!focus&&!yIsPercent&&typeof TaDesk!=='undefined'){
    TaDesk.mount?.();
    const expanded=TaDesk.expandScale(min,max,from,to);
    min=expanded.min;max=expanded.max;
  }
  const span=Math.max((max-min)*.14,(yIsPercent?1:max*(focus ? .00005 : .001)),.01);min-=span;max+=span;
  const Y=p=>pad.top+(1-(p-min)/(max-min))*ph;
  const plotBottom=pad.top+ph;
  ctx.lineWidth=1;ctx.font='11px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.textAlign='right';
  for(let i=0;i<=4;i++){
    const yy=pad.top+i*ph/4;
    // Soft horizontal rules — solid hairlines, no dash clutter. Stay in price pane.
    ctx.strokeStyle=isLight?'rgba(120,140,165,.22)':'rgba(120,150,185,.16)';
    ctx.beginPath();ctx.moveTo(pad.left,yy);ctx.lineTo(w-pad.right+3,yy);ctx.stroke();
    ctx.fillStyle=isLight?'#5a6d86':'#9eb6d6';
    // Keep the lowest price label above the volume strip / date row.
    const labelY=i===4?yy-2:yy+4;
    const tick=max-(max-min)*i/4;
    ctx.fillText(yIsPercent?((tick>=0?'+':'')+tick.toFixed(1)+'%'):tick.toFixed(2),w-6,labelY);
  }
  ctx.save();ctx.fillStyle=isLight?'#6a7f98':'#8fa5c0';ctx.font='9px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.textAlign='left';
  ctx.fillText(yIsPercent?'% vs first plotted close':'Price scale',pad.left,pad.top-8);ctx.restore();
  // Daily EOD stamps are UTC session markers — pin axis labels to UTC so US
  // Pacific (and similar) hosts do not shift the calendar day one behind.
  const dateLabel=t=>['1H','1D'].includes(E.range)
    ?new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})
    :new Date(t).toLocaleDateString('en-GB',(['YTD','1Y','2Y','5Y','10Y'].includes(E.range)
      ?{month:'short',year:'numeric',timeZone:'UTC'}
      :{day:'numeric',month:'short',timeZone:'UTC'}));
  ctx.fillStyle=isLight?'#5a6d86':'#9eb6d6';
  // Fewer vertical guides (ends + mid). Edge labels align inward so they are not clipped.
  // Label stamps use observed closes (labelTo), not Ichimoku forward lead.
  if(!focus)for(const factor of [0,.5,1]){
    const stamp=from+(labelTo-from)*factor;
    const x=X(stamp);
    ctx.textAlign=factor===0?'left':factor===1?'right':'center';
    ctx.fillText(dateLabel(stamp),x,h-7);
    if(factor===0||factor===1)continue;
    ctx.strokeStyle=isLight?'rgba(90,110,140,.14)':'rgba(120,150,185,.10)';
    ctx.beginPath();ctx.moveTo(x,pad.top);ctx.lineTo(x,plotBottom);ctx.stroke();
  }
  if(forecast){
    ctx.fillStyle='#a88de10e';ctx.fillRect(divide,pad.top,w-pad.right-divide,ph);
    ctx.strokeStyle='#8267b055';ctx.setLineDash([2,4]);ctx.beginPath();ctx.moveTo(divide,pad.top);ctx.lineTo(divide,plotBottom);ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle=isLight?'#72539b':'#c6b4e4';ctx.font='9px -apple-system, sans-serif';ctx.textAlign='right';
    ctx.fillText((forecast.kind==='model'?'FORECAST':'SCENARIO')+' +'+forecast.rows.at(-1).day+' SESSIONS',w-pad.right-2,pad.top+9);
    const xr=row=>FX(row.day),yr=row=>Y(row.price);
    if(!focus){
      ctx.beginPath();forecast.rows.forEach((r,i)=>i?ctx.lineTo(xr(r),Y(r.high)):ctx.moveTo(xr(r),Y(r.high)));
      forecast.rows.slice().reverse().forEach(r=>ctx.lineTo(xr(r),Y(r.low)));
      ctx.closePath();ctx.fillStyle='#b38cff24';ctx.fill();
    }else{
      const lastDay=forecast.rows.at(-1).day;
      ctx.fillStyle=isLight?'#53657d':'#9eb6d6';ctx.textAlign='center';
      for(const day of [0,Math.round(lastDay/2),lastDay]){
        const label=day===0?'Last close':'+'+day+' sessions';
        const x=Math.max(pad.left+30,Math.min(w-pad.right-30,xr({day})));
        ctx.fillText(label,x,h-7);
      }
    }
    const forecastPts=forecast.rows.map(r=>({t:r.day,p:r.price}));
    ctx.strokeStyle=isLight?'#8051b7':'#c59cff';ctx.lineWidth=2;ctx.setLineDash([5,5]);ctx.lineJoin='round';ctx.lineCap='round';
    if(typeof window.Chart43?.strokeSeries==='function'&&Chart43.strokeSeries(ctx,forecastPts,day=>FX(day),price=>Y(price)))ctx.stroke();
    else{ctx.beginPath();forecast.rows.forEach((r,i)=>i?ctx.lineTo(xr(r),yr(r)):ctx.moveTo(xr(r),yr(r)));ctx.stroke()}
    ctx.setLineDash([]);
    const last=forecast.rows.at(-1);ctx.fillStyle='#c59cff';ctx.beginPath();ctx.arc(xr(last),yr(last),3.5,0,Math.PI*2);ctx.fill();
  }
  if(!focus&&points.length===1){const p=points[0];ctx.fillStyle='#3dd68c';ctx.beginPath();ctx.arc(X(p.t),Y(p.p),5,0,Math.PI*2);ctx.fill();}
  else if(!focus&&candleBars?.length){
    const slot=histW/Math.max(candleBars.length,1),width=Math.max(2.2,Math.min(9.5,slot*.58));
    for(const bar of candleBars){
      const x=X(bar.t),up=bar.c>=bar.o,colour=up?'#3dd68c':'#ff5d73';
      ctx.strokeStyle=colour;ctx.fillStyle=colour;ctx.lineWidth=1.15;ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(x,Y(bar.h));ctx.lineTo(x,Y(bar.l));ctx.stroke();
      const top=Y(Math.max(bar.o,bar.c)),bottom=Y(Math.min(bar.o,bar.c));
      const body=Math.max(1.2,bottom-top);
      ctx.beginPath();
      if(typeof ctx.roundRect==='function')ctx.roundRect(x-width/2,top,width,body,1.5);
      else ctx.rect(x-width/2,top,width,body);
      ctx.fill();
    }
  }
  else if(!focus){
    // Soft curves + green/red up-down match the observed-summary first→last %
    // (not previous-close). Previous-close stays a separate dashed baseline.
    const up=points.at(-1).p>=points[0].p;
    const colour=up?(isLight?'#1f9a63':'#3dd68c'):(isLight?'#c23d59':'#ff5d73');
    if(sessionReference){const baselineY=Y(sessionReference.previous);ctx.save();ctx.strokeStyle=isLight?'#65758b':'#9aafc4';ctx.lineWidth=1;ctx.setLineDash([4,5]);ctx.beginPath();ctx.moveTo(pad.left,baselineY);ctx.lineTo(w-pad.right,baselineY);ctx.stroke();ctx.fillStyle=isLight?'#52647b':'#a7bbd0';ctx.font='10px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.fillText('Provider previous close',pad.left+4,baselineY-6);ctx.restore();}
    // Draw every continuous observed segment independently. Older versions
    // correctly split the stroke but NOT the filled area, making long periods
    // while the laptop slept look like dramatic price spikes. Never invent
    // prices across gaps — only smooth within a continuous segment.
    // Fill stops at the price pane floor so volume has its own strip.
    const gradient=ctx.createLinearGradient(0,pad.top,0,plotBottom);
    gradient.addColorStop(0,up?'#3dd68c2e':'#ff5d7324');gradient.addColorStop(1,'#10192100');
    const canSmooth=typeof window.Chart43?.strokeSeries==='function'&&typeof window.Chart43?.fillSeries==='function';
    for(const seg of segments){
      if(seg.length<2)continue;
      ctx.save();
      if(canSmooth&&Chart43.fillSeries(ctx,seg,X,Y,plotBottom)){ctx.fillStyle=gradient;ctx.fill()}
      else{
        ctx.beginPath();ctx.moveTo(X(seg[0].t),plotBottom);
        for(const p of seg)ctx.lineTo(X(p.t),Y(p.p));
        ctx.lineTo(X(seg.at(-1).t),plotBottom);ctx.closePath();
        ctx.fillStyle=gradient;ctx.fill();
      }
      ctx.restore();
      ctx.strokeStyle=colour;ctx.lineWidth=2.35;ctx.lineJoin='round';ctx.lineCap='round';
      if(canSmooth&&Chart43.strokeSeries(ctx,seg,X,Y))ctx.stroke();
      else{
        ctx.beginPath();seg.forEach((p,i)=>i?ctx.lineTo(X(p.t),Y(p.p)):ctx.moveTo(X(p.t),Y(p.p)));
        ctx.stroke();
      }
    }
    if(['1H','1D'].includes(E.range)){
      // Dot isolated genuine observations instead of drawing artificial lines.
      for(const seg of segments){if(seg.length!==1)continue;const p=seg[0];ctx.fillStyle=colour;ctx.beginPath();ctx.arc(X(p.t),Y(p.p),3,0,Math.PI*2);ctx.fill();}
      // Subtle visual acknowledgement of unrecorded periods (no synthetic ticks).
      const gaps=ChartResearch.chartGaps(points,E.range);
      for(const gap of gaps.slice(0,8)){
        const left=X(gap.from),right=X(gap.to);
        if(right-left<5)continue;
        ctx.fillStyle='#9ba9b508';ctx.fillRect(left,pad.top,right-left,ph);
        ctx.strokeStyle='#92a4b740';ctx.setLineDash([2,6]);
        ctx.beginPath();ctx.moveTo(left,pad.top+2);ctx.lineTo(left,pad.top+ph-1);ctx.moveTo(right,pad.top+2);ctx.lineTo(right,pad.top+ph-1);ctx.stroke();ctx.setLineDash([]);
      }
    }
    const p=points.at(-1);ctx.fillStyle=colour;ctx.beginPath();ctx.arc(X(p.t),Y(p.p),3.6,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle=isLight?'#ffffffcc':'#0b1520cc';ctx.lineWidth=1.2;ctx.stroke();
  }
  if(!focus&&compareSeries?.length>=2){
    ctx.save();
    ctx.strokeStyle=isLight?'#2f6fbf':'#7eb6ff';
    ctx.lineWidth=1.7;ctx.setLineDash([5,4]);ctx.lineJoin='round';ctx.lineCap='round';
    if(typeof window.Chart43?.strokeSeries==='function'&&Chart43.strokeSeries(ctx,compareSeries,X,Y))ctx.stroke();
    else{ctx.beginPath();compareSeries.forEach((p,i)=>i?ctx.lineTo(X(p.t),Y(p.p)):ctx.moveTo(X(p.t),Y(p.p)));ctx.stroke()}
    ctx.setLineDash([]);
    const lastC=compareSeries.at(-1);
    ctx.fillStyle=isLight?'#2f6fbf':'#7eb6ff';
    ctx.beginPath();ctx.arc(X(lastC.t),Y(lastC.p),3,0,Math.PI*2);ctx.fill();
    ctx.font='10px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.textAlign='left';
    ctx.fillText(E.compareSymbol+' %',Math.min(X(lastC.t)+6,w-pad.right-36),Y(lastC.p)-6);
    ctx.restore();
  }
  if(window.Chart43&&!yIsPercent)Chart43.paint(ctx,X,Y,points);
  if(window.Annotate60&&!yIsPercent&&!focus)Annotate60.paint(ctx,X,Y);
  if(!focus&&!yIsPercent&&typeof TaDesk!=='undefined'){
    TaDesk.paint(ctx,{
      X,Y,from,to,pad,histW,ph,
      plotBottom,
      volH:volPad,
      volGap
    });
  }
  if(holdPrevious){
    ctx.restore();
    ctx.fillStyle='rgba(8,14,22,.28)';ctx.fillRect(pad.left,pad.top,pw,ph);
    ctx.fillStyle='#c5d7eb';ctx.font='600 12px -apple-system, sans-serif';ctx.textAlign='center';
    ctx.fillText(E.chartUpdating?'Updating chart…':'Refreshing…',w/2,pad.top+18);
  }
  if(E.chartHover!==null){
    const mx=E.chartHover;
    if(!focus&&mx<=divide){
      let tipText='';
      let px=0,py=0;
      // Candle mode: snap exclusively to OHLC bars so tip C matches the crosshair.
      if(!yIsPercent&&candleBars?.length){
        const bar=candleBars.reduce((best,b)=>Math.abs(X(b.t)-mx)<Math.abs(X(best.t)-mx)?b:best,candleBars[0]);
        px=X(bar.t);py=Y(bar.c);
        // Mac Live Horizons: explicit Price · Time. Public demo keeps main Close/OHLC tip wording.
        tipText=chartMacDesk()
          ?`Price · ${fmtUnit(E.selected,bar.c)} · Time · ${fmtChartStamp(bar.t,E.range)} · O ${fmtUnit(E.selected,bar.o)} · H ${fmtUnit(E.selected,bar.h)} · L ${fmtUnit(E.selected,bar.l)}`
          :`O ${fmtUnit(E.selected,bar.o)} · H ${fmtUnit(E.selected,bar.h)} · L ${fmtUnit(E.selected,bar.l)} · C ${fmtUnit(E.selected,bar.c)} · ${fmtChartStamp(bar.t,E.range)}`;
      }else{
        const pick=points.reduce((best,p)=>Math.abs(X(p.t)-mx)<Math.abs(X(best.t)-mx)?p:best,points[0]);
        px=X(pick.t);py=Y(pick.p);
        if(yIsPercent){
          tipText=`COMPARE % · ${E.selected} ${(pick.p>=0?'+':'')+pick.p.toFixed(2)}%`;
          if(compareSeries?.length){
            const cmp=compareSeries.reduce((best,p)=>Math.abs(p.t-pick.t)<Math.abs(best.t-pick.t)?p:best,compareSeries[0]);
            if(cmp)tipText+=` · ${E.compareSymbol} ${(cmp.p>=0?'+':'')+cmp.p.toFixed(2)}%`;
          }
          tipText+=(chartMacDesk()?' · Time · ':' · ')+fmtChartStamp(pick.t,E.range);
        }else if(chartMacDesk()){
          tipText=`Price · ${fmtUnit(E.selected,pick.p)} · Time · ${fmtChartStamp(pick.t,E.range)}`;
        }else{
          tipText=`Close · ${fmtUnit(E.selected,pick.p)} · ${fmtChartStamp(pick.t,E.range)}`;
        }
      }
      ctx.strokeStyle=isLight?'rgba(70,90,120,.45)':'rgba(180,205,230,.35)';ctx.lineWidth=1;ctx.setLineDash([]);
      ctx.beginPath();ctx.moveTo(px,pad.top);ctx.lineTo(px,plotBottom);ctx.moveTo(pad.left,py);ctx.lineTo(w-pad.right,py);ctx.stroke();
      ctx.fillStyle='#e8f4ff';ctx.beginPath();ctx.arc(px,py,4.2,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle=isLight?'#1f9a63':'#3dd68c';ctx.lineWidth=1.4;ctx.stroke();
      const tip=$('overview-tooltip');tip.classList.remove('hidden');
      tip.textContent=tipText;
      // Keep long OHLC / compare tips inside the chart frame (esp. mobile).
      const tipMax=Math.max(160,w-16);
      tip.style.maxWidth=tipMax+'px';
      tip.style.left=Math.max(0,Math.min(px-80,w-Math.min(280,tipMax)))+'px';
      tip.style.top=Math.max(0,py-44)+'px';
    }else if(forecast && mx<=w-pad.right){
      const row=forecast.rows.reduce((best,r)=>Math.abs(FX(r.day)-mx)<Math.abs(FX(best.day)-mx)?r:best,forecast.rows[0]);
      const tip=$('overview-tooltip');tip.classList.remove('hidden');
      tip.textContent=`${forecast.kind==='model'?'MODEL':'SCENARIO'}, NOT OBSERVED · +${row.day} sessions · ${row.kind==='recorded'?'recorded close':'evaluated session'} ${fmtUnit(E.selected,row.price)} · band ${fmtUnit(E.selected,row.low)}–${fmtUnit(E.selected,row.high)}${forecast.interpolation&&forecast.interpolation.length?' · straight join between evaluated sessions':''}`;
      tip.style.left=Math.max(0,Math.min(mx-140,w-370))+'px';
      tip.style.top=Math.max(0,Y(row.price)-46)+'px';
    }else $('overview-tooltip').classList.add('hidden');
  }else $('overview-tooltip').classList.add('hidden');
}
let forecastRunId=0;
function forecastDemoEmptyCopy(sym){
  return `<div class="empty-state"><span>⌁</span><h3>DEMO DATA · bundled forecast sample</h3><p>Choose a stock, then Calculate. Try TTWO for a shown learned path or AMD / AAPL for an honest withheld example. No Massive or Finnhub key is used on this public host.</p>${sym?`<p>Selected: <strong>${escapeHtml(sym)}</strong></p>`:''}</div>`;
}
function forecastNewsBadge(packet){
  if(packet?.live)return {text:'LIVE',cls:'is-live'};
  if(E.demoMode||packet?.mode==='snapshot'||!packet?.live)return {text:packet?.label||'DEMO DATA',cls:'is-demo'};
  return {text:'DEMO DATA',cls:'is-demo'};
}
function forecastHeadlinePathLink(newsPacket,pathStatus){
  const badge=forecastNewsBadge(newsPacket);
  const live=Boolean(newsPacket?.live);
  const pathLabel=pathStatus==='learned'?'evaluated path':'withheld path';
  return {
    badge,
    live,
    pathLabel,
    bridgeTitle:live?'LIVE headline → path (honest link)':'DEMO headline → path (honest link)',
    bridgeBody:live
      ?`These <strong>LIVE</strong> Finnhub headlines are <strong>student evidence</strong> for reading the ${pathLabel}. They are <strong>not</strong> silent model inputs: daily closes alone shape the path; headlines never retrain or nudge the purple line.`
      :`These <strong>${escapeHtml(badge.text)}</strong> headlines are <strong>student evidence</strong> for reading the ${pathLabel}. They are <strong>not</strong> silent model inputs: daily closes alone shape the path; headlines never retrain or nudge the purple line.`,
    contextTitle:live?'LIVE headlines as student evidence':'Headlines as student evidence',
    honesty:live
      ?'Link a LIVE headline into Explain so a tutor sees your reasoning beside the path. That pin is explicit student context only — it does not change evaluated sessions or the withheld decision.'
      :'Link a headline into Explain so a tutor sees your reasoning beside the path. That pin is explicit student context only — it does not change evaluated sessions or the withheld decision.',
    pinLabel:'Link as student evidence',
    unpinLabel:'Unlink evidence',
  };
}
function renderForecastPinnedExplain(){
  const box=$('forecast-pinned-block');
  if(!box)return;
  const pins=(E.forecastPinned||[]).filter(p=>p&&p.symbol===$('forecast-select')?.value);
  if(!pins.length){
    box.innerHTML='';
    box.hidden=true;
    return;
  }
  box.hidden=false;
  box.innerHTML=`<p class="forecast-pin-heading">Linked student evidence (explicit — does not change the path)</p><ul>${pins.map(p=>`<li><a href="${escapeHtml(validHttpLink(p.url)||'#')}" target="_blank" rel="noopener noreferrer">${escapeHtml(p.headline)}</a></li>`).join('')}</ul>`;
}
function bindForecastNewsPins(sym,linkCopy){
  const pane=$('forecast-content');
  if(!pane)return;
  const pinLabel=linkCopy?.pinLabel||'Link as student evidence';
  const unpinLabel=linkCopy?.unpinLabel||'Unlink evidence';
  pane.querySelectorAll('[data-forecast-pin]').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const headline=btn.getAttribute('data-headline')||'';
      const url=btn.getAttribute('data-url')||'';
      if(!headline)return;
      E.forecastPinned=Array.isArray(E.forecastPinned)?E.forecastPinned:[];
      const existing=E.forecastPinned.findIndex(p=>p.symbol===sym&&p.headline===headline);
      if(existing>=0){
        E.forecastPinned.splice(existing,1);
        btn.textContent=pinLabel;
        btn.setAttribute('aria-pressed','false');
      }else{
        const forSym=E.forecastPinned.filter(p=>p.symbol===sym);
        if(forSym.length>=2){
          toast('Link at most two headlines as student evidence for this path.');
          return;
        }
        E.forecastPinned.push({symbol:sym,headline,url});
        btn.textContent=unpinLabel;
        btn.setAttribute('aria-pressed','true');
      }
      renderForecastPinnedExplain();
    });
  });
}
function forecastNewsContextHtml(sym,newsPacket,pathStatus){
  const link=forecastHeadlinePathLink(newsPacket,pathStatus);
  const badge=link.badge;
  const items=(newsPacket?.items||[]).filter(n=>n.headline&&validHttpLink(n.url)).slice(0,6);
  const list=items.length
    ?items.map((n,i)=>{
      const pinned=(E.forecastPinned||[]).some(p=>p.symbol===sym&&p.headline===n.headline);
      const linkUrl=escapeHtml(validHttpLink(n.url));
      return `<article class="forecast-news-item"><div class="forecast-news-item-meta"><span class="news-mode-badge ${badge.cls}">${escapeHtml(badge.text)}</span><small>${escapeHtml(n.source||'Source')}</small></div><a href="${linkUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(n.headline)}</a><button type="button" class="link-btn forecast-pin-btn" data-forecast-pin="${i}" data-headline="${escapeHtml(n.headline)}" data-url="${linkUrl}" aria-pressed="${pinned?'true':'false'}">${pinned?escapeHtml(link.unpinLabel):escapeHtml(link.pinLabel)}</button></article>`;
    }).join('')
    :`<p class="forecast-news-empty">No headlines available for ${escapeHtml(sym)} yet. Snapshot DEMO cards or LIVE /api/news will appear here when present — still as student evidence, never as silent path inputs.</p>`;
  return `<aside class="surface forecast-news-context" aria-label="Student evidence headlines for forecast path">
      <div class="section-tag">STUDENT EVIDENCE · ${escapeHtml(badge.text)}</div>
      <h3>${escapeHtml(link.contextTitle)}</h3>
      <p class="forecast-news-honesty">${link.honesty}</p>
      <div class="forecast-news-list">${list}</div>
      <p class="forecast-news-foot">${escapeHtml(newsPacket?.message||'Policy: Finnhub headline keywords are a contextual signal only — never used to calculate target prices.')}</p>
    </aside>`;
}
function forecastPathBridgeHtml(newsPacket,pathStatus){
  const link=forecastHeadlinePathLink(newsPacket,pathStatus);
  return `<div class="forecast-path-bridge" role="note" data-news-mode="${link.live?'live':'demo'}">
      <div class="section-tag">${escapeHtml(link.bridgeTitle)}</div>
      <p>${link.bridgeBody}</p>
      <ol class="forecast-path-bridge-steps">
        <li><span>Path</span> from saved daily closes only</li>
        <li><span>${escapeHtml(link.badge.text)} headline</span> → your evidence when reading that path</li>
        <li><span>Link as student evidence</span> makes the link visible in Explain — never a silent retrain</li>
      </ol>
    </div>`;
}
async function runForecast(){
  const id=++forecastRunId,sym=$('forecast-select').value;
  if(!sym)return;
  const pane=$('forecast-content');
  pane.innerHTML='<div class="empty-state"><h3>Checking the saved daily closes…</h3></div>';
  try{
    const [packet,newsPacket]=await Promise.all([
      api('/api/v3/forecast61?symbol='+encodeURIComponent(sym)),
      forecastHeadlines(sym).catch(()=>({items:[],available:false,live:false})),
    ]);
    if(id!==forecastRunId||sym!==$('forecast-select').value)return;
    if(packet.error)throw new Error(packet.error);
    const cards=(packet.horizons||[]).map(row=>`<div class="forecast-validation-card"><span>${row.horizon}-SESSION</span><strong>${escapeHtml(row.status)}</strong><p>${row.modelErrorPP!=null?`Model ${row.modelErrorPP.toFixed(2)} pp · unchanged ${row.baselineErrorPP.toFixed(2)} pp · ${row.testCases} later tests`:'Not enough separate later tests.'}</p></div>`).join('');
    const learnedRows=packet.status==='learned'?(packet.rows||[]).filter(row=>row.day>0):[];
    const path=learnedRows.length
      ?learnedRows.map(row=>`<div class="forecast-tile"><small>+${row.day} SESSIONS · EVALUATED</small><strong>${fmtUnit(sym,row.price)}</strong><p>Band ${fmtUnit(sym,row.low)} – ${fmtUnit(sym,row.high)}</p></div>`).join('')
      :`<div class="forecast-tile"><small>LEARNED PATH</small><strong>Withheld</strong><p>${escapeHtml(packet.notice||'No horizon beat an unchanged price on later tests — no invented path is shown.')}</p></div>`;
    const linkCopy=forecastHeadlinePathLink(newsPacket,packet.status);
    pane.innerHTML=`<div class="forecast-story-grid">
      <div class="forecast-story-main">
        <div class="section-heading"><div><div class="section-tag">${escapeHtml(packet.method||'')} / ${escapeHtml(sym)}${E.demoMode?' · DEMO DATA':''}</div><h2>${packet.status==='learned'?'Evaluated forecast path':'Learned path withheld'}</h2></div></div>
        ${packet.status==='learned'?'':`<p class="forecast-withheld-reason" role="status">No purple forecast is drawn for ${escapeHtml(sym)}. ${escapeHtml(packet.notice||'Verified daily closes are too thin, or the learned path did not beat an unchanged price on later tests.')} Missing evidence stays missing — the desk never invents a path.</p>`}
        ${forecastPathBridgeHtml(newsPacket,packet.status)}
        <div class="forecast-tiles">${path}</div>
        <div class="forecast-validation-grid">${cards}</div>
        <div class="surface forecast-explain"><p>${escapeHtml(packet.inputs||'')}</p><p>${escapeHtml(packet.trainingNote||'')} Observations ${packet.observations||0}, ${escapeHtml(packet.first||'—')} to ${escapeHtml(packet.anchorDate||'—')}.</p><p>${escapeHtml(packet.notice||'')}</p><p>${(packet.interpolation||[]).map(escapeHtml).join(' ')}</p><p>A typed company scenario stays separate from this price model. Issued forecast records are not replaced by this check. Count already saved: ${packet.issuedCount||0}.</p><div id="forecast-pinned-block" class="forecast-pinned-block" hidden></div></div>
      </div>
      ${forecastNewsContextHtml(sym,newsPacket,packet.status)}
    </div>`;
    renderForecastPinnedExplain();
    bindForecastNewsPins(sym,linkCopy);
  }catch(e){
    if(id!==forecastRunId||sym!==$('forecast-select').value)return;
    pane.innerHTML=E.demoMode
      ?`<div class="empty-state"><span>⌁</span><h3>No forecast in this demo bundle</h3><p>${escapeHtml(e.message)}</p><p>Try TTWO (shown path) or AMD (withheld). Keys stay on your Mac — this host uses the labelled snapshot only.</p></div>`
      :`<div class="empty-state"><span>⌁</span><h3>No forecast available</h3><p>${escapeHtml(e.message)}</p><p>Missing past prices are not made up. Check your Massive plan and request limit in Settings.</p></div>`;
  }
}
async function hydrateDemoForecast(preferSym){
  if(!E.demoMode||!$('forecast-content'))return;
  const pick=$('forecast-select');
  if(pick){
    const order=[preferSym,'TTWO','AMD','AAPL'].filter(Boolean);
    const prefer=order.find(sym=>[...pick.options].some(o=>o.value===sym));
    if(prefer){
      pick.value=prefer;
      if(safeSymbol(prefer)&&prefer!==E.selected){
        // Keep Overview selection; only align the Forecast picker for the demo first paint.
      }
    }
  }
  const sym=$('forecast-select')?.value||'TTWO';
  if(!$('forecast-content').dataset.demoHydrated){
    $('forecast-content').dataset.demoHydrated='1';
    await runForecast();
  }else if(!$('forecast-content').querySelector('.forecast-tiles, .forecast-validation-card, .forecast-news-context')){
    $('forecast-content').innerHTML=forecastDemoEmptyCopy(sym);
  }
}
function renderNotes(){const pane=$('saved-notes');$('note-count').textContent=E.notes.length;pane.innerHTML=E.notes.length?E.notes.map((n,i)=>`<div class="note-item"><strong>${escapeHtml(n.title)}</strong><small>${escapeHtml(n.date)}</small><p>${escapeHtml((n.thesis||'').slice(0,260))}</p><div class="note-actions"><button data-editnote="${i}">Edit</button><button class="delete-note" data-deletenote="${i}">Delete</button></div></div>`).join(''):'<div class="empty-state"><span>▣</span><h3>Your research archive is empty</h3><p>Saved notes stay in this browser profile. Use Export to keep a portable copy.</p></div>';if(typeof Projects32!=='undefined')Projects32.notesChanged();}
function saveNote(){const title=$('note-title').value.trim();if(!title){toast('Add a company or research topic first.');return}const note={title,thesis:$('note-thesis').value,risk:$('note-risk').value,evidence:$('note-evidence').value,date:new Date().toLocaleString('en-GB')};if(Number.isInteger(E.editIndex)){E.notes[E.editIndex]=note;E.editIndex=null}else E.notes.unshift(note);saveJSON('md-reborn-notes',E.notes);renderNotes();for(const id of ['note-title','note-thesis','note-risk','note-evidence'])$(id).value='';toast('Research note saved on this browser')}
function exportNotes(){const text=E.notes.map(n=>`${n.title}\n${n.date}\n\nTHESIS\n${n.thesis}\n\nRISKS / CONTRARY EVIDENCE\n${n.risk}\n\nSOURCES\n${n.evidence}\n\n${'='.repeat(60)}\n`).join('\n');const blob=new Blob([text||'No saved notes yet.'],{type:'text/plain;charset=utf-8'});let url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='MarketDesk-Research-'+new Date().toISOString().slice(0,10)+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function saveMassiveToken(){
  if(E.demoMode){toast('Provider keys are not stored on this public demo.');return}
  const input=$('massive-api-key'),button=$('massive-save-key'),token=input.value.trim();
  if(!token){toast('Paste your private Massive API key in the field first.');return}
  button.disabled=true;
  try{
    await post('/api/massive-token',{token});
    input.value='';E.massiveConfigured=true;E.candles.clear();
    $('massive-key-state').textContent='SAVED PRIVATELY';
    $('massive-test-result').textContent='Key saved privately on this Mac. Click Test Massive daily history to check your plan’s access.';
    toast('Massive key saved locally. Finnhub live feed is unchanged.');
    if(E.forecastEnabled&&['1H','1D'].includes(E.range))setChartRange('1Y');else loadChart();
  }catch(e){$('massive-test-result').textContent='Could not save key: '+e.message;toast('Massive key was not saved')}
  finally{button.disabled=false}
}
async function clearMassiveToken(){
  if(E.demoMode){toast('No Massive key is stored on this host.');return}
  try{
    await post('/api/massive-token',{clear:true});
    E.massiveConfigured=false;E.candles.clear();$('massive-api-key').value='';
    $('massive-key-state').textContent='NOT CONFIGURED';
    $('massive-test-result').textContent='Massive key removed. Finnhub remains configured independently.';
    toast('Massive historical-data key removed from this Mac');loadChart();
  }catch(e){toast('Cannot remove Massive key: '+e.message)}
}
async function testMassive(){
  if(E.demoMode){$('massive-test-result').textContent='Massive history tests stay on your Mac. Charts here use the bundled snapshot.';return}
  const btn=$('massive-test'),out=$('massive-test-result');btn.disabled=true;
  out.textContent='Checking genuine AAPL daily bars with Massive (one request)…';
  try{
    const data=await api('/api/massive-diagnose');
    const next=data.retry_after?` Retry after at least ${data.retry_after} seconds without repeated requests.`:'';
    const detail=data.ok?` ${data.count} verified AAPL daily bars; most recent ${fmtDateTime(data.latest_bar_time_ms)} · ${data.latency_ms}ms.`:` [${data.kind||'provider_error'}]${next}`;
    out.textContent=(data.ok?'✓ ':'✕ ')+data.message+detail;
    out.className='diag-result '+(data.ok?'good':'issue');
    if(data.ok){E.candles.clear();if(E.forecastEnabled&&['1H','1D'].includes(E.range))setChartRange('1Y');else loadChart();}
  }catch(e){out.className='diag-result issue';out.textContent='Historical test failed: '+e.message}
  finally{btn.disabled=false}
}
async function saveToken(){if(E.demoMode){toast('Provider keys are not stored on this public demo.');return}let token=$('api-key').value.trim();try{await post('/api/token',{token});$('api-key').value='';E.configured=true;E.quotes.clear();E.quoteFailures.clear();E.quoteChecks.clear();E.trades.clear();E.verifiedAt=0;E.news=null;E.candles.clear();E.lastHistoryStatus='';E.lastQuoteError='';E.lastGoodQuoteAt=0;E.probe=null;E.fundamentals.clear();alertBanner('');renderAll();connectWS();await runDiagnostics();await autoQuoteCycle();loadNews();loadChart();toast('Finnhub token saved locally; check the connection result above')}catch(e){toast('Could not save token: '+e.message)}}
async function clearToken(){if(E.demoMode){toast('No Finnhub key is stored on this host.');return}try{await post('/api/token',{clear:true});stopWS();E.configured=false;E.quotes.clear();E.quoteFailures.clear();E.quoteChecks.clear();E.trades.clear();E.verifiedAt=0;E.news=null;E.candles.clear();E.lastHistoryStatus='';E.lastQuoteError='';E.probe=null;E.lastGoodQuoteAt=0;renderAll();toast('Saved token removed from this Mac')}catch(e){toast('Could not clear key: '+e.message)}}
function attachEvents(){
$('tutor-start').addEventListener('click', () => openTutorStep(0));
$('tutor-back').addEventListener('click', () => openTutorStep(tutorStep - 1));
$('tutor-next').addEventListener('click', () => {
  if(tutorStep === activeTutorSteps().length - 1) closeTutorWalkthrough(true);
  else openTutorStep(tutorStep + 1);
});
$('tutor-exit').addEventListener('click', () => closeTutorWalkthrough(true));
syncTutorStartLabel();
window.MarketDeskTutor={
  start:()=>openTutorStep(0),
  restart:()=>openTutorStep(0),
  close:(restoreFocus)=>closeTutorWalkthrough(Boolean(restoreFocus)),
  isActive:()=>tutorStep!==-1,
  steps:()=>activeTutorSteps().map(step=>({view:step.view,title:step.title})),
  syncLabel:syncTutorStartLabel,
  revealStart:(opts)=>revealDemoTutorStart(opts||{}),
};
document.addEventListener('keydown',event=>{
  if(event.defaultPrevented)return;
  const tag=(event.target&&event.target.tagName||'').toLowerCase();
  if(['input','textarea','select'].includes(tag)||event.target?.isContentEditable)return;
  if(event.key==='?'||(event.key==='/'&&event.shiftKey)){
    const dialog=document.getElementById('md-shortcuts-dialog');
    if(dialog?.open){dialog.close();return}
    event.preventDefault();
    dialog?.showModal?.();
  }
});
$('chart-forecast-focus').addEventListener('click',()=>{E.forecastFocus=!E.forecastFocus;E.chartHover=null;drawChart()});$('chart-export-csv')?.addEventListener('click',exportChartCsv);
document.addEventListener('click',event=>{
  const sort=event.target.closest('[data-watch-sort]');
  if(!sort)return;
  const key=sort.dataset.watchSort;
  if(!key)return;
  if(watchSort.key===key)watchSort.dir=-watchSort.dir;
  else{watchSort.key=key;watchSort.dir=key==='symbol'?1:-1;}
  renderOverview();
});
$('chart-compare-symbol')?.addEventListener('change',async(event)=>{E.compareSymbol=String(event.target.value||'').toUpperCase();if(['1H','1D'].includes(E.range)&&E.compareSymbol){toast('Compare % needs a daily range (5D or longer).');E.compareSymbol='';event.target.value='';E.comparePoints=[];drawChart();return}await loadCompareSeries();renderOverview();drawChart()});$('chart-session38').addEventListener('click',toggleSessionReplay);$('chart-mac-retry')?.addEventListener('click',chartMacRetry);$('chart-refresh-saved').addEventListener('click',()=>{resetSessionReplay();E.heatmapWindow=null;if(['1H','1D'].includes(E.range)){E.range='1Y';document.querySelectorAll('#overview-ranges button').forEach(b=>b.classList.toggle('active',b.dataset.range==='1Y'));}E.candles.clear();macSessionCache.clear();loadChart(true,true)});setupHistoryImport();if(typeof PriceAlerts!=='undefined')PriceAlerts.setup();setupStockDirectory();setupMarketTabs();if(typeof setupResearchV18==='function')setupResearchV18();window.addEventListener('storage',e=>{if(e.key==='md-reborn-reports'&&typeof reportsOnView==='function')reportsOnView()});if(typeof setupResearchV17==='function')setupResearchV17();if(typeof setupV19==='function')setupV19();document.querySelectorAll('.nav-btn').forEach(b=>b.addEventListener('click',()=>changeView(b.dataset.view)));document.getElementById('md-site-footer')?.addEventListener('click',e=>{const link=e.target.closest('[data-footer-view]');if(!link)return;e.preventDefault();changeView(link.dataset.footerView)});$('open-settings').addEventListener('click',()=>changeView('settings'));$('menu-toggle').addEventListener('click',()=>$('sidebar').classList.toggle('open'));$('overview-explore').addEventListener('click',()=>changeView('markets'));$('chart-expand').addEventListener('click',toggleExpandedChart);if(typeof tapeSetup==='function')tapeSetup();$('refresh-overview').addEventListener('click',()=>manualRefreshQuotes('overview'));$('markets-refresh').addEventListener('click',()=>manualRefreshQuotes('markets'));const heatRefreshQuotes=$('heat-refresh-quotes');if(heatRefreshQuotes)heatRefreshQuotes.addEventListener('click',()=>manualRefreshQuotes('heatmap'));$('markets-search-focus').addEventListener('click',()=>{switchMarketsTab('explore');$('directory-search').focus()});$('company-reload').addEventListener('click',()=>{E.fundamentals.delete($('company-select').value);loadCompany()});$('company-select').addEventListener('change',()=>{const sym=$('company-select').value;if(safeSymbol(sym)&&sym!==E.selected)setSelected(sym);if(typeof FinancialHealth==='undefined'||document.querySelector('#view-company .fh-legacy')?.open)loadCompany();else $('company-content').textContent='Open this section to load the selected company’s provider profile and ratios.';});$('forecast-select').addEventListener('change',()=>{const sym=$('forecast-select').value;if(safeSymbol(sym)&&sym!==E.selected)setSelected(sym);forecastRunId++;delete $('forecast-content').dataset.demoHydrated;$('forecast-content').innerHTML=E.demoMode?forecastDemoEmptyCopy(sym):('<div class="empty-state"><h3>Select Calculate scenarios for '+escapeHtml(sym||'this company')+'</h3><p>Previous forecasts are cleared when changing stocks. The chart and research views use this same ticker.</p></div>')});$('forecast-calculate').addEventListener('click',runForecast);$('chart-show-forecast').addEventListener('change',e=>{E.forecastEnabled=e.target.checked;E.chartForecast=null;if(E.forecastEnabled&&['1H','1D'].includes(E.range)){toast('Forecasts use verified daily closes. Showing the 1Y chart.');setChartRange('1Y')}else loadChart(E.forecastEnabled);});$('news-refresh').addEventListener('click',()=>loadNews(true));document.getElementById('news-filters')?.addEventListener('click',event=>{const btn=event.target.closest('[data-news-filter]');if(!btn)return;E.newsFilter=btn.dataset.newsFilter||'all';renderNews()});$('save-note').addEventListener('click',saveNote);$('export-notes').addEventListener('click',exportNotes);$('save-key').addEventListener('click',saveToken);$('massive-save-key').addEventListener('click',saveMassiveToken);$('massive-clear-key').addEventListener('click',clearMassiveToken);$('massive-test').addEventListener('click',testMassive);$('clear-key').addEventListener('click',clearToken);$('diagnostic-refresh').addEventListener('click',runDiagnostics);$('local-audit-run').addEventListener('click',runLocalAudit);$('export-workspace').addEventListener('click',exportWorkspace);$('import-workspace').addEventListener('change',e=>importWorkspace(e.target.files?.[0]));window.addEventListener('marketdesk:preference-saved',queueWorkspaceBackup);$('symbol-search').addEventListener('input',e=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>searchStocks(e.target.value),360)});document.addEventListener('click',e=>{const tab=e.target.closest('[data-market-tab-link]');if(tab){changeView('markets');switchMarketsTab(tab.dataset.marketTabLink);return}const research=e.target.closest('[data-stock-research]');if(research){openStockResearch(research.dataset.stockResearch);return}const add=e.target.closest('[data-add]');if(add){addStock(add.dataset.add,add.dataset.name);$('search-results').classList.add('hidden');$('symbol-search').value='';return}const rm=e.target.closest('[data-remove]');if(rm){removeStock(rm.dataset.remove);return}const sel=e.target.closest('[data-select]');if(sel){openStock(sel.dataset.select);return}const edit=e.target.closest('[data-editnote]');if(edit){let i=Number(edit.dataset.editnote),n=E.notes[i];if(!n)return;E.editIndex=i;$('note-title').value=n.title;$('note-thesis').value=n.thesis;$('note-risk').value=n.risk;$('note-evidence').value=n.evidence;toast('Editing saved note. Save to update it.');return}const del=e.target.closest('[data-deletenote]');if(del){E.notes.splice(Number(del.dataset.deletenote),1);saveJSON('md-reborn-notes',E.notes);renderNotes();return}let act=e.target.closest('[data-action]');if(act){changeView(act.dataset.action==='all-news'?'news':'markets');return}if(!e.target.closest('.search-panel'))$('search-results').classList.add('hidden')});document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('search-results').classList.add('hidden');if($('main-chart-panel').classList.contains('is-expanded'))toggleExpandedChart(false);if(typeof tapeEscape==='function')tapeEscape()}if((e.key==='Enter'||e.key===' ')&&e.target.matches('[role="button"]')&&e.target.tagName!=='BUTTON'&&e.target.tagName!=='A'&&!e.target.closest('button,a,input,textarea,select')){e.preventDefault();e.target.click();}});document.querySelectorAll('#overview-ranges button').forEach(b=>b.addEventListener('click',()=>setChartRange(b.dataset.range)));let canvas=$('overview-chart'),hoverFrame=0;const queueHover=()=>{if(!hoverFrame)hoverFrame=requestAnimationFrame(()=>{hoverFrame=0;drawChart()})};canvas.addEventListener('mousemove',e=>{E.chartHover=e.clientX-canvas.getBoundingClientRect().left;queueHover()});canvas.addEventListener('mouseleave',()=>{E.chartHover=null;queueHover()});let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(drawChart,80)});window.addEventListener('beforeunload',()=>{if(backupTimer){clearTimeout(backupTimer);sendWorkspaceBackup()}stopWS()})}
async function init(){if(window.MarketDeskViews)await MarketDeskViews.boot();if(E.demoMode&&window.MarketDeskHost?.whenSnapshotReady)await window.MarketDeskHost.whenSnapshotReady();await restoreWorkspace();const stored=savedJSON('md-reborn-watch',DEFAULT_STOCKS);E.watch=normaliseWatchlist(stored);let companyDeepLink=false;
  const requestedCompany=E.demoMode&&window.location?.search?new URLSearchParams(window.location.search).get('company'):'';
  if(requestedCompany){
    const resolved=await resolveRequestedCompanySymbol(requestedCompany);
    if(resolved.kind==='ok'){E.selected=resolved.sym;if(resolved.name)E.names[resolved.sym]=resolved.name;companyDeepLink=true;}
    else{const msg=companyDeepLinkNotice(resolved,requestedCompany);alertBanner(msg);toast(msg);}
  }
  if(!companyDeepLink&&!E.watch.includes(E.selected))E.selected=E.watch[0]||'';
  Object.assign(E.names,savedJSON('md-reborn-names',{}));E.notes=Array.isArray(savedJSON('md-reborn-notes',[]))?savedJSON('md-reborn-notes',[]):[];const hour=new Date().getHours();$('greeting-time').textContent=hour<12?'morning':hour<17?'afternoon':'evening';setInterval(()=>{$('clock').textContent=new Date().toLocaleTimeString('en-GB',{timeZone:'UTC',hour:'2-digit',minute:'2-digit',second:'2-digit'})+' UTC';syncConnectionUI();refreshWatchFreshness();syncQuoteRefreshStatus()},1000);attachEvents();renderAll();renderNotes();drawChart();loadChart();E.initialised=true;window.dispatchEvent(new Event('marketdesk:ready'));
  // A visitor may already have opened a tool while the workspace was loading.
  if (window.startResearchWorkspace) window.startResearchWorkspace(navigationStarted);
  else if (!E.demoMode || !navigationStarted) {
    if(E.demoMode||document.body.dataset.edition==='professional')changeView('overview');
    else if(typeof V3!=='undefined')changeView('home');
  }
  nextQuoteCycleAt=nowMs()+QUOTE_CYCLE_MS;setupTokenStatus();setInterval(()=>{nextQuoteCycleAt=nowMs()+QUOTE_CYCLE_MS;autoQuoteCycle()},QUOTE_CYCLE_MS);setInterval(()=>{renderOverview();renderMarkets();updateTicker()},35000)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();

function setupHistoryImport(){
  const form=$('history-import-form'),status=$('history-import-status');if(!form)return;
  form.addEventListener('submit',async event=>{
    event.preventDefault();const sym=E.selected,button=$('history-import-save'),file=$('history-import-file').files[0];
    if(!file){status.textContent='Choose a CSV file first.';return}if(file.size>900000){status.textContent='Choose a CSV smaller than 900 KB.';return}
    button.disabled=true;status.textContent='Checking your daily prices for '+sym+'…';
    try{
      const result=await post('/api/imported-history',{symbol:sym,csv:await file.text(),source:$('history-import-source').value,confirmed:$('history-import-confirm').checked,split_adjusted:$('history-import-adjustment').value==='adjusted'});
      historyRevision++;pendingHistory.clear();E.candles.clear();status.textContent='Saved '+result.count+' daily prices for '+sym+' on this Mac. Imported data replaces the daily chart for this stock until you choose Use provider history. Intraday charts stay separate.';
      form.reset();if(typeof window.Desk!=='undefined')window.Desk.reload();if(E.selected===sym)setChartRange('5Y');
    }catch(error){status.textContent='Could not import: '+error.message}finally{button.disabled=false}
  });
  $('history-import-clear').addEventListener('click',async()=>{
    const sym=E.selected;try{await post('/api/imported-history',{symbol:sym,clear:true});historyRevision++;pendingHistory.clear();E.candles.clear();status.textContent='Imported prices removed for '+sym+'. Using provider history where available.';if(typeof window.Desk!=='undefined')window.Desk.reload();if(E.selected===sym)loadChart()}catch(error){status.textContent=error.message}
  });
}

if(typeof window!=='undefined'&&window.addEventListener)window.addEventListener('marketdesk:design-saved',queueWorkspaceBackup);
