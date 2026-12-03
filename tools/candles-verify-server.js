'use strict';
/**
 * Local admissions proof host: site/ + /api/candles + /api/quotes.
 * Uses process env keys only — never logs secret values.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const site = path.join(root, 'site');
const { handleCandlesRequest } = require(path.join(root, 'lib/candles-api'));
const { handleQuotesRequest } = require(path.join(root, 'lib/quotes-api'));
const { handleMoversRequest } = require(path.join(root, 'lib/movers-api'));
const { handleIntelligenceRequest } = require(path.join(root, 'lib/intelligence-api'));

const PORT = Number(process.env.PORT || 8792);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

async function sendJson(res, result) {
  res.writeHead(result.statusCode || 200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(result.body));
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
    const p = url.pathname;
    const query = Object.fromEntries(url.searchParams);
    if (p === '/api/candles' || p === '/api/saved-daily') {
      return sendJson(
        res,
        await handleCandlesRequest({
          mode: p.endsWith('saved-daily') ? 'saved-daily' : 'candles',
          query,
          env: process.env,
          cwd: root,
        })
      );
    }
    if (p === '/api/quotes' || p === '/api/quote') {
      return sendJson(
        res,
        await handleQuotesRequest({
          mode: p.endsWith('quote') ? 'quote' : 'quotes',
          query,
          env: process.env,
          cwd: root,
        })
      );
    }
    if (p === '/api/movers' || p === '/api/v3/movers') {
      return sendJson(res, await handleMoversRequest({ query, env: process.env, cwd: root }));
    }
    if (p === '/api/intelligence') {
      return sendJson(res, await handleIntelligenceRequest({ query, env: process.env, cwd: root }));
    }
    if (p === '/api/v3/forecast61') {
      // Minimal live-anchored DEMO forecast for local proof hosts.
      const snap = JSON.parse(fs.readFileSync(path.join(site, 'demo/snapshot.json'), 'utf8'));
      const sym = String(query.symbol || 'AAPL').toUpperCase();
      const packet = snap.forecasts?.[sym];
      if (!packet) {
        return sendJson(res, {
          statusCode: 200,
          body: { symbol: sym, status: 'withheld', rows: [], demoMode: true, notice: 'No forecast packet.' },
        });
      }
      const to = Math.floor(Date.now() / 1000);
      const from = to - 400 * 86400;
      const candles = await handleCandlesRequest({
        mode: 'candles',
        query: { symbol: sym, resolution: 'D', from: String(from), to: String(to) },
        env: process.env,
        cwd: root,
      });
      const body = candles.body || {};
      if (body.live === true && body.candles?.c?.length) {
        const last = Number(body.candles.c.at(-1));
        const lastSec = Number(body.candles.t.at(-1));
        const anchorDate = new Date(lastSec * 1000).toISOString().slice(0, 10);
        const base = Number(packet.rows?.find((r) => Number(r.day) === 0)?.price) || last;
        const scale = base > 0 ? last / base : 1;
        return sendJson(res, {
          statusCode: 200,
          body: {
            ...packet,
            symbol: sym,
            demoMode: true,
            anchorDate,
            rows: (packet.rows || []).map((row) => ({
              ...row,
              price: Number(row.price) * scale,
              low: Number(row.low) * scale,
              high: Number(row.high) * scale,
            })),
            label: 'DEMO · anchored to LIVE · CACHED Massive last close',
            notice: `DEMO chronological model · purple path anchored to LIVE · CACHED Massive last close ${anchorDate}.`,
          },
        });
      }
      return sendJson(res, { statusCode: 200, body: { ...packet, symbol: sym, demoMode: true } });
    }
    if (p === '/api/status') {
      return sendJson(res, {
        statusCode: 200,
        body: {
          configured: Boolean(process.env.FINNHUB_API_KEY),
          massive_configured: Boolean(process.env.MASSIVE_API_KEY || process.env.POLYGON_API_KEY),
          api_used_last_60s: 0,
          api_budget: 48,
          backgroundCollector: false,
          demoMode: true,
        },
      });
    }
    let filePath = path.join(site, p === '/' ? 'index.html' : decodeURIComponent(p));
    if (!filePath.startsWith(site)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(site, 'index.html');
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: String(err && err.message), demoMode: true }));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`candles-verify-server on http://127.0.0.1:${PORT}`);
  console.log(
    'keys:',
    `FINNHUB=${Boolean(process.env.FINNHUB_API_KEY)}`,
    `MASSIVE=${Boolean(process.env.MASSIVE_API_KEY || process.env.POLYGON_API_KEY)}`
  );
});
