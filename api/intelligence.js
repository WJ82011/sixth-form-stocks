/**
 * GET /api/intelligence?symbol=AAPL
 * Thin Vercel serverless — DEMO snapshot intelligence with low/high filled in.
 */
'use strict';

const { createVercelHandler } = require('../lib/intelligence-api');

module.exports = createVercelHandler();
