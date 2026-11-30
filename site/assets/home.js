/* 首页 —— 结构对齐原站：欢迎语 + 登录/注册卡 + hero（8px 边距 6:1）+ 轨道（328 卡） */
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
          '<span class="tx"><b>로그인</b><span>로그인 후, 배송 가능한 시간을 확인해 보세요.</span></span>' +
          chev + '</a>' +
        '<a class="zp-authcard" href="/register">' +
          '<span class="ic"><svg><use href="/assets/icons.svg#account_new"></use></svg></span>' +
          '<span class="tx"><b>회원가입</b><span>L.POINT 회원 가입하고 혜택 받아보세요.</span></span>' +
          chev + '</a>' +
      '</div>';
  }

  /* ---------- hero：1424×237（8px 边距）+ 底部 上一张/暂停/圆点/下一张 ---------- */
  function renderHero(home) {
    var el = document.querySelector('[data-hero]');
    if (!el) return;
    var tiles = home.hero || [];
    if (!tiles.length) { el.style.display = 'none'; return; }

    el.innerHTML = '<div class="zp-hero-main" data-hero-main>' +
      tiles.map(function (t, i) {
        return '<a class="slide' + (i === 0 ? ' on' : '') + '" href="/deals" aria-label="' + esc(t.label || t.alt || '기획전') + '">' +
          '<picture>' +
            '<source media="(max-width:760px)" srcset="' + esc(t.mo) + '">' +
            '<img src="' + esc(t.pc) + '" alt="' + esc(t.label) + '"' + (i ? ' loading="lazy"' : '') + '>' +
          '</picture></a>';
      }).join('') +
      '<div class="zp-hero-ctrl">' +
        '<button type="button" data-hero-prev aria-label="이전 배너"><svg><use href="/assets/icons.svg#arrow_left"></use></svg></button>' +
        '<button type="button" data-hero-pause aria-label="자동 넘김 정지"><svg><use href="/assets/icons.svg#pause"></use></svg></button>' +
        '<span class="zp-hero-dots">' + tiles.map(function (_, i) {
          return '<button type="button" data-dot="' + i + '"' + (i === 0 ? ' class="on"' : '') + ' aria-label="' + (i + 1) + '번째 배너"></button>';
        }).join('') + '</span>' +
        '<button type="button" data-hero-next aria-label="다음 배너"><svg><use href="/assets/icons.svg#arrow_right"></use></svg></button>' +
      '</div>' +
    '</div>';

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
      if (paused) return;
      timer = setInterval(function () { go(idx + 1); }, 5000);
    }
    el.querySelector('[data-hero-prev]').addEventListener('click', function () { go(idx - 1); auto(); });
    el.querySelector('[data-hero-next]').addEventListener('click', function () { go(idx + 1); auto(); });
    el.querySelector('[data-hero-pause]').addEventListener('click', function (e) {
      paused = !paused;
      e.currentTarget.querySelector('use').setAttribute('href', '/assets/icons.svg#' + (paused ? 'play' : 'pause'));
      auto();
    });
    dots.forEach(function (d) {
      d.addEventListener('click', function () { go(Number(d.getAttribute('data-dot'))); auto(); });
    });
    auto();
  }

  /* ---------- 优惠券（原站无此模块，压低权重保留） ---------- */
  function renderCoupons() {
    var el = document.querySelector('[data-coupons]');
    if (!el) return;
    var list = [
      { t: '신규 가입 5,000원 할인', d: '3만원 이상 · 1회', code: 'WELCOME5K' },
      { t: '제타패스 무료배송', d: '첫 달 배송비 0원', code: 'ZETTAPASS' },
      { t: '새벽배송 2,000원 할인', d: '4만원 이상 · 주중', code: 'FRESH2K' },
      { t: '카드 결제 5% 즉시할인', d: '최대 1만원 · 1일 1회', code: 'CARD5' }
    ];
    el.innerHTML = list.map(function (c) {
      return '<div class="zp-coupon"><div><div class="c-t">' + esc(c.t) + '</div>' +
        '<div class="c-d">' + esc(c.d) + '</div></div>' +
        '<button class="c-btn" type="button" data-coupon="' + esc(c.code) + '">쿠폰 받기</button></div>';
    }).join('');
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-coupon]');
      if (!b) return;
      b.classList.add('done');
      b.textContent = '받았어요';
      ZP.toast('쿠폰이 발급되었습니다.');
    });
  }

  /* ---------- 商品轨道 ---------- */
  function railHtml(title, sub, cards, moreHref) {
    return '<section class="section"><div class="section-head"><div>' +
      '<h2>' + esc(title) + '</h2>' + (sub ? '<div class="sub">' + esc(sub) + '</div>' : '') +
      '</div>' + (moreHref ? '<a class="more" href="' + moreHref + '">전체 보기 →</a>' : '') + '</div>' +
      '<div class="zp-rail"><button class="rail-nav prev" type="button" aria-label="이전">' + ZP.icon('arrowLeft') + '</button>' +
      '<ul class="rail-track">' + cards + '</ul>' +
      '<button class="rail-nav next" type="button" aria-label="다음">' + ZP.icon('arrowRight') + '</button></div></section>';
  }

  function bannerRail(r) {
    var tiles = r.tiles.slice(0, 8).map(function (t) {
      return '<a class="zp-card banner" href="/deals">' +
        '<span class="thumb"><picture>' +
        '<source media="(max-width:760px)" srcset="' + esc(t.mo) + '">' +
        '<img src="' + esc(t.tl || t.pc) + '" alt="' + esc(t.label) + '" loading="lazy"></picture></span>' +
        '</a>';
    }).join('');
    return railHtml(r.title || '기획전', '', tiles, '/deals');
  }

  function renderRails(home) {
    var el = document.querySelector('[data-rails]');
    if (!el) return;
    var out = [];
    var rails = home.rails || [];
    var banners = home.banners || [];
    (banners[0] ? [bannerRail(banners[0])] : []).forEach(function (x) { out.push(x); });
    rails.forEach(function (r, i) {
      var cards = r.items.map(function (o) { return ZP.cardHtml(prodFromCompact(o)); }).join('');
      out.push(railHtml(r.title, r.sub, cards, i === 0 ? '/best' : '/products/search'));
      if (banners[i + 1]) out.push(bannerRail(banners[i + 1]));
    });
    el.innerHTML = out.join('');

    el.querySelectorAll('.zp-rail').forEach(function (rail) {
      var track = rail.querySelector('.rail-track');
      var prev = rail.querySelector('.prev'), next = rail.querySelector('.next');
      var step = function () { return Math.max(336, track.clientWidth * 0.8); };
      prev && prev.addEventListener('click', function () { track.scrollBy({ left: -step(), behavior: 'smooth' }); });
      next && next.addEventListener('click', function () { track.scrollBy({ left: step(), behavior: 'smooth' }); });
    });
  }

  /* ---------- 类目宫格 ---------- */
  function renderCatGrid(home) {
    var el = document.querySelector('[data-catcards]');
    if (!el) return;
    ZP.load('/data/menu.json').then(function (menu) {
      var roots = (menu.roots || []).slice(0, 8);
      var thumbs = {};
      (home.categories || []).forEach(function (c) { thumbs[c.slug] = c.img; });
      el.innerHTML = roots.map(function (r) {
        var img = thumbs[r.slug];
        return '<li class="zp-card"><a class="thumb" href="/category/' + esc(r.slug) + '" style="aspect-ratio:16/9">' +
          (img ? '<img src="' + esc(ZP.img(img, 300)) + '" alt="' + esc(r.name) + '" loading="lazy">' : '') +
          '</a><div class="body"><a class="nm" href="/category/' + esc(r.slug) + '" style="min-height:20px">' + esc(r.name) + '</a>' +
          '<div class="meta"><span>' + ZP.num(r.count) + '개 상품</span></div></div></li>';
      }).join('');
    }).catch(function () {});
  }

  function boot() {
    renderGreet();
    ZP.load('/data/home.json').then(function (home) {
      renderHero(home);
      renderCoupons();
      renderRails(home);
      renderCatGrid(home);
    }).catch(function (e) {
      console.error('[home] 数据加载失败', e);
      var el = document.querySelector('[data-rails]');
      if (el) el.innerHTML = '<section class="section"><div class="empty"><b>상품을 불러오지 못했습니다</b>잠시 후 새로고침해 주세요.</div></section>';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
