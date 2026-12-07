'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const loader = fs.readFileSync(path.join(root, 'site/view-loader.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');

function bootBlock(kind) {
  const re =
    kind === 'scripts'
      ? /const BOOT_SCRIPTS = \[([\s\S]*?)\];/
      : /const BOOT_STYLES = \[([\s\S]*?)\];/;
  const block = loader.match(re);
  assert.ok(block, 'BOOT_' + kind + ' missing');
  return block[1];
}

const bootScripts = bootBlock('scripts');
const bootStyles = bootBlock('styles');

for (const name of ['practice67.js', 'replay43.js', 'overview60.js', 'events42.js']) {
  assert.doesNotMatch(bootScripts, new RegExp(name.replace('.', '\\.')), name + ' must leave BOOT_SCRIPTS');
}

assert.match(loader, /'heatmap-coverage':\s*\{[\s\S]*overview60\.js/);
assert.match(loader, /heatmap:\s*\['heatmap',\s*'heatmap-coverage'\]/);
assert.match(loader, /tape:\s*\{[\s\S]*replay43\.js[\s\S]*practice67\.js/);
assert.match(loader, /company:\s*\{[\s\S]*events42\.js/);
assert.match(loader, /loadBundle\('heatmap'\)/);
assert.doesNotMatch(loader, /loadBundle\('heatmap-coverage'\)/);

// New cache tags — must not keep #107 boot URLs (warm cache would remount-fail).
assert.match(loader, /overview60\.js\?v=6\.11\.5-p4/);
assert.match(loader, /replay43\.js\?v=6\.11\.5-p4/);
assert.match(loader, /practice67\.js\?v=6\.11\.5-p4/);
assert.match(loader, /events42\.js\?v=6\.11\.5-p4/);
assert.doesNotMatch(loader, /overview60\.js\?v=6\.0\.0b/);
assert.doesNotMatch(loader, /replay43\.js\?v=6\.7\.0/);
assert.doesNotMatch(loader, /practice67\.js\?v=6\.7\.0/);
assert.doesNotMatch(loader, /events42\.js\?v=6\.11\.1-earn1/);

assert.match(bootScripts, /look43\.js/);
assert.match(bootScripts, /chart43\.js/);
assert.match(bootScripts, /evidence69\.js/);
assert.match(bootScripts, /annotate60\.js/);
assert.match(bootScripts, /shell43\.js/);

// index already ships these — boot must not re-queue with a different ?v=
assert.match(index, /pro-dashboard\.css\?v=/);
assert.match(index, /ta-desk\.css\?v=/);
assert.doesNotMatch(bootStyles, /pro-dashboard\.css/);
assert.doesNotMatch(bootStyles, /ta-desk\.css/);

assert.match(fs.readFileSync(path.join(root, 'site/practice67.js'), 'utf8'), /ready\(mount\)/);
assert.match(fs.readFileSync(path.join(root, 'site/replay43.js'), 'utf8'), /ready\(mount\)/);
assert.match(fs.readFileSync(path.join(root, 'site/overview60.js'), 'utf8'), /ready\(wireViewHook\)/);
assert.match(fs.readFileSync(path.join(root, 'site/events42.js'), 'utf8'), /ready\(bind\)/);

console.log('PASS phase4 boot trim: deferred view modules + no duplicate index CSS in BOOT_STYLES');
