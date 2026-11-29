const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const designSrc = fs.readFileSync(path.join(root, 'site/design.js'), 'utf8');
const lookSrc = fs.readFileSync(path.join(root, 'site/look43.js'), 'utf8');

assert.match(designSrc, /ArrowLeft/);
assert.match(designSrc, /ArrowRight/);
assert.match(designSrc, /Home/);
assert.match(designSrc, /End/);
assert.match(designSrc, /button\.tabIndex=current\?0:-1/);
assert.match(designSrc, /focusButtons\.forEach\(button=>\{/);

assert.match(lookSrc, /look43-watch-link/);
assert.match(lookSrc, /<th scope="row"><button type="button" class="look43-watch-link"/);

console.log('PASS admissions accessibility guards');
