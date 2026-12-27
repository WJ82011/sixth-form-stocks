const fmtPrice = (x, digits=2) => Number.isFinite(+x) && +x>0 ? Number(x).toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits}) : '—';
const fmtPct = x => x!==null && x!==undefined && x!=='' && Number.isFinite(+x) ? `${x>=0?'+':''}${(+x).toFixed(2)}%` : '—';

const preferences = 'md-reborn-design-v28';
const system = matchMedia('(prefers-color-scheme: dark)');
const appearance = document.getElementById('appearance');
let saved = {};
try {
  saved = JSON.parse(localStorage.getItem(preferences)) || {};
} catch {}

function setAppearance() {
  const theme = ['dark', 'light'].includes(saved.theme) ? saved.theme : system.matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  appearance.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  redraw();
}

appearance.addEventListener('click', () => {
  saved.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  try {
    const current = JSON.parse(localStorage.getItem(preferences)) || {};
    localStorage.setItem(preferences, JSON.stringify({...current, theme: saved.theme}));
  } catch {}
  setAppearance();
});
system.addEventListener('change', setAppearance);

const byId = id => document.getElementById(id);
const dialog = document.querySelector('dialog');
const query = dialog.querySelector('input');
const chart = byId('graph');
const selected = ['AAPL','NVDA','MSFT','AMZN','GOOGL','TSLA'];
const names = {GOOGL:'Alphabet',NVDA:'Nvidia',MSFT:'Microsoft',TSLA:'Tesla'};
let stocks = [];
let current;
let lengthInSessions = 126;
let historyPoints = [];
let cursor;
const series = new Map();

function tick() {
  const now = new Date();
  for (const [id, timeZone] of [['london','Europe/London'],['ny','America/New_York']]) {
    byId(id).textContent = now.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone});
  }
}
tick();
setInterval(tick,10000);

function day(ms, weekday = false) {
  return new Date(ms).toLocaleDateString('en-GB', {
    timeZone:'America/New_York', day:'numeric', month: weekday ? 'long' : 'short',
    year:'numeric', weekday:weekday ? 'long' : undefined
  });
}

function tone(n) {
  return n > 0 ? 'up' : n < 0 ? 'down' : '';
}

function element(tag, value, className = '') {
  const node = document.createElement(tag);
  node.textContent = value;
  node.className = className;
  return node;
}

function plot(canvas, points, index) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  if (points.length < 2 || !w) return;
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio,ratio);
  const ink = getComputedStyle(canvas).color;
  const values = points.map(p => p.close);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const plotWidth = canvas === chart ? w-68 : w-8;
  const x = i => 4 + plotWidth*i/(points.length-1);
  const y = v => low === high ? h/2 : 5 + (h-10)*(high-v)/(high-low);
  if (canvas === chart) {
    const style = getComputedStyle(document.documentElement);
    ctx.strokeStyle = style.getPropertyValue('--rule').trim();
    ctx.fillStyle = style.getPropertyValue('--quiet').trim();
    ctx.font = '12px "DM Sans", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let line=0; line<=4; line++) {
      ctx.beginPath();
      ctx.moveTo(0,5+(h-10)*line/4);
      ctx.lineTo(w-60,5+(h-10)*line/4);
      ctx.fillText(fmtPrice(high-(high-low)*line/4),w-1,7+(h-14)*line/4,54);
      ctx.stroke();
    }
  }
  ctx.beginPath();
  values.forEach((v,i) => ctx.lineTo(x(i),y(v)));
  if (canvas === chart && byId('figures')) {
    ctx.save();
    ctx.lineTo(x(values.length-1),h);
    ctx.lineTo(x(0),h);
    const wash = ctx.createLinearGradient(0,0,0,h);
    wash.addColorStop(0,ink);
    wash.addColorStop(1,'transparent');
    ctx.fillStyle = wash;
    ctx.globalAlpha = 0.18;
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    values.forEach((v,i) => ctx.lineTo(x(i),y(v)));
  }
  ctx.lineWidth = canvas === chart ? 2 : 1.4;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;
  ctx.stroke();
  if (canvas !== chart) return;
  ctx.beginPath();
  ctx.setLineDash([3,4]);
  ctx.lineWidth = 1;
  if (byId('extremes')) {
    ctx.moveTo(4,y(values[index]));
    ctx.lineTo(w-64,y(values[index]));
  }
  ctx.moveTo(x(index),0);
  ctx.lineTo(x(index),h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x(index),y(values[index]),4,0,2*Math.PI);
  ctx.fillStyle = ink;
  ctx.fill();
  byId('point').textContent = day(points[index].time) + ' · $' + fmtPrice(values[index]);
}

function redraw() {
  series.forEach((points, canvas) => plot(canvas, points));
  if (current) plot(chart, historyPoints, cursor);
}

function selectPoint(index) {
  cursor = Math.max(0,Math.min(historyPoints.length-1,index));
  plot(chart,historyPoints,cursor);
}
chart.addEventListener('pointermove', event => {
  selectPoint(Math.round((event.offsetX-4)/(chart.clientWidth-68)*(historyPoints.length-1)));
});
chart.addEventListener('pointerleave', () => selectPoint(historyPoints.length-1));
chart.addEventListener('keydown', e => {
  if (byId('extremes') && ['Home','End'].includes(e.key)) {
    e.preventDefault();
    selectPoint(e.key === 'Home' ? 0 : historyPoints.length-1);
    return;
  }
  if (!['ArrowLeft','ArrowRight'].includes(e.key)) return;
  e.preventDefault();
  selectPoint(cursor + (e.key === 'ArrowLeft' ? -1 : 1));
});
window.addEventListener('resize',redraw);

function showRange() {
  historyPoints = current.points.slice(-lengthInSessions);
  document.querySelectorAll('.ranges button').forEach(button => {
    button.disabled = Number(button.value) > current.points.length;
  });
  const first = historyPoints[0];
  const last = historyPoints.at(-1);
  document.querySelector('.ranges').hidden = current.points.length < 21;
  chart.hidden = historyPoints.length < 2;
  byId('point').textContent = chart.hidden ? 'History unavailable' : '';
  byId('extent').replaceChildren();
  const change = byId('period-change');
  change.textContent = '';
  const extremes = byId('extremes');
  extremes?.replaceChildren();
  if (extremes && !chart.hidden) {
    const closes = historyPoints.map(p => p.close);
    for (const [label,value] of [['Low',Math.min(...closes)],['High',Math.max(...closes)],['Last',last.close]]) {
      const index = label === 'Last' ? closes.length-1 : closes.indexOf(value);
      const jump = element('button',label+' $'+fmtPrice(value));
      jump.title = day(historyPoints[index].time);
      jump.onclick = () => selectPoint(index);
      extremes.append(jump);
    }
  }
  if (!chart.hidden) {
    change.textContent = fmtPct((last.close / first.close - 1) * 100);
    change.className = tone(last.close-first.close);
    change.title = 'Change between the first and last displayed closes';
    chart.className = tone(last.close-first.close);
    byId('extent').append(element('span',day(first.time)),element('span',day(last.time)));
    selectPoint(historyPoints.length-1);
  }
}

function renderReturns(stock) {
  const section = byId('returns');
  const rows = byId('periods');
  rows.replaceChildren();
  section.hidden = stock.symbol === 'AAPL' || stock.points.length < 21;
  if (section.hidden) return;
  const last = stock.points.at(-1);
  byId('returns-title').textContent = 'Through ' + day(last.time);
  byId('peer').href = byId('compare').href;
  for (const [sessions, label] of [[21,'One month'],[63,'Three months'],[126,'Six months'],[252,'One year']]) {
    const first = stock.points.at(-sessions);
    if (!first) continue;
    const change = (last.close / first.close - 1) * 100;
    const row = element('div','');
    row.append(element('span',label),element('span',day(first.time)),element('strong',fmtPct(change),tone(change)));
    rows.append(row);
  }
}

function syncDeskLinks(symbol) {
  const destination = new URL(byId('figures') ? '/performance.html' : '/desk.html', location.origin);
  destination.searchParams.set('company',symbol);
  if (new URLSearchParams(location.search).get('demo') === '1') destination.searchParams.set('demo','1');
  if (byId('figures')) {
    destination.searchParams.set('from','desk');
    byId('compare').href = destination.href;
  } else {
    document.querySelector('.mast .open').href = destination.href;
  }
}

function renderCompanyFile(stock) {
  showDeskPhoto(stock);
  byId('brief').hidden = stock.symbol !== 'AAPL';

  renderReturns(stock);
  const prices = stock.points.slice(-252).map(point => point.close);
  const metrics = [
    ['Market cap', stock.marketCapMillions, value => '$' + (value >= 1e6 ? (value / 1e6).toFixed(2) + 'tn' : value >= 1000 ? (value / 1000).toFixed(2) + 'bn' : value.toFixed(1) + 'm')],
    ['Revenue growth', stock.growth, fmtPct],
    ['Net margin', stock.margin, value => value.toFixed(1) + '%'],
    ['High · '+prices.length+' sessions', prices.length ? Math.max(...prices) : null, value => '$' + fmtPrice(value)],
    ['Low · '+prices.length+' sessions', prices.length ? Math.min(...prices) : null, value => '$' + fmtPrice(value)]
  ];
  byId('figures').replaceChildren();
  for (const [label, value, format] of metrics) {
    const item = document.createElement('div');
    item.append(element('span',label),element('strong',Number.isFinite(value) ? format(value) : '—'));
    byId('figures').append(item);
  }
  byId('financials').hidden = false;
}

// Animate the newly drawn chart once per selection, never during inspection.
const deskMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const deskAnimations = new Map();
deskMotion.addEventListener('change', () => {
  if (deskMotion.matches) for (const animation of deskAnimations.values()) animation.cancel();
});
function revealSelection(node) {
  if (!byId('figures') || !node?.animate || node.hidden || saved.enabled === false ||
      deskMotion.matches || (node === chart && saved.chart === false)) return;
  deskAnimations.get(node)?.cancel();
  const duration = {snappy:140,balanced:200,relaxed:280}[saved.speed] || 200;
  const animation = node.animate([{opacity:.55},{opacity:1}], {
    id:'desk-selection',duration,easing:'cubic-bezier(.2,.7,.3,1)'
  });
  deskAnimations.set(node,animation);
  animation.onfinish = animation.oncancel = () => {
    if (deskAnimations.get(node) === animation) deskAnimations.delete(node);
  };
}

function company(stock) {
  if (!stock) return;
  const switched = current && current.symbol !== stock.symbol;
  current = stock;
  syncDeskLinks(stock.symbol);
  if (byId('figures')) renderCompanyFile(stock);
  const available = [...document.querySelectorAll('.ranges button')].filter(b=>Number(b.value)<=stock.points.length);
  if (stock.points.length < lengthInSessions) lengthInSessions = Number(available.at(-1)?.value || 126);
  document.querySelectorAll('.ranges button').forEach(b => {
    b.setAttribute('aria-pressed',String(Number(b.value)===lengthInSessions && available.includes(b)));
  });
  byId('detail').hidden = false;
  byId('name').textContent = stock.name;
  byId('listing').textContent = [stock.symbol,stock.exchange,'USD'].filter(Boolean).join(' · ');
  byId('price').replaceChildren('$'+fmtPrice(stock.price),element('span',fmtPct(stock.move),tone(stock.move)));
  const desk = new URL(byId('figures') ? '/index.html' : '/desk.html',location.origin);
  desk.searchParams.set('company',stock.symbol);
  if (byId('figures')) desk.searchParams.set('workspace','1');
  if (new URLSearchParams(location.search).get('demo')==='1') desk.searchParams.set('demo','1');
  byId('visit').href = desk.href;
  const stats = document.querySelector('dl');
  stats.replaceChildren();
  for (const [key,value] of [
    ['Quote date',stock.quoteTime ? day(stock.quoteTime) : 'Unavailable'],
    ['Previous close','$'+fmtPrice(stock.previousClose)],
    ['P/E (trailing)',Number.isFinite(stock.pe) ? stock.pe.toFixed(1)+'×' : 'Unavailable']
  ]) stats.append(element('dt',key),element('dd',value));
  showRange();
  if (switched) {
    revealSelection(byId('price'));
    revealSelection(byId('campus'));
    revealSelection(chart);
  }
}

function openCompany(stock) {
  company(stock);
  if (byId('figures')) {
    const url = new URL(location.href);
    url.searchParams.set('company',stock.symbol);
    url.hash = 'research';
    history.replaceState(null,'',url);
  }
  byId('research').scrollIntoView();
  byId('visit').focus({preventScroll:true});
}
if (document.querySelector('[data-ticker]')) document.querySelector('[data-ticker]').onclick = () => company(stocks.find(s=>s.symbol==='AAPL'));

function switcher(selector, callback) {
  const buttons = document.querySelectorAll(selector+' button');
  buttons.forEach((button,i) => button.onclick = () => {
    buttons.forEach(other => other.setAttribute('aria-pressed',String(other===button)));
    callback(i, button);
  });
}
switcher('.ranges', (_,button) => {
  if (lengthInSessions === Number(button.value)) return;
  lengthInSessions = Number(button.value);
  showRange();
  revealSelection(chart);
});

function board(mode) {
  const rows = byId('rows');
  document.querySelector('.columns.tiny span:nth-child(2)').textContent = mode ? 'Prev. close' : 'History';
  rows.replaceChildren();
  series.clear();
  const list = mode === 0 ? selected.map(sym => stocks.find(s=>s.symbol===sym)).filter(Boolean)
    : stocks.filter(s => mode === 1 ? s.move>0 : s.move<0)
      .sort((a,b) => mode === 1 ? b.move-a.move : a.move-b.move).slice(0,6);
  for (const stock of list) {
    const row = element('button','','columns');
    const label = element('strong',stock.symbol);
    label.append(element('small',stock.name));
    row.onclick = () => openCompany(stock);
    const points = stock.points.slice(-30);
    const showChart = !mode && points.length === 30;
    const spark = showChart ? element('canvas','',tone(stock.move)) :
      element('span',mode ? fmtPrice(stock.previousClose) : '—');
    if (showChart) {
      spark.title = points.length+' closes through '+day(points.at(-1).time);
      spark.setAttribute('aria-label',spark.title);
      series.set(spark,points);
    }
    row.append(label,spark,element('span',fmtPrice(stock.price)),element('strong',fmtPct(stock.move),tone(stock.move)));
    rows.append(row);
  }
  redraw();
}

function search() {
  const term = query.value.toUpperCase().trim();
  const matches = stocks.filter(s => (s.symbol+' '+s.name).toUpperCase().includes(term))
    .sort((a,b)=>Number(b.symbol===term)-Number(a.symbol===term));
  const results = byId('matches');
  results.replaceChildren();
  if (!matches.length) results.textContent = 'No matching company in this snapshot.';
  for (const stock of matches) {
    const button = element('button','');
    button.append(element('strong',stock.symbol),element('span',stock.name));
    button.onclick = () => {
      dialog.close();
      openCompany(stock);
    };
    results.append(button);
  }
  results.scrollTop = 0;
}
function findCompany() {
  query.value = '';
  search();
  dialog.showModal();
  query.focus();
}
query.oninput = search;
query.onkeydown = e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    byId('matches').querySelector('button')?.click();
  }
};
document.querySelectorAll('.search').forEach(button => button.onclick = findCompany);
document.addEventListener('keydown', e => {
  if (stocks.length && e.key==='/' && !dialog.open && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    findCompany();
  }
});

function briefing() {
  const apple = stocks.find(s=>s.symbol==='AAPL');
  const nvidia = stocks.find(s=>s.symbol==='NVDA');
  if (!apple || !nvidia) return;
  function move(s) {
    if (Math.abs(s.move)<0.005) return 'holds steady';
    return (s.move>0?'gains ':'falls ')+Math.abs(s.move).toFixed(2)+'%';
  }
  if (!byId('figures')) document.querySelector('h1').textContent = 'Apple '+move(apple)+' as Nvidia '+move(nvidia);
  const higher = stocks.filter(s=>s.move>0).length;
  const lower = stocks.filter(s=>s.move<0).length;
  if (!byId('figures')) byId('story').textContent = 'Apple shares traded at $'+fmtPrice(apple.price)+
    ', against a previous close of $'+fmtPrice(apple.previousClose)+'. Across the '+stocks.length+
    ' stocks in this snapshot, '+higher+' rose and '+lower+' fell.';
  for (const [n,label,colour] of [[higher,'up','up'],[stocks.length-higher-lower,'flat',''],[lower,'down','down']]) {
    if (!n) continue;
    const bar = element('div','',colour);
    bar.style.flex = n;
    byId('split').append(bar);
    byId('counts').append(element('span',n+' '+label,colour));
  }
}

async function loadEdition() {
  const response = await fetch('/demo/snapshot.json');
  const snapshot = await response.json();
  stocks = snapshot.screener.rows.filter(row=>row.listingCurrency==='USD' && row.price>0 && row.previousClose>0)
    .map(row => {
      const bars = snapshot.dailyBars?.[row.symbol];
      const points = (bars?.c || []).map((close,i)=>({close,time:bars.t?.[i]*1000}))
        .filter(p=>Number.isFinite(p.close) && p.close>0 && Number.isFinite(p.time) && p.time>0);
      return {...row, name:names[row.symbol] || row.name || row.symbol, points, move:(row.price/row.previousClose-1)*100};
    });
  if (!stocks.length) throw new Error('Empty snapshot');
  byId('date').textContent = day(Date.parse(snapshot.generated+'T12:00:00Z'),true);
  byId('browse').firstChild.textContent = 'Browse all '+stocks.length+' companies ';
  briefing();
  const requested = new URLSearchParams(location.search).get('company');
  if (requested) {
    const sym = requested.trim().toUpperCase();
    const match = stocks.find(stock => stock.symbol === sym);
    if (match) {
      company(match);
      if (location.hash === '#research') byId('research').scrollIntoView({behavior:'instant'});
    } else {
      current = undefined;
      syncDeskLinks(sym);
      if (byId('figures')) {
        byId('brief').hidden = true;
        byId('financials').hidden = true;
        document.querySelector('.ranges').hidden = true;
      }
      const label = /^[A-Z0-9][A-Z0-9.-]{0,23}$/.test(sym) ? sym : (requested.trim() || 'That ticker');
      byId('detail').hidden = false;
      byId('name').textContent = label;
      byId('listing').textContent = 'Not in this demo snapshot';
      byId('price').replaceChildren(element('span', 'Unavailable'));
      document.querySelector('#detail dl')?.replaceChildren();
      byId('extremes')?.replaceChildren();
      chart.hidden = true;
      byId('point').textContent = 'History unavailable';
      byId('period-change').textContent = '';
      byId('extent').textContent = '';
      if (!byId('figures')) byId('story').textContent = label + ' is not in this USD demo snapshot. Choose a company with saved prices below.';
      const desk = new URL('/index.html', location.origin);
      if (/^[A-Z0-9][A-Z0-9.-]{0,23}$/.test(sym)) desk.searchParams.set('company', sym);
      if (new URLSearchParams(location.search).get('demo') === '1') desk.searchParams.set('demo', '1');
      byId('visit').href = desk.href;
    }
  } else {
    company(stocks.find(stock => stock.symbol === 'AAPL') || stocks[0]);
  }
  switcher('.tabs',board);
  board(0);
}
setAppearance();
loadEdition().catch(() => {
  byId('date').textContent = 'Snapshot unavailable';
  if (byId('figures')) {
    byId('brief').hidden = true;
    byId('returns').hidden = true;
    const retry = element('button','Retry loading prices','open');
    retry.onclick = () => location.reload();
    byId('research').replaceChildren(element('h1','Company data unavailable'),retry);
    byId('board').hidden = true;
    document.querySelectorAll('.search, a[href="#board"]').forEach(node => node.hidden = true);
    return;
  }
  byId('story').textContent = 'Saved prices could not be loaded. Open the desk to check data sources.';
  byId('board').hidden = byId('research').hidden = true;
  document.querySelectorAll('.search, a[href="#board"], a[href="#research"]').forEach(node => node.hidden = true);
});
