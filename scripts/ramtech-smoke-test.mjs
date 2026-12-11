import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const required = [
  'index.html', '404.html', 'product.html', 'track-order.html',
  'customer.html', 'support.html', 'admin.html', 'customer-ops.html',
  'assets/products/keyboard-usb.svg', 'assets/products/mouse-usb.svg',
  'assets/ramtech-growth-completion.js',
  'assets/ramtech-customer-engagement-stage6.js',
  'assets/ramtech-smart-commerce-dec11.js',
  'sw.js', 'manifest.webmanifest', 'CNAME'
];
let passed = 0;
for (const file of required) {
  assert.ok(fs.existsSync(path.join(root, file)), `Missing required RAM TECH file: ${file}`);
  passed++;
}

const cname = fs.readFileSync(path.join(root, 'CNAME'), 'utf8').trim();
assert.equal(cname, 'ramtak.ir', 'CNAME must remain bound to ramtak.ir');
passed++;

const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const firstSlide = index.match(/<article class="rt-slide is-active"[\s\S]*?<\/article>/)?.[0] || '';
assert.ok(firstSlide.includes('./assets/products/keyboard-usb.svg'), 'Hero keyboard must use the local optimized asset');
assert.ok(firstSlide.includes('./assets/products/mouse-usb.svg'), 'Hero mouse must use the local optimized asset');
assert.ok(!firstSlide.includes('rayanehonline.com'), 'Hero must not depend on the removed third-party image host');
passed++;

const notFound = fs.readFileSync(path.join(root, '404.html'), 'utf8');
assert.match(notFound, /name="robots" content="noindex,follow"/i, '404 page must remain excluded from indexing');
assert.match(notFound, /صفحه پیدا نشد|۴۰۴/, '404 page must remain branded and Persian');
passed++;

const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
assert.match(sw, /\/rest\/v1\//, 'Service worker must not cache Supabase REST API responses');
assert.match(sw, /\/functions\/v1\//, 'Service worker must not cache Supabase Edge Function responses');
assert.match(sw, /admin\.html/, 'Service worker must keep admin pages out of the offline shell');
passed++;

const htmlFiles = fs.readdirSync(root).filter(name => name.endsWith('.html'));
const broken = [];
const generatedAtDeploy = new Set(['assets/vendor/supabase-2.86.0.js']);
for (const file of htmlFiles) {
  const html = fs.readFileSync(path.join(root, file), 'utf8');
  const attrs = /\b(?:src|href)\s*=\s*(["'])(.*?)\1/gi;
  for (const match of html.matchAll(attrs)) {
    const raw = match[2].trim();
    if (!raw || raw.startsWith('#') || raw.startsWith('//') ||
        /^(?:data:|mailto:|tel:|javascript:|blob:)/i.test(raw) ||
        raw.includes('${') || raw.includes('{{') || raw.includes("'+") || raw.includes("+'")) continue;
    let url;
    try { url = new URL(raw, `https://ramtak.ir/${file}`); } catch { continue; }
    if (!['http:', 'https:'].includes(url.protocol) || url.hostname !== 'ramtak.ir') continue;
    let pathname;
    try { pathname = decodeURIComponent(url.pathname); } catch { pathname = url.pathname; }
    let target = path.join(root, pathname.replace(/^\/+/, ''));
    if (pathname.endsWith('/')) target = path.join(target, 'index.html');
    else if (fs.existsSync(target) && fs.statSync(target).isDirectory()) target = path.join(target, 'index.html');
    if (!fs.existsSync(target) && !generatedAtDeploy.has(path.relative(root, target))) broken.push(`${file} -> ${raw} (expected ${path.relative(root, target)})`);
  }
}
assert.deepEqual(broken, [], `Broken internal HTML links/assets:\\n${broken.join('\\n')}`);
passed += htmlFiles.length;

assert.match(index, /پرداخت آنلاین فعال نیست|پیش از تأیید فروشگاه وجهی واریز نکنید|هماهنگی پیش از پرداخت/,
  'Manual-payment and pre-confirmation messaging must remain visible in the storefront');
passed++;

console.log(`RAM TECH smoke tests passed: ${passed} checks across ${htmlFiles.length} HTML pages.`);
