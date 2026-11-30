/* 订单成功页：/order/<order_number>（Functions 200 直出，不跳转） */
(function () {
  'use strict';
  var ZP = window.ZP;
  var esc = ZP.esc, money = ZP.money;

  function orderNumberFromPath() {
    var m = location.pathname.match(/\/order\/([^/]+)\/?$/);
    return m ? decodeURIComponent(m[1]) : '';
  }

  function loadOrder(no) {
    try {
      var s = JSON.parse(sessionStorage.getItem('zp_last_order') || 'null');
      if (s && (!no || s.order_number === no)) return s;
    } catch (e) {}
    try {
      var list = JSON.parse(localStorage.getItem('zp_orders') || '[]');
      if (Array.isArray(list)) {
        var hit = list.find(function (o) { return o.order_number === no; }) || list[0];
        if (hit) return hit;
      }
    } catch (e) {}
    return null;
  }

  function boot() {
    var no = orderNumberFromPath();
    var o = loadOrder(no);
    var meta = document.querySelector('[data-meta]');

    if (!o) {
      if (meta) meta.innerHTML = '<div class="r"><span class="k">주문번호</span><span class="v">' + esc(no || '-') + '</span></div>' +
        '<div class="r"><span class="k">상태</span><span class="v">결제 완료</span></div>';
      return;
    }

    var when = new Date(o.at || Date.now());
    var p = function (n) { return String(n).padStart(2, '0'); };
    var whenStr = when.getFullYear() + '.' + p(when.getMonth() + 1) + '.' + p(when.getDate()) + ' ' + p(when.getHours()) + ':' + p(when.getMinutes());
    var fulfil = o.fulfilment === 'pickup'
      ? '매장 수령 · ' + (o.store || '제타플렉스 잠실점') + (o.picktime ? ' · ' + o.picktime : '')
      : '배송 · ' + [o.city, o.addr, o.addr2].filter(Boolean).join(' ');

    var itemsHtml = (o.items || []).map(function (it) {
      return '<div class="co-line"><img src="' + esc(ZP.img(it.img, 100)) + '" alt="">' +
        '<div><div class="nm">' + esc(it.name) + '</div><div class="q">수량 ' + it.qty + '개</div></div>' +
        '<div class="pr">' + money(it.price * it.qty) + '</div></div>';
    }).join('');

    if (meta) {
      meta.innerHTML = '' +
        '<div class="r"><span class="k">주문번호</span><span class="v" data-order-no>' + esc(o.order_number || no) + '</span></div>' +
        '<div class="r"><span class="k">주문일시</span><span class="v">' + esc(whenStr) + '</span></div>' +
        '<div class="r"><span class="k">수령 방법</span><span class="v">' + esc(fulfil || '-') + '</span></div>' +
        '<div class="r"><span class="k">결제 수단</span><span class="v">신용카드</span></div>' +
        '<div class="r"><span class="k">배송비</span><span class="v">' + (Number(o.ship) ? money(o.ship) : '무료') + '</span></div>' +
        '<div class="r"><span class="k">결제 금액</span><span class="v" style="color:#e42910;font-size:18px">' + money(o.total) + '</span></div>' +
        '<div style="margin-top:16px;border-top:1px solid var(--line);padding-top:12px">' + itemsHtml + '</div>';
    }
    var sub = document.querySelector('[data-done-sub]');
    if (sub) {
      var name = (o.name || '').trim();
      sub.textContent = (name ? name + '님, ' : '') + '주문하신 상품을 정성껏 준비하겠습니다.';
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
