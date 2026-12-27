(() => {
  const params = new URLSearchParams(location.search);
  if (params.get('workspace') !== '1') return;
  const sections = [
    ['overview','Overview'], ['company','Financials'], ['intelligence','Intelligence'],
    ['news','News'], ['comparison','Compare'], ['portfolio','Portfolio'], ['research','Research']
  ];
  const header = document.createElement('nav');
  header.id = 'research-nav';
  header.setAttribute('aria-label','Research workspaces');
  const back = document.createElement('a');
  back.textContent = '← Company desk';
  back.href = '/desk.html';
  const options = document.createElement('button');
  options.textContent = 'Tools';
  options.setAttribute('aria-expanded','false');
  function toggle(open) {
    if (open) disclose(false);
    document.body.classList.toggle('tools-open',open);
    options.setAttribute('aria-expanded',String(open));
  }
  options.onclick = () => toggle(!document.body.classList.contains('tools-open'));
  // Keep independent positions for repeated visits without writing to history on every scroll.
  const newsPositions = new Map();
  // Workspace entries restore both the page and the scrollable main panel.
  // Native history scrolling would race this restoration on rapid traversals.
  history.scrollRestoration = 'manual';
  let nextEntry = history.state?.newsEntry || 0;
  const main = document.getElementById('main-content');
  function rememberNews() {
    const entry = history.state?.newsEntry;
    if (!entry || (started && restoring) || !document.getElementById('view-news').classList.contains('active')) return;
    newsPositions.set(entry, {page:window.scrollY, panel:main.scrollTop});
  }
  window.addEventListener('scroll',rememberNews,{passive:true});
  main.addEventListener('scroll',rememberNews,{passive:true});
  // A newer click or history traversal supersedes outstanding module loads and animations.
  let navigation = 0;
  async function visit(view, tab = 'financials', position, restoringHistory = false) {
    // A click can arrive before the browser dispatches the last scroll event.
    if (!restoringHistory) rememberNews();
    const ticket = ++navigation;
    restoring = restoringHistory;
    if (!restoring) started = true;
    toggle(false);
    const fromMenu = extra.contains(document.activeElement);
    disclose(false);
    if (fromMenu) more.focus({preventScroll:true});
    await changeView(view, null, () => navigation === ticket);
    if (navigation !== ticket || E.view !== view) return;
    if (view === 'overview' && extra.hidden && !document.body.classList.contains('tools-open')) document.querySelector('button[data-desk-mode="stock"]')?.click();
    if (view === 'company') document.querySelector('[data-company-tab="'+tab+'"]')?.click();
    // commitView already opened the story list at the top. Readers can scroll
    // during its entrance animation, so never reset that scroll on completion.
    if (view === 'news' && !position) return;
    window.scrollTo({top:position?.page ?? 0,behavior:'instant'});
    if (position) main.scrollTop = position.panel;
  }
  function button(label, action) {
    const node = document.createElement('button');
    node.textContent = label;
    node.onclick = action;
    return node;
  }
  for (const [id,label] of sections) {
    const link = button(label,()=>visit(id));
    link.dataset.section = id;
    link.disabled = true;
    header.append(link);
  }
  const narrow = matchMedia('(max-width:720px)');
  const links = [...header.children];
  const extra = document.createElement('div');
  extra.id = 'research-extra';
  const more = button('More',()=>disclose(extra.hidden));
  more.id = 'research-more';
  more.disabled = true;
  more.setAttribute('aria-controls',extra.id);
  function disclose(open) {
    if (open) toggle(false);
    extra.hidden = !open;
    more.setAttribute('aria-expanded',String(open));
  }
  const mobileTools = [
    button('Markets',()=>visit('markets')),
    button('Settings',()=>visit('settings')),
    button('All tools',()=>{
      disclose(false);
      more.focus({preventScroll:true});
      document.getElementById('focus-tools')?.click();
    })
  ];
  function arrange() {
    disclose(false);
    if (narrow.matches) {
      const main = ['overview','news','portfolio'];
      extra.replaceChildren(...links.filter(link=>!main.includes(link.dataset.section)),...mobileTools);
      header.replaceChildren(...links.filter(link=>main.includes(link.dataset.section)),more,extra);
    } else header.replaceChildren(...links);
  }
  arrange();
  narrow.addEventListener('change',arrange);
  document.addEventListener('click',event=>{
    if (!event.isTrusted) return;
    if (!header.contains(event.target)) disclose(false);
    if (!event.target.closest('#look43-top')) toggle(false);
  });
  header.addEventListener('focusout',event=>{
    if (event.relatedTarget && !header.contains(event.relatedTarget)) disclose(false);
  });
  let previous;
  let restoring = false;
  let started = false;
  function readSection() {
    const id = new URLSearchParams(location.search).get('section');
    return id && document.getElementById('view-'+id)?.classList.contains('view') ? id : 'overview';
  }
  async function restore(event) {
    const ticket = navigation + 1;
    try {
      const symbol = event?.state?.workspaceCompany;
      if (symbol && symbol !== E.selected && safeSymbol(symbol)) setSelected(symbol);
      const tab = new URLSearchParams(location.search).get('tab');
      const view = readSection();
      const position = view === 'news' ? newsPositions.get(event?.state?.newsEntry) : undefined;
      await visit(view,['events','research','overview'].includes(tab) ? tab : 'financials',position,true);
    } finally {
      if (navigation === ticket) {
        restoring = false;
        started = true;
        sync();
      }
    }
  }
  window.startResearchWorkspace = alreadyNavigated => {
    // A section can be left before its opening transition resolves. Save the
    // resolved company now so Back has the same state even on a fast click.
    const initial = {...history.state, workspaceCompany:E.selected};
    if (readSection() === 'news' && !initial.newsEntry) initial.newsEntry = ++nextEntry;
    history.replaceState(initial,'');
    links.forEach(link=>link.disabled=false);
    more.disabled = false;
    if (!alreadyNavigated) return restore();
    started = true;
    sync();
  };
  window.addEventListener('popstate',restore);
  function recordSection(view,symbol) {
    if (!started || restoring || !view) return;
    const url = new URL(location.href);
    const id = view.slice(5);
    const changed = readSection() !== id;
    if (id === 'overview') url.searchParams.delete('section');
    else url.searchParams.set('section',id);
    const tab = document.body.dataset.companyTab;
    if (id==='company' && tab && tab!=='financials') url.searchParams.set('tab',tab);
    else url.searchParams.delete('tab');
    if (symbol && (!url.searchParams.has('company') || symbol !== back.dataset.symbol)) {
      url.searchParams.set('company',symbol);
    }
    if (url.href !== location.href || history.state?.workspaceCompany !== symbol) {
      const state = {...history.state,workspaceCompany:symbol};
      if (id !== 'news') delete state.newsEntry;
      else if (changed || !state.newsEntry) state.newsEntry = ++nextEntry;
      history[changed?'pushState':'replaceState'](state,'',url);
    }
  }
  function sync() {
    const top = document.getElementById('look43-top');
    const mast = top?.querySelector('.look43-mast');
    if (!mast) return;
    if (!header.isConnected) {
      document.body.classList.add('research-edition');
      mast.append(back,options);
      mast.after(header);
      document.addEventListener('keydown',event=>{
        if (event.key !== 'Escape') return;
        if (!extra.hidden) {
          disclose(false);
          more.focus();
        } else if (document.body.classList.contains('tools-open')) {
          toggle(false);
          options.focus();
        }
      });
    }
    const view = document.querySelector('.view.active')?.id;
    if (view !== previous) {
      previous = view;
      for (const link of links) {
        const active = view === 'view-'+link.dataset.section;
        if (active) link.setAttribute('aria-current','page');
        else link.removeAttribute('aria-current');
      }
    }
    const selected = links.find(link=>link.hasAttribute('aria-current'));
    const label = extra.contains(selected || null) ? selected.textContent : 'More';
    if (more.textContent !== label) more.textContent = label;
    more.classList.toggle('current-extra',label !== 'More');
    const symbol = typeof E !== 'undefined' && E.selected;
    recordSection(view,symbol);
    if (symbol && back.dataset.symbol !== symbol) {
      back.dataset.symbol = symbol;
      const url = new URL('/desk.html',location.origin);
      url.searchParams.set('company',symbol);
      if (params.get('demo')==='1') url.searchParams.set('demo','1');
      back.href = url.href;
    }
    const mount = document.getElementById('desk-chart-mount');
    if (mount && !mount.querySelector('.price-heading')) {
      const row = document.createElement('div');
      row.className = 'price-heading';
      const title = document.createElement('h2');
      title.textContent = 'Price history';
      const wide = button('Wide view',()=>{
        const expanded = mount.closest('.focus-chart-layout').classList.toggle('wide-history');
        wide.setAttribute('aria-pressed',String(expanded));
        wide.textContent = expanded ? 'Standard width' : 'Wide view';
        window.dispatchEvent(new Event('resize'));
      });
      wide.setAttribute('aria-pressed','false');
      row.append(title,wide);
      mount.prepend(row);
    }
    const rail = document.querySelector('.focus-research-links');
    if (rail && !rail.dataset.ready) {
      rail.dataset.ready = '1';
      const title = document.createElement('h2');
      title.textContent = 'Company research';
      const compare = rail.querySelector('button');
      const note = rail.querySelector('small');
      rail.replaceChildren(title);
      for (const [label,view,tab] of [
        ['Financial statements','company','financials'],['Company calendar','company','events'],
        ['Intelligence brief','intelligence'],['Recent headlines','news'],['Research notes','research']
      ]) {
        const link = button(label,()=>visit(view,tab));
        link.className = 'focus-research-link';
        rail.append(link);
      }
      if (compare) rail.append(compare);
      if (note) rail.append(note);
    }
  }
  let scheduled = false;
  new MutationObserver(()=>{
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(()=>{scheduled=false; sync()});
  }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','data-company-tab']});
  sync();
})();

// Use the same recorded marks and FIFO ledger as the transaction editor.
if (new URLSearchParams(location.search).get('workspace') === '1') {
  let metric = 'unrealisedUSD';
  const usd = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
  const money = n => Number.isFinite(n) ? usd.format(n) : '—';
  function add(parent,tag,text='',cls='') {
    const node = document.createElement(tag);
    node.className = cls;
    node.textContent = text;
    parent.append(node);
    return node;
  }
  function historyChart(parent,points) {
    const dates = points.filter(c=>Number.isFinite(c.equityUSD)).sort((a,b)=>a.date.localeCompare(b.date));
    if (dates.length < 2) return;
    const section = add(parent,'section','','balance-history');
    add(section,'h2','Account value');
    add(section,'p','Saved balances include deposits and withdrawals.');
    const output = add(section,'output');
    const graph = add(section,'div','','balance-line');
    const picker = add(section,'input');
    picker.type = 'range';
    picker.setAttribute('aria-label','Saved valuation');
    picker.min = 0;
    picker.max = dates.length-1;
    picker.value = picker.max;
    const values = dates.map(c=>c.equityUSD);
    const low = Math.min(...values), high = Math.max(...values);
    const y = value => high === low ? 50 : 94-88*(value-low)/(high-low);
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 100 100');
    svg.setAttribute('preserveAspectRatio','none');
    const line = document.createElementNS(svg.namespaceURI,'polyline');
    line.setAttribute('points',values.map((n,i)=>[100*i/(values.length-1),y(n)].join(',')).join(' '));
    line.setAttribute('vector-effect','non-scaling-stroke');
    svg.append(line);
    graph.append(svg);
    const dot = add(graph,'i');
    picker.oninput = () => {
      const c = dates[picker.value];
      output.textContent = c.date+' · '+money(c.equityUSD);
      picker.setAttribute('aria-valuetext',output.textContent);
      dot.style.left = 100*picker.value/(dates.length-1)+'%';
      dot.style.top = y(c.equityUSD)+'%';
    };
    picker.oninput();
  }
  window.renderWorkspacePortfolio = (p,view,checkpoints) => {
    const panel = document.getElementById('v3-portfolio');
    const head = panel.querySelector('.v3-heading');
    const summary = document.getElementById('v3-p-summary');
    const holdings = document.getElementById('v3-p-holdings');
    const insights = document.getElementById('v3-p-insights');
    if (!head || !summary || !holdings) return;
    if (!panel.querySelector('.ledger-analysis')) {
      head.querySelector('h1').textContent = 'Portfolio';
      head.querySelector('.desk-eyebrow').textContent = 'Practice account · USD';
      head.querySelector('p:last-child').textContent = 'Hypothetical trades only. No real orders are placed.';
      document.getElementById('v3-p-export').textContent = 'Export records';
      const analysis = document.createElement('details');
      analysis.className = 'ledger-analysis';
      add(analysis,'summary','Performance, risk and concentration');
      insights.before(analysis);
      analysis.append(insights);
    }
    summary.replaceChildren();
    summary.classList.add('account-sheet');
    const unavailable = !p.complete && !p.holdings.length;
    const total = add(summary,'div','','account-total');
    add(total,'span','Recorded value'+(p.asOf ? ' · '+p.asOf : ''));
    add(total,'strong',p.complete ? money(p.totalValueUSD) : 'Incomplete');
    if (!p.complete && !unavailable) add(total,'p','Save the missing prices to see the full value.');
    for(const [label,value] of [['Cash',p.cashUSD],['Open cost',view.openCostUSD],['Realised',p.realisedUSD],['Unrealised',p.complete ? p.knownUnrealisedUSD : null]]) {
      const group = add(summary,'div');
      add(group,'span',label);
      add(group,'strong',unavailable ? '—' : money(value));
    }
    panel.querySelector('.account-visuals')?.remove();
    const visuals = document.createElement('div');
    visuals.className = 'account-visuals';
    holdings.before(visuals);
    historyChart(visuals,checkpoints);
    if (!p.holdings.length) {
      holdings.replaceChildren();
      const empty = add(holdings,'div','','account-empty');
      if (unavailable) {
        add(empty,'h2','Holdings unavailable');
        add(empty,'p',p.notice || 'The saved trades could not be valued.');
        return;
      }
      add(empty,'h2',p.cashUSD>0 ? 'Your cash is ready' : 'Start with a deposit');
      add(empty,'p',p.cashUSD>0 ? 'Record a practice purchase to see your holdings here.' : 'Record your starting cash in the ledger below. You can then add your first purchase.');
      return;
    }
    const chart = add(visuals,'section');
    const barHead = add(chart,'div','','bar-head');
    add(barHead,'h2','By company');
    const bars = add(chart,'div');
    const choices = [];
    function draw(){
      bars.replaceChildren();
      choices.forEach(b=>b.setAttribute('aria-pressed',String(b.value===metric)));
      const max = Math.max(1,...p.holdings.map(h=>Math.abs(h[metric]||0)));
      for(const h of p.holdings) {
        const n = h[metric];
        const row = add(bars,'div','','account-bar');
        add(row,'span',h.symbol);
        const track = add(row,'div');
        if(Number.isFinite(n)){
          const fill = add(track,'i','',n<0?'loss':'');
          fill.style.width = 100*Math.abs(n)/max+'%';
        }
        add(row,'b',money(n));
      }
    }
    for(const [label,key] of [['Gain / loss','unrealisedUSD'],['Value','valueUSD']]){
      const tab = add(barHead,'button',label);
      tab.value = key;
      tab.onclick = ()=>{metric=key;draw()};
      choices.push(tab);
    }
    draw();
    add(chart,'small','Gain / loss uses open positions only. Bar length shows the size of each amount.');
    const mix = add(visuals,'section');
    add(mix,'h2','Sector allocation');
    const sectors = new Map();
    const sectorFor = symbol=>view.holdings?.find(h=>h.symbol===symbol)?.sector || 'Unclassified';
    for(const h of p.holdings) {
      const sector = sectorFor(h.symbol);
      sectors.set(sector,(sectors.get(sector)||0)+h.valueUSD);
    }
    const invested = [...sectors.values()].reduce((a,b)=>a+b,0);
    if(p.complete && invested>0 && p.holdings.every(h=>Number.isFinite(h.valueUSD)&&h.valueUSD>=0)){
      const strip = add(mix,'div','','sector-strip');
      const colors = ['#218465','#cb9355','#7395b9','#aa7995','#839350'];
      let i = 0;
      for(const [sector,value] of [...sectors].sort((a,b)=>b[1]-a[1])){
        const color = colors[i++%colors.length];
        const part = add(strip,'i');
        part.style.backgroundColor = color;
        part.style.width = value/invested*100+'%';
        const row = add(mix,'div','','sector-row');
        add(row,'i').style.backgroundColor = color;
        add(row,'span',sector);
        add(row,'b',(value/invested*100).toFixed(1)+'%');
      }
      add(mix,'small','Share of invested value, excluding cash.');
    } else add(mix,'p','Allocation needs a saved price for every holding.');
    holdings.querySelectorAll('tbody tr').forEach((row,i)=>{
      const h = p.holdings[i];
      const cell = row.querySelector('th');
      const photo = typeof deskPhotos !== 'undefined' && deskPhotos.get(h.symbol);
      if (photo) {
        const credit = document.createElement('a');
        credit.href = photo.source;
        credit.title = photo.subject+' · '+photo.credit;
        credit.className = 'holding-photo';
        const img = add(credit,'img');
        img.alt = 'Photo credit: '+credit.title;
        img.loading = 'lazy';
        img.onerror = ()=>credit.remove();
        img.width = 54;
        img.height = 42;
        img.decoding = 'async';
        img.src = '/company-photos/thumb/' + photo.src.split('/').pop().replace('.jpg','.webp');
        cell.prepend(credit);
      }
      const name = typeof safeName==='function' ? safeName(h.symbol) : h.symbol;
      add(cell,'small',name===h.symbol ? sectorFor(h.symbol) : name);
      const labels = holdings.querySelectorAll('thead th');
      row.querySelectorAll('td').forEach((td,j)=>td.dataset.label=labels[j+1].textContent);
    });
    holdings.prepend(Object.assign(document.createElement('h2'),{textContent:'Holdings'}));
  };
}

// The existing feed owns source filtering, links and publication times.
if (new URLSearchParams(location.search).get('workspace') === '1') {
  const feed = document.getElementById('news-content');
  const page = document.getElementById('view-news');
  const toolbar = page.querySelector('.news-toolbar');
  page.querySelector('h1').textContent = 'Market news';
  page.querySelector('.page-title .eyebrow').remove();
  page.querySelector('.page-title p').remove();
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = 'Search these stories';
  search.setAttribute('aria-label','Search displayed stories by headline, summary or publisher');
  const count = document.createElement('output');
  count.className = 'story-count';
  toolbar.append(search);
  feed.before(count);
  const photo = document.createElement('a');
  photo.className = 'story-photo';
  photo.target = '_blank';
  photo.rel = 'noopener noreferrer';
  const image = document.createElement('img');
  image.loading = 'lazy';
  image.alt = '';
  const caption = document.createElement('span');
  photo.append(image,caption);

  function matchStories(){
    const q = search.value.trim().toLowerCase();
    let shown = 0;
    photo.remove();
    for(const group of feed.querySelectorAll('.news-day-group')){
      let visible = false;
      for(const card of group.querySelectorAll('.news-card')){
        const text = [...card.querySelectorAll('h3,p,.news-meta')].map(el=>el.textContent).join(' ');
        card.hidden = !text.toLowerCase().includes(q);
        card.classList.toggle('lead-story',!card.hidden && !shown);
        if(card.hidden) continue;
        visible = true;
        if(!shown){
          const title = card.querySelector('h3').textContent;
          const symbol = card.querySelector('[data-select]')?.dataset.select || title.match(/^([A-Z.]{1,6})\s+·/)?.[1];
          const art = deskPhotos.get(symbol) || deskPhotos.get('BLK');
          photo.href = art.source;
          caption.textContent = art.subject+' · '+art.credit;
          if(image.getAttribute('src')!==art.src) {
            photo.hidden = false;
            loadCompanyImage(image,art,'(max-width: 720px) 92vw, 42vw');
          }
          card.prepend(photo);
        }
        shown++;
      }
      group.hidden = !visible;
    }
    count.textContent = q && feed.querySelector('.news-card') ?
      (shown ? shown+(shown===1?' matching story':' matching stories') : 'No matches. Try another search or clear the search field.') : '';
  }
  function formatStories(){
    for(const badge of feed.querySelectorAll('.news-mode-badge.is-demo')){
      const source = badge.nextSibling;
      if(source?.nodeType === Node.TEXT_NODE) source.textContent = source.textContent.replace('via Finnhub · publisher ','').replace(' · DEMO DATA','');
    }
    matchStories();
  }
  search.addEventListener('input',matchStories);
  new MutationObserver(formatStories).observe(feed,{childList:true});
  formatStories();
}
