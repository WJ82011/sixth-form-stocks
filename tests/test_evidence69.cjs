/* Offline wiring for one-page admissions evidence export. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');
const loader = fs.readFileSync(path.join(root, 'site/view-loader.js'), 'utf8');
const evidence = fs.readFileSync(path.join(root, 'site/evidence69.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'site/evidence69.css'), 'utf8');
const packJs = fs.readFileSync(path.join(root, 'site/pack59.js'), 'utf8');
const packPy = fs.readFileSync(path.join(root, 'pack59.py'), 'utf8');
const lab3 = fs.readFileSync(path.join(root, 'lab3.py'), 'utf8');

assert.match(html, /id="chart-export-evidence"/);
assert.match(html, /id="chart-print-evidence"/);
assert.match(html, /Evidence pack/);
assert.match(loader, /evidence69\.js\?v=6\.11\.0-evidence1/);
assert.match(loader, /evidence69\.css\?v=6\.11\.0-evidence1/);
assert.match(loader, /pack59\.js\?v=5\.9\.1-evidence1/);
assert.match(evidence, /admissions-evidence-v1/);
assert.match(evidence, /LIVE · CACHED|honestyHeader|toCsv|toHtml|exportAll/);
assert.match(evidence, /en-GB/);
assert.match(evidence, /Unavailable/);
assert.doesNotMatch(evidence, /finnhub_key|massive_key/);
assert.match(css, /evidence69-print-mode/);
assert.match(css, /border-radius:1[46]px/);
assert.match(packJs, /pack59-onepage/);
assert.match(packJs, /export=onepage/);
assert.match(packPy, /ONE_PAGE_METHOD = 'admissions-evidence-v1'/);
assert.match(packPy, /def build_one_page/);
assert.match(packPy, /def one_page_html/);
assert.match(packPy, /def one_page_csv/);
assert.match(lab3, /export in \('onepage'/);
assert.match(lab3, /action'\) in \('onepage'/);
assert.ok(!fs.existsSync(path.join(root, 'site/company-earnings-countdown.js')));

console.log('One-page evidence pack wiring OK');
