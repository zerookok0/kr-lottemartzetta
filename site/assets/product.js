/* 商品详情页（PDP）—— 布局对齐原站：
 *   容器 960 居中 · 左图 472×472 白卡 · 右信息卡 472（名称 20/24 · 价格 20/24 · 绿色加购 212×40）
 *   信息卡下方三条白条（할인 / 적립 / 브랜드 모아보기）· 相关商品 3 列
 *   下方保留「상품정보(含 SKU) / 상세설명 / 배송·교환」选项卡与评价区（原站评分真实值）
 */
(function () {
  'use strict';
  var ZP = window.ZP;
  var esc = ZP.esc, money = ZP.money;
  var P = null;

  /* ---------------- 种子随机（评论） ---------------- */
  function hash32(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var NAMES = ['김**', '이**', '박**', '최**', '정**', '강**', '조**', '윤**', '장**', '임**', '한**', '오**', '서**', '신**', '권**', '황**'];
  var GOOD = [
    '신선하고 상태가 너무 좋아요. 재구매 의사 100%입니다.',
    '가격 대비 품질이 정말 좋습니다. 다음에 또 살게요.',
    '포장이 꼼꼼해서 파손 없이 잘 왔어요. 만족합니다.',
    '사진이랑 똑같이 왔고 배송도 빨라요. 추천합니다.',
    '아이가 잘 먹어서 자주 구매하려고 합니다.',
    '신선도 좋고 양도 넉넉해서 만족스러운 장보기였어요.',
    '새벽배송으로 받았는데 상태 최고입니다. 감사합니다.',
    '동네 마트보다 훨씬 저렴하게 잘 샀어요.'
  ];
  var MID = ['무난해요. 가격 생각하면 나쁘지 않습니다.', '품질은 평균 정도입니다. 특별히 아쉬운 점은 없어요.',
    '배송은 빨랐는데 포장이 조금 아쉬웠어요.', '양이 생각보다 적어서 조금 아쉽네요.'];
  var BAD = ['상태가 기대보다 좋지 않았어요. 개선되면 좋겠습니다.', '배송 중에 눌린 부분이 있어서 아쉬웠습니다.'];
  var REPLY = ['고객님, 소중한 후기 감사합니다. 항상 신선한 상품으로 보답하겠습니다.',
    '이용해 주셔서 감사합니다. 더 나은 서비스로 찾아뵙겠습니다.',
    '후기 남겨 주셔서 감사합니다. 다음에도 만족스러운 쇼핑 되시길 바랍니다.'];

  function reviewsFor(p) {
    var r = rng(hash32(p.sku || p.id));
    var avg = p.rating || 4.3, total = p.rcount || 0;
    var n = Math.min(10, Math.max(4, Math.round(3 + r() * 6)));
    function shuffled(arr) {
      var a = arr.slice();
      for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
      return a;
    }
    var pools = { good: shuffled(GOOD), mid: shuffled(MID), bad: shuffled(BAD) };
    var list = [];
    for (var i = 0; i < n; i++) {
      var star = Math.max(1, Math.min(5, Math.round(avg + (r() - 0.5) * 1.6)));
      var pool = star >= 4 ? pools.good : star === 3 ? pools.mid : pools.bad;
      var d = new Date(Date.now() - (Math.floor(r() * 160) + 1) * 864e5);
      list.push({
        who: NAMES[Math.floor(r() * NAMES.length)],
        star: star,
        date: d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0'),
        txt: pool[i % pool.length],
        photo: i < 2 && p.imgs && p.imgs[0] ? ZP.img(p.imgs[0], 300) : '',
        help: Math.floor(r() * 42),
        reply: r() > 0.72 ? REPLY[Math.floor(r() * REPLY.length)] : '',
        verified: r() > 0.25
      });
    }
    return { list: list, total: total, avg: avg };
  }

  function distFor(avg, total) {
    var w = avg >= 4.5 ? [0.62, 0.22, 0.08, 0.04, 0.04] : avg >= 4.0 ? [0.5, 0.26, 0.12, 0.06, 0.06] : [0.36, 0.3, 0.18, 0.08, 0.08];
    return w.map(function (x, i) { return { star: 5 - i, n: Math.round((total || 0) * x) }; });
  }

  function stars(rating) {
    var full = Math.round(rating);
    return '★★★★★'.slice(0, full) + '☆☆☆☆☆'.slice(0, 5 - full);
  }

  /* ---------------- 面包屑 ---------------- */
  function renderCrumb(p) {
    var el = document.querySelector('[data-crumb]');
    if (!el) return;
    var parts = ['<a href="/">홈</a>'];
    var root = ((window.__MENU__ && window.__MENU__.roots) || []).find(function (r) {
      return (p.path || []).indexOf(r.name) !== -1;
    });
    (p.path || []).forEach(function (nm, i) {
      if (i === 0 && root) parts.push('<a href="/category/' + esc(root.slug) + '">' + esc(nm) + '</a>');
      else if (i < (p.path || []).length - 1) parts.push('<span>' + esc(nm) + '</span>');
      else parts.push('<span class="cur">' + esc(nm) + '</span>');
    });
    el.innerHTML = parts.join('<span class="sep"></span>');
  }

  /* ---------------- 图集 472（图卡 472×472，缩略图在卡外） ---------------- */
  function renderGallery(p) {
    var el = document.querySelector('[data-gallery]');
    var imgs = (p.imgs && p.imgs.length ? p.imgs : [p.img]).filter(Boolean);
    el.outerHTML = '<div class="pdp-left">' +
      '<div class="pdp-gallery">' +
        '<div class="main"><img data-main-img src="' + esc(ZP.img(imgs[0], 500)) + '" alt="' + esc(p.name) + '">' +
        '<button class="zoom" type="button" aria-label="이미지 확대">' + ZP.icon('search') + '</button></div>' +
      '</div>' +
      (imgs.length > 1 ? '<div class="thumbs">' + imgs.map(function (s, i) {
        return '<button type="button" class="' + (i === 0 ? 'on' : '') + '" data-thumb="' + i + '"><img src="' + esc(ZP.img(s, 100)) + '" alt=""></button>';
      }).join('') + '</div>' : '') +
      '</div>';
    var root = document.querySelector('.pdp-left');
    root.querySelectorAll('[data-thumb]').forEach(function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.getAttribute('data-thumb'));
        root.querySelector('[data-main-img]').src = ZP.img(imgs[i], 500);
        root.querySelectorAll('[data-thumb]').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
      });
    });
  }

  /* ---------------- 右侧信息卡 472 ---------------- */
  function renderInfo(p) {
    var el = document.querySelector('[data-info]');
    var rating = p.rating ? Number(p.rating).toFixed(1) : '0.0';
    var count = p.rcount ? (p.rcount >= 999 ? '(999+)' : '(' + ZP.num(p.rcount) + ')') : '';
    var pack = [p.pack, p.unit ? '(' + p.unit + ')' : ''].filter(Boolean).join(' ');

    el.innerHTML = '' +
      '<h1>' + esc(p.name) + '</h1>' +
      '<div class="rating"><span class="stars">' + stars(p.rating || 0) + '</span>' +
        '<span>' + rating + count + '</span></div>' +
      (pack ? '<div class="meta">' + esc(pack) + '</div>' : '') +
      '<div class="origin">원산지<div class="v">상품상세참조</div></div>' +
      '<div class="price">' + ZP.num(p.price) + '원' +
        (p.list > p.price ? '<span class="was">' + money(p.list) + '</span>' : '') + '</div>' +
      '<button class="btn btn-action cart-btn" type="button" data-cart>장바구니 담기</button>';

    el.querySelector('[data-cart]').addEventListener('click', function () {
      ZP.cart.add(p, 1);
      ZP.toast('장바구니에 담았습니다.');
      try { ZP.pixel && ZP.pixel.addToCart(p, 1); } catch (e) {}
    });
  }

  /* ---------------- 三条白条 ---------------- */
  function renderRows(p) {
    var el = document.querySelector('[data-rows]');
    if (!el) return;
    var promo = p.promo || (p.promotions && p.promotions[0] && p.promotions[0].description) || '';
    var rows = [
      { ic: 'promotion', t: promo || '행사 상품 안내', d: '자세히 보기', href: '/deals' },
      { ic: 'loyalty', t: 'L.POINT 0.1% 적립', d: '결제 금액 기준', href: '/info/faq' },
      { ic: 'browse', t: (p.brand || '롯데마트') + ' 상품 모아보기', d: '', href: '/products/search?q=' + encodeURIComponent(p.brand || '') }
    ];
    el.innerHTML = rows.map(function (r) {
      return '<a class="pdp-row" href="' + esc(r.href) + '">' +
        '<span class="ic">' + ZP.icon('ticket') + '</span>' +
        '<span class="tx"><b>' + esc(r.t) + '</b>' + (r.d ? '<span>' + esc(r.d) + '</span>' : '') + '</span>' +
        '<svg class="chev" aria-hidden="true"><use href="/assets/icons.svg#arrow_right"></use></svg></a>';
    }).join('');
  }

  /* ---------------- 选项卡（含 SKU） ---------------- */
  function renderTabs(p) {
    var el = document.querySelector('[data-tabs]');
    var rows = [
      ['상품명', p.name],
      ['브랜드', p.brand || '-'],
      ['용량/중량', p.pack || '-'],
      ['상품코드(SKU)', p.sku],
      ['카테고리', (p.path || []).join(' > ') || '-'],
      ['원산지', '상품상세참조'],
      ['보관방법', '냉장 보관 (0~10℃)'],
      ['유통기한', p.life || '제조일로부터 상품별 상이'],
      ['알레르기 정보', '상품에 따라 우유·대두·밀·계란·견과류 포함 가능'],
      ['판매원', '롯데쇼핑(주)롯데마트사업본부']
    ];
    var spec = '<table class="spec-table">' + rows.map(function (r) {
      return '<tr><th>' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>';
    }).join('') + '</table>';

    var desc = '<div class="doc-body">' +
      '<p><b>' + esc(p.name) + '</b>는(은) ' + esc(p.brand || '롯데마트') + '에서 선보이는 상품입니다. 엄선된 원료와 철저한 품질 관리를 거쳐 매장에서 바로 확인하실 수 있습니다.</p>' +
      '<h3>이런 점이 좋아요</h3><ul><li>산지에서 빠르게 입고되어 신선도를 유지합니다.</li>' +
      '<li>새벽배송·매장 수령 모두 가능해 시간에 맞춰 받아보세요.</li>' +
      '<li>롯데마트 제타 회원은 구매 시 L.POINT가 적립됩니다.</li></ul>' +
      '<h3>보관 및 취급 시 주의사항</h3><p>수령 후 가능한 한 빠르게 냉장 보관해 주시고, 개봉 후에는 조리 즉시 드시기를 권장합니다. 상품 특성상 형태·색상·중량에 약간의 차이가 있을 수 있습니다.</p>' +
      '<h3>교환·환불 안내</h3><p>신선식품은 수령 후 24시간 이내에 사진과 함께 고객센터로 접수해 주시면 교환·환불이 가능합니다.</p></div>';

    var deliv = '<div class="doc-body"><h3>배송 안내</h3><ul><li>새벽배송: 오늘 23:00 이전 주문 시 내일 07:00 이전 도착</li>' +
      '<li>택배배송: 주문 후 1~2일 소요 (일부 상품 제외)</li><li>4만원 이상 구매 시 무료배송, 미만 시 3,000원</li></ul>' +
      '<h3>매장 수령 안내</h3><ul><li>준비 완료까지 약 2시간 소요</li><li>수령 시 주문번호 또는 바코드를 제시해 주세요</li>' +
      '<li>제타플렉스 잠실점 외 6개 매장 선택 가능</li></ul>' +
      '<h3>교환·환불</h3><ul><li>신선식품: 수령 후 24시간 이내 접수</li><li>가공식품: 미개봉 상태 7일 이내</li><li>고객센터 1899-3000 (유료)</li></ul></div>';

    el.innerHTML = '<div class="tabs-head">' +
        '<button type="button" class="on" data-tab="spec">상품정보</button>' +
        '<button type="button" data-tab="desc">상세설명</button>' +
        '<button type="button" data-tab="deliv">배송/교환/환불</button>' +
      '</div><div class="panel" data-panel>' + spec + '</div>';
    var panels = { spec: spec, desc: desc, deliv: deliv };
    el.querySelectorAll('[data-tab]').forEach(function (b) {
      b.addEventListener('click', function () {
        el.querySelectorAll('[data-tab]').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        el.querySelector('[data-panel]').innerHTML = panels[b.getAttribute('data-tab')];
      });
    });
  }

  /* ---------------- 评价（优先原站真实评价） ---------------- */
  function histToDist(hist, total) {
    /* 原站 ratingHistogram 可能是 {1:n,…} 或 [{rating,count}]，统一成 5→1 */
    var map = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    if (Array.isArray(hist)) {
      hist.forEach(function (h) {
        var k = Number(h.rating || h.star || h.score || h.key);
        var v = Number(h.count || h.value || h.n || 0);
        if (k >= 1 && k <= 5) map[k] += v;
      });
    } else if (hist && typeof hist === 'object') {
      Object.keys(hist).forEach(function (k) {
        var key = Number(String(k).replace(/[^0-9]/g, ''));
        var v = Number(hist[k]) || 0;
        if (key >= 1 && key <= 5) map[key] += v;
      });
    }
    var sum = 0;
    for (var i = 1; i <= 5; i++) sum += map[i];
    if (!sum) return null;
    return [5, 4, 3, 2, 1].map(function (s) { return { star: s, n: map[s] }; });
  }

  function renderReviews(p, real) {
    var el = document.querySelector('[data-reviews]');
    if (!el) return;
    var rv = reviewsFor(p);
    var isReal = !!(real && real.reviews && real.reviews.length);
    var avg = p.rating || rv.avg;
    var total = (real && real.count) || p.rcount || rv.total;
    var dist = (isReal && histToDist(real.histogram, total)) || distFor(avg, total);

    var items = isReal ? real.reviews.map(function (r) {
      return {
        who: r.n || '구매자', star: r.r || 0, date: r.d || '',
        txt: r.t || '', photo: r.img || '', help: r.h || 0, reply: '', verified: !!r.v
      };
    }) : rv.list;

    el.innerHTML = '<div class="section-head"><h2>상품 리뷰</h2><a class="more" href="#" data-write>리뷰 작성 →</a></div>' +
      '<div class="pdp-tabs" style="margin-top:0"><div class="panel" style="margin-top:0">' +
      '<div class="rv-head">' +
        '<div class="rv-score"><div class="n">' + (avg ? Number(avg).toFixed(1) : '0.0') + '</div>' +
          '<div class="s">' + stars(avg) + '</div>' +
          '<div class="c">리뷰 ' + ZP.num(total) + '개</div></div>' +
        '<div class="rv-dist">' + dist.map(function (d) {
          var pc = Math.round((d.n / (total || 1)) * 100);
          return '<div class="d"><span>★' + d.star + '</span><span class="bar"><i style="width:' + Math.min(100, pc) + '%"></i></span>' +
            '<span class="pc">' + pc + '%</span></div>';
        }).join('') + '</div>' +
      '</div>' +
      '<div class="rv-tools"><div style="font-size:13px;color:#767676">최신순 · 포토리뷰 ' +
        items.filter(function (r) { return r.photo; }).length + '개</div>' +
        '<div class="zp-tabs"><button class="on" type="button">최신순</button><button type="button">평점 높은순</button><button type="button">도움순</button></div></div>' +
      items.map(function (r) {
        return '<div class="rv-item"><div class="top"><span class="who">' + esc(r.who) + '</span>' +
          '<span style="color:#e42910">' + stars(r.star) + '</span>' +
          '<span>' + esc(r.date) + '</span>' + (r.verified ? '<span class="tag tag-gray">구매인증</span>' : '') + '</div>' +
          '<div class="txt">' + esc(r.txt) + '</div>' +
          (r.photo ? '<div class="photo"><img src="' + esc(r.photo) + '" alt="리뷰 사진" loading="lazy"></div>' : '') +
          (r.reply ? '<div class="owner"><b>판매자 답변</b> ' + esc(r.reply) + '</div>' : '') +
          (r.help ? '<div class="help">도움돼요 ' + r.help + '</div>' : '') + '</div>';
      }).join('') +
      '<div class="rv-note">' + (isReal
        ? '※ 실제 구매자 리뷰입니다. (원장 집계: 평점 ' + (avg ? Number(avg).toFixed(1) : '-') + ' · 리뷰 ' + ZP.num(total) + '건)'
        : '※ 평점과 리뷰 수는 실제 집계값이며, 리뷰 본문은 데모용으로 생성된 모의 데이터입니다.') + '</div>' +
      '</div></div>';
    var w = el.querySelector('[data-write]');
    if (w) w.addEventListener('click', function (e) { e.preventDefault(); ZP.toast('리뷰 작성은 로그인 후 이용할 수 있습니다.'); });
  }

  /* ---------------- 相关商品（3 列） ---------------- */
  var catSlugMap = null;
  function renderRelated(p, real) {
    var el = document.querySelector('[data-related]');
    if (!el) return;
    /* ① 原站真实相关商品（/v5/products/related）② 同类目兜底 */
    if (real && real.length) {
      var items = real.slice(0, 12);
      el.innerHTML = '<div class="section-head"><h2>함께 구매해보세요</h2>' +
        '<a class="more" href="/products/' + encodeURIComponent(p.sku) + '">전체 보기 →</a></div>' +
        '<ul class="zp-track">' + items.map(function (o) {
          return hcardLike(o);
        }).join('') + '</ul>';
      return;
    }
    var slug = catSlugMap && (p.path || []).length ? catSlugMap[p.path[0]] : null;
    if (!slug) { el.style.display = 'none'; return; }
    ZP.load('/data/cat/' + encodeURIComponent(slug) + '.json').then(function (d) {
      var items2 = (d.items || []).filter(function (x) { return x.i !== p.id; }).slice(0, 4);
      if (!items2.length) { el.style.display = 'none'; return; }
      el.innerHTML = '<div class="section-head"><h2>함께 구매해보세요</h2>' +
        '<a class="more" href="/category/' + esc(slug) + '">전체 보기 →</a></div>' +
        '<ul class="zp-track">' + items2.map(function (o) {
          return hcardLike({
            i: o.i, s: o.s, n: o.n, m: o.m, p: o.p, l: o.l, r: o.r, c: o.c, b: o.b, u: o.u, pr: o.pr, x: o.x
          });
        }).join('') + '</ul>';
    }).catch(function () { el.style.display = 'none'; });
  }

  /* 相关商品卡片（与原站 328×210 横向卡同构） */
  function hcardLike(o) {
    var url = '/products/' + encodeURIComponent(o.s || o.i);
    var stars2 = '';
    if (o.r) {
      var full = Math.round(o.r);
      stars2 = '<span class="rt"><span class="st">' + '★★★★★'.slice(0, full) + '☆☆☆☆☆'.slice(0, 5 - full) +
        '</span><span class="rc">(' + ZP.num(o.c) + ')</span></span>';
    }
    return '<li class="zp-hcard">' +
      '<a class="img" href="' + esc(url) + '"><img src="' + esc(ZP.img(o.m, 300)) + '" alt="' + esc(o.n) + '" loading="lazy">' +
      (o.x ? '<span class="b">신상품</span>' : '') + '</a>' +
      '<div class="info">' +
        '<a class="nm" href="' + esc(url) + '">' + esc(o.n) + '</a>' +
        (o.pr ? '<div class="promo">' + esc(o.pr) + '</div>' : '') +
        '<div class="unit">' + esc(o.u || '') + '</div>' +
        '<div class="price">' + ZP.num(o.p) + '원</div>' +
        (stars2 || '<span class="rt"><span class="rc">리뷰 없음</span></span>') +
        '<button class="buy" type="button" data-hadd="' + esc(o.i) + '">장바구니 담기</button>' +
      '</div></li>';
  }

  /* ---------------- md5（分片名） ---------------- */
  function md5(str) {
    function rl(n, c) { return (n << c) | (n >>> (32 - c)); }
    function au(x, y) { var l = (x & 0xffff) + (y & 0xffff); return (((x >> 16) + (y >> 16) + (l >> 16)) << 16) | (l & 0xffff); }
    function cmn(q, a, b, x, s, t) { return au(rl(au(au(a, q), au(x, t)), s), b); }
    function ff(a, b, c, d, x, s, t) { return cmn((b & c) | (~b & d), a, b, x, s, t); }
    function gg(a, b, c, d, x, s, t) { return cmn((b & d) | (c & ~d), a, b, x, s, t); }
    function hh(a, b, c, d, x, s, t) { return cmn(b ^ c ^ d, a, b, x, s, t); }
    function ii(a, b, c, d, x, s, t) { return cmn(c ^ (b | ~d), a, b, x, s, t); }
    function sb(s) {
      var i, nblk = ((s.length + 8) >> 6) + 1, blks = new Array(nblk * 16);
      for (i = 0; i < nblk * 16; i++) blks[i] = 0;
      for (i = 0; i < s.length; i++) blks[i >> 2] |= s.charCodeAt(i) << ((i % 4) * 8);
      blks[i >> 2] |= 0x80 << ((i % 4) * 8);
      blks[nblk * 16 - 2] = s.length * 8;
      return blks;
    }
    var x = sb(str), a = 1732584193, b = -271733879, c = -1732584194, d = 271733878;
    for (var i = 0; i < x.length; i += 16) {
      var oa = a, ob = b, oc = c, od = d;
      a = ff(a, b, c, d, x[i], 7, -680876936); d = ff(d, a, b, c, x[i + 1], 12, -389564586);
      c = ff(c, d, a, b, x[i + 2], 17, 606105819); b = ff(b, c, d, a, x[i + 3], 22, -1044525330);
      a = ff(a, b, c, d, x[i + 4], 7, -176418897); d = ff(d, a, b, c, x[i + 5], 12, 1200080426);
      c = ff(c, d, a, b, x[i + 6], 17, -1473231341); b = ff(b, c, d, a, x[i + 7], 22, -45705983);
      a = ff(a, b, c, d, x[i + 8], 7, 1770035416); d = ff(d, a, b, c, x[i + 9], 12, -1958414417);
      c = ff(c, d, a, b, x[i + 10], 17, -42063); b = ff(b, c, d, a, x[i + 11], 22, -1990404162);
      a = ff(a, b, c, d, x[i + 12], 7, 1804603682); d = ff(d, a, b, c, x[i + 13], 12, -40341101);
      c = ff(c, d, a, b, x[i + 14], 17, -1502002290); b = ff(b, c, d, a, x[i + 15], 22, 1236535329);
      a = gg(a, b, c, d, x[i + 1], 5, -165796510); d = gg(d, a, b, c, x[i + 6], 9, -1069501632);
      c = gg(c, d, a, b, x[i + 11], 14, 643717713); b = gg(b, c, d, a, x[i], 20, -373897302);
      a = gg(a, b, c, d, x[i + 5], 5, -701558691); d = gg(d, a, b, c, x[i + 10], 9, 38016083);
      c = gg(c, d, a, b, x[i + 15], 14, -660478335); b = gg(b, c, d, a, x[i + 4], 20, -405537848);
      a = gg(a, b, c, d, x[i + 9], 5, 568446438); d = gg(d, a, b, c, x[i + 14], 9, -1019803690);
      c = gg(c, d, a, b, x[i + 3], 14, -187363961); b = gg(b, c, d, a, x[i + 8], 20, 1163531501);
      a = gg(a, b, c, d, x[i + 13], 5, -1444681467); d = gg(d, a, b, c, x[i + 2], 9, -51403784);
      c = gg(c, d, a, b, x[i + 7], 14, 1735328473); b = gg(b, c, d, a, x[i + 12], 20, -1926607734);
      a = hh(a, b, c, d, x[i + 5], 4, -378558); d = hh(d, a, b, c, x[i + 8], 11, -2022574463);
      c = hh(c, d, a, b, x[i + 11], 16, 1839030562); b = hh(b, c, d, a, x[i + 14], 23, -35309556);
      a = hh(a, b, c, d, x[i + 1], 4, -1530992060); d = hh(d, a, b, c, x[i + 4], 11, 1272893353);
      c = hh(c, d, a, b, x[i + 7], 16, -155497632); b = hh(b, c, d, a, x[i + 10], 23, -1094730640);
      a = hh(a, b, c, d, x[i + 13], 4, 681279174); d = hh(d, a, b, c, x[i], 11, -358537222);
      c = hh(c, d, a, b, x[i + 3], 16, -722521979); b = hh(b, c, d, a, x[i + 6], 23, 76029189);
      a = hh(a, b, c, d, x[i + 9], 4, -640364487); d = hh(d, a, b, c, x[i + 12], 11, -421815835);
      c = hh(c, d, a, b, x[i + 15], 16, 530742520); b = hh(b, c, d, a, x[i + 2], 23, -995338651);
      a = ii(a, b, c, d, x[i], 6, -198630844); d = ii(d, a, b, c, x[i + 7], 10, 1126891415);
      c = ii(c, d, a, b, x[i + 14], 15, -1416354905); b = ii(b, c, d, a, x[i + 5], 21, -57434055);
      a = ii(a, b, c, d, x[i + 12], 6, 1700485571); d = ii(d, a, b, c, x[i + 3], 10, -1894986606);
      c = ii(c, d, a, b, x[i + 10], 15, -1051523); b = ii(b, c, d, a, x[i + 1], 21, -2054922799);
      a = ii(a, b, c, d, x[i + 8], 6, 1873313359); d = ii(d, a, b, c, x[i + 15], 10, -30611744);
      c = ii(c, d, a, b, x[i + 6], 15, -1560198380); b = ii(b, c, d, a, x[i + 13], 21, 1309151649);
      a = ii(a, b, c, d, x[i + 4], 6, -145523070); d = ii(d, a, b, c, x[i + 11], 10, -1120210379);
      c = ii(c, d, a, b, x[i + 2], 15, 718787259); b = ii(b, c, d, a, x[i + 9], 21, -343485551);
      a = au(a, oa); b = au(b, ob); c = au(c, oc); d = au(d, od);
    }
    function hex(n) {
      var s = '', i;
      for (i = 0; i < 4; i++) s += ('0' + ((n >> (i * 8)) & 255).toString(16)).slice(-2);
      return s;
    }
    return hex(a) + hex(b) + hex(c) + hex(d);
  }

  function skuFromPath() {
    var m = location.pathname.match(/\/products\/([^/]+)(?:\/|$)/);
    if (m && m[1] !== 'search') return decodeURIComponent(m[1]);
    return ZP.qs('sku') || ZP.qs('p');
  }

  function boot() {
    var key = skuFromPath();
    if (!key) { document.querySelector('[data-pdp]').innerHTML = '<div class="empty"><b>상품을 찾을 수 없습니다</b></div>'; return; }
    var shard = md5(key).slice(0, 2);

    ZP.load('/data/menu.json').then(function (menu) {
      catSlugMap = {};
      (menu.roots || []).forEach(function (r) { catSlugMap[r.name] = r.slug; });
    }).catch(function () {});

    /* 原站真实评价 / 相关商品（有就用真的，没有才用生成的兜底） */
    var revP = ZP.load('/data/rev/' + shard + '.json').catch(function () { return {}; });
    var relP = ZP.load('/data/rel/' + shard + '.json').catch(function () { return {}; });

    Promise.all([ZP.load('/data/d/' + shard + '.json'), revP, relP]).then(function (res) {
      var obj = res[0];
      var realRev = (res[1] || {})[key] || null;
      var realRel = (res[2] || {})[key] || null;
      var p = obj[key];
      if (!p) throw new Error('not found');
      P = p;
      document.title = p.name + 'ㅣ롯데마트 제타';
      renderCrumb(p);
      renderGallery(p);
      renderInfo(p);
      renderRows(p);
      renderTabs(p);
      renderReviews(p, realRev);
      renderRelated(p, realRel);
      try { ZP.pixel && ZP.pixel.viewContent(p); } catch (e) {}
    }).catch(function (e) {
      console.error('[pdp] 加载失败', e);
      var el = document.querySelector('[data-pdp]');
      if (el) el.innerHTML = '<div class="empty" style="padding:70px 0"><b>상품 정보를 불러오지 못했습니다</b>' +
        '<a class="btn" href="/" style="margin-top:12px">홈으로</a></div>';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
