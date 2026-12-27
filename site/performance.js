const root = document.documentElement;
const form = document.querySelector('form');
const result = document.querySelector('#result');
const chart = document.querySelector('canvas');
const status = document.querySelector('#status');
const params = new URLSearchParams(location.search);
const date = new Intl.DateTimeFormat('en-GB', {dateStyle:'medium',timeZone:'UTC'});
const percent = new Intl.NumberFormat('en-GB', {style:'percent',minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:'exceptZero'});
const price = new Intl.NumberFormat('en-GB', {style:'currency',currency:'USD'});
const colours = ['#08745a','#a14c27'];
const system = matchMedia('(prefers-color-scheme: dark)');
let snapshot;
let rows = [];

function theme() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem('md-reborn-design-v28'))?.theme; } catch {}
  root.dataset.theme = ['light','dark'].includes(saved) ? saved : system.matches ? 'dark' : 'light';
  draw();
}

function closes(symbol) {
  const bars = snapshot.dailyBars?.[symbol];
  const byDate = new Map();
  bars?.t?.forEach((timestamp, i) => {
    const value = bars.c?.[i];
    if (Number.isFinite(timestamp) && timestamp > 0 && Number.isFinite(value) && value > 0) {
      byDate.set(new Date(timestamp * 1000).toISOString().slice(0,10), value);
    }
  });
  return byDate;
}

function cell(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

function update() {
  document.querySelector('#save-status').textContent = '';
  const {first,second,months} = form.elements;
  const back = new URL(params.get('from') === 'desk' ? '/desk.html' : '/index.html',location.origin);
  const original = params.get('first') || params.get('company') || '';
  const symbol = first.value || original;
  if (/^[A-Z0-9][A-Z0-9.-]{0,23}$/.test(symbol)) back.searchParams.set('company',symbol);
  if (params.get('demo') === '1') back.searchParams.set('demo','1');
  if (back.pathname === '/index.html' && params.get('workspace') === '1') back.searchParams.set('workspace','1');
  document.querySelector('#desk').href = back.href;
  if (!first.value || !second.value) {
    result.hidden = true;
    status.textContent = 'A requested company is unavailable in this USD demo snapshot. Choose another company to compare.';
    return;
  }
  const a = closes(first.value);
  const b = closes(second.value);
  const shared = [...a.keys()].filter(day => b.has(day)).sort();
  const latest = shared.at(-1);
  const cutoff = new Date(latest);
  const lastDay = cutoff.getUTCDate();
  cutoff.setUTCDate(1);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - Number(months.value));
  const daysInMonth = new Date(Date.UTC(cutoff.getUTCFullYear(),cutoff.getUTCMonth()+1,0)).getUTCDate();
  cutoff.setUTCDate(Math.min(lastDay,daysInMonth));
  rows = shared.filter(day => Date.parse(day) >= cutoff.getTime()).map(day => [day,a.get(day),b.get(day)]);
  const share = new URL(location.href);
  for (const field of [first,second,months]) share.searchParams.set(field.name,field.value);
  history.replaceState(null,'',share);
  result.hidden = first.value === second.value || rows.length < 2;
  if (result.hidden) {
    status.textContent = first.value === second.value ? 'Choose two different companies.' : 'Fewer than two shared trading dates are available.';
    return;
  }
  const start = rows[0];
  const end = rows.at(-1);
  status.textContent = 'Demo closes · ' + date.format(new Date(start[0])) + ' – ' + date.format(new Date(end[0])) + ' · ' + rows.length + ' shared dates';
  const returns = document.querySelector('#returns');
  returns.replaceChildren();
  [first.value,second.value].forEach((symbol,i) => {
    const group = document.createElement('div');
    group.append(cell('dt',symbol),cell('dd',percent.format(end[i+1]/start[i+1]-1)));
    returns.append(group);
  });
  const gap = (end[1]/start[1] - end[2]/start[2]) * 100;
  const points = Math.abs(gap).toFixed(2);
  document.querySelector('#summary').textContent = points === '0.00'
    ? 'The two price returns are within 0.01 percentage points of each other.'
    : (gap > 0 ? first.value : second.value) + ' led by ' + points +
      (points === '1.00' ? ' percentage point.' : ' percentage points.');
  const header = document.createElement('tr');
  header.append(...['Date',first.value,second.value].map(text=>cell('th',text)));
  document.querySelector('thead').replaceChildren(header);
  document.querySelector('tbody').replaceChildren(...rows.slice().reverse().map(([day,x,y]) => {
    const row = document.createElement('tr');
    row.append(cell('td',day),cell('td',price.format(x)),cell('td',price.format(y)));
    return row;
  }));
  draw();
}

function draw() {
  if (result.hidden || rows.length < 2) return;
  const w = chart.clientWidth;
  const h = chart.clientHeight;
  const ratio = devicePixelRatio || 1;
  chart.width = w * ratio;
  chart.height = h * ratio;
  const ctx = chart.getContext('2d');
  ctx.scale(ratio,ratio);
  const lines = [1,2].map(i=>rows.map(row=>row[i]/rows[0][i]-1));
  const domain = [...lines.flat(),-.01,.01];
  const min = Math.min(...domain);
  const max = Math.max(...domain);
  const y = value => 14 + (h-42)*(1-(value-min)/(max-min));
  const x = i => 58 + (w-64)*(Date.parse(rows[i][0])-Date.parse(rows[0][0]))/(Date.parse(rows.at(-1)[0])-Date.parse(rows[0][0]));
  const style = getComputedStyle(root);
  ctx.font = '12px sans-serif';
  ctx.fillStyle = style.getPropertyValue('--quiet').trim();
  ctx.strokeStyle = style.getPropertyValue('--rule').trim();
  for (let i=0;i<=4;i++) {
    const value = min + (max-min)*i/4;
    ctx.beginPath();
    ctx.moveTo(58,y(value));
    ctx.lineTo(w,y(value));
    ctx.stroke();
    ctx.fillText(percent.format(value),0,y(value)+4);
  }
  ctx.fillText(rows[0][0],58,h-4);
  ctx.textAlign = 'right';
  ctx.fillText(rows.at(-1)[0],w-6,h-4);
  const palette = root.dataset.theme === 'dark' ? ['#91d6b3','#eda980'] : colours;
  document.querySelectorAll('#returns dt').forEach((label,i)=>label.style.color=palette[i]);
  lines.forEach((line,i)=>{
    ctx.strokeStyle = palette[i];
    ctx.lineWidth = 2;
    ctx.setLineDash(i ? [6,4] : []);
    ctx.beginPath();
    line.forEach((value,j)=>ctx.lineTo(x(j),y(value)));
    ctx.stroke();
  });
}

const stored = document.querySelector('#saved');
const remove = document.querySelector('#remove');
const storageKey = 'market-desk-performance-comparisons';

function savedComparisons() {
  try {
    const items = JSON.parse(localStorage.getItem(storageKey));
    return Array.isArray(items) ? items.filter(item =>
      item && ['first','second','months'].every(field =>
        [...form.elements[field].options].some(option => option.value === item[field])
      )
    ).slice(0,20) : [];
  } catch { return []; }
}

function showSaved() {
  const items = savedComparisons();
  stored.replaceChildren(new Option('Choose a comparison',''));
  items.forEach((item,i) => stored.add(new Option(
    item.first+' / '+item.second+' · '+item.months+'M',String(i)
  )));
  stored.closest('section').hidden = items.length === 0;
  remove.disabled = true;
}

function writeSaved(items, message) {
  try {
    localStorage.setItem(storageKey,JSON.stringify(items));
    showSaved();
    document.querySelector('#save-status').textContent = message;
  } catch {
    document.querySelector('#save-status').textContent = 'Browser storage is unavailable. You can keep this comparison by saving its URL.';
  }
}

document.querySelector('#save').onclick = () => {
  const item = Object.fromEntries(new FormData(form));
  const items = savedComparisons().filter(old =>
    old.first !== item.first || old.second !== item.second || old.months !== item.months
  );
  writeSaved([item,...items].slice(0,20),'Comparison saved in this browser.');
};
stored.onchange = () => {
  const item = stored.value === '' ? null : savedComparisons()[Number(stored.value)];
  remove.disabled = !item;
  if (!item) return;
  for (const field of ['first','second','months']) form.elements[field].value = item[field];
  update();
};
remove.onclick = () => {
  if (stored.value === '') return;
  writeSaved(savedComparisons().filter((_,i) => i !== Number(stored.value)),'Saved comparison removed.');
};

document.querySelector('#csv').onclick = () => {
  const {first,second} = form.elements;
  const csv = [
    ['date',first.value+'_close_usd',second.value+'_close_usd','source'],
    ...rows.map(row=>[...row,'demo_snapshot'])
  ].map(row=>row.join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
  link.download = first.value+'-'+second.value+'-demo-closes.csv';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
form.addEventListener('change', () => {
  stored.value = '';
  remove.disabled = true;
  update();
});
window.addEventListener('storage', event => {
  if (snapshot && (!event.key || event.key === storageKey)) showSaved();
});
system.addEventListener('change',theme);
window.addEventListener('resize',draw);
theme();

async function load() {
  const response = await fetch('/demo/snapshot.json');
  if (!response.ok) throw new Error('Snapshot unavailable');
  snapshot = await response.json();
  const listings = snapshot.screener.rows.filter(row =>
    row.listingCurrency === 'USD' && /^[A-Z0-9][A-Z0-9.-]{0,23}$/.test(row.symbol)
  );
  if (listings.length < 2) throw new Error('Insufficient history');
  for (const [name,fallback] of [['first','AAPL'],['second','MSFT']]) {
    const select = form.elements[name];
    for (const row of listings) select.add(new Option(row.symbol+' · '+row.name,row.symbol));
    const requested = params.get(name) || (name === 'first' && params.get('company'));
    const preferred = requested || fallback;
    select.value = preferred;
    if (!select.value && requested) {
      const missing = new Option('Unavailable · ' + requested.slice(0,24),'');
      missing.disabled = true;
      select.add(missing);
      select.value = '';
    } else if (!requested && (!select.value || (name === 'second' && select.value === form.elements.first.value))) {
      select.value = listings.find(row => name === 'first' || row.symbol !== form.elements.first.value).symbol;
    }
  }
  if (['1','3','6','12'].includes(params.get('months'))) form.elements.months.value = params.get('months');
  form.hidden = false;
  showSaved();
  update();
}

load().catch(() => {status.textContent = 'Saved closes are unavailable. Reload the page to try again.';});
