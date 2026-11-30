/**
 * GET|POST /api/ask48  (also /api/v3/ask48 via vercel.json rewrite)
 * Thin Vercel serverless — DEMO snapshot answers for the Intelligence assistant.
 * With outputDirectory "site", root api/* still deploys as serverless; the rewrite
 * maps the Mac /api/v3/ask48 path onto this function so public Ask is not a 404.
 */
'use strict';

const { createVercelHandler } = require('../lib/ask48-api');

module.exports = createVercelHandler();
