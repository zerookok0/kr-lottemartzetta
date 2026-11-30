/* =============================================================================
 *  ZP core —— 全站共用：格式化 / 购物车 / 数据读取 / 图标
 *  金额口径：KRW 整数（无小数）。全站唯一入口 ZP.money()
 * ============================================================================= */
(function () {
  'use strict';

  var CFG = window.ZP_CONFIG || {};

  /* ---------------- 基础工具 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function money(n) {
    var v = Math.round(Number(n) || 0);
    var s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (v < 0 ? '-' : '') + s + '원';
  }

  function num(n) {
    var v = Math.round(Number(n) || 0);
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function pct(now, was) {
    if (!was || was <= now) return 0;
    return Math.round(((was - now) / was) * 100);
  }

  /* 图片：原站 /images-v3/<banner>/<hash>/<w>x<h>.jpg（免 referer 热链） */
  function img(base, size) {
    if (!base) return '/assets/img/placeholder.svg';
    var s = size || 500;
    return base + '/' + s + 'x' + s + '.jpg';
  }
  function srcset(base) {
    if (!base) return '';
    return [100, 200, 300, 500].map(function (s) { return base + '/' + s + 'x' + s + '.webp ' + s + 'w'; }).join(', ');
  }

  /* ---------------- 数据读取（带内存缓存） ---------------- */
  var cache = {};
  function load(url) {
    if (cache[url]) return cache[url];
    cache[url] = fetch(url, { credentials: 'same-origin' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url);
        return r.json();
      })
      .then(function (j) { cache[url] = Promise.resolve(j); return j; })
      .catch(function (e) { delete cache[url]; throw e; });
    return cache[url];
  }

  var catalog = null;
  function loadCatalog() {
    if (catalog) return catalog;
    catalog = load('/data/catalog.json');
    return catalog;
  }

  function qs(name, def) {
    try {
      var v = new URLSearchParams(location.search).get(name);
      return v == null ? (def === undefined ? '' : def) : v;
    } catch (e) { return def === undefined ? '' : def; }
  }

  /* ---------------- 购物车 ----------------
   * 存储：localStorage.zp_cart（权威） + cookie zp_cart（给 /api/cart 读，精简）
   */
  var KEY = 'zp_cart';
  var COOKIE = 'zp_cart';
  var listeners = [];

  function readCart() {
    try {
      var a = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(a) ? a.filter(function (x) { return x && x.id; }) : [];
    } catch (e) { return []; }
  }

  function writeCookie(items) {
    try {
      var slim = items.slice(0, 20).map(function (it) {
        return { id: it.id, n: String(it.name || '').slice(0, 48), q: it.qty, p: it.price };
      });
      var d = new Date();
      d.setTime(d.getTime() + 14 * 864e5);
      document.cookie =
        COOKIE + '=' + encodeURIComponent(JSON.stringify(slim)) +
        '; expires=' + d.toUTCString() + '; path=/; SameSite=Lax';
    } catch (e) {}
  }

  function commit(items) {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {}
    writeCookie(items);
    listeners.forEach(function (fn) { try { fn(items); } catch (e) {} });
    updateBadge();
    return items;
  }

  var cart = {
    all: readCart,
    count: function () {
      return readCart().reduce(function (n, it) { return n + (Number(it.qty) || 0); }, 0);
    },
    subtotal: function () {
      return readCart().reduce(function (n, it) { return n + (Number(it.price) || 0) * (Number(it.qty) || 0); }, 0);
    },
    listTotal: function () {
      return readCart().reduce(function (n, it) { return n + (Number(it.list || it.price) || 0) * (Number(it.qty) || 0); }, 0);
    },
    add: function (p, qty) {
      var items = readCart();
      var q = Math.max(1, Math.min(99, Number(qty) || 1));
      var hit = null;
      for (var i = 0; i < items.length; i++) if (items[i].id === p.id) { hit = items[i]; break; }
      if (hit) {
        hit.qty = Math.min(99, (Number(hit.qty) || 0) + q);
      } else {
        items.push({
          id: p.id, sku: p.sku || '', name: p.name, brand: p.brand || '',
          img: p.img || '', price: Number(p.price) || 0, list: Number(p.list || p.price) || 0,
          unit: p.unit || '', qty: q
        });
      }
      commit(items);
      return items;
    },
    setQty: function (id, qty) {
      var items = readCart();
      var q = Math.max(1, Math.min(99, Number(qty) || 1));
      items.forEach(function (it) { if (it.id === id) it.qty = q; });
      return commit(items);
    },
    remove: function (id) {
      return commit(readCart().filter(function (it) { return it.id !== id; }));
    },
    clear: function () { return commit([]); },
    onChange: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; }
  };

  function updateBadge() {
    var n = cart.count();
    var subtotal = cart.subtotal();
    document.querySelectorAll('[data-cart-count]').forEach(function (el) {
      el.textContent = n > 99 ? '99+' : String(n);
      el.style.display = n > 0 ? '' : 'none';
    });
    /* 原站 header 右侧是「0원」胶囊：显示购物车商品金额 */
    document.querySelectorAll('[data-cart-amount]').forEach(function (el) {
      el.textContent = money(subtotal);
    });
  }

  /* ---------------- toast ---------------- */
  var toastEl = null, toastTimer = 0;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'zt-toast';
      toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, 2200);
  }

  /* ---------------- 图标 ---------------- */
  var paths = {
    search: 'M15.5 14h-.79l-.28-.27a6.5 6.5 0 1 0-.7.7l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0A4.5 4.5 0 1 1 14 9.5 4.5 4.5 0 0 1 9.5 14z',
    cart: 'M7 18a2 2 0 1 0 2 2 2 2 0 0 0-2-2zm10 0a2 2 0 1 0 2 2 2 2 0 0 0-2-2zM7.16 14h9.45a2 2 0 0 0 1.95-1.57L20.14 5H5.21l-.94-2H1v2h2l3.6 7.59-1.35 2.44A2 2 0 0 0 6.96 18h12v-2H7.16z',
    user: 'M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4zm0 2c-4 0-8 2-8 4.5V21h16v-2.5c0-2.5-4-4.5-8-4.5z',
    heart: 'M12 21s-8-4.7-8-10.3A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 8 3.7C20 16.3 12 21 12 21z',
    menu: 'M3 6h18v2H3V6zm0 5h18v2H3v-2zm0 5h18v2H3v-2z',
    close: 'M18.3 5.7L12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3 6.3-6.3z',
    plus: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5z',
    minus: 'M5 11h14v2H5z',
    arrowRight: 'M9 6l6 6-6 6',
    arrowLeft: 'M15 6l-6 6 6 6',
    arrowDown: 'M6 9l6 6 6-6',
    home: 'M12 3l9 8h-3v9h-5v-6h-2v6H6v-9H3l9-8z',
    star: 'M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.3 5 20.6l1.4-6.8L-1.3 9.1l6.9-.8L12 2z',
    truck: 'M3 5h11v9h3.5l2.5 3v3h-2a2 2 0 0 0-4 0H9a2 2 0 0 0-4 0H3V5zm14 9V8h2.5l2.5 4.5V14h-5z',
    store: 'M4 4h16l1 5H3l1-5zm0 7h16v9H4v-9zm3 2v5h4v-5H7z',
    shield: 'M12 2l8 3v6c0 5-3.4 8.4-8 11-4.6-2.6-8-6-8-11V5l8-3z',
    check: 'M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2z',
    ticket: 'M20 6H4v4a2 2 0 0 1 0 4v4h16v-4a2 2 0 0 1 0-4V6zm-9 9H9V9h2v6zm4 0h-2V9h2v6z'
  };

  function icon(name, cls) {
    var d = paths[name] || '';
    return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor"><path d="' + d + '"/></svg>';
  }

  /* ---------------- 商品卡 ---------------- */
  function cardHtml(p, opts) {
    opts = opts || {};
    var now = Number(p.price) || 0;
    var was = Number(p.list || 0) || 0;
    var off = pct(now, was);
    var badges = [];
    if (p.badge) badges.push('<span class="b">' + esc(p.badge) + '</span>');
    if (off > 0) badges.push('<span class="b off">' + off + '%</span>');
    if (p.isNew) badges.push('<span class="b new">NEW</span>');
    var rating = Number(p.rating) || 0;
    var rcount = Number(p.rcount) || 0;
    var starTxt = rating > 0 ? '★ ' + rating.toFixed(1) + (rcount ? ' (' + num(rcount) + ')' : '') : '';
    return '' +
      '<li class="zp-card">' +
        '<a class="thumb" href="' + esc(p.url) + '" aria-label="' + esc(p.name) + '">' +
          '<img src="' + esc(img(p.img, 300)) + '" srcset="' + esc(srcset(p.img)) + '" sizes="220px" alt="' + esc(p.name) + '" loading="lazy" decoding="async">' +
          '<span class="badges">' + badges.join('') + '</span>' +
        '</a>' +
        '<button class="wish" type="button" data-wish="' + esc(p.id) + '" aria-label="찜하기">' + icon('heart') + '</button>' +
        '<button class="add" type="button" data-add="' + esc(p.id) + '" aria-label="장바구니 담기">' + icon('plus') + '</button>' +
        '<div class="body">' +
          (p.brand ? '<span class="brand">' + esc(p.brand) + '</span>' : '') +
          '<a class="nm" href="' + esc(p.url) + '">' + esc(p.name) + '</a>' +
          '<div class="meta">' + (starTxt ? '<span class="star">' + starTxt + '</span>' : '<span>리뷰 없음</span>') +
            (p.pack ? '<span>· ' + esc(p.pack) + '</span>' : '') + '</div>' +
          (p.promo ? '<div class="promo">' + esc(p.promo) + '</div>' : '') +
          '<div class="price-row">' +
            (off > 0 ? '<span class="pct">' + off + '%</span>' : '') +
            '<span class="pr">' + money(now) + '</span>' +
            (was > now ? '<span class="was">' + money(was) + '</span>' : '') +
          '</div>' +
          (p.unit ? '<div class="unit">' + esc(p.unit) + '</div>' : '') +
        '</div>' +
      '</li>';
  }

  /* 卡片上的加购按钮统一委派 */
  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-add]') : null;
    if (btn) {
      e.preventDefault();
      var id = btn.getAttribute('data-add');
      var el = btn.closest('.zp-card');
      var nm = el ? (el.querySelector('.nm') || {}).textContent : '';
      var pr = el ? (el.querySelector('.pr') || {}).textContent : '';
      loadCatalog().then(function (cat) {
        var p = (cat.byId || {})[id];
        if (!p) { toast('상품 정보를 찾을 수 없습니다.'); return; }
        cart.add(p, 1);
        toast('장바구니에 담았습니다.');
        try { ZP.pixel && ZP.pixel.addToCart(p, 1); } catch (err) {}
      }).catch(function () { toast('잠시 후 다시 시도해 주세요.'); });
      return;
    }
    var w = e.target.closest ? e.target.closest('[data-wish]') : null;
    if (w) {
      e.preventDefault();
      w.classList.toggle('on');
      toast(w.classList.contains('on') ? '찜한 상품에 추가했습니다.' : '찜을 해제했습니다.');
    }
  });

  window.ZP = {
    cfg: CFG, esc: esc, money: money, num: num, pct: pct, img: img, srcset: srcset,
    load: load, loadCatalog: loadCatalog, qs: qs, cart: cart, toast: toast, icon: icon,
    cardHtml: cardHtml, updateBadge: updateBadge
  };
  window.LM = window.ZP; // 兼容旧脚本命名

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', updateBadge);
  } else {
    updateBadge();
  }
})();
