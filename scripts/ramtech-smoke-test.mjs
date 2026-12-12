import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const required = [
  'index.html', '404.html', 'product.html', 'track-order.html',
  'customer.html', 'support.html', 'admin.html', 'customer-ops.html',
  'assets/products/keyboard-usb.svg', 'assets/products/mouse-usb.svg',
  'assets/ramtech-growth-completion.js',
  'assets/ramtech-taste-royal-silver-dec12.css',
  'assets/ramtech-taste-product-experience-dec12.css', 'assets/ramtech-product-detail-stage3.css',
  'assets/ramtech-premium-retail-template-v1.css',
  'assets/ramtech-customer-engagement-stage6.js',
  'assets/ramtech-smart-commerce-dec11.js',
  'supabase/functions/create-store-order/index.ts',
  'supabase/migrations/20261211140445_add_ramtech_turnstile_secret_access.sql',
  'supabase/migrations/20261211142500_add_ramtech_order_ip_rate_limit.sql',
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

const tasteCss = fs.readFileSync(path.join(root, 'assets/ramtech-taste-royal-silver-dec12.css'), 'utf8');
assert.match(index, /ramtech-taste-royal-silver-dec12\.css\?v=1/, 'Taste visual layer must be loaded after existing storefront styles');
const productTasteCss = fs.readFileSync(path.join(root, 'assets/ramtech-taste-product-experience-dec12.css'), 'utf8');
assert.match(index, /ramtech-taste-product-experience-dec12\.css\?v=1/);
assert.match(fs.readFileSync(path.join(root, 'product.html'), 'utf8'), /ramtech-taste-product-experience-dec12\.css\?v=1/);
assert.match(productTasteCss, /#productGrid \.product \.product-actions/);
const productDetailStage3 = fs.readFileSync(path.join(root, 'assets/ramtech-product-detail-stage3.css'), 'utf8');
const productPage = fs.readFileSync(path.join(root, 'product.html'), 'utf8');
assert.ok(productPage.includes('ramtech-product-detail-stage3.css?v=1'));
assert.match(productPage, /id=\"viewerPrev\"/);
assert.match(productPage, /id=\"viewerNext\"/);
assert.match(productPage, /setGalleryImage\(Number\(b\.dataset\.galleryIndex\)\)/);
assert.match(productPage, /aria-pressed/);
assert.match(productPage, /ArrowLeft/);
assert.match(productDetailStage3, /\.viewer-nav/);
assert.match(productDetailStage3, /prefers-reduced-motion/);
assert.match(productTasteCss, /prefers-reduced-motion/);
assert.match(tasteCss, /--rt-taste-graphite/);
assert.match(tasteCss, /--rt-taste-silver/);
assert.match(tasteCss, /--rt-taste-gold/);
assert.match(tasteCss, /prefers-reduced-motion/);
assert.doesNotMatch(tasteCss, /#productGrid\s*\{[^}]*display\s*:\s*none/i, 'Taste layer must not hide the product catalog');
passed += 10;

const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
assert.match(sw, /\/rest\/v1\//, 'Service worker must not cache Supabase REST API responses');
assert.match(sw, /\/functions\/v1\//, 'Service worker must not cache Supabase Edge Function responses');
assert.match(sw, /admin\.html/, 'Service worker must keep admin pages out of the offline shell');
assert.match(sw, /ramtech-shell-v\d+/, 'Service worker must use a versioned cache so updated storefront assets are refreshed');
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


const orderFunction = fs.readFileSync(path.join(root, 'supabase/functions/create-store-order/index.ts'), 'utf8');
assert.ok(index.includes('id="ramtechTurnstile"'), 'Checkout must provide a container for the Turnstile widget');
assert.ok(index.includes('action: "ramtech_order"'), 'Checkout widget must use the expected action');
assert.ok(index.includes('render=explicit&onload=ramTechTurnstileApiReady'), 'Turnstile must initialize explicitly after the hidden checkout form opens');
assert.ok(index.includes('window.renderRamTechTurnstile?.()'), 'Opening checkout must render the hidden-form challenge');
assert.match(index, /turnstile_token:turnstileToken/, 'Checkout must send the verification token');
assert.ok(orderFunction.includes('https://challenges.cloudflare.com/turnstile/v0/siteverify'), 'Order function must validate Turnstile server-side');
assert.match(orderFunction, /get_ramtech_turnstile_secret/, 'Order function must retrieve its secret from the restricted Vault accessor');
assert.ok(orderFunction.includes('allowedTurnstileHostnames.has(verification.hostname)'), 'Order function must validate the widget hostname for the apex, www, and approved preview host');
assert.ok(orderFunction.includes('Access-Control-Allow-Origin'), 'Order function must return CORS for the actual approved request origin');
assert.ok(orderFunction.includes('verification.action !== "ramtech_order"'), 'Order function must validate the widget action');
assert.doesNotMatch(orderFunction, /0x4AAAAAAGq3ESgaA1aHeu9o/, 'Secret credentials must never be committed to source');
assert.match(orderFunction, /consume_ramtech_order_ip_attempt/, 'Order function must call the atomic per-IP limiter');
assert.match(orderFunction, /name: "HMAC"/, 'IP fingerprints must be keyed and must not store raw IP addresses');
assert.match(orderFunction, /status: 429/, 'Order function must return HTTP 429 when the IP limit is exceeded');
assert.match(orderFunction, /Retry-After/, 'Rate-limit responses must tell clients when to retry');
assert.match(orderFunction, /cf-connecting-ip.*x-real-ip/s, 'Only proxy-provided IP headers may be used for rate limiting');
assert.match(orderFunction, /Guest order blocked: trusted client IP header unavailable/, 'Checkout must fail closed when no trusted IP header is present');
assert.match(orderFunction, /status: 503,\s*headers: corsHeaders\s*\}\);\s*\}/, 'Missing trusted IP must return a temporary-unavailable response');
assert.doesNotMatch(orderFunction, /Guest order IP rate limit skipped/, 'Missing IP must never silently bypass rate limiting');
passed += 19;


const premiumRetail = fs.readFileSync(path.join(root, 'assets/ramtech-premium-retail-template-v1.css'), 'utf8');
assert.ok(index.includes('ramtech-premium-retail-template-v1.css?v=1'), 'Premium retail template must be loaded on the homepage');
assert.ok(index.includes('<body class="rt-premium-retail-v1">'), 'Premium retail template must be enabled on the homepage');
assert.ok(index.indexOf('catalog-search-wrap') < index.indexOf('</header>'), 'Product search must be integrated into the main storefront header');
assert.ok(index.includes('rt-home-service-rail') && index.includes('rt-home-promo-grid'), 'Homepage must include retail service rail and promotional category tiles');
assert.ok(premiumRetail.includes('#productGrid{display:grid;grid-template-columns:repeat(4'), 'Desktop catalog must use a structured product grid');
assert.ok(index.includes('https://rubika.ir/RamTechShopBot'), 'Existing Rubika support contact must remain available');
assert.ok(index.includes('در حال حاضر درگاه آنلاین فعال نیست'), 'Existing manual-payment guidance must remain intact');
assert.ok(index.includes('id="cartBtn"') && index.includes('id="checkoutForm"'), 'Existing cart/checkout entry points must remain in the homepage');
assert.ok(fs.readFileSync(path.join(root, 'assets/ramtech-stage12-catalog.js'), 'utf8').includes("querySelector('#products .toolbar')"), 'Dynamic catalog filters must mount inside the product catalog');
assert.ok(!premiumRetail.includes('#checkout') && !premiumRetail.includes('rubika'), 'Premium retail CSS must not target payment or Rubika integrations');
assert.match(premiumRetail, /#products \.rt-price-filter\{\s*display:none!important/ , 'Legacy duplicate price controls must be visually consolidated while their DOM hooks remain intact');
assert.match(premiumRetail, /#productGrid \.product\{\s*display:flex;flex-direction:column/, 'Product cards must keep aligned action areas');
assert.match(premiumRetail, /focus-visible/, 'Keyboard focus must remain clearly visible in the new storefront');
passed += 13;


if (process.env.RAMTECH_PREVIEW === '1') {
  assert.match(index, /name="robots" content="noindex,nofollow,noarchive"/i, 'Preview must remain excluded from search indexing');
  assert.match(index, /<link rel="canonical" href="https:\/\/ramtech-premium-preview\.onrender\.com\/">/, 'Preview canonical must not point at production');
  assert.match(index, /<meta property="og:url" content="https:\/\/ramtech-premium-preview\.onrender\.com\/">/, 'Preview Open Graph URL must not point at production');
  assert.match(index, /id="ramtech-preview-notice"/, 'Preview-only notice must be visible in the document');
  assert.match(index, /id="ramtech-preview-guard"/, 'Preview-only order guard must be installed');
  assert.match(index, /e\.target\.id==='checkoutForm'/, 'Preview must block checkout form submission in capture phase');
  assert.match(index, /button\.disabled=true/, 'Preview must disable the order-submit button');
  passed += 7;
}

console.log(`RAM TECH smoke tests passed: ${passed} checks across ${htmlFiles.length} HTML pages.`);
