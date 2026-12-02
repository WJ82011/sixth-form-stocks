/**
 * GET /api/candles?symbol=AAPL&resolution=D&from=&to=
 * Thin Vercel serverless proxy — Finnhub stock/candle with snapshot fallback.
 */
'use strict';

const { createVercelHandler } = require('../lib/candles-api');

module.exports = createVercelHandler('candles');