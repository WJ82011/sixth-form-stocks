/* Educational TA overlays from daily OHLC (or closes). Deterministic, no invented ticks.
   Labels belong on the desk: Massive EOD / Finnhub / snapshot — not Updata or Linton targets. */
(function (root) {
  'use strict';

  const finite = (n) => typeof n === 'number' && Number.isFinite(n);
  const DAY = 86400000;

  function normaliseBars(raw) {
    if (!Array.isArray(raw)) return [];
    const rows = raw
      .map((x) => {
        const t = Number(x.t);
        const c = Number(x.c ?? x.close ?? x.p);
        const o = Number(x.o ?? x.open ?? c);
        const h = Number(x.h ?? x.high ?? Math.max(o, c));
        const l = Number(x.l ?? x.low ?? Math.min(o, c));
        const v = Number(x.v ?? x.volume);
        return {
          t: t > 1e12 ? t : t > 1e9 ? t * 1000 : t,
          o,
          h,
          l,
          c,
          v: finite(v) && v >= 0 ? v : null,
          closeOnly: !(finite(Number(x.h ?? x.high)) && finite(Number(x.l ?? x.low))),
        };
      })
      .filter((x) => finite(x.t) && x.t > 946684800000 && finite(x.c) && x.c > 0 && x.c < 1e9)
      .sort((a, b) => a.t - b.t);
    const clean = [];
    for (const row of rows) {
      if (clean.length && clean.at(-1).t === row.t) clean[clean.length - 1] = row;
      else clean.push(row);
    }
    return clean.slice(-5000);
  }

  function smaAt(closes, i, n) {
    if (i < n - 1) return null;
    let sum = 0;
    for (let j = i - n + 1; j <= i; j++) sum += closes[j];
    return sum / n;
  }

  function emaSeries(closes, period) {
    const out = new Array(closes.length).fill(null);
    if (closes.length < period) return out;
    let sum = 0;
    for (let i = 0; i < period; i++) sum += closes[i];
    let prev = sum / period;
    out[period - 1] = prev;
    const k = 2 / (period + 1);
    for (let i = period; i < closes.length; i++) {
      prev = closes[i] * k + prev * (1 - k);
      out[i] = prev;
    }
    return out;
  }

  function wilderRsi(closes) {
    const out = new Array(closes.length).fill(null);
    if (closes.length < 15) return out;
    let gain = 0;
    let loss = 0;
    for (let i = 1; i <= 14; i++) {
      const diff = closes[i] - closes[i - 1];
      gain += Math.max(0, diff);
      loss += Math.max(0, -diff);
    }
    gain /= 14;
    loss /= 14;
    out[14] = loss === 0 ? (gain === 0 ? 50 : 100) : 100 - 100 / (1 + gain / loss);
    for (let i = 15; i < closes.length; i++) {
      const diff = closes[i] - closes[i - 1];
      const g = Math.max(0, diff);
      const l = Math.max(0, -diff);
      gain = (gain * 13 + g) / 14;
      loss = (loss * 13 + l) / 14;
      out[i] = loss === 0 ? (gain === 0 ? 50 : 100) : 100 - 100 / (1 + gain / loss);
    }
    return out;
  }

  function hhll(bars, end, lookback) {
    if (end < lookback - 1) return null;
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = end - lookback + 1; j <= end; j++) {
      hi = Math.max(hi, bars[j].h);
      lo = Math.min(lo, bars[j].l);
    }
    if (!finite(hi) || !finite(lo)) return null;
    return (hi + lo) / 2;
  }

  /**
   * @param {Array} raw closes ({t,p}) or OHLC ({t,o,h,l,c,v})
   * @returns {{rows: object[], meta: object}}
   */
  function compute(raw) {
    const bars = normaliseBars(raw);
    const closes = bars.map((b) => b.c);
    const ema12 = emaSeries(closes, 12);
    const ema26 = emaSeries(closes, 26);
    const rsi = wilderRsi(closes);
    const closeOnly = bars.some((b) => b.closeOnly);
    const hasVolume = bars.some((b) => finite(b.v) && b.v > 0);

    const rows = bars.map((bar, i) => {
      const sma20 = smaAt(closes, i, 20);
      const sma50 = smaAt(closes, i, 50);
      const sma200 = smaAt(closes, i, 200);
      let sigma20 = null;
      if (sma20 !== null) {
        let sq = 0;
        for (let j = i - 19; j <= i; j++) sq += (closes[j] - sma20) ** 2;
        sigma20 = Math.sqrt(sq / 20);
      }
      const tenkan = hhll(bars, i, 9);
      const kijun = hhll(bars, i, 26);
      const spanB = hhll(bars, i, 52);
      return {
        t: bar.t,
        o: bar.o,
        h: bar.h,
        l: bar.l,
        c: bar.c,
        close: bar.c,
        v: bar.v,
        sma20,
        sma50,
        sma200,
        ema12: ema12[i],
        ema26: ema26[i],
        bbMid: sma20,
        bbHigh: sma20 === null || sigma20 === null ? null : sma20 + 2 * sigma20,
        bbLow: sma20 === null || sigma20 === null ? null : sma20 - 2 * sigma20,
        rsi14: rsi[i],
        tenkan,
        kijun,
        spanA: tenkan !== null && kijun !== null ? (tenkan + kijun) / 2 : null,
        spanB,
        chikou: i >= 26 ? closes[i - 26] : null,
      };
    });

    // Shift cloud forward 26 sessions (standard Ichimoku displacement on daily bars).
    // Historical cells: cloud[i] shows span from i-26. Future cells: last 26 spans
    // project past the final bar so the leading edge of the cloud is visible.
    const cloud = rows.map((row, i) => {
      const src = i >= 26 ? rows[i - 26] : null;
      return {
        t: row.t,
        senkouA: src ? src.spanA : null,
        senkouB: src ? src.spanB : null,
        forward: false,
      };
    });
    const lastT = bars.at(-1)?.t || null;
    if (lastT && rows.length >= 26) {
      for (let k = 1; k <= 26; k++) {
        const src = rows[rows.length - 26 + (k - 1)];
        cloud.push({
          t: lastT + k * DAY,
          senkouA: src ? src.spanA : null,
          senkouB: src ? src.spanB : null,
          forward: true,
        });
      }
    }

    const readyIchimoku = bars.length >= 78;
    return {
      rows,
      cloud,
      meta: {
        count: bars.length,
        closeOnly,
        hasVolume,
        readyIchimoku,
        forwardMs: lastT && rows.length >= 26 ? 26 * DAY : 0,
        first: bars[0]?.t || null,
        last: bars.at(-1)?.t || null,
        notice: closeOnly
          ? 'Overlays use daily closes only where OHLC highs/lows were unavailable — educational, not Updata.'
          : 'Educational overlays from daily OHLC · not Updata multi-feed or Linton Price Targets.',
      },
    };
  }

  /** Compatibility shape used by Chart Indicators (v19). */
  function indicators(raw) {
    return compute(raw).rows;
  }

  function sliceVisible(pack, from, to) {
    if (!pack?.rows?.length) return { rows: [], cloud: [], meta: pack?.meta || null };
    const rows = pack.rows.filter((r) => r.t >= from && r.t <= to);
    const cloud = (pack.cloud || []).filter((r) => r.t >= from && r.t <= to);
    return { rows, cloud, meta: pack.meta };
  }

  const API = { compute, indicators, normaliseBars, sliceVisible, DAY };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.TaOverlays = API;
})(typeof window !== 'undefined' ? window : globalThis);
