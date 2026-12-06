/* Market Desk 1.9 workspaces. No external analytics library, no synthetic stock history. */
'use strict';
let indicatorBusy=false,indicatorSymbol='',indicatorRows=[],indicatorSource='';
function v19Money(n){return Number.isFinite(n)?n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):'—'}
function v19NiceDate(ms){return Number.isFinite(ms)?new Date(ms).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'Unknown'}
function v19Download(name,body,type='text/plain'){const blob=new Blob([body],{type:type+';charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function v19Picker(id,preferred){const box=$(id),keep=preferred||box.value||E.selected;box.replaceChildren();for(const sym of E.watch){const option=document.createElement('option');option.value=sym;option.textContent=sym+' · '+safeName(sym);box.append(option)}box.value=E.watch.includes(keep)?keep:E.watch[0]}
function v19OnView(name){if(name==='indicators'){v19Picker('ind-symbol',indicatorSymbol);if(!indicatorRows.length)$('ind-status').textContent='Choose a company and load past daily closing prices.'}
 if(name==='valuation'){}if(name==='portfolio')v19RenderPortfolio()}
async function v19LoadIndicators(){if(indicatorBusy)return;const sym=$('ind-symbol').value;indicatorBusy=true;$('ind-run').disabled=true;$('ind-status').textContent='Loading past daily prices for '+sym+'…';
 try{
  // Prefer Look43 OHLC bars for the same symbol so tenkan/kijun match Overview.
  let raw=null,sourceBit='';
  if(window.Look43?.barsSymbol===sym&&Array.isArray(window.Look43.bars)&&window.Look43.bars.length>=20){
   raw=window.Look43.bars.map(b=>({t:b.t,c:b.c,o:b.o,h:b.h,l:b.l,v:b.v}));
   sourceBit=(window.Look43.barsSource||'Daily OHLC')+' · shared with Overview';
  }else{
   const res=await historicalFor(sym,'1Y',false);if(res.status!=='ok'||res.points.length<20)throw Error(res.message||'At least 20 verified daily closes are required. Check Massive historical data in Settings.');
   raw=res.points;sourceBit=(res.provider==='massive'?'Massive split-adjusted daily EOD':'Finnhub daily history')+(res.cached?' · cached':'');
  }
  indicatorRows=MD19Models.indicators(raw);indicatorSymbol=sym;indicatorSource=sourceBit;
  $('ind-status').textContent=indicatorSymbol+' · '+indicatorRows.length+' recorded daily closing prices · '+indicatorSource+' · through '+v19NiceDate(indicatorRows.at(-1).t)+'. Indicators describe past prices. They do not predict the future.';
  v19DrawIndicators();
 }catch(err){indicatorRows=[];$('ind-chart').replaceChildren();$('ind-stats').replaceChildren();$('ind-status').textContent='Chart indicators are unavailable: '+err.message}
 finally{indicatorBusy=false;$('ind-run').disabled=false}}
function v19SvgLine(rows,key,x,y,colour,cls=''){let path='',open=false;
 for(let i=0;i<rows.length;i++){const v=rows[i][key];if(v===null||!Number.isFinite(v)){open=false;continue}path+=(open?' L':' M')+x(i).toFixed(2)+' '+y(v).toFixed(2);open=true}
 return '<path d="'+path+'" fill="none" stroke="'+colour+'" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" class="'+cls+'"/>'}
function v19DrawIndicators(){const rows=indicatorRows,root=$('ind-chart'),st=$('ind-stats');if(!rows.length)return;
 const selected=[...document.querySelectorAll('[data-indicator]:checked')].map(x=>x.dataset.indicator),slice=rows.slice(-Math.min(260,rows.length));
 // Prefer displaced Ichimoku cloud (senkouA/B shifted +26, incl. forward lead) from TaOverlays.
 let cloudPts=[];
 if(selected.includes('ichimoku')&&typeof TaOverlays!=='undefined'&&typeof TaOverlays.compute==='function'){
  const pack=TaOverlays.compute(rows.map(r=>({t:r.t,c:r.close,o:r.o,h:r.h,l:r.l,v:r.v})));
  const firstT=slice[0]?.t??0,lastT=slice.at(-1)?.t??0;
  const lead=Math.min(Number(pack.meta?.forwardMs)||0,Math.max(3*86400000,(lastT-firstT)*0.18));
  const cloudTo=lastT+lead;
  cloudPts=(pack.cloud||[]).filter(c=>c.t>=firstT&&c.t<=cloudTo&&Number.isFinite(c.senkouA)&&Number.isFinite(c.senkouB));
  const byT=new Map(cloudPts.map(c=>[c.t,c]));
  slice.forEach(p=>{const c=byT.get(p.t);p.senkouA=c?c.senkouA:null;p.senkouB=c?c.senkouB:null;});
 }
 const priceKeys=['close',...(selected.includes('sma20')?['sma20']:[]),...(selected.includes('sma50')?['sma50']:[]),...(selected.includes('ema12')?['ema12']:[]),...(selected.includes('ema26')?['ema26']:[]),...(selected.includes('bb')?['bbHigh','bbLow']:[]),...(selected.includes('ichimoku')?['tenkan','kijun']:[])];
 const priceVals=slice.flatMap(p=>priceKeys.map(k=>p[k]).filter(Number.isFinite));
 const cloudVals=cloudPts.flatMap(c=>[c.senkouA,c.senkouB]);
 // Price-first scale: nearby cloud only, so distant spans do not squash closes.
 const priceLow=Math.min(...priceVals),priceHigh=Math.max(...priceVals);
 const priceSpan=Math.max(priceHigh-priceLow,0.05);
 const reach=priceSpan*0.7;
 const nearCloud=cloudVals.filter(v=>v>=priceLow-reach&&v<=priceHigh+reach);
 const values=[...priceVals,...nearCloud];
 const low=Math.min(...values),high=Math.max(...values),pad=Math.max((high-low)*.12,.1),min=low-pad,max=high+pad;
 const W=930,H=340,l=74,r=22,t=22,b=46;
 const lastPriceT=slice.at(-1).t;
 const axisTo=cloudPts.length?Math.max(lastPriceT,...cloudPts.map(c=>c.t)):lastPriceT;
 const axisFrom=slice[0].t;
 const xAtT=tms=>l+(W-l-r)*Math.max(0,Math.min(1,(tms-axisFrom)/Math.max(1,axisTo-axisFrom)));
 const x=i=>xAtT(slice[i].t);
 const y=v=>t+(max-v)*(H-t-b)/(max-min);
 const grid=[0,.25,.5,.75,1].map(a=>{const val=min+a*(max-min),yy=y(val);return '<line x1="'+l+'" x2="'+(W-r)+'" y1="'+yy+'" y2="'+yy+'" stroke="#30434c" stroke-dasharray="3 5"/><text x="'+(l-8)+'" y="'+(yy+4)+'" text-anchor="end" fill="#92aab5" font-size="12">'+val.toFixed(2)+'</text>'}).join('');
 let bands='';if(selected.includes('bb')){let top=[],bottom=[];slice.forEach((p,i)=>{if(p.bbHigh!==null){top.push(x(i)+','+y(p.bbHigh));bottom.push(x(i)+','+y(p.bbLow))}});if(top.length)bands='<polygon points="'+top.concat(bottom.reverse()).join(' ')+'" fill="#8a9bb8" opacity=".10"/>'}
 let cloudPoly='';
 if(selected.includes('ichimoku')&&cloudPts.length>1){
  const top=cloudPts.map(c=>xAtT(c.t)+','+y(c.senkouA));
  const bottom=cloudPts.slice().reverse().map(c=>xAtT(c.t)+','+y(c.senkouB));
  cloudPoly='<polygon points="'+top.concat(bottom).join(' ')+'" fill="#3dd68c" opacity=".14"/>';
 }
 const lines=v19SvgLine(slice,'close',x,y,'#8bd9d3')
  +(selected.includes('sma20')?v19SvgLine(slice,'sma20',x,y,'#eac18b'):'')
  +(selected.includes('sma50')?v19SvgLine(slice,'sma50',x,y,'#5ec8b0'):'')
  +(selected.includes('ema12')?v19SvgLine(slice,'ema12',x,y,'#f0a06a'):'')
  +(selected.includes('ema26')?v19SvgLine(slice,'ema26',x,y,'#d4a5ff'):'')
  +(selected.includes('bb')?v19SvgLine(slice,'bbHigh',x,y,'#a7a6d9')+v19SvgLine(slice,'bbLow',x,y,'#a7a6d9'):'')
  +(selected.includes('ichimoku')?v19SvgLine(slice,'tenkan',x,y,'#5ec8ff')+v19SvgLine(slice,'kijun',x,y,'#f0c14a'):'');
 const dateIdx=[0,Math.floor((slice.length-1)/2),slice.length-1];
 const dates=dateIdx.map((i,pos)=>{
  const anchor=pos===0?'start':pos===2?'end':'middle';
  return '<text x="'+x(i)+'" y="'+(H-14)+'" text-anchor="'+anchor+'" fill="#9aadb9" font-size="12">'+v19NiceDate(slice[i].t)+'</text>';
 }).join('');
 root.innerHTML='<div class="v19-legend"><span><i class="c-teal"></i>Daily closes</span>'
  +(selected.includes('sma20')?'<span><i class="c-amber"></i>SMA 20</span>':'')
  +(selected.includes('sma50')?'<span><i class="c-teal"></i>SMA 50</span>':'')
  +(selected.includes('ema12')?'<span><i class="c-amber"></i>EMA 12</span>':'')
  +(selected.includes('ema26')?'<span><i class="c-purple"></i>EMA 26</span>':'')
  +(selected.includes('bb')?'<span><i class="c-grey"></i>Bollinger ±2σ</span>':'')
  +(selected.includes('ichimoku')?'<span><i class="c-grey"></i>Ichimoku · tenkan/kijun · cloud (+26)</span>':'')
  +'</div><svg viewBox="0 0 '+W+' '+H+'" width="100%" height="100%" role="img" aria-label="Past daily closing prices and selected chart indicators" preserveAspectRatio="xMidYMid meet">'+grid+bands+cloudPoly+lines+dates+'</svg>';
 const last=rows.at(-1),pct=(v)=>v==null?'Not enough daily prices':Number(v).toFixed(2);
 st.innerHTML='<div class="v19-metrics"><article><small>RECORDED CLOSING PRICE</small><strong>'+v19Money(last.close)+'</strong></article><article><small>20-DAY AVERAGE</small><strong>'+pct(last.sma20)+'</strong></article><article><small>50-DAY AVERAGE</small><strong>'+pct(last.sma50)+'</strong></article><article><small>14-DAY PRICE MOMENTUM (RSI)</small><strong>'+(last.rsi14==null?'Not enough daily prices':last.rsi14.toFixed(1)+'/100')+'</strong></article></div>'
  +(selected.includes('ema12')||selected.includes('ema26')||selected.includes('ichimoku')?'<div class="v19-metrics"><article><small>EMA 12</small><strong>'+pct(last.ema12)+'</strong></article><article><small>EMA 26</small><strong>'+pct(last.ema26)+'</strong></article><article><small>TENKAN / KIJUN</small><strong>'+pct(last.tenkan)+' / '+pct(last.kijun)+'</strong></article><article><small>HONESTY</small><strong>Daily educational · not Updata</strong></article></div>':'');
 if(selected.includes('rsi')){const n=last.rsi14;st.innerHTML+='<div class="v19-rsi"><span>14-day RSI — recent price momentum, not advice to buy or sell</span><progress class="v19-rsi-progress" max="100" value="'+(n==null?0:n)+'"></progress><small>0 to 100. Below 30 is often called “oversold”; above 70 “overbought”. Neither guarantees a price reversal. Shown as a meter (not a second price pane).</small></div>'}
 if(selected.includes('ichimoku'))st.innerHTML+='<p class="v19-muted">Ichimoku tenkan/kijun use daily highs/lows when OHLC is available; the cloud uses the standard +26-session displacement with a forward lead when history allows (same math as Overview). Educational on free Massive EOD — not a multi-feed Updata Ichimoku desk.</p>';
}
function v19ValInputs(){const read=id=>{const value=$(id).value.trim();if(!value)throw Error('Fill in each required figure. Empty fields are not guessed.');return Number(value)};
 return {fcf:read('dcf-fcf'),growth:read('dcf-growth'),discount:read('dcf-discount'),terminal:read('dcf-terminal'),netDebt:read('dcf-netdebt'),shares:read('dcf-shares')};}
let v19LastVal=null;
function v19RunValuation(){const st=$('dcf-state'),root=$('dcf-results');try{const input=v19ValInputs(),result=MD19Models.dcf(input),table=MD19Models.sensitivity(input);
 v19LastVal={input,result,table,runAt:new Date().toISOString(),symbol:$('dcf-symbol').value.trim().toUpperCase(),source:$('dcf-source').value.trim()};
 const format=v=>v===null?'—':('$'+v19Money(v));
 root.innerHTML='<div class="v19-metrics"><article><small>ESTIMATED VALUE PER SHARE</small><strong>'+format(result.perShare)+'</strong></article><article><small>ESTIMATED WHOLE-BUSINESS VALUE · USD MILLIONS</small><strong>'+format(result.enterprise)+'</strong></article><article><small>ESTIMATED SHAREHOLDER VALUE · USD MILLIONS</small><strong>'+format(result.equity)+'</strong></article><article><small>SHARE OF BUSINESS VALUE FROM AFTER YEAR 5</small><strong>'+(result.terminalShare*100).toFixed(1)+'%</strong></article></div><div class="v19-cols"><div><h3>Estimated free cash flow over five years</h3><div class="v19-table"><table><thead><tr><th>Year</th><th>Estimated free cash flow ($m)</th><th>Value in today’s money ($m)</th></tr></thead><tbody>'+result.forecast.map(y=>'<tr><td>'+y.year+'</td><td>'+v19Money(y.fcf)+'</td><td>'+v19Money(y.presentValue)+'</td></tr>').join('')+'</tbody></table></div></div><div><h3>How growth and discount rates change the value</h3><div class="v19-table"><table><thead><tr><th>Discount</th>'+table.growths.map(g=>'<th>'+g.toFixed(1)+'% growth</th>').join('')+'</tr></thead><tbody>'+table.values.map((row,i)=>'<tr><th>'+table.discounts[i].toFixed(1)+'%</th>'+row.map(v=>'<td>'+(v===null?'N/A':format(v))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></div></div><p class="v19-muted">These assumptions come from you. Market Desk has not fetched or checked them. Results are estimates based on five years of cash flow, not advice or a confirmed fair price. Use US dollars, with free cash flow, debt and shares in millions. A negative shareholder value means the model’s debt is greater than its estimated business value.</p>';
 st.textContent='Calculated using your figures'+(v19LastVal.source?' · Source note: '+v19LastVal.source:' · No source added: include the company report and its date')+'.';
 }catch(err){v19LastVal=null;root.replaceChildren();st.textContent='Cannot calculate: '+err.message}}
function v19ExportValuation(){if(!v19LastVal){$('dcf-state').textContent='Calculate a value before downloading the results.';return}const a=v19LastVal,lines=['# Market Desk — DCF Scenario Workbook','',`Symbol: ${a.symbol||'Not specified'}`,`Calculated (UTC): ${a.runAt}`,`Source / reporting period (user-entered): ${a.source||'NOT PROVIDED — verify inputs independently'}`,'','All inputs are hypothetical user-provided assumptions; figures are USD millions except shares (millions) and value per share (USD). Not investment advice.','',...Object.entries(a.input).map(([k,v])=>`${k}: ${v}`),'',`Illustrative value/share (USD): ${a.result.perShare.toFixed(4)}`,`Enterprise value (USD m): ${a.result.enterprise.toFixed(4)}`,`Equity value (USD m): ${a.result.equity.toFixed(4)}`,'','## Forecast','Year,FCF_USD_m,PV_USD_m',...a.result.forecast.map(r=>`${r.year},${r.fcf.toFixed(4)},${r.presentValue.toFixed(4)}`),'','## Sensitivity (USD/share)','Discount % \\ Growth %,'+a.table.growths.join(','),...a.table.values.map((r,i)=>a.table.discounts[i]+','+r.map(v=>v===null?'N/A':v.toFixed(4)).join(',')),'','Verify the underlying financial reports, share count and net debt. Not a live valuation.'];
 v19Download('MarketDesk-DCF-'+(a.symbol||'research')+'.md',lines.join('\n'),'text/markdown')}
function v19PortfolioState(){const p=savedJSON('md-reborn-portfolio',null);return p&&typeof p==='object'&&!Array.isArray(p)?p:{capital:10000,trades:[]}}
function v19PersistPortfolio(p){saveJSON('md-reborn-portfolio',p)}
function v19GetMarks(){const mark={};for(const sym of [...new Set(v19PortfolioState().trades.map(t=>t.symbol))]){const q=quoteFor(sym);if(q?.p>0&&q?.t){mark[sym]={price:q.p,source:q.source,time:q.t}}}return mark}
function v19RenderPortfolio(){const p=v19PortfolioState(),root=$('port-content'),feedback=$('port-state');let result;
 try{result=MD19Models.portfolio(p.capital,p.trades,v19GetMarks())}catch(e){feedback.textContent='Some saved practice trades need checking: '+e.message;root.replaceChildren();return}
 $('port-capital').value=p.capital;
 root.innerHTML='<div class="v19-metrics"><article><small>PRETEND CASH · USD</small><strong>$'+v19Money(result.cash)+'</strong></article><article><small>PORTFOLIO VALUE AT RECORDED PRICES</small><strong>'+(result.totalValue===null?'Unavailable':'$'+v19Money(result.totalValue))+'</strong></article><article><small>PRACTICE GAIN/LOSS · BEFORE FEES & DIVIDENDS</small><strong>'+(result.pnl===null?'Unavailable':'$'+v19Money(result.pnl))+'</strong></article><article><small>HOLDINGS WITHOUT A RECORDED PRICE</small><strong>'+result.missing+'</strong></article></div><h3>Your practice holdings</h3><div class="v19-table"><table><thead><tr><th>Symbol</th><th>Shares</th><th>Average paid</th><th>Last recorded price</th><th>Price source and time</th><th>Market value</th></tr></thead><tbody>'+ (result.positions.length?result.positions.map(h=>'<tr><th>'+escapeHtml(h.symbol)+'</th><td>'+h.qty.toFixed(4)+'</td><td>$'+v19Money(h.avgCost)+'</td><td>'+(h.price===null?'Unavailable':'$'+v19Money(h.price))+'</td><td>'+(h.priceSource?escapeHtml(h.priceSource)+' · '+escapeHtml(fmtDateTime(h.priceTime)): "Unavailable")+'</td><td>'+(h.marketValue===null?'Unavailable':'$'+v19Money(h.marketValue))+'</td></tr>').join(''):'<tr><td colspan="6">No practice holdings yet.</td></tr>')+'</tbody></table></div><h3>Practice trade history</h3><div class="v19-table"><table><thead><tr><th>Recorded at</th><th>Side</th><th>Symbol</th><th>Shares</th><th>Your chosen trade price</th></tr></thead><tbody>'+ (result.transactions.length?result.transactions.slice().reverse().map(t=>'<tr><td>'+v19NiceDate(Date.parse(t.date))+'</td><td>'+t.side+'</td><th>'+escapeHtml(t.symbol)+'</th><td>'+t.qty+'</td><td>$'+v19Money(t.price)+'</td></tr>').join(''):'<tr><td colspan="5">No practice trades recorded.</td></tr>')+'</tbody></table></div>';
 feedback.textContent='Simulation only · '+result.transactions.length+' practice trades entered by you · '+(result.missing?'Some holdings have no Finnhub price, so the total portfolio value cannot be shown.':'These are the latest available Finnhub prices. They do not guarantee the price you could trade at.')+' US dollars only. Fees, dividends and currency changes are left out.';
}
function v19AddTrade(){const p=v19PortfolioState(),symbol=$('port-symbol').value.trim().toUpperCase(),side=$('port-side').value,qty=Number($('port-qty').value),price=Number($('port-price').value);
 if(!$('port-qty').value||!$('port-price').value){$('port-state').textContent='Enter the number of shares and the price for your practice trade.';return}
 const t={symbol,side,qty,price,date:new Date().toISOString(),note:'Practice trade price entered by you'};
 try{MD19Models.portfolio(p.capital,[...p.trades,t]);v19PersistPortfolio({...p,trades:[...p.trades,t]});v19RenderPortfolio();$('port-qty').value='';$('port-price').value='';toast('Practice trade saved on this Mac. No real trade was placed.')}
 catch(e){$('port-state').textContent='Paper trade rejected: '+e.message}}
function v19PrefillQuote(){const s=$('port-symbol').value.trim().toUpperCase(),q=quoteFor(s);if(!q?.p||!q.t){$('port-state').textContent='No Finnhub quote/trade available for '+s+'. Enter an explicitly assumed price instead.';return}
 $('port-price').value=Number(q.p).toFixed(4);$('port-state').textContent='Filled from '+q.source+' for '+s+' · observed '+fmtDateTime(q.t)+'. This is not a guaranteed trade execution price.';}
function v19SetCapital(){const raw=$('port-capital').value,amount=Number(raw),p=v19PortfolioState();if(p.trades.length){$('port-state').textContent='Change the starting balance before adding any trades. To start again, download your trades first, then reset the practice account.';return}
 try{MD19Models.portfolio(amount,[]);v19PersistPortfolio({...p,capital:amount});v19RenderPortfolio()}catch(e){$('port-state').textContent=e.message}}
function v19ResetPortfolio(){if(!window.confirm('Clear your practice portfolio and all its trades? Download a copy first if you want to keep them.'))return;v19PersistPortfolio({capital:10000,trades:[]});v19RenderPortfolio()}
function v19ExportPortfolio(){const p=v19PortfolioState(),rows=[['Date','Side','Symbol','Shares','AssumedPriceUSD'].join(','),...p.trades.map(t=>[t.date,t.side,t.symbol,t.qty,t.price].join(','))];v19Download('MarketDesk-Paper-Portfolio.csv',rows.join('\r\n'),'text/csv')}
function setupV19(){document.querySelectorAll('[data-indicator]').forEach(x=>x.addEventListener('change',v19DrawIndicators));$('ind-run').addEventListener('click',v19LoadIndicators);
 $('dcf-run').addEventListener('click',v19RunValuation);$('dcf-export').addEventListener('click',v19ExportValuation);
 $('port-add').addEventListener('click',v19AddTrade);$('port-mark').addEventListener('click',v19PrefillQuote);$('port-capital-save').addEventListener('click',v19SetCapital);$('port-reset').addEventListener('click',v19ResetPortfolio);$('port-export').addEventListener('click',v19ExportPortfolio);
 window.addEventListener('marketdesk:workspace-restored',()=>{if($('port-content'))v19RenderPortfolio()});
}
