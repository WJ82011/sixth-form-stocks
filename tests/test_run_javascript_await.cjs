'use strict';

/**
 * Regression: run_javascript.cjs must await module.exports promises, not only
 * globalThis.*TestResult handles. Delayed work must finish before PASS; a
 * rejected export must name the failing file and exit nonzero.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const runnerSrc = fs.readFileSync(path.join(__dirname, 'run_javascript.cjs'), 'utf8');

function writeRunner(dir) {
  // Point discovery at this temp folder (__dirname inside the copied runner).
  fs.writeFileSync(path.join(dir, 'run_javascript.cjs'), runnerSrc);
}

function runSuite(dir) {
  return spawnSync(process.execPath, [path.join(dir, 'run_javascript.cjs')], {
    encoding: 'utf8',
    cwd: root,
    env: process.env,
  });
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'md-js-runner-'));
try {
  writeRunner(tmp);

  // Delayed exported promise — marker must exist before PASS is printed.
  const marker = path.join(tmp, 'delayed-done.txt');
  fs.writeFileSync(
    path.join(tmp, 'test_delayed_export.cjs'),
    `'use strict';
const fs = require('node:fs');
module.exports = new Promise((resolve) => {
  setTimeout(() => {
    fs.writeFileSync(${JSON.stringify(marker)}, 'ok');
    console.log('delayed-work-finished');
    resolve(true);
  }, 80);
});
`
  );

  const delayed = runSuite(tmp);
  assert.equal(delayed.status, 0, delayed.stderr || delayed.stdout);
  const out = (delayed.stdout || '') + (delayed.stderr || '');
  assert.match(out, /PASS test_delayed_export\.cjs/);
  const passIdx = out.indexOf('PASS test_delayed_export.cjs');
  const doneIdx = out.indexOf('delayed-work-finished');
  assert.ok(doneIdx >= 0, 'delayed work must log completion');
  assert.ok(doneIdx < passIdx, 'delayed export must finish before PASS');
  assert.equal(fs.readFileSync(marker, 'utf8'), 'ok');

  // Rejected exported promise — FAIL names the file and exits nonzero.
  fs.unlinkSync(path.join(tmp, 'test_delayed_export.cjs'));
  fs.writeFileSync(
    path.join(tmp, 'test_rejected_export.cjs'),
    `'use strict';
module.exports = Promise.reject(new Error('intentional exported rejection'));
`
  );
  const rejected = runSuite(tmp);
  assert.notEqual(rejected.status, 0, 'rejected export must fail the suite');
  const failOut = (rejected.stdout || '') + (rejected.stderr || '');
  assert.match(failOut, /FAIL test_rejected_export\.cjs/);
  assert.match(failOut, /intentional exported rejection/);
  assert.match(failOut, /1 JavaScript test file\(s\) failed/);

  console.log('run_javascript await: delayed export before PASS + rejected export FAIL naming passed');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
