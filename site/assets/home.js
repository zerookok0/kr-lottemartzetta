/* 首页 —— 与原站同构：欢迎语/登录卡 → hero 1424×237 → 15 个横向商品轨道/宫格 → 상품 목록 网格
 * 卡片形态按原站实测：328×210 横向卡（图 136×136 + 右侧信息 + 绿色 152×30 장바구니 담기）
 */
(function () {
  'use strict';
  var ZP = window.ZP;
  var esc = ZP.esc;

  function prodFromCompact(o) {
    return {
      id: o.i, sku: o.s, name: o.n, img: o.m, price: o.p, list: o.l,
      rating: o.r, rcount: o.c, brand: o.b, unit: o.u, promo: o.pr, isNew: !!o.x,
      url: '/products/' + encodeURIComponent(o.s || o.i), pack: ''
    };
  }

  /* ---------- 未登录：欢迎语 + 로그인 / 회원가입 卡 ---------- */
  function renderGreet() {
    var el = document.querySelector('[data-greet]');
    if (!el) return;
    var logged = false;
    try { logged = localStorage.getItem('zp_logged_in') === '1'; } catch (e) {}
    if (logged) {
      var u = null;
      try { u = JSON.parse(localStorage.getItem('zp_user') || 'null'); } catch (e) {}
      el.innerHTML = '<div class="zp-greet"><h1>' + esc((u && u.name) || '회원') + '님, 안녕하세요.</h1></div>';
      return;
    }
    var chev = '<svg class="chev" aria-hidden="true"><use href="/assets/icons.svg#arrow_right"></use></svg>';
    el.innerHTML =
      '<div class="zp-greet"><h1>롯데마트 제타 온 것을 환영합니다.</h1></div>' +
      '<div class="zp-authcards">' +
        '<a class="zp-authcard" href="/login">' +
          '<span class="ic"><svg><use href="/assets/icons.svg#account"></use></svg></span>' +
          '<span class="tx"><b>로그인</b><span>로그인 후, 배송 가능한 시간을 확인해 보세요.</span></span>' + chev + '</a>' +
        '<a class="zp-authcard" href="/register">' +
          '<span class="ic"><svg><use href="/assets/icons.svg#account_new"></use></svg></span>' +
          '<span class="tx"><b>회원가입</b><span>L.POINT 회원 가입하고 혜택 받아보세요.</span></span>' + chev + '</a>' +
      '</div>';
  }

  /* ---------- hero ---------- */
  function renderHero(home) {
    var el = document.querySelector('[data-hero]');
    if (!el) return;
    var tiles = home.hero || [];
    if (!tiles.length) { el.style.display = 'none'; return; }
    el.innerHTML = '<div class="zp-hero-main">' +
      tiles.map(function (t, i) {
        return '<a class="slide' + (i === 0 ? ' on' : '') + '" href="/deals" aria-label="' + esc(t.label || t.alt || '기획전') + '">' +
          '<picture><source media="(max-width:760px)" srcset="' + esc(t.tl || t.pc) + '">' +
          '<img src="' + esc(t.pc) + '" alt="' + esc(t.label) + '"' + (i ? ' loading="lazy"' : '') + '></picture></a>';
      }).join('') +
      '<div class="zp-hero-ctrl">' +
        '<button type="button" data-hero-prev aria-label="이전 배너"><svg><use href="/assets/icons.svg#arrow_left"></use></svg></button>' +
        '<button type="button" data-hero-pause aria-label="자동 넘김 정지"><svg><use href="/assets/icons.svg#pause"></use></svg></button>' +
        '<span class="zp-hero-dots">' + tiles.map(function (_, i) {
          return '<button type="button" data-dot="' + i + '"' + (i === 0 ? ' class="on"' : '') + ' aria-label="' + (i + 1) + '번째 배너"></button>';
        }).join('') + '</span>' +
        '<button type="button" data-hero-next aria-label="다음 배너"><svg><use href="/assets/icons.svg#arrow_right"></use></svg></button>' +
      '</div></div>';

    var idx = 0, timer = 0, paused = false;
    var slides = el.querySelectorAll('.slide');
    var dots = el.querySelectorAll('[data-dot]');
    function go(n) {
      idx = (n + slides.length) % slides.length;
      slides.forEach(function (s, i) { s.classList.toggle('on', i === idx); });
      dots.forEach(function (d, i) { d.classList.toggle('on', i === idx); });
    }
    function auto() {
      clearInterval(timer);
      if (!paused) timer = setInterval(function () { go(idx + 1); }, 5000);
    }
    el.querySelector('[data-hero-prev]').addEventListener('click', function () { go(idx - 1); auto(); });
    el.querySelector('[data-hero-next]').addEventListener('click', function () { go(idx + 1); auto(); });
    el.querySelector('[data-hero-pause]').addEventListener('click', function (e) {
      paused = !paused;
      e.currentTarget.querySelector('use').setAttribute('href', '/assets/icons.svg#' + (paused ? 'play' : 'pause'));
      auto();
    });
    dots.forEach(function (d) { d.addEventListener('click', function () { go(Number(d.getAttribute('data-dot'))); auto(); }); });
    auto();
  }

  /* ---------- 横向商品卡（原站 328×210） ---------- */
  function hcardHtml(p) {
    var stars = '';
    if (p.rating) {
      var full = Math.round(p.rating);
      stars = '<span class="rt"><span class="st">' + '★★★★★'.slice(0, full) + '☆☆☆☆☆'.slice(0, 5 - full) + '</span>' +
        '<span class="rc">(' + ZP.num(p.rcount) + ')</span></span>';
    }
    return '<li class="zp-hcard">' +
      '<a class="img" href="' + esc(p.url) + '" aria-label="' + esc(p.name) + '">' +
        '<img src="' + esc(ZP.img(p.img, 300)) + '" alt="' + esc(p.name) + '" loading="lazy">' +
        (p.isNew ? '<span class="b">신상품</span>' : '') +
      '</a>' +
      '<div class="info">' +
        '<a class="nm" href="' + esc(p.url) + '">' + esc(p.name) + '</a>' +
        (p.promo ? '<div class="promo">' + esc(p.promo) + '</div>' : '') +
        '<div class="unit">' + esc(p.pack || '') + (p.unit ? (p.pack ? ' ' : '') + '(' + esc(p.unit) + ')' : '') + '</div>' +
        '<div class="price">' + ZP.num(p.price) + '원</div>' +
        (stars || '<span class="rt"><span class="rc">리뷰 없음</span></span>') +
        '<button class="buy" type="button" data-hadd="' + esc(p.id) + '">장바구니 담기</button>' +
      '</div>' +
    '</li>';
  }

  /* ---------- 板块 ---------- */
  function sectionHead(title, hasNav) {
    return '<div class="zp-sec-head"><h2>' + esc(title) + '</h2>' +
      (hasNav ? '<span class="navs"><button type="button" class="prev" aria-label="이전">' + ZP.icon('arrowLeft') + '</button>' +
        '<button type="button" class="next" aria-label="다음">' + ZP.icon('arrowRight') + '</button></span>' : '') +
      '</div>';
  }

  function productsSection(s) {
    var cards = s.items.map(function (o) { return hcardHtml(prodFromCompact(o)); }).join('');
    return '<section class="zp-sec" data-sec="' + esc(s.key) + '">' + sectionHead(s.title, true) +
      '<ul class="zp-track">' + cards + '</ul></section>';
  }

  function bannersSection(s) {
    var cards = s.tiles.map(function (t) {
      return '<a class="zp-tile" href="/deals"><picture>' +
        '<source media="(max-width:760px)" srcset="' + esc(t.mo) + '">' +
        '<img src="' + esc(t.tl || t.pc) + '" alt="' + esc(t.label) + '" loading="lazy"></picture>' +
        '<span class="cap">' + esc(t.label) + '</span></a>';
    }).join('');
    return '<section class="zp-sec" data-sec="' + esc(s.key) + '">' + sectionHead(s.title, true) +
      '<div class="zp-track">' + cards + '</div></section>';
  }

  function gridSection(s) {
    var cards = s.items.map(function (o) { return hcardHtml(prodFromCompact(o)); }).join('');
    return '<section class="zp-sec" data-sec="' + esc(s.key) + '">' + sectionHead(s.title, false) +
      '<ul class="zp-hgrid">' + cards + '</ul></section>';
  }

  function renderSections(home) {
    var el = document.querySelector('[data-sections]');
    if (!el) return;
    el.innerHTML = (home.sections || []).map(function (s) {
      if (s.type === 'banners') return bannersSection(s);
      if (s.type === 'grid') return gridSection(s);
      return productsSection(s);
    }).join('');

    el.querySelectorAll('.zp-sec').forEach(function (sec) {
      var track = sec.querySelector('.zp-track');
      if (!track) return;
      var prev = sec.querySelector('.navs .prev'), next = sec.querySelector('.navs .next');
      var step = function () { return Math.max(336, track.clientWidth * 0.82); };
      prev && prev.addEventListener('click', function () { track.scrollBy({ left: -step(), behavior: 'smooth' }); });
      next && next.addEventListener('click', function () { track.scrollBy({ left: step(), behavior: 'smooth' }); });
    });
  }

  /* ---------- 底部 상품 목록 ---------- */
  function renderGrid(home) {
    var el = document.querySelector('[data-allproducts]');
    if (!el) return;
    var items = home.gridProducts || [];
    if (!items.length) { el.style.display = 'none'; return; }
    el.innerHTML = sectionHead('전체 상품', false) +
      '<ul class="zp-hgrid">' + items.map(function (o) { return hcardHtml(prodFromCompact(o)); }).join('') + '</ul>';
  }

  /* ---------- 横向卡加购（按钮委派） ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-hadd]') : null;
    if (!b) return;
    e.preventDefault();
    var card = b.closest('.zp-hcard');
    var id = b.getAttribute('data-hadd');
    ZP.load('/data/home.json').then(function (home) {
      var hit = null;
      (home.sections || []).forEach(function (s) {
        (s.items || []).forEach(function (o) { if (o.i === id) hit = hit || o; });
      });
      (home.gridProducts || []).forEach(function (o) { if (o.i === id) hit = hit || o; });
      if (!hit) { ZP.toast('상품 정보를 찾을 수 없습니다.'); return; }
      ZP.cart.add(prodFromCompact(hit), 1);
      ZP.toast('장바구니에 담았습니다.');
      try { ZP.pixel && ZP.pixel.addToCart(prodFromCompact(hit), 1); } catch (err) {}
    }).catch(function () { ZP.toast('잠시 후 다시 시도해 주세요.'); });
  });

  function boot() {
    renderGreet();
    ZP.load('/data/home.json').then(function (home) {
      renderHero(home);
      renderSections(home);
      renderGrid(home);
    }).catch(function (e) {
      console.error('[home] 数据加载失败', e);
      var el = document.querySelector('[data-sections]');
      if (el) el.innerHTML = '<div class="empty"><b>상품을 불러오지 못했습니다</b>잠시 후 새로고침해 주세요.</div>';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
