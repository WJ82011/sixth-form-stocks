/* Live Tape 5.5.4 · Mac-only status stack · shared LIVE trade check · DEMO replay retained · no invented ticks. */
'use strict';
const TAPE_RANGES = Object.freeze({'1m':60000,'5m':300000,'15m':900000,'1h':3600000,'1d':86400000});
/** Gap that still counts as one continuous observed segment.
 *  Bundled DEMO tape samples are ~4 minutes apart across a remapped 24H window;
 *  the old 1h cap (duration/20 ≈ 3 min) split every print into lone dots. Keep
 *  Mac-sleep / multi-hour holes split — never invent prices across them. */
function tapeGapThreshold(duration){
  const windowMs=Number(duration)||TAPE_RANGES['1h'];
  return Math.max(5*60000, Math.min(30*60000, Math.floor(windowMs/8)));
}
/** Nice-number helpers so price ticks read as desk values, not min/max fractions. */
function tapeNiceNum(range,round){
  const span=Math.abs(Number(range))||1;
  const exp=Math.floor(Math.log10(span));
  const f=span/Math.pow(10,exp);
  let nice;
  if(round){
    if(f<1.5)nice=1;else if(f<3)nice=2;else if(f<7)nice=5;else nice=10;
  }else{
    if(f<=1)nice=1;else if(f<=2)nice=2;else if(f<=5)nice=5;else nice=10;
  }
  return nice*Math.pow(10,exp);
}
function tapeNiceScale(rawMin,rawMax,tickCount=4){
  let lo=Number(rawMin),hi=Number(rawMax);
  if(!Number.isFinite(lo)||!Number.isFinite(hi))return {min:0,max:1,ticks:[0,.25,.5,.75,1],step:.25};
  if(hi<=lo){const pad=Math.max(Math.abs(hi)*.0012,.05);lo-=pad;hi+=pad}
  const range=tapeNiceNum(hi-lo,false);
  const step=tapeNiceNum(range/Math.max(2,tickCount),true);
  const min=Math.floor(lo/step)*step;
  const max=Math.ceil(hi/step)*step;
  const ticks=[];
  for(let v=min;v<=max+step*.5;v=+(v+step).toPrecision(12))ticks.push(v);
  if(ticks.length<2)ticks.push(max);
  return {min,max,ticks,step};
}
/** Axis clock for the selected window — short ranges keep seconds; 24H crossing midnight shows the day. */
function tapeAxisTime(t,duration,opts){
  const ms=Number(duration)||0;
  const stamp=tapeTime(t);
  if(ms<=5*60000)return stamp;
  if(ms>=TAPE_RANGES['1d']||opts?.crossMidnight){
    const d=new Date(t);
    const day=d.toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
    return day+' '+stamp.slice(0,5);
  }
  return stamp.slice(0,5);
}
/** Sparse windows (common on DEMO 24H) crush prints into the right gutter.
 *  Fit the plot domain to observed stamps with modest padding — never invent prices. */
function tapePlotDomain(points,window){
  const baseStart=window.start,baseEnd=window.end,baseWidth=window.width;
  if(!Array.isArray(points)||points.length<2){
    return {start:baseStart,end:baseEnd,width:baseWidth,fitted:false};
  }
  const first=points[0].t,last=points[points.length-1].t;
  const span=Math.max(0,last-first);
  if(!(span>0)||span>=baseWidth*.55){
    return {start:baseStart,end:baseEnd,width:baseWidth,fitted:false};
  }
  const pad=Math.max(span*.08,Math.min(baseWidth*.04,10*60000),15000);
  let start=first-pad,end=last+pad;
  if(end-start<baseWidth*.18){
    const mid=(first+last)/2,half=baseWidth*.09;
    start=mid-half;end=mid+half;
  }
  // Prefer keeping the latest print near the right edge when following live.
  if(T.follow&&!T.review){
    end=Math.max(end,last+pad);
    start=end-(end-start);
  }
  return {start,end,width:Math.max(1,end-start),fitted:true};
}
/**
 * Chart footer caption. Never pipe DEMO / host `{label,gaps}` packets through
 * ChartResearch.describeCoverage — that Charts helper expects freshness/asOf/source
 * and otherwise prints "Source not labelled · timestamp unavailable".
 */
function tapeChartCaption(events,opts){
  const n=Array.isArray(events)?events.length:0;
  const shown=Math.min(n,75);
  const demo=tapeDemoReplayActive();
  const parts=[];
  parts.push((demo?'DEMO sample · ':'')+n+' captured trade'+(n===1?'':'s'));
  if(n>75)parts.push('table shows latest '+shown);
  if(T.events.length>=4000)parts.push('sample may be capped');
  if(opts?.fitted)parts.push('chart fitted to prints in '+String(T.range||'').toUpperCase()+' window');
  if(demo){
    parts.push('remapped clock');
    parts.push('not live Finnhub prints');
    return parts.join(' · ');
  }
  const cov=T.coverage;
  if(cov&&typeof cov==='object'){
    if(typeof ChartResearch!=='undefined'&&(cov.freshness||cov.source||Number.isFinite(cov.asOf)||('complete' in cov))){
      const described=ChartResearch.describeCoverage(cov);
      if(described)parts.push(described);
    }else if(cov.label||cov.source){
      parts.push(String(cov.label||cov.source));
      if(Number(cov.gaps||cov.tradingGapCount)>0)parts.push(Number(cov.gaps||cov.tradingGapCount)+' gap'+(Number(cov.gaps||cov.tradingGapCount)===1?'':'s'));
    }
  }
  return parts.join(' · ');
}
function tapeSyncIntegrityCopy(){
  const copy=$('tape-integrity-copy');
  if(!copy)return;
  copy.textContent=tapeDemoReplayActive()
    ?'DEMO REPLAY rows are remapped sample prints from the admissions bundle — not live Finnhub executions. The soft path connects observed sample stamps only; blank intervals stay blank. LIVE · CACHED quotes in the hero are a separate REST last. Sizes and averages describe this DEMO sample.'
    :'Only Finnhub messages with a reported trade size above zero count as trades here. Updates with no trade size are shown separately. Lines and candles use recorded trade prices. Blank intervals stay visible. Sizes and averages describe this captured sample.';
}
function tapePriceFormat(min,max){
  const span=Math.abs(max-min);
  if(!(span>0))return (p)=>Number(p).toFixed(2);
  if(span>=50)return (p)=>Number(p).toFixed(0);
  if(span>=5)return (p)=>Number(p).toFixed(1);
  if(span>=0.5)return (p)=>Number(p).toFixed(2);
  return (p)=>Number(p).toFixed(3);
}
const TAPE_MARQUEE_MS = 42000;
const T = {
  symbol:'AAPL', range:'1h', follow:true, pause:false, anchor:0,
  events:[], chartStyle:'trades', review:null, reviewId:0, frozen:null, minSize:0, hoverX:null, hoverY:null, hoverTouch:false, loadId:0, setup:false,
  refreshTimer:0, redrawTimer:0, hoverFrame:0, lastMarqueeSymbols:'', marqueeProgress:0, viewport:null,
  chartLayout:null, recentReceived:0, lastError:'', lastSeenTrade:null, lastTradeSignature:'', plotFitted:false,
  dragStart:null, pendingDuringLoad:[], loading:false, loadingSymbol:'', lastSwitcherRender:0, lastShortcutKey:'', lastRadarRender:0, lastRadarFilter:'',
  searchTimer:0, searchRequest:0, searchActive:-1, searchResults:[], searchCache:new Map(), searchLoading:false, searchError:'',
  marqueeLast:new Map(), radarLast:new Map(), flashTimers:new Map()
};
function tapeIsProfessional(){return document.body?.dataset?.edition==='professional'}
function tapeMarqueeLimit(){
  const max=typeof PUBLIC_QUOTE_MAX==='number'?PUBLIC_QUOTE_MAX:16;
  return Math.min(E.watch.length||0, tapeIsProfessional()?max:Math.min(14,max));
}
function tapeFlashNode(node,up,key){
  if(!node||document.documentElement?.dataset?.motion==='off')return;
  const prev=T.flashTimers.get(key);if(prev)clearTimeout(prev);
  node.classList.remove('mq-flash','mq-flash-up','mq-flash-down','tape-stale-dim');
  void node.offsetWidth;
  node.classList.add('mq-flash',up?'mq-flash-up':'mq-flash-down');
  T.flashTimers.set(key,setTimeout(()=>{
    node.classList.remove('mq-flash','mq-flash-up','mq-flash-down');
    T.flashTimers.delete(key);
  },640));
}
function tapeModeCompact(text){
  const raw=String(text||'');
  if(/LIVE\s*·\s*CACHED/i.test(raw))return 'LIVE·CACHED';
  if(/LIVE TRADE/i.test(raw))return 'LIVE TRADE';
  if(/SNAPSHOT/i.test(raw))return 'SNAPSHOT';
  if(/STALE/i.test(raw))return 'STALE';
  if(/DEMO/i.test(raw))return 'DEMO';
  return raw.slice(0,12)||'NO DATA';
}
function tapeDemoReplayActive(){return Boolean(E.demoMode)}
function tapeRestQuoteBadge(sym){
  // Honesty for the quote hero must ignore WS trade prints that quoteFor prefers.
  const item=E.quotes.get(sym);
  if(!item?.quote)return {text:'NO DATA',cls:'is-empty'};
  if(item.stale||item.mode==='stale')return {text:'STALE',cls:'is-stale'};
  if(typeof publicLiveQuotes==='function'&&publicLiveQuotes()&&!item.demoMode&&item.live!==false){
    return {text:'LIVE · CACHED',cls:'is-live'};
  }
  if(E.demoMode)return {text:item.mode==='snapshot'||item.demoMode?'SNAPSHOT':'DEMO',cls:'is-snapshot'};
  return {text:'QUOTE',cls:'is-quote'};
}
function tapeQuoteDayFields(sym){
  // Hero / day-range must use the cached REST quote payload only — never a WS trade print.
  const item=E.quotes.get(sym);
  const raw=item?.quote;
  if(!raw||!(Number.isFinite(raw.c)&&raw.c>0))return null;
  const badge=tapeRestQuoteBadge(sym);
  const stale=Boolean(item?.stale||item?.mode==='stale'||/STALE/i.test(badge.text||''));
  const t=Number.isFinite(raw.t)?raw.t*1000:null;
  return {
    last:raw.c,
    change:Number.isFinite(raw.dp)?raw.dp:(Number.isFinite(raw.pc)&&raw.pc>0?((raw.c-raw.pc)/raw.pc)*100:null),
    o:Number.isFinite(raw.o)?raw.o:null,
    h:Number.isFinite(raw.h)?raw.h:null,
    l:Number.isFinite(raw.l)?raw.l:null,
    pc:Number.isFinite(raw.pc)?raw.pc:null,
    t,
    stale,
    type:stale?'stale':'quote',
    demoMode:Boolean(item?.demoMode),
    live:item?.live!==false&&!item?.demoMode
  };
}
function tapeQuoteAsOf(q){
  if(!q||!Number.isFinite(q.t))return '';
  const age=Math.max(0,nowMs()-q.t);
  if(age<15000)return 'as-of now';
  if(age<60000)return 'as-of '+Math.floor(age/1000)+'s';
  if(age<3600000)return 'as-of '+Math.floor(age/60000)+'m';
  return 'as-of '+elapsed(q.t);
}
window.TapeReview = T;
const tapeTime = t => new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
const tapeTimeMs = t => new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit',fractionalSecondDigits:3});
const tapeNum = n => Number(n).toLocaleString('en-GB',{maximumFractionDigits:2});
const tapePrice = (sym,p) => fmtUnit(sym,p);
function tapeMacDesk(){return !E.demoMode}
/**
 * Shared Live Tape LIVE gate — every "LIVE" trade indicator must pass this.
 * Requires a fresh Finnhub trade for the symbol with size &gt; 0 and valid stamps.
 * Connection alone, a cached REST quote, or a DEMO / recorded table row never counts.
 */
function tapeFreshLiveTrade(sym,at=new Date()){
  if(E.demoMode||!safeSymbol(sym))return null;
  const trade=E.trades.get(sym);
  if(!trade)return null;
  const ms=at.getTime();
  if(!Number.isFinite(trade.v)||!(trade.v>0))return null;
  if(!Number.isInteger(trade.t)||!Number.isInteger(trade.receivedAt))return null;
  if(trade.receivedAt>ms+60000||trade.t>ms+60000)return null;
  if(ms-trade.receivedAt>=180000||ms-trade.t>=300000)return null;
  // Live stream context: a parked quote or offline memory print is not LIVE.
  if(!E.wsOpen||!E.subscribed.has(sym))return null;
  return trade;
}
// Scheduled exchange hours and actual streaming evidence are independent.
function tapeSymbolIndicators(sym,at=new Date()){
  const market=typeof marketSessionFor==='function'?marketSessionFor(sym,at):{state:'unknown',label:'HOURS UNKNOWN',detail:'Exchange schedule not loaded',isOpen:false};
  const verified=Boolean(tapeFreshLiveTrade(sym,at));
  const q=quoteFor(sym);
  const feed=verified?'LIVE TRADE':q?.type==='stale'?'STALE QUOTE':q?'QUOTE ONLY':E.wsOpen&&E.subscribed.has(sym)?'AWAITING TRADE':'NO LIVE TICK';
  return {market,verified,feed,quote:q};
}
function tapeSessionPill(s,compact=false){
  const full=s.market.label||'HOURS UNKNOWN';
  const short=({
    'MARKET OPEN':'OPEN',
    'MARKET CLOSED':'CLOSED',
    'PRE-MARKET':'PRE',
    'AFTER-HOURS':'AH',
    'OVERNIGHT':'ON',
    'SESSION BREAK':'BREAK',
    'HOURS UNKNOWN':'HOURS?'
  })[full]||full;
  const label=compact?short:full;
  return `<span class="tape-session-badge ${escapeHtml(s.market.state)}" title="${escapeHtml(s.market.detail)}">${escapeHtml(label)}</span>`;
}
function tapeSessionSummary(s){
  const market=s.market||{};
  // Public + session line keep main copy (hours with trade evidence). Mac status stack uses sessionDetail.
  if(market.state==='overnight'){
    if(s.verified)return (market.detail||'Overnight session')+' · Confirmed Finnhub trade received recently';
    return 'Overnight session · no live trades received';
  }
  if(market.state==='sessionbreak'){
    return (market.detail||'8–9 pm ET session break')+' · '+(s.verified?'A confirmed Finnhub trade arrived recently':(s.feed||'NO LIVE TICK').toLowerCase());
  }
  return (market.detail||'HOURS UNKNOWN')+' · '+(s.verified?'A confirmed Finnhub trade arrived recently':(s.feed||'NO LIVE TICK').toLowerCase());
}
function tapeSessionDetail(s){
  const market=s.market||{};
  if(market.state==='overnight')return market.detail||'Overnight session · 21:00–04:00 ET';
  if(market.state==='sessionbreak')return market.detail||'8–9 pm ET session break';
  return market.detail||market.label||'HOURS UNKNOWN';
}
function tapeFeedPill(s){
  return `<span class="tape-feed-badge ${s.verified?'verified':'idle'}" title="${escapeHtml(s.verified?'Recent Finnhub trade with a reported size above zero':'No recent confirmed trade with a size above zero for this stock')}">${s.verified?'● LIVE':'○ '+escapeHtml(s.feed)}</span>`;
}
/** Mac-desk-only session / feed / last-trade cells (hidden on public DEMO). */
function tapeStatusParts(at=new Date()){
  const s=tapeSymbolIndicators(T.symbol,at);
  const liveTrade=tapeFreshLiveTrade(T.symbol,at);
  const latest=E.trades.get(T.symbol);
  const recorded=T.lastSeenTrade||T.events[T.events.length-1]||null;
  const healthTrade=liveTrade||latest||recorded;
  const connecting=E.configured&&!E.wsOpen;
  const missingKey=!E.configured;
  const loadingLive=T.loading;
  const session=tapeSessionDetail(s);
  let feed='STREAM NOT CONNECTED';
  if(loadingLive)feed='LOADING · SAVED TRADES';
  else if(E.wsOpen)feed='CONNECTED';
  else if(missingKey)feed='NO FINNHUB KEY';
  else if(connecting)feed=E.wsError||'CONNECTING';
  else if(E.wsError)feed=E.wsError;
  let lastTrade='—';
  if(liveTrade){
    lastTrade='LIVE · '+tapeTime(liveTrade.t);
  }else if(healthTrade){
    lastTrade=(E.wsOpen?'Last recorded · ':'Recorded while disconnected · ')+tapeFullTime(healthTrade.t);
  }else if(E.wsOpen){
    lastTrade='Connected · no fresh trades for '+T.symbol;
  }else if(T.loading){
    lastTrade='LOADING…';
  }else if(missingKey){
    lastTrade='None · add a Finnhub key for live prints';
  }else{
    lastTrade='None confirmed for '+T.symbol;
  }
  return {session,feed,lastTrade,live:Boolean(liveTrade),connecting,missingKey,loadingLive,healthTrade,s};
}
// Suggestions appear immediately from the local watchlist, then Finnhub's actual
// /search endpoint supplies broader instrument choices. No guessed symbols.
function tapeNormalizeSuggestion(raw){
  if(!raw||typeof raw!=='object')return null;
  const sym=String(raw.symbol||'').trim().toUpperCase();
  if(!safeSymbol(sym))return null;
  const name=String(raw.description||raw.name||E.names[sym]||sym).trim().slice(0,140)||sym;
  const type=String(raw.type||'').slice(0,60);
  const display=String(raw.displaySymbol||sym).slice(0,60);
  return {sym,name,type,display,watched:E.watch.includes(sym)};
}
function tapeSuggestionRank(entry,query){
  const symbol=entry.sym.toUpperCase(),name=entry.name.toUpperCase();
  if(symbol===query)return 0;
  if(symbol.startsWith(query))return 1;
  if(name===query)return 2;
  if(name.startsWith(query))return 3;
  if(symbol.includes(query))return 4;
  if(name.includes(query))return 5;
  return 6;
}
function tapeSuggestionMatches(query,remote=[]){
  const q=String(query||'').trim().toUpperCase();
  if(!q)return [...new Set([...E.watch,...STOCK_DIRECTORY.map(x=>x.symbol)])].slice(0,24).map(sym=>tapeNormalizeSuggestion({symbol:sym,description:safeName(sym)})).filter(Boolean);
  const localRows=typeof localStockMatches==='function'?localStockMatches(q):E.watch.map(sym=>({symbol:sym,description:safeName(sym)}));
  const local=localRows.map(tapeNormalizeSuggestion).filter(Boolean);
  const seen=new Set(local.map(item=>item.sym));
  const provider=[];
  for(const raw of Array.isArray(remote)?remote:[]){
    const item=tapeNormalizeSuggestion(raw);
    if(!item||seen.has(item.sym))continue;
    // Finnhub may include partial matches and other instrument categories;
    // match visible descriptions/symbols before showing a suggestion.
    if(!item.sym.includes(q)&&!item.name.toUpperCase().includes(q)&&!item.display.toUpperCase().includes(q))continue;
    seen.add(item.sym);provider.push(item);
  }
  const order=(a,b)=>tapeSuggestionRank(a,q)-tapeSuggestionRank(b,q)||a.sym.localeCompare(b.sym);
  // Watched instruments remain immediately accessible even when Finnhub is slow.
  return [...local.sort(order).slice(0,5),...provider.sort(order).slice(0,9)].slice(0,12);
}
function tapeSearchOpen(){return !$('tape-quick-results').classList.contains('hidden')}
function tapeCloseSuggestions(clear=false){
  clearTimeout(T.searchTimer);T.searchRequest++;T.searchLoading=false;
  $('tape-quick-results').classList.add('hidden');
  $('tape-quick-search').setAttribute('aria-expanded','false');
  $('tape-quick-search').removeAttribute('aria-activedescendant');
  T.searchActive=-1;
  if(clear)$('tape-quick-search').value='';
}
function tapeRenderSuggestions(){
  const input=$('tape-quick-search'),pane=$('tape-quick-results');
  const q=input.value.trim().toUpperCase();
  const remote=T.searchCache.get(q)?.rows||[];
  const suggestions=tapeSuggestionMatches(q,remote);
  T.searchResults=suggestions;
  if(T.searchActive>=suggestions.length)T.searchActive=suggestions.length-1;
  const sections=[];
  if(suggestions.length){
    sections.push(`<div class="tape-suggestions-caption">${q?'MATCHING STOCKS':'QUICK PICKS'} <span>${suggestions.length} ${q?(suggestions.length===1?'SUGGESTION':'SUGGESTIONS'):'SHORTCUTS'}</span></div>`);
    sections.push(suggestions.map((entry,i)=>{
      const market=entry.watched?tapeSessionPill(tapeSymbolIndicators(entry.sym)):'';
      const tag=entry.watched?'<span class="tape-autocomplete-watch">ON WATCHLIST</span>':'<span class="tape-autocomplete-add">'+(tapeCanOpen(entry.sym)?'OPEN TAPE':'+ FOLLOW & OPEN')+'</span>';
      return `<button type="button" class="tape-search-result tape-autocomplete-result ${i===T.searchActive?'is-active':''}" id="tape-suggestion-${i}" role="option" aria-selected="${i===T.searchActive}" data-tape-suggest="${escapeHtml(entry.sym)}" data-tape-name="${escapeHtml(entry.name)}" title="Open ${escapeHtml(entry.name)} (${escapeHtml(entry.sym)})"><span class="tape-autocomplete-symbol">${escapeHtml(entry.sym)}</span><span class="tape-autocomplete-name"><strong>${escapeHtml(entry.name)}</strong><small>${escapeHtml(entry.type||(entry.watched?'Saved company':'Finnhub result'))}${entry.display!==entry.sym?' · '+escapeHtml(entry.display):''}</small></span><span class="tape-autocomplete-meta">${market}${tag}</span></button>`;
    }).join(''));
  }else if(q&&!T.searchLoading&&!T.searchError){sections.push('<div class="tape-suggestion-message">No matching stocks found. Try a company name or stock symbol.</div>');}
  if(T.searchLoading)sections.push('<div class="tape-suggestion-message" role="status"><span class="tape-search-spinner"></span> Searching Finnhub for more companies…</div>');
  else if(T.searchError)sections.push(`<div class="tape-suggestion-message tape-search-warning" role="status">Finnhub suggestions unavailable: ${escapeHtml(T.searchError)}. Saved stocks remain searchable.</div>`);
  else if(q.length===1)sections.push('<div class="tape-suggestion-message">Keep typing to search Finnhub’s full symbol directory.</div>');
  else if(q.length>=2)sections.push('<div class="tape-suggestion-credit">Search matches sourced from Finnhub · Symbols do not imply live data access</div>');
  else sections.push('<div class="tape-suggestion-credit">Start typing a name or ticker to search Finnhub</div>');
  pane.innerHTML=sections.join('');
  pane.classList.remove('hidden');input.setAttribute('aria-expanded','true');
  if(T.searchActive>=0)input.setAttribute('aria-activedescendant','tape-suggestion-'+T.searchActive);
  else input.removeAttribute('aria-activedescendant');
}
function tapeSearchSchedule(){
  clearTimeout(T.searchTimer);
  T.searchRequest++;
  T.searchActive=-1;T.searchError='';T.searchLoading=false;
  const q=$('tape-quick-search').value.trim().toUpperCase();
  if(!q){tapeRenderSuggestions();return}
  if(q.length<2){tapeRenderSuggestions();return}
  const cached=T.searchCache.get(q);
  if(cached&&nowMs()-cached.at<300000){tapeRenderSuggestions();return}
  if(!E.configured){T.searchError='Add a Finnhub API key in Settings';tapeRenderSuggestions();return}
  T.searchLoading=true;tapeRenderSuggestions();
  const seq=T.searchRequest;
  T.searchTimer=setTimeout(()=>tapeFetchSuggestions(q,seq),330);
}
async function tapeFetchSuggestions(query,seq){
  try{
    const data=await api('/api/search?q='+encodeURIComponent(query));
    // Ignore outdated responses, including ones that arrive after the user
    // switches stocks, closes the dropdown or changes the query.
    if(seq!==T.searchRequest||$('tape-quick-search').value.trim().toUpperCase()!==query)return;
    const rows=Array.isArray(data.result)?data.result:[];
    T.searchCache.set(query,{rows,at:nowMs()});
    if(T.searchCache.size>35)T.searchCache.delete(T.searchCache.keys().next().value);
    T.searchError='';
  }catch(err){
    if(seq!==T.searchRequest||$('tape-quick-search').value.trim().toUpperCase()!==query)return;
    T.searchError=String(err.message||'Request failed').slice(0,180);
  }
  if(seq!==T.searchRequest)return;
  T.searchLoading=false;tapeRenderSuggestions();
}
function tapeSearchMove(delta){
  if(!tapeSearchOpen()){tapeRenderSuggestions();return}
  if(!T.searchResults.length)return;
  T.searchActive=(T.searchActive+delta+T.searchResults.length)%T.searchResults.length;
  tapeRenderSuggestions();
  const option=$('tape-quick-results').querySelector('#tape-suggestion-'+T.searchActive);
  if(option&&option.scrollIntoView)option.scrollIntoView({block:'nearest'});
}
function tapeCanOpen(sym){
  return safeSymbol(sym)&&(E.watch.includes(sym)||(typeof DIRECTORY_BY_SYMBOL!=='undefined'&&Boolean(DIRECTORY_BY_SYMBOL[sym])));
}
function tapeChooseSuggestion(sym,name=''){
  sym=String(sym||'').trim().toUpperCase();
  if(!safeSymbol(sym))return false;
  if(!tapeCanOpen(sym)){
    if(E.watch.length>=60){toast('Watchlist full (60 stocks). Remove a stock in Stock Browser first.');return false}
    addStock(sym,name);
  }else if(name&&(!E.names[sym]||E.names[sym]===sym)){
    E.names[sym]=name;saveJSON('md-reborn-names',E.names);
  }
  if(!tapeCanOpen(sym))return false;
  tapeSelect(sym);
  tapeCloseSuggestions(true);
  return true;
}
// Backwards compatible helper for overview/status refresh calls.
function tapeQuickResults(){if(tapeSearchOpen())tapeRenderSuggestions()}
function tapeQuickStep(direction){
  if(!E.watch.length)return;
  const i=E.watch.indexOf(T.symbol),next=(i+direction+E.watch.length)%E.watch.length;
  tapeSelect(E.watch[next]);
}
function tapeRenderSwitcher(force=false){
  if(!T.setup)return;
  const ms=nowMs();if(!force&&ms-T.lastSwitcherRender<4000)return;T.lastSwitcherRender=ms;
  const chosen=tapeSymbolIndicators(T.symbol),market=chosen.market;
  const badge=$('tape-market-status');badge.textContent=market.label;badge.className='tape-session-badge '+market.state;badge.title=market.detail;
  $('tape-session-summary').textContent=tapeSessionSummary(chosen);
  const fav=['AAPL','NVDA','MSFT','TSLA','GOOGL','AMZN','META','NFLX','AMD','PLTR'];
  const symbols=[...new Set([...fav.filter(sym=>E.watch.includes(sym)),T.symbol])].slice(0,11);
  if(symbols.length<6)for(const sym of E.watch){if(!symbols.includes(sym))symbols.push(sym);if(symbols.length>=10)break}
  const signature=symbols.map(sym=>{const x=tapeSymbolIndicators(sym);return sym+':'+x.market.state+':'+x.verified}).join('|')+'|'+T.symbol;
  if(signature!==T.lastShortcutKey){
    T.lastShortcutKey=signature;
    const oldScroll=$('tape-shortcuts').scrollLeft;
    $('tape-shortcuts').innerHTML=symbols.map(sym=>{
    const s=tapeSymbolIndicators(sym);const selected=sym===T.symbol;const q=s.quote;
    const badge=typeof quoteModeBadge==='function'?quoteModeBadge(sym):{text:q?'QUOTE':'NO DATA'};
    return `<button type="button" class="tape-chip ${selected?'selected':''}${q?.stale?' tape-chip-stale':''}" aria-pressed="${selected}" data-tape-symbol="${escapeHtml(sym)}" data-chip="${escapeHtml(sym)}" title="${escapeHtml(safeName(sym))} — ${escapeHtml(s.market.detail)}; ${escapeHtml(badge.text)}; ${s.verified?'verified live trade':'no recent verified trade'}"><span class="tape-chip-name"><strong>${escapeHtml(sym)}</strong><small>${escapeHtml(safeName(sym))}</small></span><span class="tape-chip-quote"><b>${q?escapeHtml(tapePrice(sym,q.p)):'—'}</b><em class="${q?signClass(q.change):''}">${q?escapeHtml(fmtPct(q.change)):'—'}</em></span><span class="tape-chip-badges">${tapeSessionPill(s,true)}<span class="tape-chip-mode" title="${escapeHtml(badge.text)}">${escapeHtml(tapeModeCompact(badge.text))}</span><i class="tape-chip-feed ${s.verified?'verified':''}" title="${escapeHtml(s.feed)}"></i></span></button>`;
  }).join('');
    $('tape-shortcuts').scrollLeft=oldScroll;
  }else{
    // In-place quote refresh keeps scroll phase and chip selection stable.
    Array.from($('tape-shortcuts').querySelectorAll('[data-chip]')).forEach(chip=>{
      const sym=chip.dataset.chip,q=quoteFor(sym),badge=typeof quoteModeBadge==='function'?quoteModeBadge(sym):{text:q?'QUOTE':'NO DATA'};
      const price=chip.querySelector('.tape-chip-quote b'),pct=chip.querySelector('.tape-chip-quote em'),mode=chip.querySelector('.tape-chip-mode');
      const prev=Number(chip.dataset.lastP);
      if(price)price.textContent=q?tapePrice(sym,q.p):'—';
      if(pct){pct.textContent=q?fmtPct(q.change):'—';pct.className=q?signClass(q.change):''}
      if(mode){mode.textContent=tapeModeCompact(badge.text);mode.title=badge.text}
      chip.classList.toggle('tape-chip-stale',Boolean(q?.stale));
      if(q&&Number.isFinite(prev)&&prev!==q.p)tapeFlashNode(chip,q.p>prev,'chip:'+sym);
      if(q)chip.dataset.lastP=String(q.p);
      chip.title=`${safeName(sym)} — ${badge.text}`;
    });
  }
  // Do not rebuild autocomplete results on every price tick: preserve keyboard selection.
}
function tapeSelectedSymbol(){return T.symbol}
function tapeSort(events){return events.slice().sort((a,b)=>a.t-b.t||(a.id||0)-(b.id||0))}
function tapeClean(e){
  if(!e||typeof e!=='object')return null;
  const t=Number(e.t),p=Number(e.p),v=Number(e.v),recv=Number(e.receivedAt);
  if(!Number.isInteger(t)||t<946684800000||t>nowMs()+60000||!(p>0&&p<=1e9)||!(v>0&&v<=1e12))return null;
  return {t,p,v,receivedAt:Number.isFinite(recv)?recv:0,id:Number.isInteger(e.id)?e.id:null};
}
function tapeCandles(events,width){
  const bars=new Map();
  for(const trade of tapeSort(events)){
    const bucket=Math.floor(trade.t/width)*width;
    const bar=bars.get(bucket);
    if(bar){
      bar.high=Math.max(bar.high,trade.p);bar.low=Math.min(bar.low,trade.p);
      bar.close=trade.p;bar.last=trade.t;bar.size+=trade.v;bar.count++;
    }else{
      bars.set(bucket,{bucket,first:trade.t,last:trade.t,open:trade.p,high:trade.p,low:trade.p,close:trade.p,size:trade.v,count:1});
    }
  }
  return [...bars.values()];
}
function tapeSegments(points,maximumGap){
  const result=[];
  for(const point of points){
    const last=result.at(-1);
    if(!last||point.t-last.at(-1).t>maximumGap)result.push([point]);
    else last.push(point);
  }
  return result;
}
function tapeReviewControls(){
  const showing=Boolean(T.review);
  $('tape-return-live').classList.toggle('hidden',!showing);
  $('tape-seek-wrap').classList.toggle('hidden',!showing);
  $('tape-date-wrap').classList.toggle('hidden',!showing);
  $('tape-review').disabled=showing;
  $('tape-review-status').textContent=showing
    ?'Saved review · '+tapeFullTime(T.anchor)+' · '+tapeNum(T.review.events.length)+' loaded trades'+(T.review.events.length>=4000?' · newest 4,000 retained in this view':'')
    :'';
}
function tapeSeek(value){
  if(!T.review||!Number.isFinite(value))return;
  if(T.pause)tapeTogglePause();
  const fraction=Math.max(0,Math.min(1,value/1000));
  T.anchor=Math.round(T.review.first+(T.review.last-T.review.first)*fraction);
  tapeReviewControls();tapeRender();
}
async function tapeLoadReview(day=''){
  const symbol=T.symbol,id=++T.reviewId,button=$('tape-review');
  button.disabled=true;
  $('tape-date').disabled=true;
  $('tape-review-status').textContent='Reading saved trade records…';
  try{
    const data=await api('/api/tape?symbol='+encodeURIComponent(symbol)+'&last=1&limit=4000'+(day?'&day='+encodeURIComponent(day):''));
    if(id!==T.reviewId||symbol!==T.symbol)return;
    T.coverage=data.coverage||null;
    const events=tapeSort((data.events||[]).map(tapeClean).filter(Boolean));
    if(!events.length)throw Error('This company has no saved trades yet.');
    if(T.pause)tapeTogglePause();
    const selector=$('tape-date');
    selector.innerHTML='<option value="">Latest recording</option>'+ (data.recordingDays||[]).map(row=>
      '<option value="'+escapeHtml(row.date)+'">'+escapeHtml(row.date)+' · '+tapeNum(row.count)+' trades</option>').join('');
    selector.value=day;
    T.review={events,first:events[0].t,last:events.at(-1).t};
    T.anchor=T.review.last;$('tape-seek').value='1000';
    tapeToggleFollow(false);tapeReviewControls();
    return T.review;
  }catch(error){
    if(id===T.reviewId)$('tape-review-status').textContent=error.message;
  }finally{
    if(id===T.reviewId){button.disabled=Boolean(T.review);$('tape-date').disabled=false;}
  }
}
function tapeWindow(){
  const width=TAPE_RANGES[T.range],end=T.frozen?.end||(T.follow?nowMs():T.anchor||nowMs());
  return {start:end-width,end,width};
}
function tapeVisible(){const {start,end}=tapeWindow();return tapeSort((T.frozen?.events||T.review?.events||T.events).filter(x=>x.t>=start&&x.t<=end))}
function tapeFullTime(t){return new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',fractionalSecondDigits:3})}
function tapeOnView(){
  if(!T.setup)return;
  if(!tapeCanOpen(T.symbol))T.symbol=E.watch[0]||'AAPL';
  // Venue (Nasdaq vs NYSE) is required for honest Overnight vs closed labels — load directory when needed.
  if(typeof loadStockDirectory==='function'&&typeof stockDirectoryLoaded!=='undefined'&&!stockDirectoryLoaded&&!stockDirectoryError){
    loadStockDirectory().then(()=>{if(E.view==='tape')tapeRenderSwitcher(true);}).catch(()=>{});
  }
  tapeReload();
  tapeOnMarketData();
  tapeRenderSwitcher(true);
  window.setTimeout(tapeDraw,80);
}
function tapeOnConnection(){if(T.setup)tapeScheduleRefresh(true)}
function tapeOnTrades(trades){
  if(!T.setup)return;
  for(const item of trades){
    if(item.s!==T.symbol)continue;
    const e=tapeClean(item);if(!e)continue;
    T.lastSeenTrade=e;
    if(T.loading)T.pendingDuringLoad.push(e);
    else T.events.push(e);
  }
  if(T.pendingDuringLoad.length>4600)T.pendingDuringLoad=T.pendingDuringLoad.slice(-4200);
  if(!T.loading&&T.events.length>4600){T.events=tapeSort(T.events).slice(-4200)}
  // Stream recording never stops; pause affects only what the user sees.
  if(!T.pause)tapeScheduleRefresh(false);
}
function tapeScheduleRefresh(full){
  if(E.view!=='tape'||T.pause)return;
  if(full){
    if(!T.refreshTimer)T.refreshTimer=setTimeout(()=>{T.refreshTimer=0;tapeRender()},160);
  }else if(!T.redrawTimer){
    T.redrawTimer=setTimeout(()=>{T.redrawTimer=0;tapeRender()},120);
  }
}
function tapeOnMarketData(){
  if(!T.setup)return;
  if(E.view==='tape'&&!T.pause){
    tapeRenderRadar();tapeRenderMarquee();tapeRenderCadence();tapeRenderQuoteHero();tapeRenderHealth();tapeRenderSwitcher();
  }
}
async function tapeReload(){
  if(!T.setup)return;
  const symbol=T.symbol;
  if(T.loading&&T.loadingSymbol===symbol)return;
  const req=++T.loadId;
  T.loading=true;T.loadingSymbol=symbol;T.pendingDuringLoad=[];T.lastError='';T.lastTradeSignature='';
  $('tape-symbol-title').textContent=symbol;
  $('tape-symbol-name').textContent=safeName(symbol);
  // Symbol switches clear events first; show a loading row instead of a stuck empty table.
  // Reconnect keeps existing rows until the fresh packet lands.
  if(E.view==='tape'){
    tapeRenderHealth();
    if(!T.events.length){tapeRenderTrades([]);tapeDraw([])}
  }
  try{
    const data=await api('/api/tape?symbol='+encodeURIComponent(symbol)+'&since='+Math.max(0,nowMs()-86400000)+'&limit=4000');
    if(req!==T.loadId)return;
    T.coverage=data.coverage||null;
    const old=T.pendingDuringLoad;
    const received=(data.events||[]).map(tapeClean).filter(Boolean);
    // A frame may be stored while history is loading. Exclude exact duplicates only;
    // distinct same-timestamp trades are otherwise kept as separate reported events.
    const counts=new Map();
    const key=e=>e.t+'|'+e.p+'|'+e.v;
    for(const e of received)counts.set(key(e),(counts.get(key(e))||0)+1);
    const pending=old.filter(e=>{const k=key(e),remaining=counts.get(k)||0;if(remaining>0){counts.set(k,remaining-1);return false}return true});
    T.events=tapeSort([...received,...pending]).slice(-4500);
    T.lastSeenTrade=T.events[T.events.length-1]||null;
  }catch(err){
    if(req!==T.loadId)return;
    T.lastError='Saved trades could not be loaded: '+err.message;
    T.events=tapeSort([...T.events,...T.pendingDuringLoad]).slice(-4500);
  }finally{
    if(req===T.loadId){T.loading=false;T.pendingDuringLoad=[];tapeRender()}
  }
}
function tapeSelect(sym){
  if(!tapeCanOpen(sym))return;
  if(sym===T.symbol){tapeCloseSuggestions(true);tapeRenderSwitcher(true);return}
  const was=T.symbol;T.symbol=sym;T.anchor=0;T.follow=true;T.pause=false;
  T.reviewId++;T.review=null;T.frozen=null;tapeReviewControls();
  // Drop the previous symbol's trades before paint so the table never shows the wrong ticker.
  T.events=[];T.lastSeenTrade=null;T.hoverX=null;T.lastTradeSignature='';
  saveJSON('md-tape-symbol',sym);
  tapeCloseSuggestions(true);
  $('tape-symbol-filter').blur();
  $('tape-follow').setAttribute('aria-pressed','true');
  $('tape-pause').setAttribute('aria-pressed','false');
  $('tape-pause').textContent='Ⅱ Pause display';
  $('tape-follow').textContent='◉ Follow latest';
  // Keep one socket. Reconnect only when the desired symbol is not subscribed.
  if(was!==sym&&E.view==='tape')resubscribe();
  tapeRenderRadar();tapeRenderHealth();tapeRenderSwitcher(true);tapeReload();
}
function tapeSetRange(range){
  if(!(range in TAPE_RANGES))return;
  T.range=range;
  document.querySelectorAll('[data-tape-range]').forEach(b=>b.classList.toggle('active',b.dataset.tapeRange===range));
  tapeRender();
}
function tapeZoom(factor){
  const keys=Object.keys(TAPE_RANGES),i=keys.indexOf(T.range),target=Math.max(0,Math.min(keys.length-1,i+factor));
  tapeSetRange(keys[target]);
}
function tapeTogglePause(){
  if(!T.pause){
    const {end}=tapeWindow();
    T.frozen={end,events:(T.review?.events||T.events).slice()};
  }else T.frozen=null;
  T.pause=!T.pause;
  const btn=$('tape-pause');
  btn.setAttribute('aria-pressed',String(T.pause));
  btn.textContent=T.pause?'▶ Resume display':'Ⅱ Pause display';
  if(!T.pause){tapeRender();tapeOnMarketData()}
  else $('tape-point-count').textContent+=' · display paused';
}
function tapeToggleFollow(force){
  T.follow=typeof force==='boolean'?force:!T.follow;
  if(T.follow){
    T.reviewId++;T.review=null;T.anchor=0;
    if(T.pause)tapeTogglePause();
    tapeReviewControls();
  }
  if(!T.follow&&!T.anchor)T.anchor=nowMs();
  $('tape-follow').setAttribute('aria-pressed',String(T.follow));
  $('tape-follow').textContent=T.follow?'◉ Follow latest':'○ Follow paused';
  tapeRender();
}
function tapeExpand(force){
  const panel=$('tape-chart-panel');
  const expanded=typeof force==='boolean'?force:!panel.classList.contains('tape-expanded');
  panel.classList.toggle('tape-expanded',expanded);
  document.body.classList.toggle('tape-expanded-body',expanded);
  $('tape-chart-expand').textContent=expanded?'✕ Close':'⤢ Expand';
  $('tape-chart-expand').setAttribute('aria-expanded',String(expanded));
  setTimeout(tapeDraw,60);
}
function tapeEscape(){if($('tape-chart-panel')?.classList.contains('tape-expanded'))tapeExpand(false)}
function tapeExport(){
  const events=tapeVisible();
  if(!events.length){toast('No confirmed trade events in the selected period to export.');return}
  const csv=['symbol,provider_timestamp_utc,unix_ms,price,volume,locally_received_utc,source',...events.map(x=>[
    T.symbol,new Date(x.t).toISOString(),x.t,x.p,x.v,x.receivedAt?new Date(x.receivedAt).toISOString():'',
    'Finnhub WebSocket observed trade'].join(','))].join('\r\n')+'\r\n';
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='MarketDesk-'+(E.demoMode?'DemoTape':'LiveTape')+'-'+T.symbol+'-'+new Date().toISOString().slice(0,10)+'.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function tapeRenderMetrics(events){
  const n=events.length,first=events[0],last=events[n-1];
  const liveTrade=(!T.review&&!T.pause)?tapeFreshLiveTrade(T.symbol):null;
  // LIVE only when the newest window print is that fresh Finnhub trade (not a quote / demo / stale row).
  const isCurrent=Boolean(liveTrade&&last&&liveTrade.t===last.t&&Number(liveTrade.p)===Number(last.p)&&Number(liveTrade.v)===Number(last.v));
  const demo=tapeDemoReplayActive();
  const priceLabel=$('tape-metric-price-label');
  if(priceLabel)priceLabel.textContent=demo?'LAST DEMO REPLAY PRINT':'LAST CONFIRMED TRADE';
  const countLabel=$('tape-metric-count-label');
  if(countLabel)countLabel.innerHTML=demo?'DEMO REPLAY ROWS <abbr title="Remapped sample prints in this window — not live Finnhub executions">ⓘ</abbr>':'RECORDED TRADES <abbr title="Number of trade messages recorded by this local Market Desk, not all executions across exchanges">ⓘ</abbr>';
  const volumeLabel=$('tape-metric-volume-label');
  if(volumeLabel)volumeLabel.innerHTML=demo?'DEMO SAMPLE SIZE <abbr title="Sum of sizes in remapped demo rows — not consolidated market volume">ⓘ</abbr>':'RECORDED TRADE SIZE <abbr title="Sum of volume reported in recorded trade messages; not total consolidated market volume">ⓘ</abbr>';
  const countNote=$('tape-metric-count-note');
  if(countNote)countNote.textContent=demo?'Bundled sample rows in the selected window':'Trades received during the selected period';
  $('tape-metric-price').textContent=last?tapePrice(T.symbol,last.p):'—';
  const priceNote=last
    ?(demo?'DEMO REPLAY · NOT LIVE · remapped sample clock · '
      :isCurrent?'VERIFIED STREAM TRADE · '
      :'RECORDED, NOT CURRENT · ')+(demo?'spacing only · '+elapsed(last.t):elapsed(last.t))
    :(demo?'No bundled demo trade in window':'No captured trade in window');
  $('tape-metric-price-note').textContent=priceNote;
  const pct=n>=2&&first.p>0?(last.p/first.p-1)*100:null;
  $('tape-metric-move').textContent=pct===null?'—':fmtPct(pct);
  $('tape-metric-move').className='tape-metric-value '+(pct===null?'':signClass(pct));
  $('tape-metric-move-note').textContent=n>=2
    ?(demo?'Move across DEMO sample prints in this window — not the session return vs open/close':'Change between the first and last recorded trade, not the whole trading day')
    :'Needs at least two recorded trades';
  $('tape-metric-count').textContent=n?tapeNum(n):'0';
  let size=0,notional=0;
  for(const e of events){size+=e.v;notional+=e.v*e.p}
  $('tape-metric-volume').textContent=n?tapeNum(size):'0';
  $('tape-metric-vwap').textContent=size>0
    ?(demo?'Demo-sample VWAP: ':'Captured-trade VWAP: ')+tapePrice(T.symbol,notional/size)
    :(demo?'Demo-sample VWAP: —':'Captured-trade VWAP: —');
  $('tape-symbol-title').textContent=T.symbol;
  $('tape-symbol-name').textContent=safeName(T.symbol);
  $('tape-last-source').textContent=!last?'NO OBSERVED TRADE':isCurrent?'VERIFIED LIVE TRADE':demo?'DEMO REPLAY · NOT LIVE':'RECORDED · NOT LIVE';
  $('tape-last-source').className='tape-source '+(isCurrent?'good':demo?'demo':'');
  $('tape-last-time').textContent=last
    ?(demo?'Latest DEMO sample in view: '+tapeFullTime(last.t)+' · remapped clock':'Latest in view: '+tapeFullTime(last.t))
    :'No confirmed trade in selected period';
  $('tape-point-count').textContent=tapeChartCaption(events,{fitted:T.plotFitted});
  tapeSyncIntegrityCopy();
  const legendLine=typeof document.querySelector==='function'
    ?document.querySelector('#view-tape .tape-legend-line')
    :null;
  const legendPrice=typeof document.querySelector==='function'
    ?document.querySelector('#view-tape .tape-legend-price-label')
    :null;
  const candleMode=T.chartStyle==='1m'||T.chartStyle==='5m';
  if(legendPrice)legendPrice.textContent=candleMode?(T.chartStyle==='1m'?'1-minute candles':'5-minute candles'):'Observed trade price';
  if(legendLine){
    const rising=n>=2?events[events.length-1].p>=events[0].p:true;
    legendLine.style.background=candleMode
      ?'linear-gradient(180deg,#3dd68c 0 48%,#ff5d73 52% 100%)'
      :(rising?'#3dd68c':'#ff5d73');
    if(legendLine.classList){
      legendLine.classList.toggle('is-down',!candleMode&&!rising);
      legendLine.classList.toggle('is-up',!candleMode&&rising);
      legendLine.classList.toggle('is-candle',candleMode);
    }
  }
}
function tapeSyncTradesHonesty(){
  const demo=tapeDemoReplayActive();
  const disconnected=!demo&&!E.wsOpen&&T.events.length>0;
  const panel=$('tape-trades-panel');
  if(panel){
    panel.classList.toggle('tape-trades-demo',demo);
    panel.classList.toggle('tape-trades-disconnected',disconnected);
  }
  const eyebrow=$('tape-trades-eyebrow');
  if(eyebrow)eyebrow.textContent=demo?'DEMO REPLAY · NOT LIVE PRINTS':disconnected?'RECORDED · FEED DISCONNECTED':'RECENT TRADES';
  const title=$('tape-trades-title');
  if(title)title.textContent=demo?'Demo replay trades':disconnected?'Recorded trades (feed disconnected)':'Recent recorded trades';
  const badge=$('tape-trades-mode-badge');
  if(badge){
    badge.hidden=false;
    badge.textContent=demo?'● DEMO REPLAY':disconnected?'● RECORDED · DISCONNECTED':'● RECORDED FEED';
    badge.className='tape-trades-mode-badge'+(demo?' is-demo':disconnected?' is-disconnected':' is-live');
  }
  const banner=$('tape-trades-banner');
  if(banner){
    banner.hidden=!(demo||disconnected);
    if(demo)banner.textContent='DEMO REPLAY · NOT LIVE PRINTS · remapped sample rows from the admissions bundle. LIVE · CACHED quotes above are a separate Finnhub REST last — never treat these rows as live ticks.';
    else if(disconnected)banner.textContent='RECORDED ROWS · FEED DISCONNECTED · last prints stay visible. Reconnect uses the Finnhub key already saved on this Mac — no private window or re-entry required when /api/status still sees it.';
  }
  const foot=$('tape-table-foot');
  if(foot){
    foot.textContent=demo
      ?'These times are remapped DEMO sample clocks for admissions — not Finnhub trade stamps, and not live prints. LIVE · CACHED quotes live in the hero / marquee / chips above.'
      :disconnected
        ?'These rows were recorded earlier. The feed is not connected now — times stay as Finnhub reported them. Reconnect keeps this table until fresh trades arrive.'
        :'Trade times come from Finnhub. The list only includes trades your app received. Pausing the display still records incoming trades while the app runs.';
  }
}
function tapeRenderTrades(events){
  const body=$('tape-trades-body');
  tapeSyncTradesHonesty();
  if(T.loading&&!events.length){
    body.innerHTML=`<tr><td colspan="5" class="tape-empty-row tape-loading-row" role="status">${E.demoMode?`Loading DEMO replay rows for ${escapeHtml(T.symbol)}…`:`Loading recorded trades for ${escapeHtml(T.symbol)}…`}</td></tr>`;
    $('tape-record-count').textContent='…';
    T.lastTradeSignature='loading:'+T.symbol;
    return;
  }
  if(!events.length){
    const emptyKey='empty:'+T.symbol+':'+T.range+':'+(E.demoMode?'demo':'live');
    if(T.lastTradeSignature!==emptyKey){
      T.lastTradeSignature=emptyKey;
      body.classList.add('tape-table-flash');
      body.innerHTML=`<tr><td colspan="5" class="tape-empty-row">${E.demoMode
        ?`<strong>No DEMO replay rows</strong> in the ${escapeHtml(T.range.toUpperCase())} window. Try 24H, or reconnect to reload the snapshot replay. LIVE · CACHED quotes may still appear above — that is not a trade tape.`
        :`<strong>No recorded Finnhub trades</strong> within ${escapeHtml(T.range.toUpperCase())}. Keep Market Desk open during the trading session to collect real observations. Quotes alone never invent ticks.`}</td></tr>`;
      requestAnimationFrame(()=>body.classList.remove('tape-table-flash'));
    }
    $('tape-record-count').textContent='0';
    return;
  }
  const matching=[];
  for(let index=events.length-1;index>=0&&matching.length<75;index--){
    if(events[index].v>=T.minSize)matching.push(index);
  }
  const totalMatch=events.filter(e=>e.v>=T.minSize).length;
  $('tape-record-count').textContent=tapeNum(totalMatch)+(totalMatch>matching.length?' · showing '+matching.length:'');
  if(!matching.length){
    const filterKey='filter:'+T.symbol+':'+T.minSize;
    if(T.lastTradeSignature!==filterKey){
      T.lastTradeSignature=filterKey;
      body.innerHTML='<tr><td colspan="5" class="tape-empty-row">No trades meet this size filter.</td></tr>';
    }
    return;
  }
  const disconnected=!E.demoMode&&!E.wsOpen;
  const feedLabel=E.demoMode?'● DEMO REPLAY':disconnected?'● RECORDED':'● TRADE';
  const signature=T.symbol+'|'+T.range+'|'+T.minSize+'|demo:'+(E.demoMode?1:0)+'|disc:'+(disconnected?1:0)+'|'+matching.map(index=>{
    const e=events[index];return e.id||(e.t+':'+e.p+':'+e.v);
  }).join(',');
  if(signature===T.lastTradeSignature)return;
  T.lastTradeSignature=signature;
  body.classList.add('tape-table-flash');
  body.innerHTML=matching.map((index,row)=>{
    const e=events[index],prior=events[index-1];
    const delta=prior?e.p-prior.p:null;
    const newest=row===0?' tape-row-new':'';
    const demoRow=E.demoMode?' tape-trade-demo':'';
    const discRow=disconnected?' tape-trade-disconnected':'';
    return `<tr class="tape-trade-row${newest}${demoRow}${discRow}"><td class="tape-mono"><span>${tapeTimeMs(e.t)}</span><small>${E.demoMode?'DEMO clock · ':disconnected?'Recorded · ':''}${new Date(e.t).toLocaleDateString('en-GB',{day:'2-digit',month:'short'})}</small></td><td class="tape-mono tape-table-price">${escapeHtml(tapePrice(T.symbol,e.p))}</td><td class="tape-mono">${tapeNum(e.v)}</td><td class="tape-mono ${delta===null?'':signClass(delta)}">${delta===null?'—':(delta>0?'+':'')+delta.toFixed(3)}</td><td><span class="tape-executed ${E.demoMode?'tape-executed-demo':disconnected?'tape-executed-disconnected':''}">${feedLabel}</span></td></tr>`;
  }).join('');
  requestAnimationFrame(()=>body.classList.remove('tape-table-flash'));
}
function tapeRenderRadar(force=false){
  const filter=String($('tape-symbol-filter').value||'').trim().toUpperCase();
  const ms=nowMs();
  if(!force&&ms-T.lastRadarRender<3000&&filter===T.lastRadarFilter)return;
  T.lastRadarRender=ms;T.lastRadarFilter=filter;
  const scroll=$('tape-symbol-list').scrollTop;
  const items=E.watch.filter(s=>!filter||s.includes(filter)||safeName(s).toUpperCase().includes(filter));
  $('tape-symbol-count').textContent=E.watch.length+' TRACKED';
  $('tape-symbol-list').innerHTML=items.length?items.map(sym=>{
    const s=tapeSymbolIndicators(sym),q=s.quote;
    const badge=typeof quoteModeBadge==='function'?quoteModeBadge(sym):{text:q?'QUOTE':'NO DATA'};
    const asOf=q?tapeQuoteAsOf(q):'';
    return `<button class="tape-symbol-row ${sym===T.symbol?'selected':''}" data-tape-symbol="${escapeHtml(sym)}" data-radar="${escapeHtml(sym)}" aria-pressed="${sym===T.symbol}" title="${escapeHtml(s.market.detail)} · ${escapeHtml(badge.text)}"><span class="tape-symbol-identity"><strong>${escapeHtml(sym)}</strong><small>${escapeHtml(safeName(sym))}</small>${tapeSessionPill(s)}</span><span class="tape-symbol-value"><b>${q?escapeHtml(tapePrice(sym,q.p)):'—'}</b><small class="${q?signClass(q.change):''}">${q?fmtPct(q.change):'NO PRICE'}</small><span class="tape-radar-mode">${escapeHtml(badge.text)}${asOf?' · '+escapeHtml(asOf):''}</span>${tapeFeedPill(s)}</span></button>`;
  }).join(''):`<p class="tape-muted">${E.demoMode?'No matching watchlist symbols in this DEMO bundle.':'No matching symbols on your watchlist.'}</p>`;
  $('tape-symbol-list').scrollTop=scroll;
  // Flash only when a real quote print changes — never invent motion.
  Array.from($('tape-symbol-list').querySelectorAll('[data-radar]')).forEach(row=>{
    const sym=row.dataset.radar,q=quoteFor(sym),prev=T.radarLast.get(sym);
    if(q&&prev!=null&&Number.isFinite(prev)&&prev!==q.p)tapeFlashNode(row,q.p>prev,'radar:'+sym);
    if(q)T.radarLast.set(sym,q.p);
  });
}
function tapeMarqueeItemHtml(sym){
  const q=quoteFor(sym);
  const badge=typeof quoteModeBadge==='function'?quoteModeBadge(sym):{text:q?'QUOTE':'NO DATA'};
  const liveish=/LIVE/i.test(badge.text);
  const demoish=/SNAPSHOT|DEMO/i.test(badge.text);
  const typeClass='mq-type'+(liveish?' mq-live':demoish?' mq-demo':q?.type==='stale'?' mq-stale':'');
  const move=q?signClass(q.change):'';
  const tone=q?(q.change>0?' mq-up':q.change<0?' mq-down':q.change===0?' mq-flat':''):'';
  const asOf=q?tapeQuoteAsOf(q):'';
  const staleClass=q?.stale||q?.type==='stale'?' mq-stale-item':'';
  return `<div class="tape-mq-item${tone}${staleClass}" data-mq="${escapeHtml(sym)}" title="${escapeHtml(sym)}${q?' · '+tapePrice(sym,q.p)+' · '+fmtPct(q.change)+' · '+badge.text+(asOf?' · '+asOf:''):' · no quote yet'}"><span class="mq-sym">${escapeHtml(sym)}</span><span class="mq-stack"><span class="mq-price">${q?escapeHtml(tapePrice(sym,q.p)):'—'}</span><span class="mq-pct ${move}">${q?escapeHtml(fmtPct(q.change)):'—'}</span></span><span class="mq-meta"><span class="${typeClass}">${escapeHtml(tapeModeCompact(badge.text))}</span>${asOf?`<span class="mq-asof">${escapeHtml(asOf)}</span>`:''}</span></div>`;
}
function tapeMarqueeProgress(shell){
  try{
    if(typeof getComputedStyle!=='function'||!shell)return T.marqueeProgress||0;
    const transform=getComputedStyle(shell).transform;
    if(!transform||transform==='none')return T.marqueeProgress||0;
    const parts=transform.match(/matrix(?:3d)?\(([^)]+)\)/);
    if(!parts)return T.marqueeProgress||0;
    const values=parts[1].split(',').map(Number);
    const tx=transform.startsWith('matrix3d')?values[12]:values[4];
    const width=Math.max(1,shell.scrollWidth||shell.offsetWidth||1);
    const loop=width/2;
    if(!(loop>0)||!Number.isFinite(tx))return T.marqueeProgress||0;
    const progress=(((-tx)%loop)+loop)%loop/loop;
    T.marqueeProgress=progress;
    return progress;
  }catch{
    return T.marqueeProgress||0;
  }
}
function tapeRenderCadence(){
  const el=$('tape-cadence');
  if(!el)return;
  const mix=typeof watchQuoteMix==='function'?watchQuoteMix():{live:0,snapshot:0,stale:0,missing:0};
  const when=E.lastQuoteRefreshAt?('refreshed '+elapsed(E.lastQuoteRefreshAt)):('waiting for first refresh');
  const liveQuotes=typeof publicLiveQuotes==='function'&&publicLiveQuotes();
  const mode=liveQuotes?'live-cached':E.demoMode?'demo':'quote';
  if(el.dataset)el.dataset.mode=mode;
  else el.setAttribute?.('data-mode',mode);
  const quoteChip=liveQuotes
    ?`<span class="tape-cadence-chip is-live">QUOTES · ${mix.live} LIVE·CACHED</span>`
    :(E.demoMode
      ?`<span class="tape-cadence-chip is-demo">QUOTES · SNAPSHOT / DEMO</span>`
      :`<span class="tape-cadence-chip">QUOTES · FINNHUB REST</span>`);
  const staleChip=mix.stale?`<span class="tape-cadence-chip is-stale">${mix.stale} STALE</span>`:'';
  const snapChip=mix.snapshot&&liveQuotes?`<span class="tape-cadence-chip is-snap">${mix.snapshot} SNAPSHOT</span>`:'';
  const tradeChip=E.demoMode
    ?`<span class="tape-cadence-chip is-demo">TRADES · DEMO REPLAY</span>`
    :`<span class="tape-cadence-chip">TRADES · RECORDED / WS</span>`;
  const miss=mix.missing?`<span class="tape-cadence-chip">${mix.missing} waiting</span>`:'';
  const note=`REST cache ~60s · ${when} · not WebSocket ticks`;
  el.innerHTML=`${quoteChip}${staleChip}${snapChip}${tradeChip}${miss}<span class="tape-cadence-note">${escapeHtml(note)}</span>`;
  // Keep a plain-text mirror for a11y / fixtures that do not parse HTML chips.
  el.title=[liveQuotes?`QUOTES · ${mix.live} LIVE·CACHED`:(E.demoMode?'QUOTES · SNAPSHOT / DEMO':'QUOTES · FINNHUB REST'),E.demoMode?'TRADES · DEMO REPLAY':'TRADES · RECORDED / WS',note].filter(Boolean).join(' · ');
}
function tapeRenderQuoteHero(){
  const el=$('tape-quote-hero');
  if(!el)return;
  const sym=T.symbol;
  const badge=tapeRestQuoteBadge(sym);
  const day=tapeQuoteDayFields(sym);
  const liveish=/LIVE\s*·\s*CACHED/i.test(badge.text);
  const stale=Boolean(day?.stale)||/STALE/i.test(badge.text);
  const demoish=/SNAPSHOT|DEMO/i.test(badge.text);
  const mode=stale?'stale':liveish?'live-cached':demoish?'demo':day?'quote':'empty';
  if(el.dataset)el.dataset.mode=mode;
  else el.setAttribute?.('data-mode',mode);
  el.classList.toggle('is-stale',stale);
  const kicker=$('tape-quote-hero-kicker');
  if(kicker){
    kicker.textContent=liveish?'LIVE · CACHED QUOTE · SELECTED'
      :stale?'STALE QUOTE · SELECTED'
      :demoish?'SNAPSHOT / DEMO QUOTE · SELECTED'
      :day?'REST QUOTE · SELECTED'
      :'QUOTE · SELECTED';
  }
  $('tape-quote-hero-sym').textContent=sym;
  $('tape-quote-hero-last').textContent=day?.last!=null?tapePrice(sym,day.last):'—';
  const pct=$('tape-quote-hero-pct');
  pct.textContent=day?.change!=null?fmtPct(day.change):'—';
  pct.className=day?.change!=null?signClass(day.change):'neutral';
  const badgeEl=$('tape-quote-hero-badge');
  badgeEl.textContent=badge.text;
  badgeEl.className='tape-quote-hero-badge '+(badge.cls||'');
  const asOf=day?.t?tapeQuoteAsOf({t:day.t}):'';
  $('tape-quote-hero-meta').textContent=day?.last!=null
    ?(liveish
      ?`LIVE · CACHED Finnhub REST last${asOf?' · '+asOf:''} · hero live signal · not a recorded trade print`
      :stale
        ?`STALE quote${asOf?' · '+asOf:''} · still a REST last, not a tick`
        :`${badge.text}${asOf?' · '+asOf:''} · REST quote · not a trade tape`)
    :(E.demoMode
      ?'No quote yet for this symbol · DEMO trade rows below stay labelled DEMO REPLAY'
      :'Waiting for a Finnhub REST quote · not a trade print');
  const bits=[];
  if(day?.o!=null)bits.push('O '+tapePrice(sym,day.o));
  if(day?.h!=null)bits.push('H '+tapePrice(sym,day.h));
  if(day?.l!=null)bits.push('L '+tapePrice(sym,day.l));
  if(day?.pc!=null)bits.push('PC '+tapePrice(sym,day.pc));
  $('tape-quote-hero-range').textContent=bits.length
    ?bits.join(' · ')+' · day fields from the same cached Finnhub quote (not NBBO bid/ask)'
    :'Day open / high / low / prior close appear here from the same cached quote — not NBBO bids.';
  // Flash hero last only when the real REST last changes.
  if(day?.last!=null){
    const prev=Number(el.dataset.lastP);
    if(Number.isFinite(prev)&&prev!==day.last)tapeFlashNode(el,day.last>prev,'quote-hero');
    el.dataset.lastP=String(day.last);
  }
}
function tapeRenderMarquee(){
  const shell=$('tape-marquee');
  if(!shell)return;
  const selected=E.watch.filter(safeSymbol).slice(0,tapeMarqueeLimit());
  const symbols=selected.join('|')+'#'+tapeMarqueeLimit();
  // Prefer innerHTML checks so a wiped track (empty placeholder) rebuilds even when
  // the symbol signature is unchanged — querySelector alone missed that stuck state.
  const html=String(shell.innerHTML||'');
  const hasSets=/tape-mq-set/.test(html)&&/data-mq=/.test(html);
  const hasEmpty=/tape-marquee-empty/.test(html);
  const needsBuild=symbols!==T.lastMarqueeSymbols||!hasSets||hasEmpty;
  if(!selected.length){
    T.lastMarqueeSymbols='';
    shell.classList.add('tape-marquee-track');
    shell.style.animationDelay='';
    shell.innerHTML=`<div class="tape-marquee-empty">${E.demoMode?'Sample watchlist quotes appear here once LIVE · CACHED or SNAPSHOT quotes load.':'Watchlist prices will appear here when Finnhub supplies them.'}</div>`;
    tapeRenderCadence();
    tapeRenderQuoteHero();
    return;
  }
  if(needsBuild){
    const progress=hasSets?tapeMarqueeProgress(shell):(T.marqueeProgress||0);
    T.lastMarqueeSymbols=symbols;
    const content=selected.map(tapeMarqueeItemHtml).join('');
    shell.classList.add('tape-marquee-track');
    // Preserve scroll phase across rebuilds so the strip does not jump to 0.
    shell.style.animation='none';
    shell.innerHTML=`<div class="tape-mq-set">${content}</div><div class="tape-mq-set" aria-hidden="true">${content}</div>`;
    void shell.offsetWidth;
    shell.style.animation='';
    shell.style.animationDelay=`-${(progress*TAPE_MARQUEE_MS/1000).toFixed(3)}s`;
  }
  const nodes=typeof shell.querySelectorAll==='function'?shell.querySelectorAll('[data-mq]'):[];
  // Fixture/offline mocks may not parse innerHTML; still keep the dual-set markup honest.
  if(!nodes.length&&needsBuild){tapeRenderCadence();tapeRenderQuoteHero();return}
  Array.from(nodes).forEach(item=>{
    const sym=item.dataset.mq,q=quoteFor(sym);
    const badge=typeof quoteModeBadge==='function'?quoteModeBadge(sym):{text:q?'QUOTE':'NO DATA',cls:''};
    const p=item.querySelector('.mq-price'),pct=item.querySelector('.mq-pct'),typ=item.querySelector('.mq-type');
    if(!p||!pct||!typ)return;
    const prev=T.marqueeLast.get(sym);
    const nextP=q&&Number.isFinite(q.p)?q.p:null;
    if(nextP!=null&&prev!=null&&prev!==nextP)tapeFlashNode(item,nextP>prev,'mq:'+sym+':'+item.getAttribute('aria-hidden'));
    if(nextP!=null)T.marqueeLast.set(sym,nextP);
    p.textContent=q?tapePrice(sym,q.p):'—';
    pct.textContent=q?fmtPct(q.change):'—';
    pct.className='mq-pct '+(q?signClass(q.change):'');
    typ.textContent=tapeModeCompact(badge.text);
    typ.title=badge.text;
    const liveish=/LIVE/i.test(badge.text);
    const demoish=/SNAPSHOT|DEMO/i.test(badge.text);
    typ.className='mq-type'+(liveish?' mq-live':demoish?' mq-demo':q?.type==='stale'?' mq-stale':'');
    let asof=item.querySelector('.mq-asof');
    const asOfText=q?tapeQuoteAsOf(q):'';
    if(asOfText){
      if(!asof){asof=document.createElement('span');asof.className='mq-asof';item.querySelector('.mq-meta')?.appendChild(asof)}
      if(asof)asof.textContent=asOfText;
    }else if(asof)asof.remove();
    item.classList.toggle('mq-up',Boolean(q&&q.change>0));
    item.classList.toggle('mq-down',Boolean(q&&q.change<0));
    item.classList.toggle('mq-flat',Boolean(q&&q.change===0));
    item.classList.toggle('mq-stale-item',Boolean(q?.stale||q?.type==='stale'));
    item.title=q?`${sym} · ${tapePrice(sym,q.p)} · ${fmtPct(q.change)} · ${badge.text}${asOfText?' · '+asOfText:''}`:`${sym} · no quote yet`;
  });
  tapeRenderCadence();
  tapeRenderQuoteHero();
}
function tapeRenderHealth(){
  const quote=E.quotes.get(T.symbol);
  const demoReplay=E.demoMode&&T.events.length>0;
  const demoWaiting=E.demoMode&&(T.loading||!T.events.length);
  const liveTrade=tapeFreshLiveTrade(T.symbol);
  const live=Boolean(liveTrade);
  const connecting=!demoReplay&&!demoWaiting&&E.configured&&!E.wsOpen;
  const missingKey=!demoReplay&&!demoWaiting&&!E.configured;
  const loadingLive=!demoReplay&&!demoWaiting&&T.loading;
  const mac=tapeMacDesk();
  const stack=$('tape-status-stack');
  const sessionRow=$('tape-health-session-row');
  if(stack)stack.hidden=!mac;
  if(sessionRow)sessionRow.hidden=!mac;
  const wsLabel=$('tape-ws-status-label');
  const tradeLabel=$('tape-health-trade-label');
  if(wsLabel)wsLabel.textContent=mac?'Feed connection':'Live feed';
  if(tradeLabel)tradeLabel.textContent=mac?'Last real trade':'Latest confirmed trade';

  // Public demo keeps main pill labels; Mac separates feed connection from LIVE trade.
  let pill;
  if(mac){
    pill=loadingLive?'● LOADING SAVED TRADES'
      :E.wsOpen?(live?'● FEED CONNECTED':'● CONNECTED · NO FRESH TRADES')
      :connecting?'● CONNECTING TO FINNHUB'
      :missingKey?'● NO FINNHUB KEY'
      :'● STREAM NOT CONNECTED';
  }else{
    pill=live?'● VERIFIED TRADE STREAM'
      :loadingLive?'● LOADING SAVED TRADES'
      :demoReplay?'● DEMO TAPE · BUNDLED REPLAY'
      :demoWaiting?'● DEMO TAPE · LOADING'
      :E.wsOpen?'● CONNECTED / AWAITING TRADE'
      :connecting?'● CONNECTING TO FINNHUB'
      :missingKey?'● NO FINNHUB KEY'
      :'● STREAM NOT CONNECTED';
  }
  const pillEl=$('tape-feed-pill');
  pillEl.textContent=pill;
  pillEl.className='tape-feed-pill '+(live?'tape-pill-live tape-pill-pulse':demoReplay||demoWaiting||loadingLive?'tape-pill-demo':E.wsOpen||connecting?'tape-pill-idle tape-pill-pulse-soft':'tape-pill-offline');
  $('tape-health-dot').className='tape-health-dot '+(live?'healthy':demoReplay||demoWaiting||connecting||E.wsOpen||loadingLive?'idle':'offline');

  const recorded=T.lastSeenTrade||T.events[T.events.length-1]||null;
  const healthTrade=liveTrade||E.trades.get(T.symbol)||recorded;
  if(mac){
    const parts=tapeStatusParts();
    const sessionEl=$('tape-status-session');
    if(sessionEl)sessionEl.textContent=parts.session;
    const feedEl=$('tape-status-feed');
    if(feedEl)feedEl.textContent=parts.feed;
    const lastEl=$('tape-status-last-trade');
    if(lastEl)lastEl.textContent=parts.lastTrade;
    const healthSession=$('tape-health-session');
    if(healthSession)healthSession.textContent=parts.session;
    $('tape-ws-status').textContent=parts.feed;
    $('tape-health-trade').textContent=parts.lastTrade;
  }else{
    $('tape-ws-status').textContent=demoReplay||demoWaiting?'BUNDLED REPLAY · NOT FINNHUB':loadingLive?'LOADING · SAVED TRADES':E.wsOpen?'CONNECTED · TRANSPORT ONLY':missingKey?'NO FINNHUB KEY':E.wsError||(connecting?'CONNECTING':'DISCONNECTED');
    $('tape-health-trade').textContent=healthTrade?(live?'LIVE TRADE · ':E.demoMode?'DEMO REPLAY · ':'LAST OBSERVED · ')+tapeTime(healthTrade.t):(T.loading?'LOADING…':'NONE CONFIRMED');
  }
  const quoteBadge=typeof quoteModeBadge==='function'?quoteModeBadge(T.symbol):null;
  $('tape-quote-status').textContent=quote?.quote
    ?((quoteBadge?.text||(nowMs()-quote.quote.t*1000>900000?'STALE REST QUOTE':'REST QUOTE'))+' · '+elapsed(quote.quote.t*1000))
    :'NO QUOTE';
  $('tape-event-age').textContent=healthTrade?(E.demoMode?'DEMO remapped · '+elapsed(healthTrade.t)+' (not live age)':elapsed(healthTrade.t)):'—';
  const latest=E.trades.get(T.symbol);
  const latency=latest?latest.receivedAt-latest.t:null;
  $('tape-latency').textContent=latency!==null&&latency>=0?Math.round(latency)+' ms · approximate':E.demoMode&&healthTrade?'DEMO · remapped':'—';
  const providerRow=typeof document.querySelector==='function'
    ?document.querySelector('#view-tape .tape-health-rows > div:first-child strong')
    :null;
  if(providerRow)providerRow.textContent=E.demoMode?(typeof publicLiveQuotes==='function'&&publicLiveQuotes()?'FINNHUB QUOTES · DEMO TRADES':'DEMO BUNDLE'):'FINNHUB';
  if(mac){
    $('tape-connection-help').textContent=T.lastError||(loadingLive?'Loading saved Finnhub trades for '+T.symbol+'. Existing recorded rows stay visible; no invented ticks.':live?'A fresh Finnhub trade with size above zero arrived for this stock. Connection or a REST quote alone is not LIVE.':E.wsOpen?'Feed connected. No fresh qualifying trade for '+T.symbol+' yet — a REST quote is not proof of an execution.':connecting?'Opening the Finnhub feed. Quotes may already be LIVE · CACHED; trade ticks arrive only after the stream confirms.':missingKey?'Add a free Finnhub key in Settings once. Retry re-reads the saved key from this Mac — no private window required when /api/status still sees it.':'Feed disconnected. Recorded rows above stay labelled until Reconnect recovers the stream.');
  }else{
    $('tape-connection-help').textContent=T.lastError||(demoReplay||demoWaiting?'DEMO TAPE · remapped sample trades from the admissions bundle. The quote hero / marquee may show LIVE · CACHED Finnhub REST lasts — that is the live signal. Trade rows stay DEMO REPLAY, not live prints. True tick tape needs Finnhub WebSocket via server.py on your Mac.':loadingLive?'Loading saved Finnhub trades for '+T.symbol+'. The table stays empty until the recorded tape arrives — no invented ticks.':live?'A Finnhub trade with a size above zero has arrived. Your feed may cover only markets included in your plan.':E.wsOpen?'Transport open. No qualifying recent trade for this symbol; a REST quote is not proof of an execution.':connecting?'Opening the Finnhub WebSocket. Quotes may already be LIVE · CACHED; trade ticks arrive only after the stream confirms.':missingKey?'Add a free Finnhub key in Settings for live trades on server.py. Public demo hosts stay DEMO / SNAPSHOT without inventing ticks.':'No Finnhub trade stream on this host. REST quotes stay LIVE · CACHED / SNAPSHOT; the table stays DEMO without server.py.');
  }
}
function tapeRender(){
  if(!T.setup||E.view!=='tape'||T.pause)return;
  const events=tapeVisible();
  tapeRenderMetrics(events);tapeRenderTrades(events);tapeRenderRadar();tapeRenderMarquee();tapeRenderCadence();tapeRenderQuoteHero();tapeRenderHealth();tapeDraw(events);
}
function tapeDraw(events=null){
  if(!T.setup||E.view!=='tape')return;
  const canvas=$('tape-canvas'),box=canvas.getBoundingClientRect();
  if(box.width<40||box.height<80)return;
  const tapeWin=tapeWindow();
  const all=events||tapeVisible();
  const points=tapeSort(all).slice(-4000);
  const domain=tapePlotDomain(points,tapeWin);
  const start=domain.start,end=domain.end,duration=domain.width;
  T.plotFitted=Boolean(domain.fitted);
  const candleWidth=T.chartStyle==='1m'?60000:T.chartStyle==='5m'?300000:0;
  const isLight=document.documentElement?.dataset?.theme==='light';
  const note=$('tape-chart-no-data');
  note.classList.toggle('hidden',points.length>0);
  const alternate=quoteFor(T.symbol);
  const quoteHint=alternate&&alternate.type!=='live'&&alternate.p
    ?(' Latest Finnhub '+(alternate.stale?'STALE quote':(/LIVE · CACHED/i.test(alternate.source||'')?'LIVE · CACHED quote':'quote snapshot'))+': '+tapePrice(T.symbol,alternate.p)+' at '+fmtDateTime(alternate.t)+' (quote ≠ trade).')
    :'';
  note.textContent=points.length===1
    ?(E.demoMode?'One DEMO sample print. A second sample is needed before drawing a line.':'One trade recorded. A second trade is needed before drawing a line.')
    :(E.demoMode
      ?'No DEMO replay rows in this window. No price trend is made up.'
      :'No confirmed trades were recorded during this period. No price trend is made up.')+quoteHint;
  const dpr=Math.min(globalThis.devicePixelRatio||1,2);
  const w=box.width,h=box.height;
  const pxW=Math.max(1,Math.round(w*dpr)),pxH=Math.max(1,Math.round(h*dpr));
  if(canvas.width!==pxW)canvas.width=pxW;
  if(canvas.height!==pxH)canvas.height=pxH;
  const ctx=canvas.getContext('2d');if(!ctx)return;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  // Price-first layout (same lesson as #65): readable volume strip, no price crush.
  const left=18,right=w-78,top=20,bottom=h-30;
  const volH=Math.max(56,Math.min(96,Math.round(h*.25)));
  const volGap=16;
  const priceBottom=bottom-volH-volGap;
  const volumeTop=bottom-volH;
  const plotH=Math.max(52,priceBottom-top);
  const x=t=>left+((t-start)/Math.max(1,duration))*(right-left);
  const allPrices=points.map(p=>p.p);
  let rawMin=points.length?Math.min(...allPrices):0,rawMax=points.length?Math.max(...allPrices):1;
  const rawSpan=Math.max(rawMax-rawMin,0);
  // Sparse DEMO windows often move <1%; give the path room instead of gluing it to the pane edge.
  const margin=Math.max(rawSpan*.18,rawMax*.0012,.05);
  const scale=tapeNiceScale(rawMin-margin,rawMax+margin,4);
  const min=scale.min,max=scale.max;
  const y=p=>top+(max-p)/Math.max(1e-9,max-min)*plotH;
  const fmtY=tapePriceFormat(min,max);
  const gridH=isLight?'rgba(90,110,140,.20)':'rgba(115,139,160,.15)';
  const gridV=isLight?'rgba(90,110,140,.12)':'rgba(115,139,160,.10)';
  const axisInk=isLight?'#4a5d78':'#9eb6d6';
  const axisMuted=isLight?'#5a6d86':'#74889a';
  const crossMidnight=new Date(start).getUTCDate()!==new Date(end).getUTCDate();
  ctx.font='11px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';
  ctx.lineWidth=1;
  for(const tick of scale.ticks){
    const yy=y(tick);
    if(yy<top-1||yy>priceBottom+1)continue;
    ctx.strokeStyle=gridH;ctx.beginPath();ctx.moveTo(left,yy);ctx.lineTo(right,yy);ctx.stroke();
    if(points.length){
      ctx.fillStyle=axisInk;ctx.textAlign='right';
      const labelY=yy<=top+8?yy+10:yy>=priceBottom-6?yy-2:yy+4;
      ctx.fillText(fmtY(tick),w-8,labelY);
    }
  }
  for(let i=0;i<=4;i++){
    const xx=left+(right-left)*i/4;
    ctx.strokeStyle=gridV;ctx.beginPath();ctx.moveTo(xx,top);ctx.lineTo(xx,bottom);ctx.stroke();
    ctx.fillStyle=axisMuted;ctx.textAlign=i===0?'left':i===4?'right':'center';
    ctx.fillText(tapeAxisTime(start+i*duration/4,duration,{crossMidnight}),xx,h-8);
  }
  // Volume divider sits below the price pane (never under the lowest y label).
  ctx.strokeStyle=isLight?'#c5d0de':'#2a3d4f';ctx.beginPath();ctx.moveTo(left,volumeTop-volGap/2);ctx.lineTo(right,volumeTop-volGap/2);ctx.stroke();
  ctx.fillStyle=axisMuted;ctx.font='9px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.textAlign='left';
  ctx.fillText('Vol',left,volumeTop-4);
  if(!points.length){
    // An actual quote can provide context, but a single observation is NOT a chart.
    // No synthetic trend, fabricated trading volume or arbitrary price scale.
    const last=quoteFor(T.symbol);
    if(last&&last.type!=='live'){
      ctx.textAlign='center';ctx.fillStyle=isLight?'#8a6a2e':'#d5b97b';ctx.font='700 23px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';
      ctx.fillText(tapePrice(T.symbol,last.p),w/2,(top+priceBottom)/2-3);
      ctx.fillStyle=isLight?'#5a6d86':'#9da9b2';ctx.font='11px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';
      ctx.fillText(last.stale?'OLD FINNHUB PRICE QUOTE · NOT A LIVE TRADE':'FINNHUB PRICE QUOTE · NO RECORDED TRADES',w/2,(top+priceBottom)/2+23);
    }
  }
  if(points.length){
    const rising=points[points.length-1].p>=points[0].p;
    // Desk green/red — match Overview / candles, not the old blue/pink scatter look.
    const color=rising?(isLight?'#1f9a63':'#3dd68c'):(isLight?'#c23d59':'#ff5d73');
    const volUp=isLight?'rgba(31,154,99,.45)':'rgba(61,214,140,.48)';
    const volDown=isLight?'rgba(194,61,89,.40)':'rgba(255,93,115,.42)';
    const candles=candleWidth?tapeCandles(points,candleWidth):null;
    // Candle mode: volume bars sit under each OHLC bucket. Line mode: time bins.
    if(candles&&candles.length){
      const maxV=Math.max(...candles.map(c=>c.size),1);
      const slot=(right-left)/Math.max(candles.length,1);
      const barW=Math.max(2.2,Math.min(slot*.72,(right-left)*candleWidth/Math.max(1,duration)*.78));
      ctx.fillStyle=axisMuted;ctx.font='9px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.textAlign='right';
      ctx.fillText(tapeNum(maxV),right-2,volumeTop+10);
      let priorClose=null;
      for(const candle of candles){
        const bh=candle.size/maxV*(volH-6);
        if(bh<=0){priorClose=candle.close;continue}
        const xx=x(candle.bucket+candleWidth/2);
        const up=priorClose===null?candle.close>=candle.open:candle.close>=priorClose;
        priorClose=candle.close;
        ctx.fillStyle=up?volUp:volDown;
        const bx=xx-barW/2;
        if(typeof ctx.roundRect==='function'){
          ctx.beginPath();ctx.roundRect(bx,bottom-bh,barW,bh,1.5);ctx.fill();
        }else ctx.fillRect(bx,bottom-bh,barW,bh);
      }
    }else{
      const bins=Math.max(14,Math.min(72,Math.floor((right-left)/12)));
      const buckets=Array.from({length:bins},()=>({v:0,lastP:null,prevP:null}));
      let walkPrev=null;
      for(const e of points){
        const i=Math.min(bins-1,Math.max(0,Math.floor((e.t-start)/duration*bins)));
        const bucket=buckets[i];
        if(bucket.lastP===null)bucket.prevP=walkPrev;
        else bucket.prevP=bucket.lastP;
        bucket.lastP=e.p;
        bucket.v+=e.v;
        walkPrev=e.p;
      }
      const maxV=Math.max(...buckets.map(b=>b.v),1);
      const bw=(right-left)/bins;
      ctx.fillStyle=axisMuted;ctx.font='9px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';ctx.textAlign='right';
      ctx.fillText(tapeNum(maxV),right-2,volumeTop+10);
      for(let i=0;i<bins;i++){
        const bucket=buckets[i];
        const bh=bucket.v/maxV*(volH-6);
        if(bh<=0)continue;
        // Tint volume by whether that bin's last print rose vs the prior print in-window.
        const up=bucket.lastP===null||bucket.prevP===null?true:bucket.lastP>=bucket.prevP;
        ctx.fillStyle=up?volUp:volDown;
        const barW=Math.max(2,bw-1.2);
        const bx=left+i*bw+(bw-barW)/2;
        if(typeof ctx.roundRect==='function'){
          ctx.beginPath();ctx.roundRect(bx,bottom-bh,barW,bh,1.5);ctx.fill();
        }else ctx.fillRect(bx,bottom-bh,barW,bh);
      }
    }
    if(points.length>=2){
      const grad=ctx.createLinearGradient(0,top,0,priceBottom);
      grad.addColorStop(0,rising?(isLight?'rgba(31,154,99,.20)':'rgba(61,214,140,.30)'):(isLight?'rgba(194,61,89,.16)':'rgba(255,93,115,.26)'));
      grad.addColorStop(.55,rising?(isLight?'rgba(31,154,99,.07)':'rgba(61,214,140,.10)'):(isLight?'rgba(194,61,89,.06)':'rgba(255,93,115,.09)'));
      grad.addColorStop(1,isLight?'rgba(255,255,255,0)':'rgba(12,21,29,0)');
      if(candles&&candles.length){
        const slot=(right-left)/Math.max(candles.length,1);
        // Sparse DEMO (one print per candle) needs readable dojis; dense live tape stays slim.
        const bodyWidth=Math.max(4.5,Math.min(16,slot*.55,(right-left)*candleWidth/Math.max(1,duration)*.78));
        let priorClose=null;
        for(const candle of candles){
          const xx=x(candle.bucket+candleWidth/2);
          const up=priorClose===null?candle.close>=candle.open:candle.close>=priorClose;
          priorClose=candle.close;
          const c=up?(isLight?'#1f9a63':'#3dd68c'):(isLight?'#c23d59':'#ff5d73');
          ctx.strokeStyle=c;ctx.fillStyle=c;ctx.lineWidth=1.25;ctx.lineCap='round';
          const openY=y(candle.open),closeY=y(candle.close),highY=y(candle.high),lowY=y(candle.low);
          const rangeFlat=Math.abs(candle.high-candle.low)<1e-9;
          const bodyFlat=Math.abs(candle.open-candle.close)<1e-9;
          const single=candle.count<=1;
          if(single||(rangeFlat&&bodyFlat)){
            // Classic doji cross — flat OHLC must not render as a lone horizontal dash.
            const mid=closeY;
            const stem=Math.max(7,Math.abs(highY-lowY),bodyWidth*.55);
            ctx.beginPath();ctx.moveTo(xx,mid-stem/2);ctx.lineTo(xx,mid+stem/2);ctx.stroke();
            ctx.beginPath();ctx.moveTo(xx-bodyWidth/2,mid);ctx.lineTo(xx+bodyWidth/2,mid);ctx.stroke();
            ctx.beginPath();ctx.arc(xx,mid,Math.max(1.8,Math.min(2.8,bodyWidth*.18)),0,2*Math.PI);ctx.fill();
          }else if(bodyFlat){
            // True doji: open≈close with a real high/low wick — cross bar only, no invented stem.
            ctx.beginPath();ctx.moveTo(xx,highY);ctx.lineTo(xx,lowY);ctx.stroke();
            ctx.beginPath();ctx.moveTo(xx-bodyWidth/2,closeY);ctx.lineTo(xx+bodyWidth/2,closeY);ctx.stroke();
          }else{
            // Thin real body when open and close differ.
            ctx.beginPath();ctx.moveTo(xx,highY);ctx.lineTo(xx,lowY);ctx.stroke();
            const topBody=Math.min(openY,closeY);
            const body=Math.max(1.6,Math.abs(openY-closeY));
            if(typeof ctx.roundRect==='function'){
              ctx.beginPath();ctx.roundRect(xx-bodyWidth/2,topBody,bodyWidth,body,1.2);ctx.fill();
            }else ctx.fillRect(xx-bodyWidth/2,topBody,bodyWidth,body);
          }
        }
      }else{
        const segments=tapeSegments(points,tapeGapThreshold(duration));
        const chartApi=typeof Chart43!=='undefined'?Chart43:null;
        const canSmooth=typeof chartApi?.strokeSeries==='function'&&typeof chartApi?.fillSeries==='function';
        for(const segment of segments){
          if(segment.length===1){
            const p=segment[0];ctx.fillStyle=color;ctx.beginPath();ctx.arc(x(p.t),y(p.p),3,0,2*Math.PI);ctx.fill();continue;
          }
          // Dense DEMO 24H clusters overshoot with monotone cubics — linear keeps honesty clearer.
          const smooth=canSmooth&&segment.length<40;
          ctx.save();
          if(smooth&&chartApi.fillSeries(ctx,segment,x,y,priceBottom)){ctx.fillStyle=grad;ctx.fill()}
          else{
            ctx.beginPath();ctx.moveTo(x(segment[0].t),priceBottom);
            for(const p of segment)ctx.lineTo(x(p.t),y(p.p));
            ctx.lineTo(x(segment.at(-1).t),priceBottom);ctx.closePath();ctx.fillStyle=grad;ctx.fill();
          }
          ctx.restore();
          ctx.strokeStyle=color;ctx.lineWidth=2.2;ctx.lineJoin='round';ctx.lineCap='round';
          if(smooth&&chartApi.strokeSeries(ctx,segment,x,y))ctx.stroke();
          else{
            ctx.beginPath();segment.forEach((p,i)=>i?ctx.lineTo(x(p.t),y(p.p)):ctx.moveTo(x(p.t),y(p.p)));
            ctx.stroke();
          }
          // Soft path is only a visual join — mark each observed print so sparse DEMO
          // samples are not mistaken for invented in-between ticks.
          if(segment.length<=36){
            for(const p of segment){
              ctx.beginPath();ctx.fillStyle=color;
              ctx.arc(x(p.t),y(p.p),2.05,0,2*Math.PI);ctx.fill();
              ctx.strokeStyle=isLight?'#ffffffaa':'#0b152088';ctx.lineWidth=1;ctx.stroke();
            }
          }
        }
        const last=points[points.length-1];
        ctx.fillStyle=color;ctx.beginPath();ctx.arc(x(last.t),y(last.p),3.4,0,2*Math.PI);ctx.fill();
        ctx.strokeStyle=isLight?'#ffffffbb':'#0b1520aa';ctx.lineWidth=1.1;ctx.stroke();
      }
    }
    if(points.length===1){const p=points[0];ctx.fillStyle=isLight?'#1f9a63':'#3dd68c';ctx.beginPath();ctx.arc(x(p.t),y(p.p),3.4,0,2*Math.PI);ctx.fill();}
    // Last-price guide — TradingView-adjacent desk line (always on when prints exist).
    const lastPt=points[points.length-1];
    const lastY=y(lastPt.p);
    const lastUp=points.length<2||lastPt.p>=points[0].p;
    const lastTag=fmtY(lastPt.p);
    ctx.setLineDash([5,4]);
    ctx.strokeStyle=isLight?(lastUp?'rgba(31,154,99,.55)':'rgba(194,61,89,.50)'):(lastUp?'rgba(61,214,140,.55)':'rgba(255,93,115,.50)');
    ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(left,lastY);ctx.lineTo(right,lastY);ctx.stroke();
    ctx.setLineDash([]);
    ctx.font='700 10px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';
    const lastTagW=Math.max(44,(typeof ctx.measureText==='function'?ctx.measureText(lastTag).width:String(lastTag).length*6.2)+10);
    const lastTagH=15;
    const lastTagX=right+3;
    const lastTagY=Math.max(top,Math.min(priceBottom-lastTagH,lastY-lastTagH/2));
    ctx.fillStyle=isLight?(lastUp?'#1f9a63':'#c23d59'):(lastUp?'#1d3d32':'#3a1d28');
    if(typeof ctx.roundRect==='function'){ctx.beginPath();ctx.roundRect(lastTagX,lastTagY,Math.min(lastTagW,w-right-4),lastTagH,3);ctx.fill()}
    else ctx.fillRect(lastTagX,lastTagY,Math.min(lastTagW,w-right-4),lastTagH);
    ctx.fillStyle=isLight?'#ffffff':'#e8f7c8';ctx.textAlign='left';
    ctx.fillText(lastTag,lastTagX+5,lastTagY+11);
    // Scrub / follow hint when the window is frozen off latest.
    if(!T.follow&&!T.review){
      ctx.font='700 9px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';
      ctx.fillStyle=isLight?'rgba(74,93,120,.85)':'rgba(158,182,214,.75)';
      ctx.textAlign='left';
      ctx.fillText('FOLLOW PAUSED · drag or Follow latest',left+2,top+11);
    }
    if(T.hoverX!==null){
      const xx=Math.max(left,Math.min(right,T.hoverX)),tGuess=start+(xx-left)/(right-left)*duration;
      let low=0,high=points.length-1;
      while(low<high){const mid=(low+high)>>1;if(points[mid].t<tGuess)low=mid+1;else high=mid}
      const i=low&&Math.abs(points[low-1].t-tGuess)<Math.abs(points[low].t-tGuess)?low-1:low;
      const pt=points[i],px=x(pt.t),py=y(pt.p);
      // Full crosshair (vertical + horizontal) with price tag — TradingView-adjacent desk feel.
      ctx.setLineDash([4,4]);ctx.strokeStyle=isLight?'rgba(40,60,90,.45)':'rgba(202,220,233,.55)';
      ctx.beginPath();ctx.moveTo(px,top);ctx.lineTo(px,bottom);ctx.stroke();
      ctx.beginPath();ctx.moveTo(left,py);ctx.lineTo(right,py);ctx.stroke();ctx.setLineDash([]);
      ctx.fillStyle=isLight?'#1a2433':'#e8f7c8';ctx.beginPath();ctx.arc(px,py,4.2,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle=isLight?'#ffffff':'#0b1520';ctx.lineWidth=1.1;ctx.stroke();
      const tag=fmtY(pt.p);
      ctx.font='700 10px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';
      const tagW=Math.max(46,(typeof ctx.measureText==='function'?ctx.measureText(tag).width:String(tag).length*6.2)+10);
      // Hover tag sits below the last-price pill when they collide so y-labels stay readable.
      let tagY=py-8;
      if(Math.abs(py-lastY)<18)tagY=py+10;
      tagY=Math.max(top,Math.min(priceBottom-16,tagY));
      ctx.fillStyle=isLight?'#243248':'#152838';
      if(typeof ctx.roundRect==='function'){ctx.beginPath();ctx.roundRect(right+4,tagY,Math.min(tagW,w-right-6),16,3);ctx.fill()}
      else ctx.fillRect(right+4,tagY,Math.min(tagW,w-right-6),16);
      ctx.fillStyle=isLight?'#eef5ff':'#dceeff';ctx.textAlign='left';ctx.fillText(tag,right+9,tagY+12);
      let tip=tapePrice(T.symbol,pt.p)+' · '+tapeTimeMs(pt.t)+' · size '+tapeNum(pt.v);
      if(candleWidth&&candles){
        const bucket=Math.floor(pt.t/candleWidth)*candleWidth;
        const candle=candles.find(c=>c.bucket===bucket);
        if(candle)tip='O '+tapePrice(T.symbol,candle.open)+'  H '+tapePrice(T.symbol,candle.high)+'  L '+tapePrice(T.symbol,candle.low)+'  C '+tapePrice(T.symbol,candle.close)+' · '+tapeTime(candle.first)+' · n '+tapeNum(candle.count)+' · size '+tapeNum(candle.size);
      }
      const tooltip=$('tape-canvas-tooltip');tooltip.textContent=tip;
      tooltip.classList.remove('hidden');tooltip.style.left=Math.max(2,Math.min(w-260,px+10))+'px';tooltip.style.top=Math.max(5,py-52)+'px';
    }else $('tape-canvas-tooltip').classList.add('hidden');
  }else $('tape-canvas-tooltip').classList.add('hidden');
  const countEl=$('tape-point-count');
  if(countEl)countEl.textContent=tapeChartCaption(points,{fitted:T.plotFitted});
  T.chartLayout={left,right,start,end,width:w,duration,fitted:T.plotFitted,candleWidth};
}

async function tapeReconnect(){
  if(E.demoMode){
    await tapeReload();
    toast('Reloaded bundled tape replay for this symbol.');
    return;
  }
  // Re-read saved Finnhub presence from the Mac server before deciding Settings.
  // Ordinary Safari reload emptiness has been observed; Retry must not force a private
  // window or key re-entry when /api/status still reports configured.
  try{
    const status=await api('/api/status');
    E.configured=Boolean(status.configured);
    E.massiveConfigured=Boolean(status.massive_configured);
    if(typeof syncConnectionUI==='function')syncConnectionUI();
  }catch(err){
    T.lastError='Could not refresh key status: '+err.message;
    tapeRenderHealth();
    toast('Local server unreachable — start server.py, then Retry. Saved key is not cleared.');
    return;
  }
  if(!E.configured){
    changeView('settings');
    toast('No Finnhub key saved on this Mac yet. Add it once in Settings; later Retries reuse it.');
    tapeRenderHealth();
    return;
  }
  // Keep last recorded rows visible while the feed comes back.
  connectWS();
  tapeRenderHealth();
  if(typeof tapeSyncTradesHonesty==='function')tapeSyncTradesHonesty();
  await tapeReload();
  toast('Finnhub reconnect requested with the saved key · auto-retry stays on. Wait for a fresh trade before calling it live.');
}
function tapeSetup(){
  if(T.setup)return;
  T.setup=true;
  const selected=savedJSON('md-tape-symbol','AAPL');
  T.symbol=typeof selected==='string'&&tapeCanOpen(selected)?selected:(E.watch.includes('AAPL')?'AAPL':E.watch[0]||'AAPL');
  $('tape-timezone').textContent='CHART TIME · '+(Intl.DateTimeFormat().resolvedOptions().timeZone||'LOCAL');
  $('tape-reconnect').addEventListener('click',()=>{tapeReconnect();});
  $('tape-export').addEventListener('click',tapeExport);
  $('tape-review').addEventListener('click',()=>tapeLoadReview());
  $('tape-date').addEventListener('change',event=>tapeLoadReview(event.target.value));
  $('tape-return-live').addEventListener('click',()=>tapeToggleFollow(true));
  $('tape-seek').addEventListener('input',event=>tapeSeek(Number(event.target.value)));
  $('tape-chart-style').addEventListener('change',event=>{
    T.chartStyle=event.target.value;tapeRender();
  });
  $('tape-min-size').addEventListener('input',event=>{
    const value=Number(event.target.value);
    T.minSize=Number.isFinite(value)?Math.max(0,value):0;tapeRenderTrades(tapeVisible());
  });
  $('tape-follow').addEventListener('click',()=>tapeToggleFollow());
  $('tape-pause').addEventListener('click',tapeTogglePause);
  $('tape-chart-expand').addEventListener('click',()=>tapeExpand());
  $('tape-chart-reset').addEventListener('click',()=>{tapeToggleFollow(true);tapeSetRange('1h')});
  $('tape-zoom-in').addEventListener('click',()=>tapeZoom(-1));
  $('tape-zoom-out').addEventListener('click',()=>tapeZoom(1));
  $('tape-refresh').addEventListener('click',tapeReload);
  $('tape-symbol-filter').addEventListener('input',()=>tapeRenderRadar(true));
  $('tape-prev').addEventListener('click',()=>tapeQuickStep(-1));
  $('tape-next').addEventListener('click',()=>tapeQuickStep(1));
  $('tape-add-stock').addEventListener('click',()=>{changeView('markets');$('symbol-search').focus()});
  $('tape-shortcuts').addEventListener('click',e=>{const el=e.target.closest('[data-tape-symbol]');if(el)tapeSelect(el.dataset.tapeSymbol)});
  $('tape-quick-search').addEventListener('input',tapeSearchSchedule);
  $('tape-quick-search').addEventListener('focus',()=>tapeSearchSchedule());
  $('tape-quick-search').addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();tapeCloseSuggestions(true);return}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();tapeSearchMove(e.key==='ArrowDown'?1:-1);return;
    }
    if(e.key==='Enter'){
      if(!tapeSearchOpen())return;
      e.preventDefault();
      const match=T.searchResults[T.searchActive>=0?T.searchActive:0];
      if(match)tapeChooseSuggestion(match.sym,match.name);
    }
    if(e.key==='Tab')tapeCloseSuggestions();
  });
  $('tape-quick-results').addEventListener('click',e=>{
    const el=e.target.closest('[data-tape-suggest]');
    if(el)tapeChooseSuggestion(el.dataset.tapeSuggest,el.dataset.tapeName);
  });
  document.addEventListener('click',e=>{
    if(!e.target.closest('.tape-search-wrap'))tapeCloseSuggestions();
  });
  document.addEventListener('keydown',e=>{
    if(E.view!=='tape'||e.altKey||e.ctrlKey||e.metaKey)return;
    const tag=e.target?.tagName||'',typing=['INPUT','TEXTAREA','SELECT'].includes(tag)||e.target?.isContentEditable;
    if(!typing&&e.key==='/'){e.preventDefault();$('tape-quick-search').focus()}
    if(!typing&&e.key==='ArrowLeft'){e.preventDefault();tapeQuickStep(-1)}
    if(!typing&&e.key==='ArrowRight'){e.preventDefault();tapeQuickStep(1)}
  });
  $('tape-symbol-list').addEventListener('click',e=>{
    const el=e.target.closest('[data-tape-symbol]');if(!el)return;
    tapeSelect(el.dataset.tapeSymbol);saveJSON('md-tape-symbol',T.symbol);
  });
  document.querySelectorAll('[data-tape-range]').forEach(b=>b.addEventListener('click',()=>tapeSetRange(b.dataset.tapeRange)));
  const canvas=$('tape-canvas');
  const tapeHoverAt=(clientX)=>{
    T.hoverX=clientX-canvas.getBoundingClientRect().left;
    if(!T.hoverFrame)T.hoverFrame=requestAnimationFrame(()=>{T.hoverFrame=0;tapeDraw()});
  };
  canvas.addEventListener('pointermove',e=>{
    T.hoverTouch=e.pointerType!=='mouse';
    tapeHoverAt(e.clientX);
  });
  // Mouse leaves clear the crosshair; touch must keep the last probe so taps are readable.
  canvas.addEventListener('pointerleave',e=>{
    if(e.pointerType&&e.pointerType!=='mouse')return;
    if(T.hoverTouch)return;
    T.hoverX=null;
    if(!T.hoverFrame)T.hoverFrame=requestAnimationFrame(()=>{T.hoverFrame=0;tapeDraw()});
  });
  canvas.addEventListener('pointerdown',e=>{
    T.hoverTouch=e.pointerType!=='mouse';
    tapeHoverAt(e.clientX);
    if(T.pause||(e.pointerType==='mouse'&&e.button!==0))return;
    T.dragStart={x:e.clientX,anchor:(T.chartLayout?.end)||tapeWindow().end,moved:false};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointerup',e=>{
    if(!T.dragStart||!T.chartLayout){if(T.hoverTouch)tapeHoverAt(e.clientX);return}
    const dx=e.clientX-T.dragStart.x;
    if(Math.abs(dx)>8){
      T.dragStart.moved=true;
      const duration=T.chartLayout.duration||TAPE_RANGES[T.range],pixels=Math.max(1,T.chartLayout.right-T.chartLayout.left);
      const want=T.dragStart.anchor-dx/pixels*duration;
      if(T.review){
        const ratio=Math.max(0,Math.min(1,(want-T.review.first)/Math.max(1,T.review.last-T.review.first)));
        $('tape-seek').value=String(Math.round(ratio*1000));
        tapeSeek(ratio*1000);
      }else{
        T.anchor=Math.min(nowMs(),Math.max(nowMs()-86400000+duration,want));
        tapeToggleFollow(false);
      }
    }else if(T.hoverTouch)tapeHoverAt(e.clientX);
    T.dragStart=null;
  });
  canvas.addEventListener('wheel',e=>{
    // Wheel zoom is available only with the control/command modifier to protect page scrolling.
    if(!(e.ctrlKey||e.metaKey))return;
    e.preventDefault();tapeZoom(e.deltaY<0?-1:1);
  },{passive:false});
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>{if(E.view==='tape')tapeDraw()}).observe($('tape-chart-panel'));
  window.addEventListener('resize',()=>{if(E.view==='tape')tapeDraw()});
  setInterval(()=>{if(E.view==='tape'&&!T.pause){tapeRenderHealth();tapeRenderSwitcher();if(T.follow)tapeRender();}},3000);
  tapeRenderMarquee();tapeRenderRadar();tapeRenderHealth();tapeRenderSwitcher(true);
}
