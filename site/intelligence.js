const MDI=(()=>{
'use strict';
let data=null,context=null,seq=0,cs=0,askSeq=0,evidenceTab='sources';
const $=id=>document.getElementById(id),esc=v=>String(v??'Unavailable').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),num=v=>{if(v==null||v==='')return null;const x=typeof v==='number'?v:Number(v);return Number.isFinite(x)?x:null;},n=v=>{const x=num(v);return x==null?'Unavailable':x.toFixed(2);},dt=t=>t?new Date(t).toLocaleString('en-GB',{timeZoneName:'short'}):'Unavailable',day=t=>t?new Date(t).toLocaleDateString('en-GB',{timeZone:'UTC'}):'—',symbol=()=>$('mdi-symbol').value.trim().toUpperCase();
async function get(url){let r=await fetch(url,{cache:'no-store'}),d=await r.json();if(!r.ok||d.error)throw Error(d.error||'Request failed');return d;}
function hostEnv(){
 const root=typeof document!=='undefined'?document.documentElement:null;
 const host=typeof window!=='undefined'?window.MarketDeskHost:null;
 return {
  live:host?.quoteSource==='live'||root?.dataset?.quoteSource==='live',
  demo:root?.dataset?.demoMode==='true'||Boolean(host?.demoMode),
 };
}
function modeBadge(){
 const badge=$('mdi-mode-badge');if(!badge)return;
 const {live,demo}=hostEnv();
 if(live){badge.textContent='LIVE QUOTES (CACHED)';badge.dataset.mode='live';}
 else if(demo){badge.textContent='DEMO DATA';badge.dataset.mode='demo';}
 else{badge.textContent='SAVED RECORDS';badge.dataset.mode='local';}
}
function fmtAge(ms){
 if(!Number.isFinite(ms)||ms<0)return '—';
 if(ms<60000)return Math.round(ms/1000)+'s';
 if(ms<3600000)return Math.round(ms/60000)+'m';
 if(ms<86400000)return Math.round(ms/3600000)+'h';
 return Math.round(ms/86400000)+'d';
}
function briefCell(label,value,meta){
 return `<div class="mdi-brief-cell"><span class="mdi-brief-label">${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(meta||'')}</small></div>`;
}
function recordedDataLabel(packet){
 const b=packet?.brief||{},eod=b.eod||{},q=b.quote||{};
 if(num(eod.close)!=null){
  if(eod.asOfDay)return String(eod.asOfDay);
  if(eod.asOf)return dt(eod.asOf);
 }
 if(num(q.price)!=null&&q.asOf)return dt(q.asOf);
 if(b.asOfDay)return String(b.asOfDay);
 return null;
}
function checkStatusLine(packet,sym){
 const checked=packet?.brief?.freshness?.checkedAt;
 const checkedText=checked?dt(checked):'Unavailable';
 const recorded=recordedDataLabel(packet);
 const dataText=recorded?('data as of '+recorded):'data as-of unavailable';
 return `${sym} · checked at ${checkedText} · ${dataText} · no new data requested from providers`;
}
function renderBrief(){
 const pane=$('mdi-brief'),grid=$('mdi-brief-grid'),honesty=$('mdi-brief-honesty'),fresh=$('mdi-brief-freshness');
 if(!pane||!grid)return;
 const b=data?.brief;
 if(!b){pane.hidden=true;grid.innerHTML='';if(fresh)fresh.textContent='';return;}
 pane.hidden=false;
 if(honesty)honesty.textContent=b.honesty||data.label||'—';
 const q=b.quote||{},eod=b.eod||{},prof=b.profile||{},ev=b.nextEvent;
 const quotePrice=num(q.price),quotePct=num(q.changePct),eodClose=num(eod.close),peNum=num(prof.peTTM),capNum=num(prof.marketCapMillions);
 const quoteVal=quotePrice==null?'—':n(quotePrice);
 const quoteChg=quotePct==null?'—':(quotePct>=0?'+':'')+n(quotePct)+'%';
 const eodVal=eodClose==null?'—':n(eodClose);
 const pe=peNum==null?'—':n(peNum);
 const cap=capNum==null?'—':capNum.toLocaleString('en-US')+'m';
 const title=$('mdi-brief-title');
 if(title)title.textContent=(b.name||b.symbol||symbol())+' · company brief';
 grid.innerHTML=[
  briefCell('Quote',quoteVal+(quoteChg!=='—'?' · '+quoteChg:''),`${q.honesty||'UNAVAILABLE'} · ${q.asOf?dt(q.asOf):'as-of unavailable'} · ${q.source||''}`),
  briefCell('Last EOD close',eodVal,`${eod.honesty||'UNAVAILABLE'} · ${eodClose==null?'as-of unavailable':(eod.asOfDay||day(eod.asOf))} · ${eod.source||''}`),
  briefCell('Profile / metric',prof.status==='ok'?`${prof.industry||'Industry —'} · P/E ${pe} · Cap ${cap}`:'Unavailable',`${prof.honesty||'UNAVAILABLE'} · ${prof.asOf?dt(prof.asOf):'not cached'} · ${prof.source||''}`),
  briefCell('Next event',ev?(ev.title||'Event')+' · '+(ev.date||'—'):'None saved',ev?`${ev.honesty||'—'} · ${ev.source||''}`:'No upcoming calendar row in this packet'),
 ].join('');
 if(fresh){
  const f=b.freshness||{};
  fresh.textContent=`Checked ${dt(f.checkedAt)} · quote age ${fmtAge(f.quoteAgeMs)} · EOD age ${fmtAge(f.eodAgeMs)}. ${f.notice||''}`;
 }
}
function renderEvidence(){
 const rail=$('mdi-evidence-rail'),panel=$('mdi-evidence-panel');
 if(!rail||!panel)return;
 const rows=Array.isArray(data?.brief?.evidence)?data.brief.evidence:[];
 if(!rows.length){rail.hidden=true;panel.innerHTML='';return;}
 rail.hidden=false;
 document.querySelectorAll('[data-evidence-tab]').forEach(btn=>{
  const on=btn.dataset.evidenceTab===evidenceTab;
  btn.setAttribute('aria-selected',on?'true':'false');
  btn.tabIndex=on?0:-1;
 });
 const labelled=document.querySelector(`[data-evidence-tab="${evidenceTab}"]`);
 if(panel&&labelled)panel.setAttribute('aria-labelledby',labelled.id||'');
 const filtered=rows.filter(row=>row.tab===evidenceTab);
 if(!filtered.length){
  panel.innerHTML=`<p class="mdi-evidence-empty">No ${esc(evidenceTab)} evidence in this packet. Missing items are not invented.</p>`;
  return;
 }
 panel.innerHTML=filtered.map(row=>{
  const link=row.url?`<a href="${esc(row.url)}" target="_blank" rel="noopener noreferrer">Open source</a>`:'';
  const unavailable=String(row.honesty||'').toUpperCase()==='UNAVAILABLE';
  const when=unavailable&&!row.asOf?'as-of unavailable':(row.asOfLabel||(row.asOf?dt(row.asOf):'—'));
  const asOfText=when==='as-of unavailable'?'as-of unavailable':'As of '+when;
  return `<article class="mdi-evidence-item"><div class="mdi-evidence-item-head"><strong>${esc(row.title||'Evidence')}</strong><span class="mdi-evidence-badge">${esc(row.honesty||'—')}</span></div><p>${esc(row.detail||'')}</p><small>${esc(asOfText)}${link?' · '+link:''}</small></article>`;
 }).join('');
}
function extrema(d){
 const points=Array.isArray(d?.points)?d.points.filter(p=>p&&Number.isFinite(Number(p.p))):[];
 const first=d?.first&&Number.isFinite(Number(d.first.p))?d.first:(points[0]||null);
 const last=d?.last&&Number.isFinite(Number(d.last.p))?d.last:(points.length?points[points.length-1]:null);
 let low=d?.low&&Number.isFinite(Number(d.low.p))?d.low:null;
 let high=d?.high&&Number.isFinite(Number(d.high.p))?d.high:null;
 if((!low||!high)&&points.length){
  for(const row of points){
   const price=Number(row.p);
   if(!low||price<Number(low.p))low=row;
   if(!high||price>Number(high.p))high=row;
  }
 }
 return {first,last,low,high,gaps:Array.isArray(d?.gaps)?d.gaps:[]};
}
function windowFrame(d){
  const {live,demo}=hostEnv();
  const x=extrema(d);
  const asOf=x.last?.t?new Date(x.last.t).toLocaleDateString('en-CA'):'';
  const staleWindow=x.last?.t&&(Date.now()-Number(x.last.t)>3*60*60*1000);
  // Public DEMO / stale recorded packs must not read as a fresh "past hour".
  if(demo||staleWindow){
    const label=live&&staleWindow?'RECORDED WINDOW · LIVE CACHED':'RECORDED WINDOW · DEMO DATA';
    return {tag:(d.hours===1?'01 / ':'02 / ')+label+(asOf?' · AS OF '+asOf:''),lead:d.hours===1?'Recorded ~1-hour window':'Recorded ~24-hour window'};
  }
  return {tag:d.hours===1?'01 / PAST HOUR · SOME DATA MAY BE MISSING':'02 / PAST 24 HOURS · SOME DATA MAY BE MISSING',lead:d.hours===1?'Past 1 hour':'Past 24 hours'};
}
function summary(d){const frame=windowFrame(d);let t=`${frame.lead}: ${d.count} prices recorded. ${d.occupiedMinutes} of ${d.requestedMinutes} minutes have at least one price. `;if(d.count<2)return t+'There are too few recorded prices to describe the change. Missing prices have not been guessed.';const x=extrema(d);if(!x.first||!x.last||!x.low||!x.high)return t+'Recorded prices are present, but first/last or low/high marks are incomplete so the change is not summarised. Missing marks have not been guessed.';return t+`First ${n(x.first.p)} at ${dt(x.first.t)}; last ${n(x.last.p)} at ${dt(x.last.t)}. Change between these recorded prices: ${n(d.changePct)}%. Lowest recorded price ${n(x.low.p)} at ${dt(x.low.t)}; highest recorded price ${n(x.high.p)} at ${dt(x.high.t)}. ${x.gaps.length} gaps of more than five minutes between recorded prices. ${d.stale?'The last price was recorded more than five minutes ago. ':''}This is only the data recorded on this Mac. It does not cover the whole period. Prices use the stock’s currency. Prices alone cannot explain why a move happened.`;}
function model(m){if(m.status!=='ok')return `No model estimate is shown (${({insufficient:'not enough past prices',invalid_spacing:'dates need checking',extreme_returns:'price changes are too large for this model'}[m.status]||'data needs checking')}). There are ${m.count} saved daily closing prices. At least ${m.required} prices with suitable dates are needed. Load a longer chart with Massive daily history, then check saved data again. Prices recorded during the day are not used in place of daily closing prices.`;const hasTests=Number.isFinite(Number(m.samples))&&Number.isFinite(Number(m.maePct))&&Number.isFinite(Number(m.baselineMaePct));if(!hasTests){const bits=[`The bundled model packet has ${m.count} daily closing prices.`];if(Number.isFinite(Number(m.predictedClose)))bits.push(`The labelled next-close mark is ${n(m.predictedClose)} (${n(m.nextChangePct)}%).`);if(Number.isFinite(Number(m.lower))&&Number.isFinite(Number(m.upper)))bits.push(`The labelled range is ${n(m.lower)}–${n(m.upper)}.`);bits.push('Full backtest fields (train window, sample count, error rates) are not in this DEMO packet, so they are not invented. This remains a labelled estimate for research, not advice to trade.');return bits.join(' ');}return `The model used ${m.count} daily closing prices, from ${dt(m.trainFrom)} to ${dt(m.trainTo)}. It was tested ${m.samples} times on prices it had not yet seen. Average price error: ${n(m.maePct)}% for the model, compared with ${n(m.baselineMaePct)}% for predicting no price change. ${m.maePct<m.baselineMaePct?'The model did better in these tests only.':'Predicting no change did at least as well. The model has not shown an advantage.'} It got the direction right ${n(m.directionAccuracy*100)}% of the time. The estimated next trading-day close is ${n(m.predictedClose)} (${n(m.nextChangePct)}%). The estimated range is ${n(m.lower)}–${n(m.upper)}. This range uses errors from ${m.bandCalibration} earlier tests. In ${m.bandTests} later tests, the actual price fell inside the range ${n(m.bandCoverage*100)}% of the time. The aim is 90%, but there is no guarantee. ${m.stale?'These prices are old. The estimate is for the trading day after the last saved close, not today. ':''}The tests leave out fees, bid/ask spreads, trade execution and dividends. There are limited tests, and markets can change. This is a labelled estimate for research, not advice to trade.`;}

function render(){
 renderBrief();
 renderEvidence();
 $('mdi-overviews').innerHTML=[data.hour,data.day].map(d=>{const frame=windowFrame(d);return `<article class="surface mdi-card"><div class="section-tag">${esc(frame.tag)}</div><h2>${d.count>1?n(d.changePct)+'%':'Waiting for data'}</h2><p>${esc(summary(d))}</p><progress class="mdi-meter" aria-label="Minutes with recorded prices" value="${d.occupiedMinutes}" max="${d.requestedMinutes}"></progress><small>This shows how often prices were recorded, not whether the whole market was captured.</small></article>`}).join('');
 $('mdi-model').innerHTML=`<div class="section-tag">03 / MODEL RESULTS</div><h2>How well did the model work?</h2><p>${esc(model(data.model))}</p><details><summary>How the model works and its limits</summary><p>${esc(data.model.method)}. The model settings are chosen before testing. Each test uses only earlier price changes and predicts a separate trading day. It uses up to 500 saved daily closing prices, adjusted for stock splits. Company details and news are not used to train it. These results do not show trading profits.</p><p>${esc(data.model.notice)}</p><p>Computed ${esc(dt(data.model.computedAt))}. ${esc(data.retention)}</p>${data.model.coefficients?`<p>Numbers learned by the model: ${esc(JSON.stringify(data.model.coefficients))}</p>`:''}</details>`;
}
function clear(){
 if(typeof AIResearch!=='undefined')AIResearch.invalidate();
 data=null;context=null;
 $('mdi-overviews').innerHTML='';
 if($('mdi-model'))$('mdi-model').textContent='Check saved data to begin.';
 if($('mdi-sources'))$('mdi-sources').innerHTML='';
 if($('mdi-answer'))$('mdi-answer').textContent='Check saved data, then choose a question.';
 const brief=$('mdi-brief'),rail=$('mdi-evidence-rail');
 if(brief){brief.hidden=true;if($('mdi-brief-grid'))$('mdi-brief-grid').innerHTML='';}
 if(rail){rail.hidden=true;if($('mdi-evidence-panel'))$('mdi-evidence-panel').innerHTML='';}
}
async function analyse(){const id=++seq,s=symbol();clear();modeBadge();if(!/^[A-Z0-9][A-Z0-9.\-:_]{0,23}$/.test(s)){$('mdi-status').textContent='Enter a valid stock symbol, such as AAPL.';return;}$('mdi-status').textContent='Checking data saved on this Mac…';try{let d=await get('/api/intelligence?symbol='+encodeURIComponent(s));if(id!==seq||s!==symbol())return;data=d;render();if(typeof AIResearch!=='undefined')AIResearch.open(s);let financialLinks=(data.financial?.sources||[]).filter(f=>{try{const u=new URL(f.url);return u.protocol==='https:'&&u.hostname==='www.sec.gov'}catch{return false}});$('mdi-sources').innerHTML=financialLinks.map(f=>`<p><a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.title)}</a> · filed ${esc(f.published)}</p>`).join('');$('mdi-status').textContent=checkStatusLine(d,s);}catch(e){if(id===seq)$('mdi-status').textContent=e.message;}}
function valid(){return data?.symbol===symbol()&&context?.symbol===symbol();}
function sources(){if(!valid())return;let html='<h3>Your loaded sources</h3>',c=context.company;if(c)html+=`<p>Finnhub /stock/profile2 and /stock/metric · retrieved ${esc(dt(c.retrieved_at))}; figures may cover different dates. ${esc(c.metrics_error||'')}</p>`;for(const a of context.news?.items||[]){let u;try{u=new URL(a.url);if(!['https:','http:'].includes(u.protocol))continue;}catch{continue;}html+=`<p><a href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${esc(a.headline)}</a><br><small>${esc(a.source)} · published ${esc(dt(a.datetime*1000))}</small></p>`;}for(const f of data?.financial?.sources||[]){let u;try{u=new URL(f.url);if(u.protocol!=='https:'||u.hostname!=='www.sec.gov')continue}catch{continue}html+=`<p><a href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${esc(f.title)}</a><br><small>Filed ${esc(f.published)} · retrieved ${esc(dt(f.retrievedAt))}</small></p>`;}$('mdi-sources').innerHTML=html;}
async function load(){if(data?.symbol!==symbol())await analyse();if(!data)return;const id=seq,s=symbol();$('mdi-status').textContent='Loading company details and news within your data plan’s limits…';let r=await Promise.allSettled([get('/api/company?symbol='+encodeURIComponent(s)),get('/api/news?symbol='+encodeURIComponent(s))]);if(id!==seq||s!==symbol())return;context={symbol:s,company:r[0].status==='fulfilled'?r[0].value:null,news:r[1].status==='fulfilled'?r[1].value:null,loadedAt:Date.now()};$('mdi-status').textContent=r.some(x=>x.status==='rejected')?r.filter(x=>x.status==='rejected').map(x=>x.reason.message).join(' · '):'Company and news loaded. Check source dates below.';sources();}
function answer(q){if(data?.symbol!==symbol())return 'Check saved data for this stock first.';if(/\b(revenue|sales|profit|profitable|profitability|loss|cash|debt|liabilities|assets|margin|financial|accounts)\b/i.test(q)&&data.financial?.summary)return data.financial.summary;let a=[],s=q.toLowerCase();if(/\b(hour|1h|1hr|60 min)\b/.test(s))a.push(summary(data.hour));if(/\b(24|day|today|chart|graph|trend|stock|price)\b/.test(s))a.push(summary(data.day));if(/\b(model|risk|uncertainty|learn|predict|forecast|backtest|buy|sell|invest|estimate)\b/.test(s))a.push(model(data.model));if(/\b(company|business|industry|sector|profile|valuation|ratio|earnings|revenue|dividend|pe|p\/e|cap)\b/.test(s)){let c=valid()?context.company:null,p=c?.profile,m=c?.metrics?.metric;a.push(p?`Finnhub profile: ${p.name||data.symbol}; industry ${p.finnhubIndustry||'unavailable'}; country ${p.country||'unavailable'}; exchange ${p.exchange||'unavailable'}; currency ${p.currency||'unavailable'}. Total market value ${p.marketCapitalization??'unavailable'} (millions, in the company currency shown above); Price/earnings ratio (past year) ${m?.peTTM??'unavailable'}; 52-week high ${m?.['52WeekHigh']??'unavailable'}; low ${m?.['52WeekLow']??'unavailable'}. Retrieved ${dt(c.retrieved_at)}. These figures do not tell you the stock’s true value or explain everything about the business.`:'Company details have not been loaded. Use “Get company details & news”. Missing details are not guessed.');}if(/\b(news|headline|why|cause|happen|event)\b/.test(s))a.push(valid()&&context.news?`${context.news.items?.length||0} headlines loaded. Check the dates and original articles below. These are reports from publishers. Their timing does not prove why a price moved.`:'News has not been loaded. Use “Get company details & news”. Price data alone cannot explain why a move happened.');if(/\b(buy|sell|invest)\b/.test(s))a.push('This data cannot tell you whether an investment is right for you. This tool does not give personal buy or sell advice.');return a.length?a.join('\n\n'):'The saved data cannot answer that question. Try asking about the past hour, past 24 hours, company figures, news or model results — or use the personal assistant above for free-form desk questions. Answers are not made up.';}
function renderAssistant(packet){
 const kind=$('mdi-assistant-kind'),answer=$('mdi-assistant-answer'),figures=$('mdi-assistant-figures'),detail=$('mdi-assistant-evidence'),body=$('mdi-assistant-evidence-body'),status=$('mdi-assistant-status');
 const ev=packet.evidence||{};
 // Same label/honesty vocabulary as Ask48 side panel (Stage A parity).
 if(kind){kind.hidden=false;kind.textContent=(packet.label?packet.label+' · ':'')+(ev.kind||packet.kind||'answer')+(packet.supported?'':' · outside saved calculations');}
 if(answer)answer.textContent=packet.answer||'';
 if(figures){figures.replaceChildren();(ev.figures||[]).forEach(row=>{const p=document.createElement('p');p.textContent=(row.label||'')+': '+(row.value??'—')+(row.unit?' '+row.unit:'');figures.append(p);});}
 if(detail&&body){detail.hidden=false;body.innerHTML=`<p>${esc(ev.coverage||ev.qualification||'')}</p><p>${esc(packet.honesty||ev.source||'')}</p>${(ev.gaps||[]).map(gap=>`<p>${esc(gap)}</p>`).join('')}`;}
 if(status)status.textContent=packet.supported?(packet.label?('Answered · '+packet.label):'Answered from saved records.'):(packet.label?('Outside saved calculations · '+packet.label):'This question is outside the calculations saved here.');
 if(answer&&typeof answer.scrollIntoView==='function')answer.scrollIntoView({block:'nearest',behavior:document.body?.dataset?.motion==='off'?'auto':'smooth'});
}
async function askAssistant(question){
 const text=String(question||'').trim();
 if(!text){if($('mdi-assistant-status'))$('mdi-assistant-status').textContent='Enter a question first.';return;}
 const id=++askSeq;
 modeBadge();
 if($('mdi-assistant-status'))$('mdi-assistant-status').textContent='Reading saved records…';
 try{
  const params=new URLSearchParams({
   symbol:symbol()||(typeof E!=='undefined'?E.selected:'')||'AAPL',
   range:(typeof E!=='undefined'&&E.range)||'',
   kind:'chart',
   question:text
  });
  const box=window.Chart43&&Chart43.window?Chart43.window():null;
  if(box&&Number.isFinite(box.from)&&Number.isFinite(box.to)){
   params.set('start',new Date(box.from).toLocaleDateString('en-CA',{timeZone:'America/New_York'}));
   params.set('end',new Date(box.to).toLocaleDateString('en-CA',{timeZone:'America/New_York'}));
  }
  const response=await fetch('/api/v3/ask48?'+params.toString(),{cache:'no-store'});
  const packet=await response.json();
  if(id!==askSeq)return;
  if(!response.ok||packet.error){if($('mdi-assistant-status'))$('mdi-assistant-status').textContent=packet.error||'The question could not be answered.';return;}
  if(packet.context?.symbol&&$('mdi-symbol')&&!$('mdi-symbol').value) $('mdi-symbol').value=packet.context.symbol;
  renderAssistant(packet);
 }catch(error){
  if(id===askSeq&&$('mdi-assistant-status'))$('mdi-assistant-status').textContent='Saved records could not be read. '+(error.message||'');
 }
}
async function chart(){const id=++cs,s=E.selected,r=E.range,t=$('mdi-chart');if(!t)return;t.textContent='';if(!['1H','1D'].includes(r))return;t.textContent='Intelligence · checking saved prices…';try{let d=await get('/api/intelligence?symbol='+encodeURIComponent(s));if(id===cs&&s===E.selected&&r===E.range)t.textContent='Market Desk Intelligence · '+summary(r==='1H'?d.hour:d.day);}catch(e){if(id===cs)t.textContent='Intelligence unavailable: '+e.message;}}
function open(){$('mdi-symbol').value=E.selected;modeBadge();analyse();}
let ready=false;
function setup(){
 if(ready)return;ready=true;
 modeBadge();
 if($('mdi-refresh'))$('mdi-refresh').onclick=analyse;
 if($('mdi-context'))$('mdi-context').onclick=load;
 if($('mdi-symbol'))$('mdi-symbol').oninput=()=>{seq++;clear();$('mdi-status').textContent='Stock changed. Check saved data to load its results.';};
 if($('mdi-form'))$('mdi-form').onsubmit=e=>{e.preventDefault();$('mdi-answer').textContent=answer($('mdi-question').value);};
 document.querySelectorAll('[data-question]').forEach(b=>b.onclick=()=>{$('mdi-question').value=b.dataset.question;$('mdi-answer').textContent=answer(b.dataset.question);});
 const form=$('mdi-assistant-form');
 if(form)form.onsubmit=e=>{e.preventDefault();askAssistant($('mdi-assistant-q').value);};
 document.querySelectorAll('[data-assistant-q]').forEach(b=>b.onclick=()=>{$('mdi-assistant-q').value=b.dataset.assistantQ;askAssistant(b.dataset.assistantQ);});
 if($('mdi-assistant-open-panel'))$('mdi-assistant-open-panel').onclick=()=>{if(window.Ask48?.openFrom)Ask48.openFrom({symbol:symbol()||E.selected,range:E.range,area:'chart',question:$('mdi-assistant-q')?.value||''});else if($('mdi-assistant-status'))$('mdi-assistant-status').textContent='Side panel loads with the Intelligence scripts.';};
 if($('mdi-export'))$('mdi-export').onclick=()=>{if(data?.symbol!==symbol())return;let u=URL.createObjectURL(new Blob([JSON.stringify({evidence:data,context:valid()?context:null,brief:data.brief||null},null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download=`MarketDesk-${data.symbol}-evidence.json`;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
 document.querySelectorAll('[data-evidence-tab]').forEach(btn=>{
  btn.addEventListener('click',()=>{evidenceTab=btn.dataset.evidenceTab||'sources';renderEvidence();});
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);
else setup();
return {open,chart,summary,answer,askAssistant,modeBadge,setup,renderBrief,renderEvidence};
})();
