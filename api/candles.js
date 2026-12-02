/**
 * GET /api/candles?symbol=AAPL&resolution=D&from=&to=
 * Thin Vercel serverless proxy — Finnhub stock/candle when entitled, else Massive
 * Stocks Basic daily aggregates, else labelled snapshot dailyBars.
 */
'use strict';

const { createVercelHandler } = require('../lib/candles-api');

module.exports = createVercelHandler('candles');