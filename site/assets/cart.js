/* 购物车页 */
(function () {
  'use strict';
  var ZP = window.ZP;
  var esc = ZP.esc, money = ZP.money;
  var C = window.ZP_CONFIG || {};
  var FREE = Number(C.freeShippingFrom) || 40000;
  var FEE = Number(C.shippingFee) || 3000;

  function render() {
    var items = ZP.cart.all();
    var rowsEl = document.querySelector('[data-rows]');
    var layout = document.querySelector('[data-layout]');
    var empty = document.querySelector('[data-empty]');
    var cnt = document.querySelector('[data-count]');
    if (cnt) cnt.textContent = items.reduce(function (n, it) { return n + it.qty; }, 0);

    if (!items.length) {
      layout.style.display = 'none';
      empty.style.display = '';
      return;
    }
    layout.style.display = '';
    empty.style.display = 'none';

    rowsEl.innerHTML = items.map(function (it) {
      return '<div class="cart-row" data-row="' + esc(it.id) + '">' +
        '<a class="img" href="/products/' + encodeURIComponent(it.sku || it.id) + '">' +
          '<img src="' + esc(ZP.img(it.img, 200)) + '" alt="' + esc(it.name) + '" loading="lazy"></a>' +
        '<div><a class="nm" href="/products/' + encodeURIComponent(it.sku || it.id) + '">' + esc(it.name) + '</a>' +
          (it.brand ? '<div class="ok">' + esc(it.brand) + '</div>' : '') +
          '<div class="ok">새벽배송 · 매장 수령 가능</div>' +
          '<button class="rm" type="button" data-rm="' + esc(it.id) + '">삭제</button></div>' +
        '<div><div class="qty"><button type="button" data-dec="' + esc(it.id) + '">−</button>' +
          '<input type="text" inputmode="numeric" value="' + it.qty + '" data-q="' + esc(it.id) + '" aria-label="수량">' +
          '<button type="button" data-inc="' + esc(it.id) + '">＋</button></div>' +
          (it.unit ? '<div class="ok" style="margin-top:6px">' + esc(it.unit) + '</div>' : '') + '</div>' +
        '<div class="price">' + money(it.price * it.qty) +
          (it.list > it.price ? '<span class="was">' + money(it.list * it.qty) + '</span>' : '') + '</div>' +
      '</div>';
    }).join('');

    var subtotal = items.reduce(function (n, it) { return n + it.price * it.qty; }, 0);
    var listTotal = items.reduce(function (n, it) { return n + (it.list || it.price) * it.qty; }, 0);
    var saved = Math.max(0, listTotal - subtotal);
    var ship = subtotal >= FREE ? 0 : FEE;
    var total = subtotal + ship;

    document.querySelector('[data-subtotal]').textContent = money(subtotal);
    document.querySelector('[data-saved]').textContent = '-' + money(saved);
    document.querySelector('[data-ship]').textContent = ship ? money(ship) : '무료';
    document.querySelector('[data-total]').textContent = money(total);

    var bar = document.querySelector('[data-shipbar]');
    var txt = document.querySelector('[data-shitxt]');
    var pct = Math.min(100, Math.round((subtotal / FREE) * 100));
    if (bar) bar.style.width = pct + '%';
    if (txt) {
      txt.innerHTML = ship
        ? '<b>' + money(FREE - subtotal) + '</b> 더 담으면 무료배송'
        : '<b>무료배송</b> 조건을 충족했어요';
    }
  }

  function bind() {
    var wrap = document.body;
    wrap.addEventListener('click', function (e) {
      var t = e.target;
      var rm = t.closest('[data-rm]'), inc = t.closest('[data-inc]'), dec = t.closest('[data-dec]');
      if (rm) {
        ZP.cart.remove(rm.getAttribute('data-rm'));
        render();
        ZP.toast('상품을 삭제했습니다.');
      } else if (inc) {
        var id = inc.getAttribute('data-inc');
        var it = ZP.cart.all().find(function (x) { return x.id === id; });
        ZP.cart.setQty(id, (it ? it.qty : 1) + 1);
        render();
      } else if (dec) {
        var id2 = dec.getAttribute('data-dec');
        var it2 = ZP.cart.all().find(function (x) { return x.id === id2; });
        if (it2 && it2.qty <= 1) { ZP.cart.remove(id2); ZP.toast('상품을 삭제했습니다.'); }
        else ZP.cart.setQty(id2, (it2 ? it2.qty : 1) - 1);
        render();
      } else if (t.closest('[data-clear]')) {
        ZP.cart.clear();
        render();
        ZP.toast('장바구니를 비웠습니다.');
      } else if (t.closest('[data-checkout]')) {
        var items = ZP.cart.all();
        if (!items.length) { ZP.toast('장바구니가 비어 있습니다.'); return; }
        location.href = '/checkout';
      }
    });
    wrap.addEventListener('change', function (e) {
      var q = e.target.closest('[data-q]');
      if (!q) return;
      ZP.cart.setQty(q.getAttribute('data-q'), Number(q.value) || 1);
      render();
    });
  }

  function boot() {
    render();
    bind();

  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
