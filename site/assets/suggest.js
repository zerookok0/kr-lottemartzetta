/* =============================================================================
 *  搜索联想（原站 /api/search/v1/suggestions/primary 的 4,299 条真实热词）
 *  - 挂在 header 搜索框（桌面 + 手机）下，输入即出建议
 *  - 首次聚焦显示热门搜索（按原站热度顺序）
 *  - 键盘 ↑↓ 选择、Enter 提交、Esc 关闭
 * ============================================================================= */
(function () {
  'use strict';
  var ZP = window.ZP;
  var esc = ZP.esc;
  var DICT = null;
  var HIST_KEY = 'zp_search_hist';

  function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }

  function history() {
    try {
      var a = JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
      return Array.isArray(a) ? a.filter(Boolean).slice(0, 8) : [];
    } catch (e) { return []; }
  }
  function pushHistory(q) {
    q = String(q || '').trim();
    if (!q) return;
    try {
      var a = history().filter(function (x) { return x !== q; });
      a.unshift(q);
      localStorage.setItem(HIST_KEY, JSON.stringify(a.slice(0, 8)));
    } catch (e) {}
  }

  /* 匹配：前缀优先 → 包含 → 初声 */
  var CHO = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
  function chosung(str) {
    var out = '';
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c >= 0xac00 && c <= 0xd7a3) out += CHO[Math.floor((c - 0xac00) / 588)];
      else out += str[i];
    }
    return out;
  }

  function suggest(q) {
    if (!DICT) return [];
    q = norm(q);
    if (!q) return DICT.slice(0, 10);
    var isCho = /^[ㄱ-ㅎ]+$/.test(q);
    var starts = [], contains = [];
    for (var i = 0; i < DICT.length; i++) {
      var w = DICT[i];
      var n = norm(w);
      if (n.indexOf(q) === 0) starts.push(w);
      else if (n.indexOf(q) > 0) contains.push(w);
      else if (isCho && chosung(w).indexOf(q) === 0) contains.push(w);
      if (starts.length >= 10) break;
    }
    return starts.concat(contains).slice(0, 10);
  }

  function panelEl(form) {
    var p = form.querySelector('.zp-suggest');
    if (p) return p;
    p = document.createElement('div');
    p.className = 'zp-suggest';
    p.setAttribute('role', 'listbox');
    form.appendChild(p);
    return p;
  }

  function render(panel, list, head, q) {
    var hist = head === 'hist' ? [] : history();
    var html = '';
    if (hist.length && head !== 'hot') {
      html += '<div class="sg-head">최근 검색어<button type="button" class="sg-clear" data-sg-clear>전체 삭제</button></div>' +
        '<div class="sg-chips">' + hist.map(function (h) {
          return '<a class="sg-chip" href="/products/search?q=' + encodeURIComponent(h) + '">' + esc(h) + '</a>';
        }).join('') + '</div>';
    }
    if (head === 'hot' || !q) {
      html += '<div class="sg-head">인기 검색어</div><div class="sg-chips">' +
        list.map(function (w, i) {
          return '<a class="sg-chip' + (i < 3 ? ' top' : '') + '" href="/products/search?q=' + encodeURIComponent(w) + '">' +
            '<b>' + (i + 1) + '</b>' + esc(w) + '</a>';
        }).join('') + '</div>';
    } else if (list.length) {
      html += '<div class="sg-head">추천 검색어</div><ul class="sg-list">' + list.map(function (w, i) {
        return '<li><a href="/products/search?q=' + encodeURIComponent(w) + '" data-sg-idx="' + i + '">' +
          '<svg aria-hidden="true"><use href="/assets/icons.svg#search"></use></svg>' +
          '<span>' + esc(w) + '</span></a></li>';
      }).join('') + '</ul>';
    } else {
      html += '<div class="sg-empty">‘' + esc(q) + '’에 대한 추천 검색어가 없습니다.</div>';
    }
    panel.innerHTML = html;
  }

  function attach(form) {
    if (!form || form.__sg) return;
    form.__sg = 1;
    var input = form.querySelector('input[type="search"], input[name="q"]');
    if (!input) return;
    var panel = panelEl(form);
    form.style.position = 'relative';

    function open() { panel.classList.add('on'); }
    function close() { panel.classList.remove('on'); }

    input.addEventListener('focus', function () {
      open();
      render(panel, suggest(input.value), input.value ? 'q' : 'hot', input.value);
    });
    input.addEventListener('input', function () {
      var q = input.value;
      if (ZP.pixel && ZP.pixel.searchSuggest) { try { ZP.pixel.searchSuggest(q); } catch (e) {} }
      open();
      render(panel, suggest(q), q ? 'q' : 'hot', q);
    });
    input.addEventListener('keydown', function (e) {
      var items = panel.querySelectorAll('.sg-list a, .sg-chip');
      if (e.key === 'Escape') { close(); input.blur(); return; }
      if (!items.length) return;
      var cur = panel.querySelector('.sg-active');
      var idx = cur ? [].indexOf.call(items, cur) : -1;
      if (e.key === 'ArrowDown') { e.preventDefault(); idx = (idx + 1) % items.length; }
      else if (e.key === 'ArrowUp') { e.preventDefault(); idx = (idx - 1 + items.length) % items.length; }
      else return;
      if (cur) cur.classList.remove('sg-active');
      items[idx].classList.add('sg-active');
      input.value = items[idx].textContent.replace(/^\d+/, '').trim();
    });
    form.addEventListener('submit', function () {
      pushHistory(input.value);
      close();
    });
    panel.addEventListener('click', function (e) {
      var c = e.target.closest('[data-sg-clear]');
      if (c) { try { localStorage.removeItem(HIST_KEY); } catch (err) {} render(panel, suggest(''), 'hot', ''); e.stopPropagation(); return; }
      var a = e.target.closest('a');
      if (a) pushHistory(a.textContent.replace(/^\d+/, '').trim());
    });
    document.addEventListener('click', function (e) {
      if (!form.contains(e.target)) close();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  }

  function boot() {
    ZP.load('/data/source/suggest.json').then(function (j) {
      DICT = Array.isArray(j) ? j : [];
      document.querySelectorAll('.zt-search form, .zt-header-m .m-search form').forEach(attach);
    }).catch(function () {
      document.querySelectorAll('.zt-search form, .zt-header-m .m-search form').forEach(attach);
    });
  }

  document.addEventListener('zp:layout-ready', boot);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 600); });
  else setTimeout(boot, 600);

  window.ZP_SUGGEST = { suggest: suggest, dict: function () { return DICT; } };
})();
