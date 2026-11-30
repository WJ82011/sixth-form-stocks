/**
 * GET /api/crypto-board
 * Thin Vercel serverless proxy — live spot marks for the admissions crypto shortlist.
 */
'use strict';

const { createVercelHandler } = require('../lib/crypto-api');

module.exports = createVercelHandler('board');
