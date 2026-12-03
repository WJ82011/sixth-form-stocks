/**
 * GET /api/movers
 * LIVE · CACHED 1m/1y movers via Massive grouped daily aggregates when
 * MASSIVE_API_KEY is set; otherwise labelled SNAPSHOT with as-of date.
 */
'use strict';

const { createVercelHandler } = require('../lib/movers-api');

module.exports = createVercelHandler();
