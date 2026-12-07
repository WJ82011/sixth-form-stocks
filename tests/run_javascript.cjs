/* No packages or provider calls. Node.js optional; Python app does not need it. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

async function main() {
  const files = fs.readdirSync(__dirname).filter((n) => /^test_.*\.cjs$/.test(n)).sort();
  let failed = 0;
  const originalExit = process.exit;
  for (const file of files) {
    const before = new Map(Object.entries(globalThis));
    process.exit = (code) => {
      const err = new Error('process.exit(' + code + ') from ' + file);
      err.exitCode = code == null ? 0 : code;
      throw err;
    };
    try {
      const exported = require(path.join(__dirname, file));
      const jobs = Object.entries(globalThis)
        .filter(([k, v]) => v && typeof v.then === 'function' && before.get(k) !== v)
        .map(([, v]) => v);
      // Also await a Promise returned directly from module.exports (common async IIFE pattern).
      if (exported && typeof exported.then === 'function') jobs.push(exported);
      await Promise.all(jobs);
      console.log('PASS ' + file);
    } catch (error) {
      failed += 1;
      console.error('FAIL ' + file);
      console.error(error && error.stack ? error.stack : error);
    } finally {
      process.exit = originalExit;
      // Clear require cache so later files do not reuse a poisoned module graph.
      try {
        delete require.cache[require.resolve(path.join(__dirname, file))];
      } catch {
        /* ignore */
      }
    }
  }
  if (failed) {
    console.error(failed + ' JavaScript test file(s) failed of ' + files.length + '.');
    originalExit(1);
  }
  console.log(files.length + ' JavaScript test files passed.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
