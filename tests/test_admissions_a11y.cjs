const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const designSrc = fs.readFileSync(path.join(root, 'site/design.js'), 'utf8');
const lookSrc = fs.readFileSync(path.join(root, 'site/look43.js'), 'utf8');
const deskSrc = fs.readFileSync(path.join(root, 'site/desk.js'), 'utf8');
const modernSrc = fs.readFileSync(path.join(root, 'site/modern.css'), 'utf8');
const indexSrc = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8');

assert.match(designSrc, /ArrowLeft/);
assert.match(designSrc, /ArrowRight/);
assert.match(designSrc, /Home/);
assert.match(designSrc, /End/);
assert.match(designSrc, /button\.tabIndex=current\?0:-1/);
assert.match(designSrc, /focusButtons\.forEach\(button=>\{/);

assert.match(lookSrc, /look43-watch-link/);
assert.match(lookSrc, /<th scope="row"><button type="button" class="look43-watch-link"/);
assert.match(lookSrc, /insertBefore\(rail/);
assert.match(lookSrc, /insertBefore\(top/);
assert.match(lookSrc, /aria-label="Market Desk home"/);

assert.match(deskSrc, /aria-hidden','true'/);
assert.match(deskSrc, /aria-describedby',caption\.id\+' desk-range-hint'/);
assert.match(modernSrc, /translate\(-50%/);
assert.match(indexSrc, /h2 id="overview-chart-name"/);
assert.match(indexSrc, /class="skip-link"/);

console.log('PASS admissions accessibility guards');
