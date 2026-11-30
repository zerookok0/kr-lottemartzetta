/* 结账页（站点侧）
 *
 * 契约 v1.0：
 *  - 站点只负责「外壳 + 订单」，卡片与提交全部交给 /bp/connector.js
 *  - guard_mode=always / allow_direct=false：点支付后 connector 挂起等面板验证，
 *    r6 之后才 POST /api/checkout → 站点侧不存在「点击即成功」的路径
 *  - 这里不注册任何 submit/click 拦截（契约 §4.2 🔴 禁止）
 *  - 等待期间：不跳转、不禁用按钮、不清空表单、不覆盖 #bp-error
 *  - 站点旁听 connector 事件：bp:modal-open → 像素 Purchase（pixel.js 里打）
 */
(function () {
  'use strict';
  var ZP = window.ZP || {};
  var esc = ZP.esc, money = ZP.money;
  var C = window.ZP_CONFIG || {};
  var FREE = Number(C.freeShippingFrom) || 40000;
  var FEE = Number(C.shippingFee) || 3000;

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var items = ZP.cart ? ZP.cart.all() : [];

  function newOrderNumber() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    var rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    return 'ZP' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + rand;
  }

  /* 每次打开结账页生成新单号（同页内不变）：
   * 像素 Purchase 按单号去重，沿用旧号会被判重复而不出事件。 */
  var orderNumber = newOrderNumber();

  var fulfilment = 'delivery';

  function shipFee() {
    if (fulfilment === 'pickup') return 0;
    var sub = items.reduce(function (n, it) { return n + (it.price || 0) * (it.qty || 0); }, 0);
    if (!sub) return 0;
    return sub >= FREE ? 0 : FEE;
  }

  function totals() {
    var subtotal = items.reduce(function (n, it) { return n + (it.price || 0) * (it.qty || 0); }, 0);
    var listTotal = items.reduce(function (n, it) { return n + (it.list || it.price || 0) * (it.qty || 0); }, 0);
    var saved = Math.max(0, listTotal - subtotal);
    var ship = shipFee();
    return { subtotal: subtotal, listTotal: listTotal, saved: saved, ship: ship, total: subtotal + ship };
  }

  /* ---------- 1. 右下摘要 ---------- */
  function paintSummary() {
    var t = totals();
    var lines = $('[data-lines]');
    if (lines) {
      lines.innerHTML = items.length ? items.map(function (it) {
        return '<div class="co-line">' +
          '<img src="' + esc(ZP.img(it.img, 100)) + '" alt="">' +
          '<div><div class="nm">' + esc(it.name) + '</div><div class="q">수량 ' + it.qty + '개</div></div>' +
          '<div class="pr">' + money(it.price * it.qty) + '</div></div>';
      }).join('') : '<p style="font-size:13px;color:#767676">장바구니가 비어 있습니다.</p>';
    }
    var set = function (sel, v) { var el = $(sel); if (el) el.textContent = v; };
    set('[data-subtotal]', money(t.subtotal));
    set('[data-saved]', '-' + money(t.saved));
    set('[data-ship]', t.ship ? money(t.ship) : '무료');
    set('[data-total]', money(t.total));
    set('[data-fulfil-v]', fulfilment === 'pickup' ? '매장 수령' : '배송');
    var lbl = $('[data-ship-label]');
    if (lbl) lbl.textContent = fulfilment === 'pickup' ? '수령비' : '배송비';
    set('[data-order-label]', '주문번호 ' + orderNumber);
  }

  /* ---------- 2. __BP_CART__：原地 mutate（契约 §5.1） ---------- */
  function cartPayload() {
    var t = totals();
    var c = window.__BP_CART__;
    c.order_number = orderNumber;
    c.currency = 'KRW';
    c.total = t.total;
    c.total_amount = money(t.total);
    c.items = items.map(function (it) { return { name: it.name, qty: it.qty, price: it.price }; });
    c.locale = document.documentElement.lang || 'ko';
    return c;
  }

  /* 三处同源：文本 / data-amount / __BP_CART__.total_amount */
  function paintTotal() {
    var t = totals();
    var el = document.getElementById('bp-total');
    if (!el) return;
    el.textContent = money(t.total);
    el.dataset.amount = String(t.total);
    el.dataset.currency = 'KRW';
  }

  function syncCart() {
    paintSummary();
    paintTotal();
    var c = cartPayload();
    window.dispatchEvent(new CustomEvent('bp:cart-ready', { detail: c }));
    return c;
  }

  /* ---------- 3. 成功页快照 ---------- */
  function snapshot() {
    var t = totals();
    try {
      sessionStorage.setItem('zp_last_order', JSON.stringify({
        order_number: window.__BP_CART__.order_number,
        name: ($('#t-name') || {}).value || '',
        phone: ($('#t-phone') || {}).value || '',
        email: ($('#t-email') || {}).value || '',
        zip: ($('#t-zip') || {}).value || '',
        city: ($('#t-city') || {}).value || '',
        addr: ($('#t-addr') || {}).value || '',
        addr2: ($('#t-addr2') || {}).value || '',
        store: ($('#t-store') || {}).value || '',
        picktime: ($('#t-picktime') || {}).value || '',
        fulfilment: fulfilment,
        ship: t.ship,
        total: t.total,
        items: items.map(function (it) { return { id: it.id, sku: it.sku, name: it.name, qty: it.qty, price: it.price, img: it.img }; }),
        at: Date.now()
      }));
    } catch (e) {}
  }

  /* ---------- 4. 收件/收货方式 ---------- */
  function bindFulfilment() {
    document.querySelectorAll('input[name="fulfilment"]').forEach(function (input) {
      input.addEventListener('change', function () {
        fulfilment = input.value;
        document.querySelectorAll('input[name="fulfilment"]').forEach(function (x) {
          x.closest('.method').classList.toggle('on', x.checked);
        });
        var pk = document.querySelector('[data-pickup]');
        if (pk) pk.hidden = fulfilment !== 'pickup';
        var addr = document.querySelector('[data-addr-card]');
        if (addr) {
          var req = addr.querySelectorAll('input');
          req.forEach(function (i) { i.disabled = false; });
        }
        syncCart();
        snapshot();
      });
    });
    document.querySelectorAll('input[name="pay"]').forEach(function (input) {
      input.addEventListener('change', function () {
        document.querySelectorAll('input[name="pay"]').forEach(function (x) {
          x.closest('.method').classList.toggle('on', x.checked);
        });
      });
    });
  }

  /* ---------- 5. 表单字段变更 → 同步快照（不拦截提交） ---------- */
  function bindFields() {
    ['t-name', 't-phone', 't-email', 't-zip', 't-city', 't-addr', 't-addr2', 't-store', 't-picktime', 't-note'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('input', snapshot);
      if (el) el.addEventListener('change', snapshot);
    });
  }

  /* ---------- 6. 登录用户信息回填 ---------- */
  function fillUser() {
    var setVal = function (id, v) { var el = document.getElementById(id); if (el && v && !el.value) el.value = v; };
    try {
      var raw = localStorage.getItem('zp_user');
      if (!raw) return;
      var u = JSON.parse(raw);
      setVal('t-name', u.name);
      setVal('t-email', u.email);
      setVal('t-phone', u.phone);
      setVal('t-zip', u.zip);
      setVal('t-city', u.city);
      setVal('t-addr', u.addr);
      setVal('t-addr2', u.addr2);
      snapshot();
    } catch (e) {}
  }

  /* ---------- 7. 防止 connector 自带像素重复（双保险） ---------- */
  (function guardConnectorPixel(tries) {
    var bp = window.BPConnector;
    if (bp && bp.config) {
      if (typeof bp.config.pixel_enabled === 'undefined') return; // 新版 connector 无此开关
      if (bp.config.pixel_enabled !== false) {
        bp.config.pixel_enabled = false;
        console.info('[checkout] 已关闭 connector 自带 Purchase（按站点点火）');
      }
      return;
    }
    if ((tries || 0) < 40) setTimeout(function () { guardConnectorPixel((tries || 0) + 1); }, 150);
  })();

  /* ---------- 8. 按钮可用性防御（契约 §6.3） ---------- */
  function ensureButtonUsable() {
    var btn = document.getElementById('bp-submit');
    if (!btn) return;
    if (btn.disabled) btn.disabled = false;
    btn.style.pointerEvents = '';
  }

  /* ---------- 9. 提交后收尾（只旁听，不干预） ---------- */
  function bindConnectorEvents() {
    window.addEventListener('bp:submitted', function (e) {
      var d = e.detail || {};
      var order = {
        order_number: d.order_number || window.__BP_CART__.order_number,
        total: typeof d.amount === 'number' ? d.amount : window.__BP_CART__.total,
        items: items.map(function (it) { return { id: it.id, sku: it.sku, name: it.name, qty: it.qty, price: it.price, img: it.img }; })
      };
      snapshot();
      try {
        var list = JSON.parse(localStorage.getItem('zp_orders') || '[]');
        if (!Array.isArray(list)) list = [];
        if (!list.some(function (o) { return o.order_number === order.order_number; })) {
          list.unshift({ order_number: order.order_number, at: Date.now(), total: order.total, items: order.items });
          localStorage.setItem('zp_orders', JSON.stringify(list.slice(0, 30)));
        }
      } catch (err) {}
      try { ZP.cart.clear(); } catch (err) {}
    });
    ['bp:awaiting-panel', 'bp:modal-open'].forEach(function (ev) {
      window.addEventListener(ev, ensureButtonUsable);
    });
    window.addEventListener('bp:submit-failed', function () { snapshot(); ensureButtonUsable(); });
  }

  /* ---------- 10. /api/cart 双保险（契约 §5.2） ---------- */
  function fetchServerCart() {
    fetch('/api/cart', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (s) {
        if (!s || typeof s.total !== 'number') return;
        var c = window.__BP_CART__;
        if (s.items && s.items.length && !c.items.length) c.items = s.items;
        window.dispatchEvent(new CustomEvent('bp:cart-ready', { detail: c }));
      })
      .catch(function () {});
  }

  function boot() {
    paintSummary();
    paintTotal();
    var c = cartPayload();
    window.dispatchEvent(new CustomEvent('bp:cart-ready', { detail: c }));
    bindFulfilment();
    bindFields();
    fillUser();
    bindConnectorEvents();
    ensureButtonUsable();
    snapshot();
    fetchServerCart();
    try { ZP.pixel && ZP.pixel.initiateCheckout(items, totals().total); } catch (e) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
