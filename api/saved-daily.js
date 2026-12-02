/**
 * GET /api/saved-daily?symbol=AAPL&from=&to=
 * Public host: bundled snapshot daily bars only (no provider fetch).
 */
'use strict';

const { createVercelHandler } = require('../lib/candles-api');

module.exports = createVercelHandler('saved-daily');