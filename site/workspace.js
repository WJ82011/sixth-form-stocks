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
    document.body.classList.toggle('tools-open',open);
    options.setAttribute('aria-expanded',String(open));
  }
  options.onclick = () => toggle(!document.body.classList.contains('tools-open'));
  async function visit(view, tab = 'financials') {
    toggle(false);
    await changeView(view);
    if (view === 'overview') document.querySelector('button[data-desk-mode="stock"]')?.click();
    if (view === 'company') document.querySelector('[data-company-tab="'+tab+'"]')?.click();
    window.scrollTo(0,0);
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
    header.append(link);
  }
  let previous;
  function sync() {
    const top = document.getElementById('look43-top');
    const mast = top?.querySelector('.look43-mast');
    if (!mast) return;
    if (!header.isConnected) {
      document.body.classList.add('research-edition');
      mast.append(back,options);
      mast.after(header);
      document.addEventListener('keydown',event=>{
        if (event.key === 'Escape') toggle(false);
      });
    }
    const view = document.querySelector('.view.active')?.id;
    if (view !== previous) {
      previous = view;
      for (const link of header.children) {
        const active = view === 'view-'+link.dataset.section;
        if (active) link.setAttribute('aria-current','page');
        else link.removeAttribute('aria-current');
      }
    }
    const symbol = typeof E !== 'undefined' && E.selected;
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
  }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
  sync();
})();
