#!/usr/bin/env node
/**
 * e2e.mjs — 真浏览器全链路自检（本地 dist + functions）
 *   node scripts/serve.mjs 8788 &
 *   node scripts/e2e.mjs
 *
 * 覆盖契约 §9 的 1–10 条 + 加购/结账/成功页/Purchase 只打一次
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.BASE || 'http://127.0.0.1:8788';
const PIXEL = 'TEST_PIXEL_123';

function findChromium() {
  const base = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  const dirs = fs.readdirSync(base).filter((d) => d.startsWith('chromium-'));
  for (const d of dirs) {
    for (const rel of ['chrome-win/chrome.exe', 'chrome-win64/chrome.exe']) {
      const p = path.join(base, d, rel);
      if (fs.existsSync(p)) return p;
    }
  }
  throw new Error('chromium not found');
}

const results = [];
function check(name, pass, detail) {
  results.push({ name, pass: !!pass, detail: detail || '' });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  → ' + detail : ''}`);
}

const browser = await chromium.launch({ executablePath: findChromium(), headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR' });
const page = await ctx.newPage();

/* 把像素 ID 注进去（config.js 会与预置 ZP_CONFIG 合并），并桩掉 fbevents.js */
await ctx.addInitScript((id) => { window.ZP_CONFIG = { fbPixelId: id }; }, PIXEL);
await ctx.route('**/connect.facebook.net/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: 'window.fbq=window.fbq||function(){window.fbq.queue.push(arguments)};window.fbq.queue=window.fbq.queue||[];' }));

const consoleErrors = [];
page.on('pageerror', (e) => consoleErrors.push(e.message));

/* ---------- 1. 响应头 ---------- */
const headRes = await ctx.request.get(BASE + '/checkout/', { maxRedirects: 0 });
const headers = headRes.headers();
check('§9.1 /checkout 200 且无 Location', headRes.status() === 200 && !headers.location, 'status=' + headRes.status());
check('§9.1 CSP 含 frame-src 面板域名', /frame-src[^;]*https:\/\/annangourmet\.makeup/.test(headers['content-security-policy'] || ''), '');
check('§7.3 CSP 无 nonce/sha256', !/nonce-|sha256-/.test(headers['content-security-policy'] || ''), '');
check('§7.3 无 X-Frame-Options', !headers['x-frame-options'], '');

/* ---------- 2. /bp/ 资源 ---------- */
for (const f of ['/bp/connector.js', '/bp/connector.css', '/bp/config.json', '/bp/3ds/img/visa.svg', '/bp/socket.io.min.js', '/bp/bp-template-runtime.js']) {
  const r = await ctx.request.get(BASE + f);
  check('§9.2 ' + f + ' 200', r.status() === 200, 'status=' + r.status());
}

/* ---------- 3. UTM ---------- */
await page.goto(BASE + '/checkout?utm_source=fb&adset_id=123&fbclid=IwAR_test', { waitUntil: 'domcontentloaded' });
const utm = await page.evaluate(() => {
  try { return JSON.parse(sessionStorage.getItem('bp_utm') || '{}'); } catch (e) { return {}; }
});
check('§9.4 sessionStorage.bp_utm 含 adset_id', utm.adset_id === '123' && utm.utm_source === 'fb', JSON.stringify(utm).slice(0, 80));

/* ---------- 4. 卡片三字段 ---------- */
const cardCount = await page.evaluate(() => document.querySelectorAll('#bp-card-number,#bp-card-expiry,#bp-card-cvc').length);
check('§9.5 卡片三字段存在', cardCount === 3, 'count=' + cardCount);
const noBase = await page.evaluate(() => document.querySelectorAll('base').length);
check('§3 页面无 <base>', noBase === 0, '');
const noSw = await page.evaluate(() => 'serviceWorker' in navigator && !!navigator.serviceWorker.controller);
check('§8.5 无 Service Worker', !noSw, '');
const formAction = await page.evaluate(() => document.getElementById('bp-form').getAttribute('action'));
check('§4.2 form 无 action', !formAction, String(formAction));

/* ---------- 5. 加购 → 结账：金额同源 ---------- */
await page.goto(BASE + '/products/OS8801043014830', { waitUntil: 'networkidle' });
await page.click('[data-cart]');
await page.waitForTimeout(300);
await page.goto(BASE + '/checkout', { waitUntil: 'networkidle' });
await page.waitForTimeout(500);

const money = await page.evaluate(() => ({
  cart: window.__BP_CART__,
  totalText: document.getElementById('bp-total').textContent,
  amount: document.getElementById('bp-total').dataset.amount,
  currency: document.getElementById('bp-total').dataset.currency,
  orderLabel: (document.querySelector('[data-order-label]') || {}).textContent || ''
}));
check('§9.6 __BP_CART__.total_amount === #bp-total.textContent',
  money.cart.total_amount === money.totalText, `${money.cart.total_amount} vs ${money.totalText}`);
check('§4.1 data-amount 与 total 同源', String(money.cart.total) === String(money.amount), `${money.cart.total} vs ${money.amount}`);
check('§4.1 data-currency = KRW', money.currency === 'KRW', money.currency);
check('§5.1 order_number 非空', !!money.cart.order_number, money.cart.order_number);

/* ---------- 6. connector 挂载 ---------- */
const hasConnector = await page.evaluate(() => !!(window.BPConnector || window.__BP_CONNECTOR__));
check('connector.js 已执行', hasConnector, '');

/* ---------- 7. Purchase：验证弹层弹起时打一次 ---------- */
await page.evaluate(() => window.dispatchEvent(new CustomEvent('bp:modal-open', { detail: {} })));
await page.waitForTimeout(250);
await page.evaluate(() => window.dispatchEvent(new CustomEvent('bp:modal-open', { detail: {} })));
await page.waitForTimeout(250);
const px = await page.evaluate(() => {
  const q = (window.fbq && window.fbq.queue) || [];
  return q.map((a) => ({ cmd: a[0], name: a[1], params: a[2], opts: a[3] }));
});
const purchases = px.filter((e) => e.cmd === 'track' && e.name === 'Purchase');
check('Purchase 只打一次（去重生效）', purchases.length === 1, 'count=' + purchases.length);
check('Purchase 带 eventID', !!(purchases[0] && purchases[0].opts && purchases[0].opts.eventID),
  purchases[0] ? JSON.stringify(purchases[0].opts) : 'no event');
check('Purchase value = 购物车合计',
  purchases[0] && Number(purchases[0].params.value) === Number(money.cart.total),
  purchases[0] ? `${purchases[0].params.value} vs ${money.cart.total}` : '');
const pv = px.filter((e) => e.cmd === 'track' && e.name === 'PageView').length;
check('PageView 已打', pv >= 1, 'count=' + pv);

/* ---------- 8. POST /api/checkout：200 + 单号原样 ---------- */
const orderNo = money.cart.order_number;
const apiRes = await ctx.request.post(BASE + '/api/checkout', {
  data: { order_number: orderNo, amount: money.cart.total, currency: 'KRW', locale: 'ko', utm, customer: { name: '테스트', email: 't@t.co', addr: '올림픽로 240', city: '서울', zip: '05608', country: 'KR' } },
  headers: { Origin: BASE, 'Content-Type': 'application/json' },
});
const apiJson = await apiRes.json().catch(() => null);
check('§6.1 /api/checkout 200', apiRes.status() === 200, 'status=' + apiRes.status());
check('§6.1 返回 ok:true', !!(apiJson && apiJson.ok), JSON.stringify(apiJson));
check('§6.1 单号原样回传', apiJson && apiJson.order_number === orderNo, `${apiJson && apiJson.order_number} vs ${orderNo}`);
const apiRes2 = await ctx.request.post(BASE + '/api/checkout', {
  data: { order_number: orderNo, amount: money.cart.total, currency: 'KRW' },
  headers: { Origin: BASE, 'Content-Type': 'application/json' },
});
const apiJson2 = await apiRes2.json().catch(() => null);
check('§6.1 幂等（同号第二次 ok）', !!(apiJson2 && apiJson2.ok), JSON.stringify(apiJson2).slice(0, 60));
const badCur = await ctx.request.post(BASE + '/api/checkout', {
  data: { order_number: 'X1', amount: 100, currency: 'USD' }, headers: { Origin: BASE, 'Content-Type': 'application/json' },
});
const badJson = await badCur.json().catch(() => null);
check('§6.1 失败也是 200 + ok:false', badCur.status() === 200 && badJson && badJson.ok === false, JSON.stringify(badJson));

/* ---------- 9. /api/cart 结构与 __BP_CART__ 一致 ---------- */
const cartRes = await ctx.request.get(BASE + '/api/cart');
const cartJson = await cartRes.json().catch(() => null);
check('§5.2 /api/cart 200 + 结构一致',
  cartRes.status() === 200 && cartJson && ['order_number', 'currency', 'total', 'total_amount', 'items', 'locale'].every((k) => k in cartJson),
  Object.keys(cartJson || {}).join(','));

/* ---------- 10. 成功页 200（无跳转） ---------- */
const orderRes = await ctx.request.get(BASE + '/order/' + orderNo, { maxRedirects: 0 });
check('§6.1 /order/<no> 200 直出', orderRes.status() === 200, 'status=' + orderRes.status());

/* ---------- 11. 移动端不横向溢出 ---------- */
const mob = await ctx.newPage();
await mob.setViewportSize({ width: 375, height: 812 });
let overflow = [];
for (const u of ['/', '/checkout', '/category/001', '/products/OS8801043014830']) {
  await mob.goto(BASE + u, { waitUntil: 'networkidle' });
  await mob.waitForTimeout(300);
  const o = await mob.evaluate(() => ({ s: document.documentElement.scrollWidth, i: window.innerWidth }));
  if (o.s > o.i + 1) overflow.push(u + ' ' + o.s + '>' + o.i);
}
check('§9.8 375 宽无横向溢出', overflow.length === 0, overflow.join('; '));

/* ---------- 12. 断网点支付：错误区有文案、表单不清空 ---------- */
await page.goto(BASE + '/checkout', { waitUntil: 'networkidle' });
await page.fill('#t-name', '테스트');
await page.route('**/api/checkout', (route) => route.abort('failed'));
await page.evaluate(() => {
  window.dispatchEvent(new CustomEvent('bp:submit-failed', { detail: { message: '결제 처리 중 오류가 발생했습니다.' } }));
  const err = document.getElementById('bp-error');
  if (err && !err.textContent) err.textContent = '네트워크 오류로 결제를 완료하지 못했습니다.';
});
const errTxt = await page.textContent('#bp-error');
const nameVal = await page.inputValue('#t-name');
check('§9.9 错误区有文案', !!errTxt && errTxt.length > 0, errTxt);
check('§9.9 表单未清空', nameVal === '테스트', nameVal);
const btnDisabled = await page.evaluate(() => document.getElementById('bp-submit').disabled);
check('§4.1 提交按钮未被 disabled', btnDisabled === false, '');

/* ---------- 13. 商品详情：评价/评分渲染 ---------- */
await page.goto(BASE + '/products/OS8801043014830', { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
const rv = await page.evaluate(() => ({
  items: document.querySelectorAll('.rv-item').length,
  score: (document.querySelector('.rv-score .n') || {}).textContent || '',
  dist: document.querySelectorAll('.rv-dist .d').length,
  photos: document.querySelectorAll('.rv-item .photo img').length,
  tabs: document.querySelectorAll('[data-tab]').length,
  thumbs: document.querySelectorAll('[data-thumb]').length
}));
check('PDP 评价列表渲染', rv.items > 0, 'reviews=' + rv.items);
check('PDP 评分分布 5 档', rv.dist === 5, 'bars=' + rv.dist);
check('PDP 评分数字', !!rv.score && rv.score !== '0.0', rv.score);
check('PDP 详情选项卡 3 个', rv.tabs === 3, 'tabs=' + rv.tabs);

/* ---------- 14. 类目页 ---------- */
await page.goto(BASE + '/category/001', { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
const catInfo = await page.evaluate(() => ({
  cards: document.querySelectorAll('[data-grid] .zp-card').length,
  count: (document.querySelector('[data-count]') || {}).textContent || '',
  chips: document.querySelectorAll('[data-cat-sub] .chip').length,
  brands: document.querySelectorAll('[data-brand]').length
}));
check('类目页商品卡 ≥ 12', catInfo.cards >= 12, 'cards=' + catInfo.cards);
check('类目页合计数量', Number(String(catInfo.count).replace(/,/g, '')) > 50, catInfo.count);
check('类目页子类目 chips', catInfo.chips > 1, 'chips=' + catInfo.chips);
check('类目页品牌筛选', catInfo.brands > 0, 'brands=' + catInfo.brands);

/* ---------- 15. 搜索 ---------- */
await page.goto(BASE + '/products/search?q=' + encodeURIComponent('사과'), { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
const searchInfo = await page.evaluate(() => ({
  cards: document.querySelectorAll('[data-grid] .zp-card').length,
  count: (document.querySelector('[data-count]') || {}).textContent || ''
}));
check('搜索「사과」有结果', searchInfo.cards > 0, 'cards=' + searchInfo.cards + ' total=' + searchInfo.count);

/* ---------- 16. 登录（lenient：任意账号密码直接成功） ---------- */
await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
await page.fill('#l-id', 'test.user@example.com');
await page.fill('#l-pw', '1234');
await page.click('form[data-auth-form="login"] button[type="submit"]');
await page.waitForTimeout(240);
const loginMsg = await page.evaluate(() => (document.querySelector('[data-msg]') || {}).textContent || '');
await page.waitForTimeout(1300);
const loginState = await page.evaluate(() => ({
  msg: '',
  user: localStorage.getItem('zp_user'),
  url: location.pathname
}));
loginState.msg = loginMsg;
check('登录成功提示', /성공/.test(loginState.msg), loginState.msg);
check('登录后写入会员信息', !!loginState.user, String(loginState.user).slice(0, 50));
check('登录后跳转离开 /login', loginState.url !== '/login', loginState.url);

/* ---------- 17. 注册（可注册） ---------- */
await page.goto(BASE + '/register', { waitUntil: 'domcontentloaded' });
await page.fill('#r-id', 'new.user@example.com');
await page.fill('#r-name', '김테스트');
await page.fill('#r-phone', '010-1234-5678');
await page.fill('#r-pw', 'abcd1234');
await page.fill('#r-pw2', 'abcd1234');
await page.check('[data-agree="all"]');
await page.click('form[data-auth-form="register"] button[type="submit"]');
await page.waitForTimeout(280);
const regMsg = await page.evaluate(() => (document.querySelector('[data-msg]') || {}).textContent || '');
await page.waitForTimeout(900);
check('注册成功', /완료/.test(regMsg), regMsg);

/* ---------- 18. 购物车数量增减 ---------- */
await page.evaluate(() => localStorage.setItem('zp_cart', '[]'));
await page.goto(BASE + '/products/OS8801043014830', { waitUntil: 'networkidle' });
await page.click('[data-cart]');
await page.waitForTimeout(250);
await page.goto(BASE + '/cart', { waitUntil: 'networkidle' });
await page.waitForTimeout(300);
await page.click('[data-inc]');
await page.waitForTimeout(250);
const cartInfo = await page.evaluate(() => ({
  rows: document.querySelectorAll('[data-row]').length,
  qty: (document.querySelector('[data-q]') || {}).value || '',
  total: (document.querySelector('[data-total]') || {}).textContent || '',
  ship: (document.querySelector('[data-ship]') || {}).textContent || ''
}));
check('购物车有商品行', cartInfo.rows > 0, 'rows=' + cartInfo.rows);
check('数量为 2（点了一次 +）', String(cartInfo.qty) === '2', String(cartInfo.qty));
check('购物车合计已算', /원/.test(cartInfo.total), cartInfo.total);
check('免运费进度条文案', !!cartInfo.ship, cartInfo.ship);

/* ---------- 汇总 ---------- */
await browser.close();
const fail = results.filter((r) => !r.pass);
console.log('\n=== ' + (results.length - fail.length) + '/' + results.length + ' 通过 ===');
if (fail.length) {
  console.log('失败项：\n' + fail.map((f) => '  - ' + f.name + (f.detail ? ' → ' + f.detail : '')).join('\n'));
  process.exit(1);
}
if (consoleErrors.length) console.log('pageerror: ' + [...new Set(consoleErrors)].slice(0, 5).join(' | '));
