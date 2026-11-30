'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const site = path.join(root, 'site');
const { handleCryptoRequest } = require(path.join(root, 'lib/crypto-api'));
const { handleQuotesRequest } = require(path.join(root, 'lib/quotes-api'));

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

async function sendJson(res, result) {
  res.writeHead(result.statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(result.body));
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://127.0.0.1:8791');
    const p = url.pathname;
    if (p === '/api/crypto-quote' || p === '/api/v3/crypto-quote') {
      return sendJson(
        res,
        await handleCryptoRequest({
          mode: 'quote',
          query: Object.fromEntries(url.searchParams),
          env: process.env,
          cwd: root,
        })
      );
    }
    if (p === '/api/crypto-chart' || p === '/api/v3/crypto-chart') {
      return sendJson(
        res,
        await handleCryptoRequest({
          mode: 'chart',
          query: Object.fromEntries(url.searchParams),
          env: process.env,
          cwd: root,
        })
      );
    }
    if (p === '/api/crypto-board' || p === '/api/v3/crypto-board') {
      return sendJson(
        res,
        await handleCryptoRequest({
          mode: 'board',
          query: Object.fromEntries(url.searchParams),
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
          query: Object.fromEntries(url.searchParams),
          env: process.env,
          cwd: root,
        })
      );
    }
    let filePath = path.join(site, p === '/' ? 'index.html' : decodeURIComponent(p));
    if (!filePath.startsWith(site)) {
      res.writeHead(403);
      return res.end('forbidden');
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404);
      return res.end('missing');
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(filePath).pipe(res);
  } catch (error) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: String(error.message || error), demoMode: true }));
  }
});

server.listen(8791, '127.0.0.1', () => {
  console.log('crypto verify on http://127.0.0.1:8791/?demo=1');
});
