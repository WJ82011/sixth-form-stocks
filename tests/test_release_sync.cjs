/* Phase 1 — release stamp + boot asset existence. */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'server.py'), 'utf8');
const release = fs.readFileSync(path.join(root, 'site/release.js'), 'utf8');
const loader = fs.readFileSync(path.join(root, 'site/view-loader.js'), 'utf8');

const serverVersion = (server.match(/VERSION\s*=\s*'([^']+)'/) || [])[1];
const releaseVersion = (release.match(/const version = '([^']+)'/) || [])[1];
assert.ok(serverVersion, 'server.py VERSION missing');
assert.ok(releaseVersion, 'release.js version missing');
assert.equal(serverVersion, releaseVersion, 'server.py VERSION must match site/release.js');

function listBootPaths(kind) {
  const re =
    kind === 'scripts'
      ? /const BOOT_SCRIPTS = \[([\s\S]*?)\];/
      : /const BOOT_STYLES = \[([\s\S]*?)\];/;
  const block = loader.match(re);
  assert.ok(block, `BOOT_${kind.toUpperCase()} missing`);
  return [...block[1].matchAll(/'(\/[^'?]+)/g)].map((m) => m[1]);
}

for (const rel of [...listBootPaths('scripts'), ...listBootPaths('styles')]) {
  const file = path.join(root, 'site', rel.replace(/^\//, ''));
  assert.ok(fs.existsSync(file), 'missing boot asset ' + rel);
}

console.log('PASS release sync ' + releaseVersion + ' · boot assets present');
