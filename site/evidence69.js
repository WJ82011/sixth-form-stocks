/* One-page admissions evidence export — company card + chart range + honesty header. */
'use strict';
const Evidence69 = (() => {
  const METHOD = 'admissions-evidence-v1';
  const NOTICE =
    'One-page admissions evidence. Finnhub quotes and Massive EOD are labelled when present; ' +
    'cached REST is not a tick tape. Missing figures stay Unavailable — nothing is invented.';

  function esc(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function unavailable(value) {
    if (value === undefined || value === null || value === '') return 'Unavailable';
    if (typeof value === 'number' && !Number.isFinite(value)) return 'Unavailable';
    const text = String(value).trim();
    return text || 'Unavailable';
  }

  function enGbDay(msOrIso) {
    if (typeof msOrIso === 'number' && Number.isFinite(msOrIso) && msOrIso > 0) {
      return new Date(msOrIso).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      });
    }
    const text = String(msOrIso || '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
      const day = new Date(text.slice(0, 10) + 'T12:00:00Z');
      if (!Number.isNaN(day.getTime())) {
        return day.toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          timeZone: 'UTC',
        });
      }
    }
    return text || 'Unavailable';
  }

  function fmtPriceLocal(sym, price) {
    if (!Number.isFinite(price)) return 'Unavailable';
    if (typeof fmtUnit === 'function') return fmtUnit(sym, price);
    return Number(price).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  }

  function fmtPctLocal(change) {
    if (!Number.isFinite(change)) return 'Unavailable';
    if (typeof fmtPct === 'function') return fmtPct(change);
    return (change >= 0 ? '+' : '') + change.toFixed(2) + '%';
  }

  function collect() {
    const state = typeof E !== 'undefined' ? E : null;
    if (!state || !state.selected) throw new Error('Choose a stock before exporting evidence.');
    const sym = String(state.selected).toUpperCase();
    const name =
      (typeof safeName === 'function' ? safeName(sym) : null) ||
      state.names?.[sym] ||
      sym;
    const q = typeof quoteFor === 'function' ? quoteFor(sym) : null;
    const badge =
      typeof quoteModeBadge === 'function'
        ? quoteModeBadge(sym)
        : { text: q ? 'QUOTE' : 'NO DATA' };
    const fund = state.fundamentals?.get?.(sym) || {};
    const profile = fund.profile || {};
    const metrics = fund.metrics?.metric || {};
    const chartPoints = (state.chartPoints || []).filter(
      (p) => Number.isFinite(p.t) && Number.isFinite(p.p) && p.p > 0
    );
    const first = chartPoints[0];
    const last = chartPoints.at?.(-1);
    const changePct =
      first && last && chartPoints.length > 1 ? (last.p / first.p - 1) * 100 : null;
    const chartSource = String(state.chartSource || '').replace(/[\r\n]+/g, ' ').trim();
    const keyHonesty =
      typeof keyStatsHonesty === 'function' ? keyStatsHonesty() : '';
    const honestyHeader = [badge.text, chartSource || keyHonesty]
      .filter(Boolean)
      .join(' · ') || 'SOURCE LABEL UNAVAILABLE';
    const observed = document.getElementById('chart-observed-summary')?.textContent || '';

    const metricRows = [
      [
        'Market cap',
        profile.marketCapitalization
          ? typeof fmtMarketCap === 'function'
            ? fmtMarketCap(profile.marketCapitalization, profile.currency || 'USD')
            : String(profile.marketCapitalization)
          : 'Unavailable',
      ],
      [
        'P/E (TTM)',
        metrics.peBasicExclExtraTTM ?? metrics.peTTM,
      ],
      ['52-week high', metrics['52WeekHigh'] != null ? fmtPriceLocal(sym, Number(metrics['52WeekHigh'])) : 'Unavailable'],
      ['52-week low', metrics['52WeekLow'] != null ? fmtPriceLocal(sym, Number(metrics['52WeekLow'])) : 'Unavailable'],
      ['Industry', profile.finnhubIndustry || 'Unavailable'],
    ].map(([label, value]) => ({
      label,
      value: unavailable(value),
      source: fund.label || keyHonesty || 'Finnhub profile / metric',
    }));

    return {
      method: METHOD,
      symbol: sym,
      name,
      exportedAt: new Date().toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short',
      }),
      honesty: {
        header: honestyHeader,
        quoteLabel: badge.text || 'Unavailable',
        chartLabel: chartSource || keyHonesty || 'Unavailable',
        notice: NOTICE,
      },
      company: {
        exchange: profile.exchange || 'Unavailable',
        industry: profile.finnhubIndustry || 'Unavailable',
        quote: q && Number.isFinite(q.p) ? q.p : null,
        quoteDisplay: q && Number.isFinite(q.p) ? fmtPriceLocal(sym, q.p) : 'Unavailable',
        changePct: q && Number.isFinite(q.change) ? q.change : null,
        changeDisplay: q && Number.isFinite(q.change) ? fmtPctLocal(q.change) : 'Unavailable',
        quoteAsOf: q && q.t ? (typeof fmtDateTime === 'function' ? fmtDateTime(q.t) : enGbDay(q.t)) : 'Unavailable',
        metrics: metricRows,
      },
      chart: {
        range: state.range || 'Unavailable',
        points: chartPoints.length,
        startDate: first ? new Date(first.t).toISOString().slice(0, 10) : '',
        endDate: last ? new Date(last.t).toISOString().slice(0, 10) : '',
        startDateDisplay: first ? enGbDay(first.t) : 'Unavailable',
        endDateDisplay: last ? enGbDay(last.t) : 'Unavailable',
        startPrice: first ? first.p : null,
        endPrice: last ? last.p : null,
        startDisplay: first ? fmtPriceLocal(sym, first.p) : 'Unavailable',
        endDisplay: last ? fmtPriceLocal(sym, last.p) : 'Unavailable',
        changePct,
        changeDisplay: changePct == null ? 'Unavailable' : fmtPctLocal(changePct),
        source: chartSource || 'Unavailable',
        spark: chartPoints.slice(-40).map((p) => p.p),
        summary:
          observed ||
          (chartPoints.length < 1
            ? 'No plotted closes for this range. Missing history is not filled in.'
            : chartPoints.length === 1
              ? 'Only one recorded close; no range change is calculated.'
              : `Range ${state.range}: ${fmtPriceLocal(sym, first.p)} (${enGbDay(first.t)}) → ${fmtPriceLocal(sym, last.p)} (${enGbDay(last.t)}) · ${fmtPctLocal(changePct)} · ${chartPoints.length} plotted closes.`),
      },
      notice: NOTICE,
    };
  }

  function sparkSvg(prices) {
    const clean = (prices || []).filter((p) => Number.isFinite(p) && p > 0);
    if (clean.length < 2) return '';
    const low = Math.min(...clean);
    const high = Math.max(...clean);
    const span = high - low || 1;
    const coords = clean
      .map((price, index) => {
        const x = (index / (clean.length - 1)) * 100;
        const y = 10 + ((high - price) / span) * 80;
        return `${x.toFixed(2)},${y.toFixed(2)}`;
      })
      .join(' ');
    return `<svg viewBox="0 0 100 100" role="img" aria-label="Range sparkline from plotted closes"><polyline fill="none" stroke="#2756a8" stroke-width="1.5" points="${coords}"/></svg>`;
  }

  function toHtml(pack) {
    const honesty = pack.honesty || {};
    const company = pack.company || {};
    const chart = pack.chart || {};
    const change = company.changePct;
    const chgCls = !Number.isFinite(change) ? 'flat' : change > 0 ? 'up' : change < 0 ? 'down' : 'flat';
    const metrics = (company.metrics || [])
      .map(
        (row) =>
          `<div><dt>${esc(row.label)}</dt><dd>${esc(unavailable(row.value))}</dd></div>`
      )
      .join('') || '<div><dt>Key stats</dt><dd>Unavailable</dd></div>';
    return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>${esc(pack.symbol)} · Market Desk evidence</title>
<style>
body{font-family:Georgia,"Iowan Old Style",serif;color:#122033;margin:28px;line-height:1.45;max-width:780px}
h1,h2{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;letter-spacing:-.02em}
.kind{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#2756a8;margin:0 0 8px}
.honesty{background:#eef4fb;border:1px solid #c9d8ec;border-radius:14px;padding:14px 16px;margin:0 0 22px}
.honesty strong{display:block;font-family:-apple-system,sans-serif;font-size:14px;margin-bottom:6px}
.card{display:grid;grid-template-columns:1.2fr .8fr;gap:18px;margin:18px 0 22px}
.panel{background:#f7fafc;border:1px solid #d5e0ec;border-radius:16px;padding:16px 18px}
.quote{font-size:28px;font-weight:700;font-family:-apple-system,sans-serif}
.chg{font-size:14px;margin-left:8px}.up{color:#1a7f4b}.down{color:#b42318}.flat{color:#5b6b7c}
dl{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin:12px 0 0}dt{font-size:11px;color:#5b6b7c}dd{margin:0;font-family:-apple-system,sans-serif;font-weight:600}
svg{width:100%;height:140px;background:#f4f7fb;border-radius:12px;margin-top:10px}
.foot{margin-top:26px;font-size:12px;color:#5b6b7c;border-top:1px solid #d5e0ec;padding-top:12px}
@media print{body{margin:14mm;max-width:none}.honesty,.panel{break-inside:avoid}}
@media(max-width:700px){.card,dl{grid-template-columns:1fr}}
</style></head><body>
<p class="kind">Market Desk · one-page admissions evidence</p>
<h1>${esc(pack.name)} · ${esc(pack.symbol)}</h1>
<p>Exported ${esc(pack.exportedAt || 'Unavailable')} · printable HTML for portfolio evidence.</p>
<section class="honesty"><strong>${esc(honesty.header || 'SOURCE LABEL UNAVAILABLE')}</strong>
<p>Quote badge: ${esc(honesty.quoteLabel || 'Unavailable')} · Chart: ${esc(honesty.chartLabel || 'Unavailable')}</p>
<p>${esc(honesty.notice || NOTICE)}</p></section>
<div class="card"><section class="panel"><h2>Company card</h2>
<p class="quote">${esc(company.quoteDisplay || 'Unavailable')}<span class="chg ${chgCls}">${esc(company.changeDisplay || 'Unavailable')}</span></p>
<p>${esc(company.exchange || 'Unavailable')} · ${esc(company.industry || 'Unavailable')}</p>
<p class="kind">Quote as-of · ${esc(company.quoteAsOf || 'Unavailable')}</p>
<dl>${metrics}</dl></section>
<section class="panel"><h2>Chart range summary</h2>
<p><strong>${esc(chart.range || 'Unavailable')}</strong> · ${esc(chart.points ?? 0)} plotted closes</p>
<p>${esc(chart.summary || '')}</p>
<dl>
<div><dt>Start close</dt><dd>${esc(chart.startDisplay || 'Unavailable')}</dd></div>
<div><dt>End close</dt><dd>${esc(chart.endDisplay || 'Unavailable')}</dd></div>
<div><dt>Range change</dt><dd>${esc(chart.changeDisplay || 'Unavailable')}</dd></div>
<div><dt>Source</dt><dd>${esc(chart.source || 'Unavailable')}</dd></div>
</dl>${sparkSvg(chart.spark || [])}</section></div>
<p class="foot">${esc(pack.notice || NOTICE)} Not investment advice.</p>
</body></html>`;
  }

  function csvCell(value) {
    const text = value == null ? '' : String(value);
    if (/[",\n\r]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
    return text;
  }

  function toCsv(pack) {
    const honesty = pack.honesty || {};
    const company = pack.company || {};
    const chart = pack.chart || {};
    const lines = [
      '# Market Desk one-page admissions evidence',
      '# method=' + METHOD,
      '# notice=' + NOTICE,
      'field,value',
      `symbol,${csvCell(pack.symbol)}`,
      `name,${csvCell(pack.name)}`,
      `exportedAt,${csvCell(pack.exportedAt)}`,
      `honestyHeader,${csvCell(honesty.header)}`,
      `quoteLabel,${csvCell(honesty.quoteLabel)}`,
      `chartLabel,${csvCell(honesty.chartLabel)}`,
      `exchange,${csvCell(company.exchange)}`,
      `industry,${csvCell(company.industry)}`,
      `quote,${csvCell(company.quoteDisplay)}`,
      `quoteChangePct,${csvCell(company.changeDisplay)}`,
      `quoteAsOf,${csvCell(company.quoteAsOf)}`,
    ];
    for (const row of company.metrics || []) {
      lines.push(`metric:${csvCell(row.label)},${csvCell(row.value)}`);
    }
    lines.push(
      `chartRange,${csvCell(chart.range)}`,
      `chartPoints,${csvCell(chart.points)}`,
      `chartStartDate,${csvCell(chart.startDate || chart.startDateDisplay)}`,
      `chartEndDate,${csvCell(chart.endDate || chart.endDateDisplay)}`,
      `chartStartClose,${csvCell(chart.startDisplay)}`,
      `chartEndClose,${csvCell(chart.endDisplay)}`,
      `chartChangePct,${csvCell(chart.changeDisplay)}`,
      `chartSource,${csvCell(chart.source)}`,
      `chartSummary,${csvCell(chart.summary)}`
    );
    return lines.join('\n') + '\n';
  }

  function download(filename, text, type) {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function ensureSheet() {
    let sheet = document.getElementById('evidence69-print');
    if (sheet) return sheet;
    sheet = document.createElement('div');
    sheet.id = 'evidence69-print';
    sheet.className = 'evidence69-print';
    sheet.setAttribute('hidden', '');
    sheet.innerHTML =
      '<article class="evidence69-doc" id="evidence69-doc" aria-label="One-page admissions evidence"></article>';
    document.body.appendChild(sheet);
    return sheet;
  }

  function paintPreview(pack) {
    const sheet = ensureSheet();
    const doc = document.getElementById('evidence69-doc');
    if (!doc) return;
    const honesty = pack.honesty || {};
    const company = pack.company || {};
    const chart = pack.chart || {};
    const change = company.changePct;
    const chgCls = !Number.isFinite(change) ? 'flat' : change > 0 ? 'up' : change < 0 ? 'down' : 'flat';
    doc.innerHTML = `
      <p class="evidence69-kind">Market Desk · one-page admissions evidence</p>
      <header class="evidence69-head">
        <h1>${esc(pack.name)} · ${esc(pack.symbol)}</h1>
        <p>Exported ${esc(pack.exportedAt || 'Unavailable')}</p>
      </header>
      <section class="evidence69-honesty">
        <strong>${esc(honesty.header || 'SOURCE LABEL UNAVAILABLE')}</strong>
        <p>Quote badge: ${esc(honesty.quoteLabel || 'Unavailable')} · Chart: ${esc(honesty.chartLabel || 'Unavailable')}</p>
        <p>${esc(honesty.notice || NOTICE)}</p>
      </section>
      <div class="evidence69-grid">
        <section class="evidence69-panel">
          <h2>Company card</h2>
          <p class="evidence69-quote">${esc(company.quoteDisplay || 'Unavailable')}<span class="evidence69-chg ${chgCls}">${esc(company.changeDisplay || 'Unavailable')}</span></p>
          <p>${esc(company.exchange || 'Unavailable')} · ${esc(company.industry || 'Unavailable')}</p>
          <p class="evidence69-kind">Quote as-of · ${esc(company.quoteAsOf || 'Unavailable')}</p>
          <dl>${(company.metrics || [])
            .map(
              (row) =>
                `<div><dt>${esc(row.label)}</dt><dd>${esc(unavailable(row.value))}</dd></div>`
            )
            .join('')}</dl>
        </section>
        <section class="evidence69-panel">
          <h2>Chart range summary</h2>
          <p><strong>${esc(chart.range || 'Unavailable')}</strong> · ${esc(chart.points ?? 0)} plotted closes</p>
          <p>${esc(chart.summary || '')}</p>
          <dl>
            <div><dt>Start close</dt><dd>${esc(chart.startDisplay || 'Unavailable')}</dd></div>
            <div><dt>End close</dt><dd>${esc(chart.endDisplay || 'Unavailable')}</dd></div>
            <div><dt>Range change</dt><dd>${esc(chart.changeDisplay || 'Unavailable')}</dd></div>
            <div><dt>Source</dt><dd>${esc(chart.source || 'Unavailable')}</dd></div>
          </dl>
          ${sparkSvg(chart.spark || [])}
        </section>
      </div>
      <p class="evidence69-foot">${esc(pack.notice || NOTICE)} Not investment advice.</p>`;
    sheet.removeAttribute('hidden');
  }

  function exportAll(mode) {
    const pack = collect();
    const stamp = new Date().toISOString().slice(0, 10);
    const base = `MarketDesk-evidence-${pack.symbol}-${pack.chart?.range || 'range'}-${stamp}`;
    if (mode === 'csv' || mode === 'both') {
      download(base + '.csv', toCsv(pack), 'text/csv;charset=utf-8');
    }
    if (mode === 'html' || mode === 'both' || !mode) {
      download(base + '.html', toHtml(pack), 'text/html;charset=utf-8');
    }
    if (mode === 'print') {
      paintPreview(pack);
      document.body.classList.add('evidence69-print-mode');
      window.print();
    } else if (typeof toast === 'function') {
      toast('Evidence pack exported · ' + (pack.honesty?.header || 'labelled sources'));
    }
    return pack;
  }

  function setup() {
    const btn = document.getElementById('chart-export-evidence');
    if (btn && !btn.dataset.evidenceBound) {
      btn.dataset.evidenceBound = '1';
      btn.addEventListener('click', () => {
        try {
          exportAll('both');
        } catch (error) {
          if (typeof toast === 'function') toast(error.message || 'Evidence export failed.');
          else alert(error.message || 'Evidence export failed.');
        }
      });
    }
    const printBtn = document.getElementById('chart-print-evidence');
    if (printBtn && !printBtn.dataset.evidenceBound) {
      printBtn.dataset.evidenceBound = '1';
      printBtn.addEventListener('click', () => {
        try {
          exportAll('print');
        } catch (error) {
          if (typeof toast === 'function') toast(error.message || 'Evidence print failed.');
        }
      });
    }
    window.addEventListener('afterprint', () => {
      document.body.classList.remove('evidence69-print-mode');
      const sheet = document.getElementById('evidence69-print');
      if (sheet) sheet.setAttribute('hidden', '');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
  else setup();

  return { collect, toHtml, toCsv, exportAll, setup, METHOD, NOTICE };
})();
window.Evidence69 = Evidence69;
