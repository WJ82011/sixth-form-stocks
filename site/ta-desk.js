/* Overview chart TA chrome: toggles, legend, honesty, canvas paint helpers.
   Uses TaOverlays math. Free Finnhub quotes + Massive/Finnhub daily bars only. */
(function (root) {
  'use strict';

  const STORAGE = 'md-ta-overlays';
  const DEFAULTS = {
    sma20: true,
    sma50: true,
    sma200: false,
    ema12: false,
    ema26: false,
    bb: false,
    ichimoku: false,
    volume: true,
  };

  // SMA50 uses teal — keep purple free for the research-forecast path.
  const COLOURS = {
    sma20: '#eac18b',
    sma50: '#5ec8b0',
    sma200: '#7ec8e3',
    ema12: '#f0a06a',
    ema26: '#d4a5ff',
    bb: '#8a9bb8',
    ichimokuUp: 'rgba(61,214,140,.22)',
    ichimokuDown: 'rgba(255,93,115,.18)',
    tenkan: '#5ec8ff',
    kijun: '#f0c14a',
    volumeUp: 'rgba(61,214,140,.42)',
    volumeDown: 'rgba(255,93,115,.38)',
  };

  let state = loadState();
  let pack = null;
  let mounted = false;

  function loadState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE) || '{}');
      return { ...DEFAULTS, ...raw };
    } catch {
      return { ...DEFAULTS };
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE, JSON.stringify(state));
    } catch {
      /* ignore quota */
    }
  }

  function professionalDefaults() {
    if (document.body?.dataset?.edition !== 'professional') return;
    // First Professional visit: denser desk defaults if user never toggled.
    try {
      if (localStorage.getItem(STORAGE)) return;
    } catch {
      return;
    }
    state = { ...DEFAULTS, sma20: true, sma50: true, bb: true, volume: true };
  }

  function activeKeys() {
    return Object.keys(DEFAULTS).filter((k) => state[k]);
  }

  function wantsAny() {
    return activeKeys().length > 0;
  }

  function chromeVisible() {
    const bar = document.getElementById('ta-desk-bar');
    if (!bar || bar.hidden) return false;
    // Home / other hosts may CSS-hide the bar; never paint unlabelled overlays.
    return bar.getClientRects().length > 0;
  }

  function dailyOk() {
    if (typeof E === 'undefined') return false;
    if (['1H', '1D'].includes(E.range) || window.Replay43?.active) return false;
    // Hold overlays while the chart is dimmed / swapping symbol or range —
    // never paint daily studies over prior intraday ticks or the wrong series.
    if (E.chartUpdating || E.chartStale) return false;
    return true;
  }

  function sourceBars() {
    if (!dailyOk()) return [];
    const fromLook = window.Look43?.bars;
    if (Array.isArray(fromLook) && fromLook.length >= 5 && window.Look43?.barsSymbol === E.selected) {
      return fromLook;
    }
    // Fall back to plotted closes (line chart / no OHLC yet) only when settled.
    return (E.chartPoints || []).map((p) => ({ t: p.t, p: p.p, c: p.p }));
  }

  function refreshPack() {
    if (typeof TaOverlays === 'undefined' || !wantsAny() || !dailyOk()) {
      pack = null;
      return null;
    }
    const bars = sourceBars();
    if (bars.length < 5) {
      pack = null;
      return null;
    }
    pack = TaOverlays.compute(bars);
    return pack;
  }

  function mount() {
    if (mounted) {
      syncButtons();
      renderLegend();
      return;
    }
    const host =
      document.querySelector('.chart-research-toolbar') ||
      document.getElementById('overview-ranges')?.parentElement;
    if (!host) return;
    professionalDefaults();
    const bar = document.createElement('div');
    bar.id = 'ta-desk-bar';
    bar.className = 'ta-desk-bar';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Technical analysis overlays');
    bar.innerHTML =
      '<div class="ta-desk-toggles">' +
      toggle('sma20', 'SMA 20') +
      toggle('sma50', 'SMA 50') +
      toggle('sma200', 'SMA 200') +
      toggle('ema12', 'EMA 12') +
      toggle('ema26', 'EMA 26') +
      toggle('bb', 'Bollinger') +
      toggle('ichimoku', 'Ichimoku') +
      toggle('volume', 'Volume') +
      '</div>' +
      '<p class="ta-desk-honesty" id="ta-desk-honesty" role="note"></p>' +
      '<div class="ta-desk-legend" id="ta-desk-legend" aria-live="polite"></div>';
    host.after(bar);
    bar.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-ta-overlay]');
      if (!btn) return;
      event.preventDefault();
      const key = btn.dataset.taOverlay;
      state[key] = !state[key];
      saveState();
      syncButtons();
      refreshPack();
      renderLegend();
      window.dispatchEvent(new Event('resize'));
      if (typeof drawChart === 'function') drawChart();
    });
    mounted = true;
    syncButtons();
    refreshPack();
    renderLegend();
  }

  function toggle(key, label) {
    return (
      `<button type="button" class="ta-desk-toggle" data-ta-overlay="${key}" aria-pressed="false">` +
      `<i class="ta-swatch ta-swatch-${key}" aria-hidden="true"></i>${label}</button>`
    );
  }

  function syncButtons() {
    document.querySelectorAll('[data-ta-overlay]').forEach((btn) => {
      const on = Boolean(state[btn.dataset.taOverlay]);
      btn.setAttribute('aria-pressed', String(on));
      btn.classList.toggle('is-on', on);
    });
    const bar = document.getElementById('ta-desk-bar');
    if (bar) bar.hidden = false;
  }

  function renderLegend() {
    const honesty = document.getElementById('ta-desk-honesty');
    const legend = document.getElementById('ta-desk-legend');
    if (!honesty || !legend) return;
    if (typeof E !== 'undefined' && (E.chartUpdating || E.chartStale)) {
      honesty.textContent =
        'Overlays paused while the chart updates — waiting for settled daily bars for this symbol and range.';
      legend.textContent = '';
      return;
    }
    if (!dailyOk()) {
      honesty.textContent =
        'TA overlays need a daily range (1W+). 1H / 24H stay DEMO/SNAPSHOT on free Finnhub + Massive Basic — no invented intraday ticks.';
      legend.textContent = '';
      return;
    }
    if (!wantsAny()) {
      honesty.textContent =
        'Overlays off. Toggle SMA / EMA / Bollinger / Ichimoku / Volume — computed from daily closes, educational only (not Updata).';
      legend.textContent = '';
      return;
    }
    refreshPack();
    if (!pack?.rows?.length) {
      honesty.textContent =
        'Waiting for daily history (Massive EOD / Finnhub / snapshot) before drawing overlays.';
      legend.textContent = '';
      return;
    }
    const last = pack.rows.at(-1);
    const asOf = last?.t
      ? new Date(last.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
      : '—';
    const bits = [];
    if (state.sma20 && last.sma20 != null) bits.push('SMA20 ' + last.sma20.toFixed(2));
    if (state.sma50 && last.sma50 != null) bits.push('SMA50 ' + last.sma50.toFixed(2));
    if (state.sma200 && last.sma200 != null) bits.push('SMA200 ' + last.sma200.toFixed(2));
    if (state.ema12 && last.ema12 != null) bits.push('EMA12 ' + last.ema12.toFixed(2));
    if (state.ema26 && last.ema26 != null) bits.push('EMA26 ' + last.ema26.toFixed(2));
    if (state.bb && last.bbHigh != null) bits.push('BB ' + last.bbLow.toFixed(2) + '–' + last.bbHigh.toFixed(2));
    if (state.ichimoku) {
      if (pack.meta.readyIchimoku) bits.push('Ichimoku cloud (+26 ahead)');
      else bits.push('Ichimoku needs ~78 daily bars');
    }
    if (state.volume) bits.push(pack.meta.hasVolume ? 'Volume bars' : 'Volume unavailable');
    const plotted = (typeof E !== 'undefined' && Array.isArray(E.chartPoints)) ? E.chartPoints.length : 0;
    const historyBit =
      plotted && plotted < pack.meta.count
        ? pack.meta.count + ' daily bars in series · ' + plotted + ' in this range'
        : pack.meta.count + ' daily bars';
    honesty.textContent =
      (pack.meta.notice || 'Educational overlays from daily closes · not Updata.') +
      ' · As of ' +
      asOf +
      ' · ' +
      historyBit +
      '.';
    legend.textContent = bits.join(' · ');
  }

  function volumePad() {
    if (!(state.volume && dailyOk() && chromeVisible())) return 0;
    if (!pack) refreshPack();
    if (!pack?.meta?.hasVolume) return 0;
    // Room for bars + label + gap under the price pane (avoids crushing price).
    // On short mobile chart frames (~230px) shrink the strip so the price pane stays readable.
    const canvas = document.getElementById('overview-chart');
    const h = canvas?.getBoundingClientRect?.().height || 0;
    if (h > 0 && h < 250) return Math.min(62, Math.max(36, Math.round(h * 0.22)));
    return 62;
  }

  function forwardMs() {
    if (!(state.ichimoku && dailyOk() && chromeVisible())) return 0;
    if (!pack) refreshPack();
    if (!pack?.meta?.readyIchimoku) return 0;
    return Number(pack.meta.forwardMs) || 0;
  }

  /**
   * Price-first y-scale: include nearby overlays, but never let distant SMA200 /
   * cloud spans squash the visible price into a thin ribbon.
   */
  function expandScale(min, max, from, to) {
    if (!pack || !dailyOk() || !wantsAny() || !chromeVisible()) return { min, max };
    const priceMin = min;
    const priceMax = max;
    const priceSpan = Math.max(priceMax - priceMin, Math.abs(priceMax) * 0.002, 0.05);
    // Overlays may stretch the pane by at most ~70% of the price span each side
    // so price still occupies the majority of the vertical field.
    const reach = priceSpan * 0.7;
    const floor = priceMin - reach;
    const ceil = priceMax + reach;

    const { rows, cloud } = TaOverlays.sliceVisible(pack, from, to);
    const vals = [];
    const pushNear = (v) => {
      if (!finite(v)) return;
      if (v < floor || v > ceil) return;
      vals.push(v);
    };
    for (const row of rows) {
      if (state.sma20) pushNear(row.sma20);
      if (state.sma50) pushNear(row.sma50);
      if (state.sma200) pushNear(row.sma200);
      if (state.ema12) pushNear(row.ema12);
      if (state.ema26) pushNear(row.ema26);
      if (state.bb) {
        pushNear(row.bbHigh);
        pushNear(row.bbLow);
      }
      if (state.ichimoku) {
        pushNear(row.tenkan);
        pushNear(row.kijun);
      }
    }
    if (state.ichimoku) {
      for (const c of cloud) {
        pushNear(c.senkouA);
        pushNear(c.senkouB);
      }
    }
    if (!vals.length) return { min: priceMin, max: priceMax };
    return {
      min: Math.min(priceMin, ...vals),
      max: Math.max(priceMax, ...vals),
    };
  }

  function finite(n) {
    return typeof n === 'number' && Number.isFinite(n);
  }

  function strokeKey(ctx, rows, key, X, Y, colour, width) {
    const pts = rows
      .filter((r) => finite(r[key]) && finite(r.t))
      .map((r) => ({ t: r.t, p: r[key] }));
    if (pts.length < 2) return;
    ctx.save();
    ctx.strokeStyle = colour;
    ctx.lineWidth = width || 1.35;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.setLineDash([]);
    // Sparse windows: linear segments keep overlays honest (no soft overshoot mush).
    // Denser windows: reuse monotone soft curves.
    const soft = pts.length >= 40 && typeof Chart43?.strokeSeries === 'function';
    if (soft && Chart43.strokeSeries(ctx, pts, X, Y)) ctx.stroke();
    else {
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(X(p.t), Y(p.p)) : ctx.moveTo(X(p.t), Y(p.p))));
      ctx.stroke();
    }
    ctx.restore();
  }

  function paintCloud(ctx, cloud, X, Y) {
    if (!cloud.length) return;
    for (let i = 1; i < cloud.length; i++) {
      const a = cloud[i - 1];
      const b = cloud[i];
      if (![a.senkouA, a.senkouB, b.senkouA, b.senkouB].every(finite)) continue;
      const up = b.senkouA >= b.senkouB;
      ctx.beginPath();
      ctx.moveTo(X(a.t), Y(a.senkouA));
      ctx.lineTo(X(b.t), Y(b.senkouA));
      ctx.lineTo(X(b.t), Y(b.senkouB));
      ctx.lineTo(X(a.t), Y(a.senkouB));
      ctx.closePath();
      ctx.fillStyle = up ? COLOURS.ichimokuUp : COLOURS.ichimokuDown;
      ctx.fill();
    }
  }

  function paintVolume(ctx, rows, X, plotBottom, volH, histW, volGap) {
    const vols = rows.map((r) => r.v).filter((v) => finite(v) && v > 0);
    if (!vols.length || volH <= 0) return;
    const gap = Math.max(0, volGap || 0);
    const stripTop = plotBottom + gap;
    const stripH = Math.max(8, volH - gap);
    const vmax = Math.max(...vols);
    const slot = histW / Math.max(rows.length, 1);
    const width = Math.max(1.5, Math.min(7, slot * 0.55));

    ctx.save();
    ctx.strokeStyle = 'rgba(120,150,185,.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(X(rows[0].t) - 4, plotBottom + gap * 0.45);
    ctx.lineTo(X(rows.at(-1).t) + 4, plotBottom + gap * 0.45);
    ctx.stroke();

    for (const row of rows) {
      if (!finite(row.v) || row.v <= 0) continue;
      const h = (row.v / vmax) * (stripH - 14);
      const x = X(row.t);
      const up = row.c >= row.o;
      ctx.fillStyle = up ? COLOURS.volumeUp : COLOURS.volumeDown;
      ctx.fillRect(x - width / 2, stripTop + stripH - h, width, h);
    }
    ctx.fillStyle = 'rgba(158,182,214,.85)';
    ctx.font = '9px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Volume (daily)', X(rows[0].t), stripTop + 10);
    ctx.restore();
  }

  /**
   * Paint overlays onto the Overview canvas after the main price series.
   * @param {CanvasRenderingContext2D} ctx
   * @param {{X,Y,from,to,pad,histW,plotBottom,ph,volH,volGap}} geo
   */
  function paint(ctx, geo) {
    if (!dailyOk() || !wantsAny() || !chromeVisible()) {
      renderLegend();
      return;
    }
    refreshPack();
    if (!pack?.rows?.length) {
      renderLegend();
      return;
    }
    const { rows, cloud } = TaOverlays.sliceVisible(pack, geo.from, geo.to);
    if (!rows.length && !cloud.length) {
      renderLegend();
      return;
    }
    // Clip price-pane overlays so off-scale SMA200 / cloud never spill into volume.
    const paneLeft = (geo.pad && geo.pad.left) || 0;
    const paneTop = (geo.pad && geo.pad.top) || 0;
    const paneW = Math.max(geo.histW || 0, 1);
    const paneH = Math.max(geo.ph || 0, 1);
    ctx.save();
    ctx.beginPath();
    ctx.rect(paneLeft, paneTop, paneW + 8, paneH);
    ctx.clip();
    if (state.ichimoku && pack.meta.readyIchimoku && cloud.length) {
      paintCloud(ctx, cloud, geo.X, geo.Y);
      if (rows.length) {
        strokeKey(ctx, rows, 'tenkan', geo.X, geo.Y, COLOURS.tenkan, 1.15);
        strokeKey(ctx, rows, 'kijun', geo.X, geo.Y, COLOURS.kijun, 1.15);
      }
    }
    if (state.bb && rows.length) {
      strokeKey(ctx, rows, 'bbHigh', geo.X, geo.Y, COLOURS.bb, 1);
      strokeKey(ctx, rows, 'bbLow', geo.X, geo.Y, COLOURS.bb, 1);
      strokeKey(ctx, rows, 'bbMid', geo.X, geo.Y, COLOURS.bb, 1);
    }
    if (rows.length) {
      if (state.sma200) strokeKey(ctx, rows, 'sma200', geo.X, geo.Y, COLOURS.sma200, 1.4);
      if (state.sma50) strokeKey(ctx, rows, 'sma50', geo.X, geo.Y, COLOURS.sma50, 1.45);
      if (state.sma20) strokeKey(ctx, rows, 'sma20', geo.X, geo.Y, COLOURS.sma20, 1.45);
      if (state.ema26) strokeKey(ctx, rows, 'ema26', geo.X, geo.Y, COLOURS.ema26, 1.25);
      if (state.ema12) strokeKey(ctx, rows, 'ema12', geo.X, geo.Y, COLOURS.ema12, 1.25);
    }
    ctx.restore();
    if (state.volume && pack.meta.hasVolume && geo.volH > 0 && rows.length) {
      paintVolume(ctx, rows, geo.X, geo.plotBottom, geo.volH, geo.histW, geo.volGap || 0);
    }
    renderLegend();
  }

  function sessionRangeNote(record) {
    if (!record) return '';
    const h = Number(record.h);
    const l = Number(record.l);
    const pc = Number(record.pc);
    if (!(finite(h) && finite(l) && h > 0 && l > 0 && h >= l)) return '';
    const span = ((h - l) / (pc > 0 ? pc : l)) * 100;
    return (
      'Finnhub session range ' +
      l.toFixed(2) +
      '–' +
      h.toFixed(2) +
      (finite(span) ? ' · span ' + span.toFixed(2) + '% of prev close' : '') +
      ' · quote day high/low, not a Linton support/resistance study'
    );
  }

  function bootstrap() {
    mount();
    refreshPack();
    renderLegend();
  }

  const API = {
    mount,
    refresh: bootstrap,
    paint,
    expandScale,
    volumePad,
    forwardMs,
    chromeVisible,
    refreshPack,
    sessionRangeNote,
    get state() {
      return { ...state };
    },
    get pack() {
      return pack;
    },
    COLOURS,
  };

  root.TaDesk = API;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
  window.addEventListener('marketdesk:ready', () => setTimeout(bootstrap, 0));
  window.addEventListener('marketdesk:edition-change', () => setTimeout(() => {
    mount();
    if (typeof drawChart === 'function') drawChart();
  }, 0));
})(typeof window !== 'undefined' ? window : globalThis);
