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
  document.querySelectorAll('.quote canvas').forEach(drawHistory);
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
setAppearance();

function drawHistory(canvas) {
  const values = canvas.closes;
  const low = Math.min(...values);
  const range = Math.max(...values) - low;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = getComputedStyle(canvas.previousElementSibling).color;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  values.forEach((value, i) => {
    const y = range ? 94 - (value - low) / range * 88 : 50;
    ctx.lineTo(i * 240 / (values.length - 1), y);
  });
  ctx.stroke();
}

async function loadSnapshot() {
  const response = await fetch('/demo/snapshot.json');
  if (!response.ok) throw new Error('Snapshot unavailable');
  const snapshot = await response.json();
  const date = new Date(snapshot.generated).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
  });
  const companies = {AAPL: 'Apple', MSFT: 'Microsoft', NVDA: 'Nvidia', AMZN: 'Amazon'};
  for (const [symbol, name] of Object.entries(companies)) {
    const row = document.createElement('div');
    row.className = 'quote';
    const {c, pc} = snapshot.quotes[symbol] || {};
    const price = Number.isFinite(c) && c > 0 ? '$' + fmtPrice(c) : '—';
    const change = price !== '—' && Number.isFinite(pc) && pc > 0 ? (c / pc - 1) * 100 : null;
    row.innerHTML = `<strong>${symbol}<small>${name}</small></strong>${price}<span class="${change < 0 ? 'down' : ''}">${fmtPct(change)}</span>`;
    document.getElementById('prices').append(row);
    const closes = snapshot.dailyBars?.[symbol]?.c?.slice(-30);
    if (closes?.length === 30 && closes.every(v => Number.isFinite(v) && v > 0)) {
      const chart = document.createElement('canvas');
      chart.width = 240;
      chart.height = 100;
      chart.closes = closes;
      chart.setAttribute('aria-hidden', 'true');
      chart.title = 'Last 30 saved closes';
      row.append(chart);
      drawHistory(chart);
    }
  }
  document.getElementById('stamp').textContent = 'Demo · ' + date + ' · USD';
}
loadSnapshot().catch(() => {
  document.getElementById('stamp').textContent = 'Snapshot unavailable';
});
