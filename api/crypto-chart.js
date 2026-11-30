/**
 * GET /api/crypto-chart?product=BTC-USD&range=1D
 * Thin Vercel serverless proxy — Coinbase REST candles with labelled DEMO fallback.
 */
'use strict';

const { createVercelHandler } = require('../lib/crypto-api');

module.exports = createVercelHandler('chart');
