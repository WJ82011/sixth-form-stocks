/* Company event timeline + overview next-event countdown. Saved records unless Update events is pressed. */
const Events42=window.Events42=(()=>{
  const $=id=>document.getElementById(id);
  const FAR_DAYS=14;
  let packet=null, selected=null, horizon=1, requestId=0;
  const money=value=>Number.isFinite(value)?value.toLocaleString('en-GB',{style:'currency',currency:'USD'}):'—';
  const num=value=>Number.isFinite(value)?value.toFixed(2):'—';
  function symbol(){return $('company-select')?.value||''}
  function when(ms){return Number.isFinite(ms)?new Date(ms).toLocaleString('en-GB'):'not saved yet'}
  function enGbDate(iso){
    if(!iso)return '—';
    const parts=String(iso).split('-').map(Number);
    if(parts.length!==3||parts.some(n=>!Number.isFinite(n)))return '—';
    return new Date(Date.UTC(parts[0],parts[1]-1,parts[2])).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  }
  function honestyMeta(data){
    if(data?.demoMode||data?.honesty==='DEMO')return {text:'DEMO',cls:'demo'};
    if(data?.honesty==='LIVE · CACHED'||data?.offline===false)return {text:'LIVE · CACHED',cls:'live'};
    return {text:'SNAPSHOT',cls:'snapshot'};
  }
  function countdownCopy(next){
    if(!next||!Number.isFinite(next.daysUntil))return {primary:'—',secondary:'No upcoming provider date'};
    const days=next.daysUntil;
    if(days<=0)return {primary:'Today',secondary:enGbDate(next.date)};
    if(days===1)return {primary:'Tomorrow',secondary:enGbDate(next.date)};
    if(days<=FAR_DAYS)return {primary:days+' days',secondary:enGbDate(next.date)};
    return {primary:enGbDate(next.date),secondary:days+' days away'};
  }
  function ensureNextSlot(){
    const host=$('company43');
    if(!host||$('company-next-event'))return $('company-next-event');
    const panel=document.createElement('section');
    panel.id='company-next-event';
    panel.className='company-next-event';
    panel.setAttribute('aria-label','Next company calendar event');
    panel.innerHTML='<div class="company-next-event-head"><p class="desk-eyebrow">NEXT ON THE CALENDAR</p><span class="quote-mode-badge snapshot" id="company-next-honesty">SNAPSHOT</span></div><div class="company-next-event-body"><div><strong id="company-next-countdown">—</strong><span id="company-next-date"></span></div><div><p id="company-next-title">Choose a company to see the next saved earnings or calendar date.</p><small id="company-next-meta"></small></div></div><p class="company-next-event-asof" id="company-next-asof"></p>';
    const tabs=host.querySelector('.company43-tabs');
    if(tabs)tabs.after(panel);else host.prepend(panel);
    return panel;
  }
  function paintNext(data){
    ensureNextSlot();
    const badge=$('company-next-honesty'),count=$('company-next-countdown'),dateEl=$('company-next-date'),title=$('company-next-title'),meta=$('company-next-meta'),asOf=$('company-next-asof');
    if(!badge||!count||!title)return;
    const honesty=honestyMeta(data);
    badge.textContent=honesty.text;
    badge.className='quote-mode-badge '+honesty.cls;
    badge.title=honesty.text==='LIVE · CACHED'?'Provider calendar from a cached Finnhub check — not a live IR socket.':honesty.text==='DEMO'?'Labelled demo calendar sample — not a live IR feed.':'Saved company calendar records on this desk.';
    const next=data?.nextEvent||null;
    const copy=countdownCopy(next);
    count.textContent=copy.primary;
    if(dateEl)dateEl.textContent=next?copy.secondary:'';
    if(!next){
      title.textContent='—';
      if(meta)meta.textContent='No upcoming earnings or calendar date is available for this company.';
      if(asOf)asOf.textContent=(data?.gaps&&data.gaps[0])||'Missing stays missing — dates are never invented.';
      return;
    }
    title.textContent=next.title||'Upcoming company date';
    const bits=[next.kindLabel||'Calendar',next.window||'',next.status==='estimated'?'Provider estimate':(next.status||'')].filter(Boolean);
    if(meta)meta.textContent=bits.join(' · ');
    if(asOf)asOf.textContent=(honesty.text)+' · as of '+when(data.asOf||data.updatedAt)+(next.note?' · '+next.note:'');
  }
  function comparison(){
    const row=(packet?.comparisons||{})[selected];
    return row?row[String(horizon)]:null;
  }
  function render(){
    const list=$('events42-list'), detail=$('events42-detail'), gaps=$('events42-gaps');
    paintNext(packet);
    if(!list||!detail)return;
    const events=packet?.events||[];
    $('events42-status').textContent=(packet?.symbol||'Company')+' · timeline saved '+when(packet?.updatedAt)+(packet?.offline?' · read from this Mac':' · just checked');
    gaps.innerHTML=(packet?.gaps||[]).map(note=>'<p>'+escapeHtml(note)+'</p>').join('');
    list.innerHTML=events.length?events.map(event=>'<button type="button" class="events42-item" data-event="'+escapeHtml(event.id)+'" aria-pressed="'+(event.id===selected)+'"><strong>'+escapeHtml(event.title)+'</strong><small>'+escapeHtml(event.kindLabel)+' · '+escapeHtml(event.timeLabel)+'</small></button>').join(''):'<p>No saved events for this company.</p>';
    const event=events.find(row=>row.id===selected);
    if(!event){detail.innerHTML='<p>Select an event to see its source and the price window.</p>';return}
    const result=comparison();
    const linkName=event.source&&event.source.includes('finnhub.io')?'News provider link':'Original source';
    const link=event.source&&event.source.startsWith('http')?'<p><a href="'+escapeHtml(event.source)+'" target="_blank" rel="noopener noreferrer">'+linkName+'</a></p>':'<p>No source link was supplied.</p>';
    let move='<p>No comparison is available.</p>';
    if(result){
      if(result.status==='ready'){
        move='<p><strong>'+escapeHtml(result.sentence)+'</strong></p><p>'+escapeHtml(packet.symbol)+' return '+num(result.stockReturnPct)+'% · SPY return '+num(result.benchmarkReturnPct)+'% · difference '+num(result.differencePP)+' percentage points.</p><p>Starting close '+escapeHtml(result.anchor)+' '+money(result.anchorPrice)+' · ending close '+escapeHtml(result.target)+' '+money(result.targetPrice)+'. SPY '+money(result.benchmarkAnchorPrice)+' to '+money(result.benchmarkTargetPrice)+'.</p><p>'+escapeHtml(result.basis)+' '+escapeHtml(result.timingNote)+(result.savedCopy?' Saved comparison from'+when(result.computedAt)+'.':'')+'</p><p>'+escapeHtml(result.explanation)+'</p>';
      }else move='<p>'+escapeHtml(result.reason||'The comparison is withheld.')+'</p><p>'+escapeHtml(result.explanation||'')+'</p>';
    }
    detail.innerHTML='<h3>'+escapeHtml(event.title)+'</h3><p>'+escapeHtml(event.kindLabel)+' · '+escapeHtml(event.publisher)+'</p>'+(event.reason?'<p>'+escapeHtml(event.reason)+'</p>':'')+'<p>'+escapeHtml(event.timeLabel)+(event.window?' · '+escapeHtml(event.window):'')+'</p>'+link+(event.note?'<p>'+escapeHtml(event.note)+'</p>':'')+'<div class="events42-horizons" role="group" aria-label="Reaction window"><button type="button" class="ghost-btn" data-events-horizon="1" aria-pressed="'+(horizon===1)+'">1 session</button><button type="button" class="ghost-btn" data-events-horizon="5" aria-pressed="'+(horizon===5)+'">5 sessions</button></div>'+move+'<button type="button" class="ghost-btn" id="events42-chart">Show this window on the chart</button>';
    const chart=$('events42-chart');
    if(chart&&result?.anchor&&result?.target)chart.onclick=()=>{
      E.heatmapWindow={start:result.anchor,end:result.target,label:'Event window'};
      E.range='6M';
      document.querySelectorAll('#overview-ranges button').forEach(button=>button.classList.toggle('active',button.dataset.range==='6M'));
      if(typeof setSelected==='function')setSelected(packet.symbol);
      if(typeof changeView==='function')changeView(document.getElementById('home43-chart')?'home':'overview');
    };
  }
  async function load(refresh){
    const current=symbol();
    const id=++requestId;
    ensureNextSlot();
    if(!current){
      if($('events42-status'))$('events42-status').textContent='Choose a company first.';
      paintNext(null);
      const title=$('company-next-title');
      if(title)title.textContent='Choose a company to see the next saved earnings or calendar date.';
      return;
    }
    if($('events42-status'))$('events42-status').textContent=refresh?'Checking free sources…':'Reading saved events…';
    const count=$('company-next-countdown');
    if(count&&!packet)count.textContent='…';
    try{
      const next=refresh?await post('/api/v3/events42-refresh',{symbol:current}):await api('/api/v3/events42?symbol='+encodeURIComponent(current));
      if(id!==requestId||current!==symbol()||(next.symbol&&next.symbol!==current))return;
      packet=next;
      if(!packet.nextEvent&&Array.isArray(packet.events)){
        const today=new Date().toISOString().slice(0,10);
        const rows=packet.events.filter(event=>{
          const status=String(event.status||'').toLowerCase();
          if(status==='cancelled'||status==='completed')return false;
          if(event.kind==='filing'||event.origin==='SEC filing')return false;
          return String(event.date||'')>=today;
        }).sort((a,b)=>String(a.date).localeCompare(String(b.date))||((a.kind==='earnings'?0:1)-(b.kind==='earnings'?0:1)));
        const prefer=rows.find(event=>event.kind==='earnings'||/earnings|results window/i.test(String(event.title||'')))||rows[0];
        if(prefer){
          const days=Math.round((Date.parse(prefer.date+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);
          packet.nextEvent={id:prefer.id,title:prefer.title,date:prefer.date,daysUntil:days,kind:prefer.kind||'calendar',kindLabel:prefer.kindLabel||'Calendar',window:prefer.window||'',origin:prefer.origin||'',status:prefer.status||'estimated',timeLabel:prefer.timeLabel||prefer.date,note:prefer.note||'',source:prefer.source||''};
        }
      }
      if(!(packet.events||[]).some(row=>row.id===selected))selected=packet.events?.[0]?.id||null;
      render();
    }catch(error){
      if(id===requestId&&current===symbol()){
        if($('events42-status'))$('events42-status').textContent=error.message;
        paintNext({nextEvent:null,honesty:'SNAPSHOT',gaps:[error.message||'Calendar unavailable']});
      }
    }
  }
  function open(){if(E.view==='company')load(false)}
  let bound=false;
  function bind(){
    if(bound)return;
    bound=true;
    ensureNextSlot();
    $('events42-read')?.addEventListener('click',()=>load(false));
    $('events42-refresh')?.addEventListener('click',()=>load(true));
    $('events42-list')?.addEventListener('click',event=>{
      const button=event.target.closest('[data-event]');
      if(!button)return;
      selected=button.dataset.event;
      render();
    });
    $('events42-detail')?.addEventListener('click',event=>{
      const button=event.target.closest('[data-events-horizon]');
      if(!button)return;
      horizon=Number(button.dataset.eventsHorizon);
      render();
    });
    $('company-select')?.addEventListener('change',()=>{selected=null;if(E.view==='company')load(false)});
    document.querySelectorAll('[data-view="company"]').forEach(button=>button.addEventListener('click',()=>setTimeout(open,0)));
    window.addEventListener('marketdesk:layout',()=>{if(E.view==='company'){ensureNextSlot();if(!packet)open()}});
  }
  function ready(fn){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',fn,{once:true});else fn();}
  ready(bind);
  return {open,load,paintNext,bind};
})();
