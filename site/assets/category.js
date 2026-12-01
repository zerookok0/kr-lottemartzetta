/* 类目页 / 베스트 / 신상품 / 특가 —— 数据来自 /data/cat/<slug>.json */
(function () {
  'use strict';
  var ZP = window.ZP;
  var esc = ZP.esc;
  var PER = 24;

  var state = { all: [], view: [], page: 1, sort: 'recommend', brands: {}, price: '', rating: 0, flags: {} };

  function prodFromCompact(o) {
    return {
      id: o.i, sku: o.s, name: o.n, img: o.m, price: o.p, list: o.l,
      rating: o.r, rcount: o.c, brand: o.b, unit: o.u, promo: o.pr, isNew: !!o.x,
      url: '/products/' + encodeURIComponent(o.s || o.i), pack: ''
    };
  }

  /* 路径 → 目标数据文件
   *  /category/<slug>   → /data/cat/<slug>.json
   *  /best /new /deals  → 由 /data/cat/all.json（构建时生成）过滤
   */
  function target() {
    var p = location.pathname.replace(/\/+$/, '');
    var m = p.match(/\/category\/([^/]+)$/);
    if (m) return { kind: 'cat', slug: decodeURIComponent(m[1]) };
    var preset = p.match(/\/(best|new|deals)$/);
    if (preset) return { kind: 'preset', slug: preset[1] };
    return { kind: 'all', slug: 'all' };
  }

  var PRESET = {
    best: { title: '베스트', desc: '롯데마트 제타에서 가장 많이 찾는 상품을 모았어요.', filter: function (p) { return p.rcount > 0; } },
    new: { title: '신상품', desc: '이번 주 새로 입고된 상품입니다.', filter: function (p) { return p.x; } },
    deals: { title: '특가', desc: '지금 진행 중인 행사 상품을 모았어요.', filter: function (p) { return !!p.pr; } }
  };

  function renderBrands() {
    var el = document.querySelector('[data-f-brand]');
    if (!el) return;
    var counts = {};
    state.all.forEach(function (p) { if (p.b && !/브랜드\s*없음/.test(p.b)) counts[p.b] = (counts[p.b] || 0) + 1; });
    var top = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).slice(0, 12);
    el.innerHTML = '<div class="f-title">브랜드</div>' + top.map(function (b) {
      return '<label><input type="checkbox" data-brand value="' + esc(b) + '"> ' + esc(b) +
        '<span class="f-count">' + ZP.num(counts[b]) + '</span></label>';
    }).join('');
    el.addEventListener('change', function (e) {
      var cb = e.target.closest('[data-brand]');
      if (!cb) return;
      if (cb.checked) state.brands[cb.value] = 1; else delete state.brands[cb.value];
      state.page = 1; apply();
    });
  }

  function renderPriceFilters() {
    var el = document.querySelector('[data-f-price]');
    if (!el) return;
    var ranges = [
      ['~5,000원', '0-5000'], ['5,000~10,000원', '5000-10000'],
      ['10,000~20,000원', '10000-20000'], ['20,000~50,000원', '20000-50000'], ['50,000원 이상', '50000-']
    ];
    el.innerHTML = '<div class="f-title">가격</div>' + ranges.map(function (r) {
      return '<label><input type="radio" name="price" data-price value="' + r[1] + '"> ' + r[0] + '</label>';
    }).join('') + '<label><input type="radio" name="price" data-price value=""> 전체</label>';
    el.addEventListener('change', function (e) {
      var cb = e.target.closest('[data-price]');
      if (!cb) return;
      state.price = cb.value; state.page = 1; apply();
    });
  }

  function renderRatingFilters() {
    var el = document.querySelector('[data-f-rating]');
    if (!el) return;
    el.innerHTML = '<div class="f-title">평점</div>' +
      ['4.5', '4.0', '3.5'].map(function (r) {
        return '<label><input type="radio" name="rate" data-rating value="' + r + '"> ★ ' + r + ' 이상</label>';
      }).join('') + '<label><input type="radio" name="rate" data-rating value="0"> 전체</label>';
    el.addEventListener('change', function (e) {
      var cb = e.target.closest('[data-rating]');
      if (!cb) return;
      state.rating = Number(cb.value) || 0; state.page = 1; apply();
    });
  }

  function apply() {
    var list = state.all;
    var bs = Object.keys(state.brands);
    if (bs.length) list = list.filter(function (p) { return bs.indexOf(p.b) !== -1; });
    if (state.price) {
      var seg = state.price.split('-');
      var lo = Number(seg[0]) || 0;
      var hi = seg[1] === '' ? Infinity : Number(seg[1]) || Infinity;
      list = list.filter(function (p) { return p.p >= lo && p.p < hi; });
    }
    if (state.rating) list = list.filter(function (p) { return p.r >= state.rating; });
    if (state.flags.new) list = list.filter(function (p) { return p.x; });
    if (state.flags.promo) list = list.filter(function (p) { return !!p.pr; });

    var s = state.sort;
    /* 단위당 가격：用「가격/중량」的近似（没有单位价时退回单价） */
    function unitOf(o) {
      var m = /([\d.]+)\s*(g|kg|ml|l)/i.exec(o.u || '');
      if (!m) return o.p;
      var v = Number(m[1]) || 1;
      var unit = m[2].toLowerCase();
      var grams = unit === 'kg' || unit === 'l' ? v * 1000 : v;
      return o.p / Math.max(1, grams);
    }
    list = list.slice().sort(function (a, b) {
      if (s === 'price-asc') return a.p - b.p;
      if (s === 'price-desc') return b.p - a.p;
      if (s === 'unit-asc') return unitOf(a) - unitOf(b);
      if (s === 'unit-desc') return unitOf(b) - unitOf(a);
      if (s === 'rating') return b.r - a.r || b.c - a.c;
      if (s === 'reviews') return b.c - a.c;
      if (s === 'new') return (b.x ? 1 : 0) - (a.x ? 1 : 0) || b.c - a.c;
      if (s === 'life') return b.c - a.c;
      if (s === 'relevance') return (b.r * Math.log10(b.c + 10)) - (a.r * Math.log10(a.c + 10));
      return (b.r * Math.log10(b.c + 10)) - (a.r * Math.log10(a.c + 10));
    });

    state.view = list;
    var cnt = document.querySelector('[data-count]');
    if (cnt) cnt.textContent = ZP.num(list.length);
    renderGrid();
    renderPager();
  }

  function renderGrid() {
    var grid = document.querySelector('[data-grid]');
    if (!grid) return;
    var start = (state.page - 1) * PER;
    var slice = state.view.slice(start, start + PER);
    if (!slice.length) {
      grid.innerHTML = '<li style="grid-column:1/-1"><div class="empty"><b>조건에 맞는 상품이 없습니다</b>필터를 초기화해 보세요.</div></li>';
      return;
    }
    grid.innerHTML = slice.map(function (o) { return ZP.cardHtml(prodFromCompact(o)); }).join('');
  }

  function renderPager() {
    var el = document.querySelector('[data-pager]');
    if (!el) return;
    var pages = Math.max(1, Math.ceil(state.view.length / PER));
    if (pages <= 1) { el.innerHTML = ''; return; }
    var cur = state.page;
    var from = Math.max(1, cur - 2), to = Math.min(pages, from + 4);
    from = Math.max(1, to - 4);
    var html = '';
    html += '<button type="button" data-page="' + Math.max(1, cur - 1) + '"' + (cur === 1 ? ' disabled' : '') + '>이전</button>';
    for (var i = from; i <= to; i++) html += '<button type="button" data-page="' + i + '"' + (i === cur ? ' class="on"' : '') + '>' + i + '</button>';
    html += '<button type="button" data-page="' + Math.min(pages, cur + 1) + '"' + (cur === pages ? ' disabled' : '') + '>다음</button>';
    el.innerHTML = html;
  }

  function boot() {
    var t = target();
    var menuPromise = ZP.load('/data/menu.json').catch(function () { return { roots: [] }; });

    var dataUrl;
    if (t.kind === 'cat') dataUrl = '/data/cat/' + encodeURIComponent(t.slug) + '.json';
    else if (t.kind === 'preset') dataUrl = '/data/' + t.slug + '.json';
    else dataUrl = '/data/best.json';

    Promise.all([ZP.load(dataUrl), menuPromise]).then(function (res) {
      var d = res[0], menu = res[1];
      var items = d.items || [];
      state.all = items;

      var name = t.kind === 'cat' ? d.name : (PRE(t.kind));
      document.title = name + ' | 롯데마트 제타';
      var h1 = document.querySelector('[data-cat-name]');
      if (h1) h1.textContent = name;
      var desc = document.querySelector('[data-cat-desc]');
      if (desc) desc.textContent = t.kind === 'preset' ? PRESET[t.slug].desc
        : (d.root && d.root.name !== d.name ? d.root.name + ' · ' + ZP.num(items.length) + '개 상품' : '신선식품부터 생활용품까지, 롯데마트 제타에서 한 번에.');

      /* 面包屑 */
      var crumb = document.querySelector('[data-crumb]');
      if (crumb) {
        var parts = ['<a href="/">홈</a>'];
        if (t.kind === 'cat' && d.root && d.root.slug !== d.slug) {
          parts.push('<a href="/category/' + esc(d.root.slug) + '">' + esc(d.root.name) + '</a>');
        }
        parts.push('<span class="cur">' + esc(name) + '</span>');
        crumb.innerHTML = parts.join('<span class="sep">/</span>');
      }

      /* 类目缩略图 */
      var th = document.querySelector('[data-cat-thumb]');
      if (th) {
        var first = items[0];
        th.innerHTML = first ? '<img src="' + esc(ZP.img(first.m, 300)) + '" alt="">' : '';
      }

      /* 子类目 chips */
      var sub = document.querySelector('[data-cat-sub]');
      if (sub && t.kind === 'cat') {
        var root = (menu.roots || []).find(function (r) { return r.slug === (d.root ? d.root.slug : d.slug); });
        var kids = root ? root.kids : [];
        sub.innerHTML = '<a class="chip' + (kids.length ? '' : ' on') + '" href="/category/' + esc(d.root ? d.root.slug : d.slug) + '">전체</a>' +
          kids.map(function (k) {
            return '<a class="chip' + (k.slug === d.slug ? ' on' : '') + '" href="/category/' + esc(k.slug) + '">' + esc(k.name) + '</a>';
          }).join('');
      }

      renderBrands();
      renderPriceFilters();
      renderRatingFilters();
      document.querySelectorAll('[data-f-flag]').forEach(function (cb) {
        cb.addEventListener('change', function () {
          state.flags[cb.value] = cb.checked; state.page = 1; apply();
        });
      });
      var sortSel = document.querySelector('[data-sortsel]');
      if (sortSel) {
        sortSel.addEventListener('change', function () {
          state.sort = sortSel.value;
          state.page = 1;
          apply();
        });
      }
      var reset = document.querySelector('[data-filter-reset]');
      if (reset) reset.addEventListener('click', function () {
        state.brands = {}; state.price = ''; state.rating = 0; state.flags = {}; state.page = 1;
        document.querySelectorAll('[data-filters] input').forEach(function (i) { i.checked = false; });
        apply();
      });
      document.querySelector('[data-pager]').addEventListener('click', function (e) {
        var b = e.target.closest('[data-page]');
        if (!b || b.disabled) return;
        state.page = Number(b.getAttribute('data-page'));
        apply();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });

      apply();

    }).catch(function (e) {
      console.error('[category] 加载失败', e);
      var grid = document.querySelector('[data-grid]');
      if (grid) grid.innerHTML = '<li style="grid-column:1/-1"><div class="empty"><b>상품을 불러오지 못했습니다</b>' + esc(String(e.message || e)) + '</div></li>';
    });
  }

  function PRE(kind) { return { best: '베스트', new: '신상품', deals: '특가' }[kind] || '전체 상품'; }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
