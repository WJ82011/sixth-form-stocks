/* Dashboard frame matched to the V4.3 layout studies. Prices and events stay real. */
const Look43=window.Look43=(()=>{
  let bars=[],barsSymbol='',barsSource='',heat='1D',series=localStorage.getItem('md-look-series')||'line',controlsBound=false,loadingSymbol='';
  const money=(sym,value)=>typeof fmtUnit==='function'?fmtUnit(sym,value):Number(value).toFixed(2);
  const pct=value=>Number.isFinite(value)?`${value>=0?'+':''}${value.toFixed(2)}%`:'—';
  const honestyFeedText=()=>{
    const demoHost=typeof E!=='undefined'&&(E.demoMode||window.MarketDeskHost?.demoMode||document.documentElement.dataset.demoMode==='true');
    if(!demoHost)return '';
    const live=window.MarketDeskHost?.quoteSource==='live';
    const stamp=(String(window.MarketDeskHost?.snapshotGenerated||window.MarketDeskHost?.label||'').match(/(\d{4}-\d{2}-\d{2})/)||[])[1]||'';
    return live?'LIVE QUOTES (CACHED)':(stamp?'SNAPSHOT · '+stamp:'SNAPSHOT · DEMO DATA');
  };
  // Public admissions host: keep LIVE/DEMO/SNAPSHOT honesty in #look43-feed.
  // Candle notices go to toast / coverage — never overwrite the honesty chip.
  const notice=(text)=>{
    const demoHost=typeof E!=='undefined'&&(E.demoMode||window.MarketDeskHost?.demoMode||document.documentElement.dataset.demoMode==='true');
    const feed=document.getElementById('look43-feed');
    if(feed&&text&&!demoHost)feed.textContent=text;
    else if(feed&&demoHost){const honesty=honestyFeedText();if(honesty)feed.textContent=honesty}
    if(typeof toast==='function'&&text)toast(text);
  };
  function changeFor(symbol){
    const quote=typeof quoteFor==='function'?quoteFor(symbol):null;
    if(quote&&Number.isFinite(quote.change))return quote.change;
    const raw=E.quotes?.get(symbol)?.quote;
    if(raw&&Number(raw.pc)>0&&Number(raw.c)>0)return (Number(raw.c)-Number(raw.pc))/Number(raw.pc)*100;
    return null;
  }
  const spark=points=>{
    const values=(points||[]).map(point=>Number(point.p??point)).filter(Number.isFinite);
    if(values.length<2)return '';
    const up=values.at(-1)>=values[0];
    const stroke=up?'#3dd68c':'#ff5d73';
    const path=typeof Chart43?.smoothSvgPath==='function'
      ? Chart43.smoothSvgPath(values)
      : (()=>{const min=Math.min(...values),max=Math.max(...values),span=max-min||1;
          return values.map((value,index)=>`${index?'L':'M'}${(index/(values.length-1)*72).toFixed(1)} ${(22-(value-min)/span*18).toFixed(1)}`).join(' ');})();
    if(!path)return '';
    return `<svg viewBox="0 0 72 24" aria-hidden="true"><path d="${path}" style="stroke:${stroke}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  };
  function wantsCandles(){
    return series==='candles'||document.body.dataset.edition==='professional';
  }
  function dailyRangeForCandles(){
    if(!['1H','1D'].includes(E.range))return false;
    if(typeof setChartRange==='function')setChartRange('1M');
    else{
      E.range='1M';
      document.querySelectorAll('#overview-ranges button').forEach(button=>button.classList.toggle('active',button.dataset.range==='1M'));
      if(typeof loadChart==='function')loadChart();
    }
    return true;
  }
  function parseBars(candles){
    if(!candles?.t?.length)return [];
    return candles.t.map((stamp,index)=>({
      t:Number(stamp)<1e12?Number(stamp)*1000:Number(stamp),
      o:Number(candles.o?.[index]),
      h:Number(candles.h?.[index]),
      l:Number(candles.l?.[index]),
      c:Number(candles.c?.[index]),
      v:Number(candles.v?.[index]),
    })).filter(bar=>[bar.o,bar.h,bar.l,bar.c].every(Number.isFinite));
  }
  async function loadCandles(force=false){
    if(typeof E==='undefined'||!E.selected||typeof api!=='function')return;
    const symbol=E.selected;
    if(!force&&barsSymbol===symbol&&bars.length)return;
    if(loadingSymbol===symbol&&!force)return;
    loadingSymbol=symbol;
    try{
      if(window.MarketDeskHost?.whenSnapshotReady)await window.MarketDeskHost.whenSnapshotReady();
      if(symbol!==E.selected)return;
      const end=Math.floor(Date.now()/1000),start=end-86400*420;
      const query='?symbol='+encodeURIComponent(symbol)+'&resolution=D&from='+start+'&to='+end;
      let data=null;
      const demoHost=E.demoMode||window.MarketDeskHost?.demoMode||document.documentElement.dataset.demoMode==='true';
      const primary=demoHost?'/api/candles':'/api/saved-daily',secondary=demoHost?'/api/saved-daily':'/api/candles';
      try{data=await api(primary+query)}catch{/* Try alternate history path. */}
      if(data?.status!=='ok'||!data?.candles?.t?.length){
        try{data=await api(secondary+query)}catch(error){
          if(symbol===E.selected&&!bars.length){
            bars=[];barsSymbol='';barsSource='';
            if(wantsCandles())notice('OHLC bars unavailable · '+error.message);
          }
          return;
        }
      }
      if(symbol!==E.selected)return;
      const next=parseBars(data?.candles);
      bars=next;
      barsSymbol=next.length?symbol:'';
      barsSource=data?.source||data?.notice||(next.length?'Daily OHLC bars':'');
      if(typeof window.TaDesk!=='undefined')TaDesk.refresh?.();
      if(typeof drawChart==='function')drawChart();
      if(wantsCandles()&&!next.length)notice('No OHLC bars for '+symbol+' in the snapshot or API.');
      else if(wantsCandles()&&next.length&&demoHost&&barsSource){
        // Keep honesty chip stable on the public host (MLS-110). Candle detail
        // belongs in coverage text, not the LIVE / SNAPSHOT feed.
        const feed=document.getElementById('look43-feed');
        const honesty=honestyFeedText();
        if(feed&&honesty)feed.textContent=honesty;
        const coverage=document.getElementById('look43-coverage');
        if(coverage){
          const live=data?.live||data?.mode==='live';
          const provider=data?.provider==='massive'?'Massive EOD':'Finnhub';
          const candleNote=live
            ? ('Candles · LIVE · CACHED '+provider+' daily OHLC')
            : ('Candles · '+(barsSource.includes('DEMO')||barsSource.includes('demo')||barsSource.includes('Portfolio')?barsSource:'bundled daily OHLC'));
          let note=coverage.querySelector('[data-look43-candle-note]');
          if(!note){
            note=document.createElement('p');
            note.dataset.look43CandleNote='1';
            note.className='look43-candle-note';
            coverage.append(note);
          }
          note.textContent=candleNote;
        }
      }
    }finally{if(loadingSymbol===symbol)loadingSymbol=''}
  }
  function applySeries(next){
    series=next==='candles'?'candles':'line';
    try{localStorage.setItem('md-look-series',series)}catch{}
    syncSeriesButtons();
    if(typeof pulseChartSeriesSwap==='function')pulseChartSeriesSwap();
    if(series==='candles'){
      const bumped=dailyRangeForCandles();
      const loading=loadCandles(true).then(()=>{paint();if(!bumped&&typeof drawChart==='function')drawChart()});
      if(!bumped){paint();if(typeof drawChart==='function')drawChart()}
      return loading;
    }
    paint();
    if(typeof drawChart==='function')drawChart();
    return Promise.resolve();
  }
  function applyRange(range){
    if(window.Chart43?.backToLive)Chart43.backToLive();
    if(typeof setChartRange==='function')setChartRange(range);
    if(wantsCandles()&&['1H','1D'].includes(range)){
      const feed=document.getElementById('look43-feed');
      const demoHost=E.demoMode||window.MarketDeskHost?.demoMode||document.documentElement.dataset.demoMode==='true';
      if(feed&&!demoHost)feed.textContent='Candles need a daily range (1W+) · showing the line for '+range+'.';
      else if(feed&&demoHost){
        const live=window.MarketDeskHost?.quoteSource==='live';
        const stamp=(String(window.MarketDeskHost?.snapshotGenerated||window.MarketDeskHost?.label||'').match(/(\d{4}-\d{2}-\d{2})/)||[])[1]||'';
        feed.textContent=live?'LIVE QUOTES (CACHED)':(stamp?'SNAPSHOT · '+stamp:'SNAPSHOT · DEMO DATA');
      }
    }else if(wantsCandles())loadCandles();
    paint();
  }
  function openAsk(){
    if(window.Ask48?.openFrom){Ask48.openFrom({symbol:E.selected,range:E.range,area:'chart'});return}
    if(typeof changeView==='function')changeView('intelligence');
    notice('Intelligence opened · Ask panel loads when available.');
  }
  function resetView(){
    if(window.Chart43?.reset){Chart43.reset();return}
    if(typeof drawChart==='function')drawChart();
  }
  function deskAction(action){
    if(window.Desk68?.go){Desk68.go(action);return}
    const map={move:'company',compare:'comparison',financials:'company'};
    if(typeof changeView==='function')changeView(map[action]||'company');
    notice('Opened '+(map[action]||'company')+' · full desk helpers need the loaded modules.');
  }
  function applyEdition(next){
    const edition=next==='professional'?'professional':'signal';
    if(window.Desk43?.apply)Desk43.apply(edition);
    else{
      document.body.dataset.edition=edition;
      window.dispatchEvent(new CustomEvent('marketdesk:edition-change',{detail:{edition}}));
    }
    if(edition==='professional'&&['1H','1D'].includes(E.range))dailyRangeForCandles();
    loadCandles(true);
    paint();
  }
  function onControlClick(event){
    const style=event.target.closest('[data-look-series]');
    if(style){event.preventDefault();event.stopPropagation();applySeries(style.dataset.lookSeries);return true}
    const range=event.target.closest('[data-look-range]');
    if(range){event.preventDefault();event.stopPropagation();applyRange(range.dataset.lookRange);return true}
    const next=event.target.closest('[data-desk68]');
    if(next){event.preventDefault();event.stopPropagation();deskAction(next.dataset.desk68);return true}
    if(event.target.closest('#look43-ask')){event.preventDefault();event.stopPropagation();openAsk();return true}
    if(event.target.closest('#look43-reset')){event.preventDefault();event.stopPropagation();resetView();return true}
    return false;
  }
  function wireToolbarButtons(root){
    if(!root)return;
    root.querySelectorAll('[data-look-series]').forEach(button=>{
      button.onclick=(event)=>{event.preventDefault();applySeries(button.dataset.lookSeries)};
    });
    root.querySelectorAll('[data-look-range]').forEach(button=>{
      button.onclick=(event)=>{event.preventDefault();applyRange(button.dataset.lookRange)};
    });
    root.querySelectorAll('[data-desk68]').forEach(button=>{
      button.onclick=(event)=>{event.preventDefault();deskAction(button.dataset.desk68)};
    });
    const ask=root.querySelector('#look43-ask');
    if(ask)ask.onclick=(event)=>{event.preventDefault();openAsk()};
    const reset=root.querySelector('#look43-reset');
    if(reset)reset.onclick=(event)=>{event.preventDefault();resetView()};
  }
  function bindControls(){
    if(controlsBound)return;
    controlsBound=true;
    // Capture phase so chart series/range clicks win even if a parent stops bubbling.
    document.addEventListener('click',event=>{
      if(event.target.closest('[data-look-series],[data-look-range],[data-desk68],#look43-ask,#look43-reset'))onControlClick(event);
    },true);
  }
  function syncSeriesButtons(){
    document.querySelectorAll('[data-look-series]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.lookSeries===series)));
  }
  function syncSeriesDock(){
    const professional=document.body.dataset.edition==='professional';
    let dock=document.getElementById('chart43-series');
    if(professional){dock?.remove();return}
    const ranges=document.getElementById('overview-ranges');
    const primary=document.getElementById('desk-chart-primary');
    const host=primary||ranges||document.getElementById('chart43-tools');
    if(!host)return;
    if(!dock){
      dock=document.createElement('div');
      dock.id='chart43-series';
      dock.className='look43-series chart43-series';
      dock.setAttribute('role','group');
      dock.setAttribute('aria-label','Chart series');
      dock.innerHTML='<button type="button" data-look-series="line">Line</button><button type="button" data-look-series="candles">Candles</button>';
      if(primary)primary.append(dock);else host.after(dock);
      wireToolbarButtons(dock);
    }else if(primary&&dock.parentNode!==primary){
      primary.append(dock);
    }else if(!primary&&ranges&&dock.previousElementSibling!==ranges){
      ranges.after(dock);
    }
    syncSeriesButtons();
  }
  function ensure(){
    bindControls();
    if(!document.body.classList.contains('look43-on'))document.body.classList.add('look43-on');
    const briefing=document.getElementById('v3-home');
    if(briefing&&!briefing.closest('.look43-briefing')){
      const details=document.createElement('details');
      details.className='look43-briefing';
      details.innerHTML='<summary>Saved briefing</summary>';
      briefing.before(details);
      details.append(briefing);
    }
    if(!document.getElementById('look43-rail')){
      const rail=document.createElement('nav');
      rail.id='look43-rail';rail.className='look43-rail';rail.setAttribute('aria-label','Main destinations');
      rail.innerHTML=`<button type="button" data-view="home" aria-label="My Desk" title="My Desk">${icon('home')}<span>Desk</span></button><button type="button" data-view="markets" aria-label="Explore" title="Explore">${icon('markets')}<span>Explore</span></button><button type="button" data-view="company" aria-label="Investigate" title="Investigate">${icon('company')}<span>Company</span></button><button type="button" data-view="research" aria-label="My Research" title="My Research">${icon('tools')}<span>Research</span></button><button type="button" data-view="settings" aria-label="Settings" title="Settings">${icon('settings')}<span>Settings</span></button><button type="button" data-look-tools aria-label="All tools" title="All tools" aria-haspopup="dialog">${icon('heat')}<span>Tools</span></button>`;
      // Insert after skip-link so keyboard reaches desk chrome before page content.
      const skip=document.querySelector('.skip-link');
      if(skip?.nextSibling)document.body.insertBefore(rail,skip.nextSibling);
      else document.body.prepend(rail);
      // Public demo: My Desk opens Overview (Home is soft-hidden / Mac-shaped).
      rail.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>{
        let view=button.dataset.view;
        const demoHost=document.documentElement.dataset.demoMode==='true'||window.MarketDeskHost?.demoMode;
        // My Desk → denser Professional Overview on local workstation / public demo.
        if(view==='home'&&(demoHost||document.body.dataset.edition==='professional'))view='overview';
        changeView(view);
      }));
      rail.querySelector('[data-look-tools]')?.addEventListener('click',()=>document.getElementById('focus-tools')?.click());
    }
    if(!document.getElementById('look43-top')){
      const top=document.createElement('header');
      top.id='look43-top';top.className='look43-top';
      top.innerHTML=`<div class="look43-mast"><div class="look43-clocks"><span>London <time id="look43-london"></time></span><span>New York <time id="look43-ny"></time></span></div><a href="#" id="look43-brand" aria-label="Market Desk home"><strong>Market Desk</strong></a><div class="look43-top-actions"><span id="look43-feed" role="status">Checking saved prices</span><div id="look43-mode" role="group" aria-label="Standard or Professional mode"><button type="button" data-v43-edition="standard" aria-pressed="false">Standard</button><button type="button" data-v43-edition="professional" aria-pressed="false">Professional</button></div><button type="button" id="look43-customise">Customise</button><button type="button" id="look43-theme" aria-label="Switch appearance">☼</button><button type="button" id="look43-shortcuts" aria-label="Keyboard shortcuts" title="Keyboard shortcuts">?</button></div></div><nav class="look43-desk-nav" aria-label="Desk sections"><button type="button" data-desk-nav="stock">Company</button><button type="button" data-desk-nav="briefing">Daily briefing</button><button type="button" data-view="heatmap">Markets</button><button type="button" data-view="intelligence">Intelligence</button><button type="button" data-view="sources">Sources</button><form id="look43-search" role="search" autocomplete="off"><div class="look43-search-wrap"><input id="look43-query" placeholder="Search companies or tickers…" aria-label="Search symbol" autocomplete="off" aria-autocomplete="list" aria-controls="look43-suggest" aria-expanded="false"><div id="look43-suggest" class="look43-suggest hidden" role="listbox" aria-label="Matching companies"></div></div></form></nav>`;
      // Keep chrome early in tab order (after skip-link / rail), not at end of body.
      const after=document.getElementById('look43-rail')||document.querySelector('.skip-link');
      if(after?.nextSibling)document.body.insertBefore(top,after.nextSibling);
      else if(after)after.after(top);
      else document.body.prepend(top);
      const queryInput=top.querySelector('#look43-query');
      const suggest=top.querySelector('#look43-suggest');
      let suggestIndex=-1;
      let suggestOpen=false;
      const hideSuggest=()=>{
        if(!suggest)return;
        suggestOpen=false;
        suggest.classList.add('hidden');
        suggest.innerHTML='';
        suggestIndex=-1;
        queryInput?.setAttribute('aria-expanded','false');
      };
      const openSymbol=(symbol)=>{
        if(!symbol)return;
        hideSuggest();
        // Clear typed query after a successful pick so later views aren't polluted.
        if(queryInput){queryInput.value='';queryInput.removeAttribute('aria-activedescendant');}
        setSelected(symbol);
        changeView((document.documentElement.dataset.demoMode==='true'||window.MarketDeskHost?.demoMode)?'overview':'home');
        paint();
      };
      const paintSuggest=(query)=>{
        if(!suggest||!queryInput)return;
        const q=String(query||'').trim();
        if(q.length<1){hideSuggest();return}
        // Kick the shared directory fetch once using explicit load state (not .length — [] would loop).
        // After Escape/blur, do not reopen when the late load finishes — only refresh if still open.
        // Skip auto-retry when stockDirectoryError is set; Explore Retry / loadStockDirectory clears it.
        if(typeof loadStockDirectory==='function'&&typeof stockDirectoryLoaded!=='undefined'&&!stockDirectoryLoaded&&!stockDirectoryError){
          loadStockDirectory().then(()=>{
            if(String(queryInput.value||'').trim()!==q)return;
            if(!suggestOpen)return;
            paintSuggest(q);
          }).catch(()=>{});
        }
        let rows=searchDirectory(q).slice(0,8);
        if(!rows.length&&typeof localStockMatches==='function'){
          rows=localStockMatches(q).slice(0,8).map(hit=>({
            symbol:hit.symbol,
            name:hit.description||hit.symbol,
            category:'Known company',
            exchange:'US',
          }));
        }
        suggestOpen=true;
        queryInput.setAttribute('aria-expanded','true');
        suggest.classList.remove('hidden');
        if(!rows.length){
          suggest.innerHTML=`<div class="look43-suggest-empty" role="option" aria-disabled="true"><strong>No directory match for “${escapeHtml(q)}”</strong><p>Try a ticker (AAPL) or company name. The curated shortlist has 316 US listings — not the whole market.</p></div>`;
          suggestIndex=-1;
          return;
        }
        suggest.innerHTML=rows.map((row,i)=>`<button type="button" class="look43-suggest-item${i===0?' is-active':''}" role="option" data-symbol="${escapeHtml(row.symbol)}" id="look43-opt-${i}"><strong>${escapeHtml(row.symbol)}</strong><span>${escapeHtml(row.name||row.listingName||'')}</span><small>${escapeHtml(row.category||'Listed')} · ${escapeHtml(row.exchange||'US')}</small></button>`).join('');
        suggestIndex=0;
        suggest.querySelectorAll('[data-symbol]').forEach(btn=>btn.addEventListener('mousedown',event=>{event.preventDefault();openSymbol(btn.dataset.symbol);}));
      };
      queryInput?.addEventListener('input',()=>{paintSuggest(queryInput.value);});
      queryInput?.addEventListener('keydown',event=>{
        if(event.key==='Escape'){event.preventDefault();hideSuggest();return}
        if(!suggest||suggest.classList.contains('hidden'))return;
        const items=[...suggest.querySelectorAll('[data-symbol]')];
        if(event.key==='ArrowDown'&&items.length){event.preventDefault();suggestIndex=(suggestIndex+1)%items.length;items.forEach((el,i)=>el.classList.toggle('is-active',i===suggestIndex));return}
        if(event.key==='ArrowUp'&&items.length){event.preventDefault();suggestIndex=(suggestIndex-1+items.length)%items.length;items.forEach((el,i)=>el.classList.toggle('is-active',i===suggestIndex));return}
      });
      queryInput?.addEventListener('blur',()=>setTimeout(hideSuggest,140));
      top.querySelector('#look43-search').addEventListener('submit',event=>{
        event.preventDefault();
        const query=queryInput?.value.trim()||'';
        const items=suggest&&!suggest.classList.contains('hidden')?[...suggest.querySelectorAll('[data-symbol]')]:[];
        const picked=items[Math.max(0,suggestIndex)]?.dataset?.symbol||resolveSymbol(query)||(items[0]?.dataset?.symbol||'');
        const note=document.getElementById('look43-feed');
        if(!picked){
          paintSuggest(query||'zzz');
          if(note)note.textContent='No directory company matches that search.';
          // Keep the empty-state card visible — do not dump an unfiltered Stock Browser.
          return;
        }
        openSymbol(picked);
      });
      top.querySelector('#look43-shortcuts')?.addEventListener('click',event=>{
        event.preventDefault();
        document.getElementById('md-shortcuts-dialog')?.showModal?.();
      });
      const brand=top.querySelector('#look43-brand');
      if (window.MarketDeskHost?.demoMode) {
        brand.href='/welcome.html';
        brand.setAttribute('aria-label','Back to the Market Desk briefing');
      }
      brand.addEventListener('click',event=>{
        if (window.MarketDeskHost?.demoMode) {
          const briefing = new URL('/welcome.html', location.origin);
          if (new URLSearchParams(location.search).get('demo') === '1') briefing.searchParams.set('demo','1');
          if (E.selected && safeSymbol(E.selected)) {
            briefing.searchParams.set('company', E.selected);
            briefing.hash = 'research';
          }
          brand.href = briefing.href;
          return;
        }
        event.preventDefault();
        const demoHost=document.documentElement.dataset.demoMode==='true'||window.MarketDeskHost?.demoMode;
        changeView(demoHost||document.body.dataset.edition==='professional'?'overview':'home');
      });
      top.querySelector('#look43-mode').addEventListener('click',event=>{
        const button=event.target.closest('[data-v43-edition]');
        if(button)applyEdition(button.dataset.v43Edition);
      });
      // focus-top is hidden while look43 is on — keep Customise / theme reachable here.
      top.querySelector('#look43-customise')?.addEventListener('click',event=>{
        event.preventDefault();
        document.getElementById('motion-settings-open')?.click();
      });
      top.querySelector('#look43-theme')?.addEventListener('click',event=>{
        event.preventDefault();
        document.getElementById('theme-toggle')?.click();
      });
      const tickClocks=()=>{
        const now=new Date();
        for(const [id,timeZone] of [['look43-london','Europe/London'],['look43-ny','America/New_York']]){
          const node=document.getElementById(id);
          if(node)node.textContent=now.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone});
        }
      };
      tickClocks();
      setInterval(tickClocks,30000);
      const syncHeaderHeight=()=>{
        const header=document.getElementById('look43-top');
        const ribbon=document.querySelector('.desk-ribbon');
        const headerH=header?header.getBoundingClientRect().height:0;
        const ribbonH=ribbon&&getComputedStyle(ribbon).display!=='none'?ribbon.getBoundingClientRect().height:0;
        document.documentElement.style.setProperty('--desk-header-h',headerH+'px');
        document.documentElement.style.setProperty('--desk-chrome-h',(headerH+ribbonH)+'px');
      };
      syncHeaderHeight();
      window.addEventListener('resize',syncHeaderHeight);
      if(window.ResizeObserver){
        const watch=new ResizeObserver(syncHeaderHeight);
        watch.observe(top);
        const ribbon=document.querySelector('.desk-ribbon');
        if(ribbon)watch.observe(ribbon);
      }
      top.querySelector('.look43-desk-nav')?.addEventListener('click',event=>{
        const modeBtn=event.target.closest('[data-desk-nav]');
        if(modeBtn){
          changeView('overview');
          document.querySelector(`[data-desk-mode="${modeBtn.dataset.deskNav}"]`)?.click();
          return;
        }
        const viewBtn=event.target.closest('[data-view]');
        if(viewBtn)changeView(viewBtn.dataset.view);
      });
    }
    const home=document.getElementById('home43');
    if(home&&!document.getElementById('look43-board')){
      const panel=document.getElementById('main-chart-panel');
      if(panel)document.body.append(panel);
      home.innerHTML=`<details id="desk50-visit" class="look43-card"><summary>Since your last visit</summary><div id="desk50-visit-body">Checking saved records…</div></details><details id="overnight51-report" class="look43-card"><summary>Overnight research</summary><div id="overnight51-body">Checking the job log…</div></details><div id="look43-board"><section class="look43-chartcard"><div id="look43-head"></div><div class="look43-tools" id="look43-tools"></div><div id="home43-chart"></div><p id="look43-coverage"></p><p id="desk50-status"></p></section><aside class="look43-side"><section class="look43-card"><header><h2>Watchlist</h2><button type="button" data-view="markets" aria-label="Edit watchlist">···</button></header><div id="look43-watch"></div></section><section class="look43-card"><header><h2>Company events</h2><button type="button" data-view="company" aria-label="Open company events">···</button></header><div id="look43-events"></div></section></aside><section class="look43-card look43-heat" id="look43-heat"></section><section class="look43-card look43-tape" id="look43-tape"></section></div>`;
      if(panel)document.getElementById('home43-chart')?.append(panel);
      window.Workspace60?.mount();
      window.Annotate60?.mount();
      home.addEventListener('click',event=>{
        const view=event.target.closest('[data-view]');
        if(view){
          if(view.getAttribute('aria-label')==='Open company events'){changeView('company');window.Shell43?.companyTab('events');return}
          changeView(view.dataset.view);return
        }
        const stock=event.target.closest('[data-select]');
        if(stock){event.stopPropagation();setSelected(stock.dataset.select);if(stock.dataset.moveStart&&stock.dataset.moveEnd&&window.Move44)Move44.open({symbol:stock.dataset.select,start:stock.dataset.moveStart,end:stock.dataset.moveEnd});paint();return}
        const sector=event.target.closest('[data-look-sector]');
        if(sector){heat=sector.dataset.lookSector;paintHeat()}
      });
    }
  }
  function icon(name){
    const paths={home:'M4 11 12 4l8 7v9H4z',markets:'M4 16V8M10 16V5M16 16v-6M22 16V3',company:'M6 4h12v16H6zM9 8h6M9 12h6',tape:'M4 7h16M4 12h16M4 17h10',heat:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 3v3M12 18v3M3 12h3M18 12h3',tools:'M4 6h16M4 12h16M4 18h16',pulse:'M3 12h4l2-5 4 10 2-5h6'};
    return `<svg viewBox="0 0 24 24">${name==='pulse'?'<path d="'+paths.pulse+'"/>':'<path d="'+paths[name]+'"/>'}</svg>`;
  }
  function candleBars(from,to){
    const professional=document.body.dataset.edition==='professional';
    if(window.Replay43?.active||barsSymbol!==E.selected||['1H','1D'].includes(E.range))return null;
    if(!professional&&series!=='candles')return null;
    const shown=bars.filter(bar=>bar.t>=from&&bar.t<=to&&Number.isFinite(bar.o)&&Number.isFinite(bar.h)&&Number.isFinite(bar.l)&&Number.isFinite(bar.c));
    return shown.length?shown:null;
  }
  function paintChrome(){
    const professional=document.body.dataset.edition==='professional';
    document.body.dataset.look=professional?'professional':'standard';
    const observed=E.verifiedAt?new Date(E.verifiedAt).toLocaleTimeString('en-GB',{hour12:false})+' last recorded trade':'No trade recorded this session';
    const feed=document.getElementById('look43-feed');
    const demoHost=E.demoMode||window.MarketDeskHost?.demoMode||document.documentElement.dataset.demoMode==='true';
    if(feed&&demoHost){
      // Public admissions host: keep LIVE/DEMO honesty in the look43 feed (not Mac collector copy).
      const live=window.MarketDeskHost?.quoteSource==='live';
      const stamp=(String(window.MarketDeskHost?.snapshotGenerated||window.MarketDeskHost?.label||'').match(/(\d{4}-\d{2}-\d{2})/)||[])[1]||'';
      feed.textContent=live?'LIVE QUOTES (CACHED)':(stamp?'SNAPSHOT · '+stamp:'SNAPSHOT · DEMO DATA');
    }else if(feed&&typeof currentMode==='function'){
      const mode=currentMode();
      if(mode==='live')feed.textContent='LIVE · verified trade';
      else if(mode==='quotes')feed.textContent='QUOTE SNAPSHOTS';
      else if(mode==='waiting')feed.textContent='CONNECTED · awaiting trade';
      else if(mode==='connecting')feed.textContent='Connecting to Finnhub…';
      else if(mode==='nokey')feed.textContent='No Finnhub key in Settings';
      else feed.textContent=(['1H','1D'].includes(E.range)?observed+' · collector '+(E.backgroundCollector?'on':'off'):'Daily chart uses saved closes · '+observed);
    }else if(feed&&!(wantsCandles()&&barsSource&&demoHost)){
      feed.textContent=(['1H','1D'].includes(E.range)?observed+' · collector '+(E.backgroundCollector?'on':'off'):'Daily chart uses saved closes · '+observed);
    }
    document.querySelectorAll('#look43-mode [data-v43-edition]').forEach(button=>button.setAttribute('aria-pressed',String((professional?'professional':'standard')===button.dataset.v43Edition)));
    const active=(document.querySelector('.view.active')?.id||'').replace('view-','')||E.view||'overview';
    const area={home:'home',overview:'home',alerts:'home',portfolio:'home',tape:'home',markets:'markets',heatmap:'markets',crypto:'markets',screener:'markets',comparison:'markets',indicators:'markets',news:'markets',macro:'markets',company:'company',calendar:'company',forecast:'company',accuracy:'company',valuation:'company',intelligence:'company',research:'research',reports:'research',learning:'research',settings:'settings'};
    document.querySelectorAll('#look43-rail [data-view]').forEach(button=>{if(button.dataset.view===(area[active]||active))button.setAttribute('aria-current','page');else button.removeAttribute('aria-current')});
    const deskMode=document.body.dataset.deskMode||'stock';
    document.querySelectorAll('.look43-desk-nav [data-desk-nav]').forEach(button=>{
      const on=active==='overview'&&button.dataset.deskNav===deskMode;
      button.setAttribute('aria-pressed',String(on));
      if(on)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
    });
    document.querySelectorAll('.look43-desk-nav [data-view]').forEach(button=>{
      if(button.dataset.view===active)button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    });
  }
  function paint(){
    ensure();
    if(typeof E==='undefined')return;
    const professional=document.body.dataset.edition==='professional';
    paintChrome();
    const quote=typeof quoteFor==='function'?quoteFor(E.selected):null;
    const name=E.names?.[E.selected]||E.selected||'Choose a stock';
    const price=quote?money(E.selected,quote.p):'No saved price';
    const move=pct(changeFor(E.selected));
    const up=Number(changeFor(E.selected))>=0;
    const head=document.getElementById('look43-head');
    // Overview / Professional denser desk does not mount the Home look43 board — still keep chrome live.
    if(!head)return;
    const savedLabel=E.savedSession
      ?'Saved session'
      :(window.MarketDeskHost?.quoteSource==='live'?'Live quote (cached)':'Recorded prices');
    head.innerHTML=professional?`<div><strong>${escapeHtml(E.selected||'')}</strong><span>${escapeHtml(name)}</span></div><div><b>${escapeHtml(price)}</b><em class="${up?'up':'down'}">${escapeHtml(move)}</em></div><span class="look43-saved">${escapeHtml(savedLabel)}</span>`:`<div><h2>${escapeHtml(name)}</h2><span class="look43-pill">${escapeHtml(E.selected||'')}</span></div><div class="look43-price"><b>${escapeHtml(price)}</b><em class="${up?'up':'down'}">${escapeHtml(move)}</em></div><span class="look43-saved">${escapeHtml(savedLabel)}</span>`;
    const ranges=professional?['1H','1D','5D','1W','1M','3M','1Y']:['1H','1D','5D','1W','1M','3M','6M','YTD','1Y','2Y'];
    const toolbar=document.getElementById('look43-tools');
    if(toolbar&&toolbar.dataset.edition!==document.body.dataset.look+'-68'){
      toolbar.dataset.edition=document.body.dataset.look+'-68';
      toolbar.innerHTML=`${professional?'':`<div class="look43-series"><button type="button" data-look-series="line" aria-pressed="${series!=='candles'}">Line</button><button type="button" data-look-series="candles" aria-pressed="${series==='candles'}">Candles</button></div>`}<div class="look43-ranges">${ranges.map(range=>`<button type="button" data-look-range="${range}" aria-pressed="${E.range===range}">${range}</button>`).join('')}</div><button type="button" id="look43-ask">Ask Intelligence</button><button type="button" id="look43-reset">Reset</button><button type="button" data-journal="chart">Save evidence</button><button type="button" data-desk68="move">Investigate this move</button><button type="button" data-desk68="compare">Compare a company</button><button type="button" data-desk68="financials">Supported financials</button>`;
      wireToolbarButtons(toolbar);
      window.Annotate60?.mount?.();
    }
    syncSeriesButtons();
    toolbar?.querySelectorAll('[data-look-range]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.lookRange===E.range)));
    syncSeriesDock();
    const note=document.getElementById('overview-chart-note')?.textContent||document.getElementById('chart-data-coverage')?.textContent||'';
    const brief=document.getElementById('chart-observed-summary')?.textContent||'';
    const forecast=document.getElementById('chart-forecast-legend')?.textContent||'';
    const coverage=document.getElementById('look43-coverage');
    const demoHost=E.demoMode||window.MarketDeskHost?.demoMode||document.documentElement.dataset.demoMode==='true';
    if(coverage){
      coverage.replaceChildren();
      const summary=document.createElement('p');
      summary.textContent=(brief.split('·')[0]||note.split('.')[0]||'Checking saved prices').trim();
      const detail=document.createElement('details');
      const label=document.createElement('summary');
      label.textContent='Coverage and forecast detail';
      const more=document.createElement('p');
      more.textContent=[brief,forecast,note,barsSource&&wantsCandles()?'OHLC: '+barsSource:''].filter(Boolean).join(' ');
      detail.append(label,more);
      coverage.append(summary,detail);
      if(demoHost&&barsSource&&wantsCandles()){
        const candle=document.createElement('p');
        candle.dataset.look43CandleNote='1';
        candle.className='look43-candle-note';
        const liveBars=/LIVE|live|Massive|Finnhub/.test(barsSource)&&window.MarketDeskHost?.quoteSource==='live';
        candle.textContent=liveBars?'Candles · LIVE · CACHED daily OHLC':('Candles · '+barsSource);
        coverage.append(candle);
      }
    }
    const symbols=(E.watch||[]).slice(0,professional?6:4);
    const watch=document.getElementById('look43-watch');
    if(watch)watch.innerHTML=professional?`<table><thead><tr><th scope="col">Symbol</th><th scope="col">Price</th><th scope="col">Change</th></tr></thead><tbody>${symbols.map(symbol=>{const row=quoteFor(symbol);const change=changeFor(symbol);return `<tr><th scope="row"><button type="button" class="look43-watch-link" data-select="${escapeHtml(symbol)}" aria-pressed="${symbol===E.selected}">${escapeHtml(symbol)}</button></th><td>${row?escapeHtml(money(symbol,row.p)):'—'}</td><td class="${Number(change)>=0?'up':'down'}">${escapeHtml(pct(change))}</td></tr>`}).join('')}</tbody></table>`:symbols.map(symbol=>{const row=quoteFor(symbol);const change=changeFor(symbol);return `<button type="button" data-select="${escapeHtml(symbol)}" aria-pressed="${symbol===E.selected}"><span><strong>${escapeHtml(symbol)}</strong><small>${escapeHtml(E.names?.[symbol]||symbol)}</small></span><i data-spark="${escapeHtml(symbol)}"></i><b>${row?escapeHtml(money(symbol,row.p)):'—'}</b><em class="${Number(change)>=0?'up':'down'}">${escapeHtml(pct(change))}</em></button>`}).join('')||'<p>Your watchlist is empty.</p>';
    const heat=document.getElementById('look43-heat');
    const tape=document.getElementById('look43-tape');
    if(heat)heat.hidden=professional;
    if(tape)tape.hidden=!professional;
  }
  async function paintEvents(){
    const box=document.getElementById('look43-events');
    if(!box||typeof E==='undefined'||!E.selected)return;
    const symbol=E.selected;
    try{
      const data=await api('/api/v3/events42?symbol='+encodeURIComponent(symbol));
      if(symbol!==E.selected)return;
      const events=(data.events||[]).slice(0,document.body.dataset.edition==='professional'?2:3);
      box.innerHTML=events.length?events.map(event=>`<article><span>${escapeHtml(event.symbol||symbol)}</span><strong>${escapeHtml(event.title)}</strong><small>${escapeHtml(event.timeLabel||'Timing unknown')}${event.kindLabel?' · '+escapeHtml(event.kindLabel):''}</small>${event.reason?`<small>${escapeHtml(event.reason)}</small>`:''}</article>`).join(''):'<p>No saved events for this company.</p>';
    }catch(error){if(symbol===E.selected)box.innerHTML='<p>'+escapeHtml(error.message)+'</p>'}
  }
  async function paintHeat(){
    const box=document.getElementById('look43-heat');
    if(!box||box.hidden||typeof E==='undefined')return;
    try{
      const data=await api('/api/v3/heatmap?period=1D&symbols='+encodeURIComponent((E.watch||[]).join(',')));
      const rows=(data.rows||[]).filter(row=>(E.watch||[]).includes(row.symbol)&&Number.isFinite(row.change));
      const groups=new Map();
      for(const row of rows){const name=row.category||'Other';if(!groups.has(name))groups.set(name,[]);groups.get(name).push(row)}
      const chosen=heat==='1D'||heat==='All sectors'?null:heat;
      const tiles=chosen&&groups.has(chosen)?groups.get(chosen).slice(0,7).map(row=>({name:row.symbol,change:row.change,points:row.points,start:row.start,end:row.end})):[...groups].map(([name,list])=>({name,change:list.reduce((sum,row)=>sum+row.change,0)/list.length,points:list[0]?.points})).slice(0,7);
      box.innerHTML=`<header><h2>Market heatmap</h2><div>${['All sectors',...[...groups.keys()].slice(0,5)].map(name=>`<button type="button" data-look-sector="${escapeHtml(name)}" aria-pressed="${(chosen||'All sectors')===name}">${escapeHtml(name)}</button>`).join('')}</div></header><div class="look43-tiles">${tiles.map(tile=>`<button type="button" class="${tile.change>=0?'up':'down'}" ${tile.name.length<=5?'data-select="'+escapeHtml(tile.name)+'"':''} ${tile.start&&tile.end?'data-move-start="'+escapeHtml(tile.start)+'" data-move-end="'+escapeHtml(tile.end)+'"':''}><strong>${escapeHtml(tile.name)}</strong><b>${escapeHtml(pct(tile.change))}</b></button>`).join('')||'<p>No saved daily moves for the watchlist yet.</p>'}</div>`;
      for(const row of rows){const slot=document.querySelector(`[data-spark="${row.symbol}"]`);if(slot&&row.points)slot.innerHTML=spark(row.points)}
    }catch(error){box.innerHTML='<header><h2>Market heatmap</h2></header><p>'+escapeHtml(error.message)+'</p>'}
  }
  async function paintTape(){
    const box=document.getElementById('look43-tape');
    if(!box||box.hidden||typeof E==='undefined'||!E.selected)return;
    const symbol=E.selected;
    const quote=typeof quoteFor==='function'?quoteFor(symbol):null;
    const badge=typeof quoteModeBadge==='function'?quoteModeBadge(symbol):{text:quote?'QUOTE':'NO DATA'};
    const demo=Boolean(E.demoMode);
    try{
      const data=await api('/api/tape?symbol='+encodeURIComponent(symbol)+'&last=1&limit=12');
      if(symbol!==E.selected)return;
      const cursor=window.Replay43?.active?Replay43.cursor:Infinity;
      const events=(data.events||[]).filter(event=>Number(event.t)<=cursor).slice(-6).reverse();
      const feed=demo?'DEMO REPLAY':(data.live?'LIVE TICKS':'RECORDED');
      const title=demo?'Demo Tape':'Live Tape';
      box.innerHTML=`<header><h2>${title}</h2><span>${escapeHtml(symbol)}</span><em class="look43-tape-badge">${escapeHtml(badge.text)}</em></header><table><thead><tr><th>Time</th><th>Last</th><th>%</th><th>Size</th><th>Feed</th></tr></thead><tbody>${events.map((event,i)=>{const price=Number(event.p);const prior=events[i+1]?Number(events[i+1].p):null;const delta=prior&&prior>0?((price/prior)-1)*100:null;return `<tr class="${i===0?'look43-tape-new':''}${demo?' look43-tape-demo':''}"><td>${escapeHtml(new Date(event.t).toLocaleTimeString('en-GB',{hour12:false}))}</td><td>${escapeHtml(money(symbol,price))}</td><td class="${delta==null?'':(delta>=0?'up':'down')}">${delta==null?'—':escapeHtml(pct(delta))}</td><td>${escapeHtml(String(event.v??'—'))}</td><td>${escapeHtml(feed)}</td></tr>`}).join('')||`<tr><td colspan="5">${demo?'No DEMO replay rows for this symbol yet.':'No saved trades for this company yet.'}</td></tr>`}</tbody></table><p>${demo?'DEMO REPLAY rows are remapped sample prints — not live ticks. Quote badge above stays LIVE · CACHED / SNAPSHOT honestly.':'Saved trades already on this Mac. Replay hides anything after the replay clock.'}</p>`;
    }catch(error){if(symbol===E.selected)box.innerHTML=`<header><h2>${demo?'Demo Tape':'Live Tape'}</h2><em class="look43-tape-badge">${escapeHtml(badge.text)}</em></header><p>${escapeHtml(error.message)}</p>`}
  }
  function searchDirectory(query){
    const text=String(query||'').trim();
    if(!text||typeof STOCK_DIRECTORY==='undefined')return [];
    if(typeof directoryMatches==='function')return directoryMatches(text,'All');
    const upper=text.toUpperCase();
    return STOCK_DIRECTORY.filter(row=>[row.symbol,row.name,row.listingName,row.category].some(v=>String(v||'').toUpperCase().includes(upper))).slice(0,18);
  }
  function resolveSymbol(query){
    const text=String(query||'').trim();
    if(!text||typeof STOCK_DIRECTORY==='undefined')return '';
    const upper=text.toUpperCase();
    if(DIRECTORY_BY_SYMBOL[upper]||(E.watch||[]).includes(upper))return upper;
    const prefix=STOCK_DIRECTORY.filter(row=>row.symbol.startsWith(upper));
    if(prefix.length===1)return prefix[0].symbol;
    const exact=STOCK_DIRECTORY.find(row=>row.name.toUpperCase()===upper||String(row.listingName||'').toUpperCase()===upper);
    if(exact)return exact.symbol;
    const matches=searchDirectory(text);
    return matches.length===1?matches[0].symbol:(prefix[0]?.symbol||'');
  }
  let paintKey='',eventsKey='',heatKey='',tapeKey='';
  function refresh(){
    if(typeof E==='undefined')return;
    const price=typeof quoteFor==='function'?quoteFor(E.selected)?.p:'';
    const key=[E.selected,E.range,document.body.dataset.edition,document.body.dataset.deskMode,E.view,E.savedSession,(E.watch||[]).join(','),price,E.chartPoints?.length,E.chartPoints?.at?.(-1)?.t,document.getElementById('chart-forecast-legend')?.textContent?.slice(0,48),series].join('|');
    if(key!==paintKey){paintKey=key;paint()}
    else syncSeriesDock();
    if(E.selected!==eventsKey){eventsKey=E.selected||'';paintEvents()}
    if(E.selected!==barsSymbol||(wantsCandles()&&!bars.length))loadCandles();
    if((document.body.dataset.edition||'')+'|'+(E?.watch||[]).join(',')!==heatKey){heatKey=(document.body.dataset.edition||'')+'|'+(E?.watch||[]).join(',');paintHeat()}
    if((document.body.dataset.edition||'')+'|'+E?.selected!==tapeKey){tapeKey=(document.body.dataset.edition||'')+'|'+E?.selected;paintTape()}
  }
  const start=()=>{ensure();refresh();setInterval(()=>{if(document.visibilityState==='visible')refresh()},4000)};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
  window.addEventListener('marketdesk:edition-change',()=>setTimeout(refresh,0));
  window.addEventListener('marketdesk:ready',()=>setTimeout(()=>{loadCandles(true);refresh()},0));
  window.addEventListener('marketdesk:layout',()=>setTimeout(syncSeriesDock,0));
  return {candleBars,refresh,loadCandles,setSeries:applySeries,get series(){return series},get bars(){return bars.slice()},get barsSource(){return barsSource},get barsSymbol(){return barsSymbol}};
})();
