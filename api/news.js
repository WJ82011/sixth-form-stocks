/**
 * GET /api/news?symbol=AAPL
 * Thin Vercel serverless proxy — Finnhub key from server env only.
 * Snapshot news fallback when key missing / provider errors.
 */
'use strict';

const { createVercelHandler } = require('../lib/news-api');

module.exports = createVercelHandler();
