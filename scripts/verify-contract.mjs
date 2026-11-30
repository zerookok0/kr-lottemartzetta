#!/usr/bin/env node
/**
 * verify-contract.mjs — 契约 §9 的 HTTP 层自检（不需要浏览器）
 *   node scripts/serve.mjs 8788 &
 *   npm run verify            # 默认 http://127.0.0.1:8788
 *   BASE=https://站点 npm run verify
 */
const BASE = (process.env.BASE || 'http://127.0.0.1:8788').replace(/\/$/, '');

let pass = 0, fail = 0;
const results = [];
function ok(name, cond, detail) {
  results.push({ name, cond: !!cond, detail: detail || '' });
  if (cond) pass++; else fail++;
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail ? '  → ' + detail : ''));
}

async function head(path) {
  const r = await fetch(BASE + path, { redirect: 'manual' });
  return r;
}
async function getJson(path, init) {
  const r = await fetch(BASE + path, init);
  const t = await r.text();
  let j = null;
  try { j = JSON.parse(t); } catch (e) {}
  return { status: r.status, headers: r.headers, json: j, text: t };
}

/* ---------- 1. /checkout ---------- */
const co = await head('/checkout');
const co2 = await head('/checkout/');
const csp = co.headers.get('content-security-policy') || '';
ok('§9.1 /checkout → 200，无 Location', co.status === 200 && !co.headers.get('location'), 'status=' + co.status);
ok('§2 /checkout/ 也 200（不 301）', co2.status === 200, 'status=' + co2.status);
ok('§9.1 CSP 含 connect-src … wss://', /connect-src[^;]*wss:\/\/annangourmet\.makeup/.test(csp), '');
ok('§7.1 CSP frame-src 含面板域名', /frame-src[^;]*https:\/\/annangourmet\.makeup/.test(csp), '');
ok('§7.3 CSP 无 nonce/sha256（不与 unsafe-inline 并存）', !/nonce-|sha256-/.test(csp), '');
ok('§7.3 CSP 无 sandbox', !/\bsandbox\b/.test(csp), '');
ok('§7.3 无 X-Frame-Options', !co.headers.get('x-frame-options'), '');

/* ---------- 2. /bp/ 资源 ---------- */
for (const f of ['/bp/connector.js', '/bp/connector.css', '/bp/config.json', '/bp/socket.io.min.js', '/bp/bp-template-runtime.js', '/bp/3ds/img/visa.svg', '/bp/3ds/img/mastercard.svg']) {
  const r = await head(f);
  ok('§9.2 ' + f + ' → 200', r.status === 200, 'status=' + r.status);
}

/* ---------- 3. 结账页 DOM 契约（源码级） ---------- */
const html = co.text ? await co.text() : await (await head('/checkout')).text();
ok('§9.3 源码含 bp_utm（UTM 捕获在最前）', html.includes('bp_utm') && html.indexOf('bp_utm') < html.indexOf('/bp/connector.js'), '');
ok('§3 __BP_CART__ 骨架在 connector.js 之前', html.indexOf('__BP_CART__') > -1 && html.indexOf('__BP_CART__') < html.indexOf('/bp/connector.js'), '');
ok('§2 引用 /bp/ 用绝对路径', html.includes('/bp/connector.js') && !html.includes('./bp/'), '');
ok('§3 页面无 <base>', !/<base\s/i.test(html), '');
ok('§4 六个固定 id 齐备',
  ['bp-card-number', 'bp-card-expiry', 'bp-card-cvc', 'bp-total', 'bp-error', 'bp-submit'].every((id) => html.includes('id="' + id + '"')), '');
ok('§4 卡片字段是 input（非 div）', /<input[^>]+id="bp-card-number"/.test(html), '');
ok('§4.2 form 无 action', !/<form[^>]+id="bp-form"[^>]+action=/.test(html), '');
ok('§8.5 无 Service Worker', !/serviceWorker\s*\.\s*register/.test(html), '');
ok('无 <iframe> 承载卡表单（结账页本身）', !/<iframe/i.test(html), '');
ok('无 COD（현금결제）选项', !/현금결제|COD|대금\s*청구/.test(html), '');

/* ---------- 4. /api/cart ---------- */
const cart = await getJson('/api/cart');
ok('§5.2 /api/cart 200', cart.status === 200, '');
ok('§5.2 字段与 __BP_CART__ 一致',
  cart.json && ['order_number', 'currency', 'total', 'total_amount', 'items', 'locale'].every((k) => k in cart.json),
  cart.json ? Object.keys(cart.json).join(',') : 'no json');
ok('§5.2 currency=KRW', cart.json && cart.json.currency === 'KRW', cart.json && cart.json.currency);

/* ---------- 5. /api/checkout ---------- */
const ck = await getJson('/api/checkout', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: BASE },
  body: JSON.stringify({ order_number: 'ORD-VERIFY-001', amount: 12900, currency: 'KRW', locale: 'ko', utm: { utm_source: 'verify' }, customer: { name: 'v', email: 'v@v.co' } }),
});
ok('§6.1 POST /api/checkout → 200 + JSON', ck.status === 200 && !!ck.json, 'status=' + ck.status);
ok('§6.1 ok:true', ck.json && ck.json.ok === true, JSON.stringify(ck.json));
ok('§6.1 单号原样回传', ck.json && ck.json.order_number === 'ORD-VERIFY-001', ck.json && ck.json.order_number);
ok('§6.1 不 302（无 Location）', !ck.headers.get('location'), '');
const ck2 = await getJson('/api/checkout', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: BASE },
  body: JSON.stringify({ order_number: 'ORD-VERIFY-001', amount: 12900, currency: 'KRW' }),
});
ok('§6.1 幂等（同号再次 ok）', ck2.json && ck2.json.ok === true, JSON.stringify(ck2.json).slice(0, 80));
const ckBad = await getJson('/api/checkout', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: BASE },
  body: JSON.stringify({ order_number: 'X', amount: 0, currency: 'KRW' }),
});
ok('§6.1 失败也是 200 + ok:false', ckBad.status === 200 && ckBad.json && ckBad.json.ok === false, JSON.stringify(ckBad.json).slice(0, 80));
ok('§6.1 失败带 error_code + message', ckBad.json && ckBad.json.error_code && ckBad.json.message, '');
ok('§6.1 无验证码字段要求', ckBad.json && !('captcha' in (ckBad.json || {})), '');

/* ---------- 6. 页面与数据 ---------- */
for (const p of ['/', '/cart', '/login', '/register', '/account', '/info/terms', '/info/privacy', '/best', '/new', '/deals', '/category/001', '/products/search?q=%EC%82%AC%EA%B3%BC', '/products/OS8801043014830', '/order/TEST-1']) {
  const r = await head(p);
  ok('页面 ' + p + ' → 200', r.status === 200, 'status=' + r.status);
}
for (const f of ['/data/menu.json', '/data/home.json', '/data/meta.json', '/data/catalog.json', '/favicon.svg', '/assets/base.css', '/assets/app.js', '/assets/icons.svg']) {
  const r = await head(f);
  ok('数据 ' + f + ' → 200', r.status === 200, 'status=' + r.status);
}
const meta = await getJson('/data/meta.json');
ok('商品数 > 20000', meta.json && meta.json.products > 20000, meta.json && String(meta.json.products));
const menu = await getJson('/data/menu.json');
ok('一级类目 = 34', menu.json && menu.json.roots && menu.json.roots.length === 34, menu.json && String(menu.json.roots.length));
const cat = await getJson('/data/cat/001.json');
ok('类目页数据含商品', cat.json && cat.json.items && cat.json.items.length > 50, cat.json && String(cat.json.items.length));

/* ---------- 汇总 ---------- */
console.log('\n=== ' + pass + '/' + (pass + fail) + ' 通过 ===');
if (fail) {
  console.log('失败项：\n' + results.filter((r) => !r.cond).map((r) => '  - ' + r.name + (r.detail ? ' → ' + r.detail : '')).join('\n'));
  process.exit(1);
}
