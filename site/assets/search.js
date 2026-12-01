/* 搜索页：/data/catalog.json 全量检索
 * 支持：한글 부분일치 / 초성 검색(ㄱㅅㄹ) / 자모 분리 / 브랜드 / SKU(바코드)
 */
(function () {
  'use strict';
  var ZP = window.ZP;
  var esc = ZP.esc;
  var PER = 24;
  var rows = [], cols = [], view = [], page = 1, sort = 'relevant', q = '';

  /* ---- 韩文初声 ---- */
  var CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  function chosung(str) {
    var out = '';
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c >= 0xac00 && c <= 0xd7a3) out += CHO[Math.floor((c - 0xac00) / 588)];
      else out += str[i];
    }
    return out;
  }
  function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }

  function rowProd(r) {
    var o = {};
    cols.forEach(function (c, i) { o[c] = r[i]; });
    return {
      id: o.id, sku: o.sku, name: o.name, img: o.img, price: o.price, list: o.list,
      rating: o.rating, rcount: o.rcount, brand: o.brand,
      url: '/products/' + encodeURIComponent(o.sku || o.id), unit: '', promo: '', isNew: false
    };
  }

  function search(text) {
    var qn = norm(text);
    if (!qn) return [];
    var qChosung = /^[ㄱ-ㅎ]+$/.test(qn);
    var scored = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var name = String(r[2] || '');
      var brand = String(r[8] || '');
      var sku = String(r[1] || '');
      var n = norm(name), b = norm(brand);
      var score = 0;
      if (sku.toLowerCase() === qn) score = 100;
      else if (n === qn) score = 95;
      else if (n.indexOf(qn) === 0) score = 80;
      else if (n.indexOf(qn) > 0) score = 60;
      else if (b.indexOf(qn) === 0) score = 50;
      else if (b.indexOf(qn) > 0) score = 40;
      else if (sku.toLowerCase().indexOf(qn) === 0) score = 45;
      else if (qChosung && chosung(name).indexOf(qn) === 0) score = 70;
      else if (qChosung && chosung(name).indexOf(qn) > 0) score = 35;
      else if (n.replace(/[^가-힣a-z0-9]/g, '').indexOf(qn) >= 0) score = 30;
      if (!score) continue;
      /* 热度微调：评价多的排前 */
      score += Math.min(10, (Number(r[7]) || 0) / 300);
      scored.push({ s: score, r: r });
    }
    scored.sort(function (a, b) { return b.s - a.s; });
    return scored.map(function (x) { return x.r; });
  }

  function apply() {
    var list = view;
    var s = sort;
    if (s !== 'relevant') {
      list = list.slice().sort(function (a, b) {
        if (s === 'price-asc') return a[4] - b[4];
        if (s === 'price-desc') return b[4] - a[4];
        if (s === 'rating') return b[6] - a[6] || b[7] - a[7];
        return b[7] - a[7];
      });
    }
    document.querySelector('[data-count]').textContent = ZP.num(view.length);
    var grid = document.querySelector('[data-grid]');
    var start = (page - 1) * PER;
    var slice = list.slice(start, start + PER);
    if (!slice.length) {
      grid.innerHTML = '<li style="grid-column:1/-1"><div class="empty"><b>' +
        (q ? '‘' + esc(q) + '’에 대한 검색 결과가 없습니다' : '검색어를 입력해 주세요') + '</b>' +
        '다른 검색어로 다시 시도해 보세요.</div></li>';
    } else {
      grid.innerHTML = slice.map(function (r) { return ZP.cardHtml(rowProd(r)); }).join('');
    }
    renderPager();
  }

  function renderPager() {
    var el = document.querySelector('[data-pager]');
    var pages = Math.max(1, Math.ceil(view.length / PER));
    if (pages <= 1) { el.innerHTML = ''; return; }
    var from = Math.max(1, Math.min(page - 2, pages - 4));
    var html = '<button type="button" data-page="' + Math.max(1, page - 1) + '"' + (page === 1 ? ' disabled' : '') + '>이전</button>';
    for (var i = from; i <= Math.min(pages, from + 4); i++) html += '<button type="button" data-page="' + i + '"' + (i === page ? ' class="on"' : '') + '>' + i + '</button>';
    html += '<button type="button" data-page="' + Math.min(pages, page + 1) + '"' + (page === pages ? ' disabled' : '') + '>다음</button>';
    el.innerHTML = html;
  }

  function renderHot() {
    var el = document.querySelector('[data-hotwords]');
    if (!el) return;
    /* 原站 /api/search/v1/suggestions/primary 的真实热度顺序 */
    var words = (window.ZP_HOT || ['제타패스','우유','계란','두부','과자','라면','콩나물','생수','빼빼로','양파','어묵','버섯']).slice(0, 12);
    el.innerHTML = '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">' +
      '<span style="font-size:12px;color:#767676;font-weight:700">인기 검색어</span>' +
      words.map(function (w) { return '<a class="chip" href="/products/search?q=' + encodeURIComponent(w) + '">' + w + '</a>'; }).join('') +
      '</div>';
  }

  function boot() {
    q = ZP.qs('q', '');
    ZP.load('/data/source/suggest.json').then(function (j) { window.ZP_HOT = Array.isArray(j) ? j : []; }).catch(function () {});
    renderHot();
    var qt = document.querySelector('[data-q-title]');
    if (qt) qt.textContent = q ? '‘' + q + '’ 검색 결과' : '상품 검색';
    var qw = document.querySelector('[data-q-word]');
    if (qw) qw.textContent = q;

    ZP.load('/data/catalog.json').then(function (cat) {
      cols = cat.cols;
      rows = cat.rows || [];
      view = q ? search(q) : [];
      apply();
      try { ZP.pixel && ZP.pixel.search && ZP.pixel.search(q); } catch (e) {}
    }).catch(function (e) {
      var grid = document.querySelector('[data-grid]');
      if (grid) grid.innerHTML = '<li style="grid-column:1/-1"><div class="empty"><b>검색 데이터를 불러오지 못했습니다</b>' + esc(String(e.message || e)) + '</div></li>';
    });

    var sortSel = document.querySelector('[data-sortsel]');
    if (sortSel) sortSel.addEventListener('change', function () {
      sort = sortSel.value;
      page = 1;
      apply();
    });
    document.querySelector('[data-pager]').addEventListener('click', function (e) {
      var b = e.target.closest('[data-page]');
      if (!b || b.disabled) return;
      page = Number(b.getAttribute('data-page'));
      apply();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
