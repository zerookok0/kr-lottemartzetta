/* =============================================================================
 *  全站布局：顶部快捷条 42px · header 行 56px · 导航 44px · 促销绿条 48px · 页脚
 *  数值对齐原站实测（见 base.css 顶部注释）
 * ============================================================================= */
(function () {
  'use strict';
  var ZP = window.ZP || {};
  var esc = ZP.esc, money = ZP.money;

  function ico(id, cls) {
    return '<svg class="' + (cls || '') + '" aria-hidden="true" focusable="false"><use href="/assets/icons.svg#' + id + '"></use></svg>';
  }

  /* 顶部条：用 /data/home.json 里抓到的原站图标+文案（内容与原站一致） */
  var STRIP_HREF = ['/delivery', '/info/about', '/delivery', '/delivery', '/info/shipping', '/info/exchange', '/deals', '/deals'];

  function stripHtml(quick) {
    var items = (quick || []).slice(0, 8).map(function (q, i) {
      return '<li><a href="' + (STRIP_HREF[i] || '/') + '"><img src="' + esc(q.img) + '" alt="" loading="lazy">' + esc(q.label) + '</a></li>';
    });
    if (!items.length) {
      items = ['배송점포: 제타플렉스 잠실점 302', '제타 이용법', '제타패스', '신선 보증'].map(function (t) {
        return '<li><a href="/delivery">' + ico('map_marker', 'ic') + esc(t) + '</a></li>';
      });
    }
    return '<div class="zt-strip" aria-label="빠른 메뉴"><ul>' + items.join('') +
      '</ul><span class="strip-more" aria-hidden="true">' + ico('arrow_right') + '</span></div>';
  }

  function headerHtml() {
    return '' +
    '<header class="zt-header" id="main-header">' +
      '<div class="h-main">' +
        '<button class="icon-btn mob-only" type="button" data-open-drawer aria-label="카테고리 열기">' + ico('menu') + '</button>' +
        '<a class="zt-logo" href="/" aria-label="롯데마트 제타 홈">' +
          '<svg class="zt-logo-svg" aria-hidden="true"><use href="/assets/icons.svg#logo"></use></svg>' +
        '</a>' +
        '<div class="zt-search">' +
          '<form action="/products/search" method="get" role="search">' +
            '<label class="sr-only" for="q">상품 검색</label>' +
            '<input id="q" name="q" type="search" autocomplete="off" placeholder="원하는 상품을 검색하세요" value="' + esc(ZP.qs ? ZP.qs('q') : '') + '">' +
            '<button class="s-btn" type="submit" aria-label="검색">' + ico('search') + '</button>' +
          '</form>' +
        '</div>' +
        '<div class="zt-actions">' +
          '<a class="zt-action login" href="/login">로그인' + ico('arrow_down', 'chev') + '</a>' +
          '<a class="zt-action book" href="/delivery">배송시간 예약</a>' +
          '<a class="zt-action cartpill" href="/cart" aria-label="장바구니">' +
            '<span class="lbl" data-cart-amount>0원</span></a>' +
        '</div>' +
      '</div>' +
      '<nav class="zt-nav" aria-label="주요 메뉴"><ul>' +
        '<li><button class="all-cat" type="button" data-open-drawer>카테고리' + ico('arrow_down') + '</button></li>' +
        '<li><a href="/deals">BIG SALE</a></li>' +
        '<li><a href="/account">즐겨찾기</a></li>' +
        '<li><a href="/cart">쇼핑리스트</a></li>' +
        '<li><a href="/delivery">정기주문</a></li>' +
        '<li><a href="/delivery">제타패스</a></li>' +
      '</ul></nav>' +
    '</header>' +
    '<div class="zt-promo" data-promo>' +
      '<a href="/deals">첫구매 20%, 최대 1만원 할인 <span style="opacity:.7">|</span> 구매 전 앱푸시 동의 시 L.POINT 1,000P 지급' +
        ico('arrow_up', 'chev') + '</a>' +
      '<button class="close" type="button" data-promo-close aria-label="배너 닫기">' + ico('close_default') + '</button>' +
    '</div>';
  }

  function drawerHtml(menu) {
    var cats = (menu && menu.roots) || [];
    var body = cats.map(function (c) {
      var kids = (c.kids || []).slice(0, 10).map(function (k) {
        return '<a class="d-sub" href="/category/' + esc(k.slug) + '">' + esc(k.name) +
          '<span>' + (k.count ? ZP.num(k.count) : '') + '</span></a>';
      }).join('');
      return '<div class="d-group">' +
        '<a class="d-root" href="/category/' + esc(c.slug) + '">' + esc(c.name) + '</a>' + kids + '</div>';
    }).join('');

    return '' +
    '<div class="zt-drawer-mask" data-drawer-mask></div>' +
    '<aside class="zt-drawer" data-drawer aria-label="전체 카테고리" aria-hidden="true">' +
      '<div class="d-head"><h2>카테고리</h2>' +
        '<button class="d-close" type="button" data-close-drawer aria-label="닫기">' + ico('close_default') + '</button></div>' +
      '<div class="d-body">' +
        '<div class="d-group"><a class="d-root" href="/deals">BIG SALE</a>' +
        '<a class="d-root" href="/best">베스트</a><a class="d-root" href="/new">신상품</a>' +
        '<a class="d-root" href="/products/search">전체 상품</a></div>' +
        body +
      '</div>' +
    '</aside>';
  }

  function footerHtml() {
    var C = window.ZP_CONFIG || {};
    var cs = C.cs || {};
    return '' +
    '<footer class="zt-footer" id="footer">' +
      '<div class="f-cols">' +
        '<div><h3>쇼핑정보</h3><ul>' +
          '<li><a href="/best">베스트</a></li><li><a href="/new">신상품</a></li>' +
          '<li><a href="/deals">특가</a></li><li><a href="/delivery">배송시간 예약</a></li>' +
          '<li><a href="/cart">장바구니</a></li></ul></div>' +
        '<div><h3>고객센터</h3><ul>' +
          '<li><a href="/info/faq">자주 묻는 질문</a></li><li><a href="/info/shipping">배송 안내</a></li>' +
          '<li><a href="/info/exchange">교환·환불 안내</a></li><li><a href="/info/faq">1:1 문의</a></li>' +
          '<li><a href="tel:' + esc(cs.tel || '1899-3000') + '">전화 상담 ' + esc(cs.tel || '1899-3000') + '</a></li></ul></div>' +
        '<div><h3>회사소개</h3><ul>' +
          '<li><a href="/info/about">회사 소개</a></li><li><a href="/info/terms">이용약관</a></li>' +
          '<li><a href="/info/privacy">개인정보처리방침</a></li><li><a href="/info/efinance">전자금융거래약관</a></li>' +
          '<li><a href="/info/youth">청소년보호정책</a></li></ul></div>' +
        '<div><h3>제타패스</h3><ul>' +
          '<li><a href="/delivery">새벽배송 안내</a></li><li><a href="/delivery">매장 수령 안내</a></li>' +
          '<li><a href="/info/faq">멤버십 혜택</a></li><li><a href="/account">주문 조회</a></li></ul></div>' +
      '</div>' +
      '<div class="f-legal">' +
        '<div class="f-links">' +
          '<a href="/info/about">회사 소개</a><a href="/info/terms">이용약관</a>' +
          '<a href="/info/efinance">전자금융거래약관</a><a href="/info/privacy"><b>개인정보처리방침</b></a>' +
          '<a href="/info/youth">청소년보호정책</a><a href="/info/faq">고객센터</a>' +
        '</div>' +
        '<div class="f-info">' +
          '<div><strong>롯데쇼핑(주)롯데마트사업본부</strong> 대표이사 : 정현석, 신동빈, 차우철, 임재철</div>' +
          '<div>주소 : 서울특별시 송파구 올림픽로 269 (신천동, 롯데캐슬골드 6층)</div>' +
          '<div>사업자등록번호 : 215-85-13569 · 통신판매업 신고 : 제 3366호 · 호스팅 서비스사업자 : 롯데쇼핑(주)롯데마트사업본부</div>' +
          '<div>안전거래 : 롯데쇼핑(주) 롯데마트사업본부 에스크로 서비스 가입사실 확인</div>' +
          '<div>고객상담전화 : ' + esc(cs.tel || '1899-3000') + ' (유료) · 이메일 : ' + esc(cs.email || 'lottemartzetta@lotte.net') + '</div>' +
        '</div>' +
        '<div class="pay-badges" aria-label="결제 수단">' +
          '<span>' + ico('visa') + '</span><span>' + ico('mastercard') + '</span>' +
          '<span>' + ico('lpay') + '</span><span>카카오페이</span><span>네이버페이</span><span>에스크로</span>' +
        '</div>' +
        '<div class="f-copy">© Copyright LOTTE MART. All rights reserved.</div>' +
      '</div>' +
    '</footer>';
  }

  function mobileBarHtml(active) {
    var items = [
      { href: '/', t: '홈', ic: 'home', k: 'home' },
      { href: '/products/search', t: '검색', ic: 'search', k: 'search' },
      { href: '/deals', t: '카테고리', ic: 'menu', k: 'category' },
      { href: '/cart', t: '장바구니', ic: 'trolley', k: 'cart' }
    ];
    return '<nav class="zt-mobile-bar" aria-label="모바일 메뉴"><ul>' + items.map(function (i) {
      return '<li><a href="' + i.href + '"' + (active === i.k ? ' class="on"' : '') + '>' + ico(i.ic) +
        '<span>' + i.t + '</span></a></li>';
    }).join('') + '</ul></nav>';
  }

  /* ---------------- 交互 ---------------- */
  function bindDrawer() {
    var drawer = document.querySelector('[data-drawer]');
    var mask = document.querySelector('[data-drawer-mask]');
    if (!drawer) return;
    function open() {
      drawer.classList.add('on'); mask.classList.add('on');
      drawer.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
    }
    function close() {
      drawer.classList.remove('on'); mask.classList.remove('on');
      drawer.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    }
    document.querySelectorAll('[data-open-drawer]').forEach(function (b) { b.addEventListener('click', open); });
    document.querySelectorAll('[data-close-drawer]').forEach(function (b) { b.addEventListener('click', close); });
    mask && mask.addEventListener('click', close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    window.__openDrawer = open;
  }

  function bindPromo() {
    var bar = document.querySelector('[data-promo]');
    if (!bar) return;
    var off = false;
    try { off = localStorage.getItem('zp_promo_off') === '1'; } catch (e) {}
    if (off) bar.classList.add('off');
    var btn = bar.querySelector('[data-promo-close]');
    if (btn) btn.addEventListener('click', function () {
      bar.classList.add('off');
      try { localStorage.setItem('zp_promo_off', '1'); } catch (e) {}
    });
  }

  function render() {
    var page = document.body.getAttribute('data-page') || '';
    Promise.all([
      ZP.load('/data/menu.json').catch(function () { return {}; }),
      ZP.load('/data/home.json').catch(function () { return {}; })
    ]).then(function (res) {
      var menu = res[0] || {}, home = res[1] || {};
      window.__MENU__ = menu;
      var h = document.querySelector('[data-zp-header]');
      if (h) h.outerHTML = stripHtml(home.quick) + headerHtml();
      var d = document.querySelector('[data-zp-drawer]');
      if (d) d.outerHTML = drawerHtml(menu);
      var f = document.querySelector('[data-zp-footer]');
      if (f) f.outerHTML = footerHtml();
      var m = document.querySelector('[data-zp-mobilebar]');
      if (m) m.outerHTML = mobileBarHtml(page);
      bindDrawer();
      bindPromo();
      ZP.updateBadge && ZP.updateBadge();
      document.dispatchEvent(new CustomEvent('zp:layout-ready'));
    }).catch(function (e) {
      console.warn('[layout] menu.json 读取失败', e);
      var h = document.querySelector('[data-zp-header]');
      if (h) h.outerHTML = stripHtml() + headerHtml();
      var f = document.querySelector('[data-zp-footer]');
      if (f) f.outerHTML = footerHtml();
      bindDrawer();
      bindPromo();
    });
  }

  window.ZP_LAYOUT = { headerHtml: headerHtml, stripHtml: stripHtml, footerHtml: footerHtml, icon: ico };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
  else render();
})();
