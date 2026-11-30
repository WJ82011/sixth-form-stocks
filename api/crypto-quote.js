/**
 * GET /api/crypto-quote?product=BTC-USD
 * Thin Vercel serverless proxy — Coinbase REST first, Finnhub fallback, DEMO snapshot last.
 */
'use strict';

const { createVercelHandler } = require('../lib/crypto-api');

module.exports = createVercelHandler('quote');
