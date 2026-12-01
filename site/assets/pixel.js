/* =============================================================================
 *  FB 标准事件（站点自打，带去重）
 *
 *  PageView / ViewContent / AddToCart / InitiateCheckout / Purchase
 *  Purchase 触发点：点「결제하기」→ 验证弹层弹起（connector 抛 bp:modal-open）
 *                   面板直通没有弹层时，/api/checkout 成功（bp:submitted）兜底补打一次
 *  去重：key = hash(指纹 | IP | 单号)，24h 内同 key 只打一次（localStorage + cookie 双写）
 *  像素 ID 留空 → 完全不注入 fbq、不打事件、不报错
 * ============================================================================= */
(function () {
  'use strict';
  var C = window.ZP_CONFIG || {};
  var PIXEL_ID = String(C.fbPixelId || '').trim();
  var LS_KEY = 'zp_px';
  var CK_KEY = 'zp_px';
  var EVENT_LABEL = 'zp_purchase';

  /* ---------------- fbq 注入 ---------------- */
  var ready = false;
  function inject() {
    if (!PIXEL_ID || ready || window.fbq) { ready = true; return; }
    /* 官方 snippet（精简版） */
    !(function (f, b, e, v, n, t, s) {
      if (f.fbq) return;
      n = f.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
      if (!f._fbq) f._fbq = n;
      n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v;
      s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    try { window.fbq('init', PIXEL_ID); } catch (e) {}
    ready = true;
  }

  function track(name, params, opts) {
    if (!PIXEL_ID) return false;
    inject();
    try {
      if (opts && opts.eventID) window.fbq('track', name, params || {}, opts);
      else window.fbq('track', name, params || {});
      return true;
    } catch (e) { return false; }
  }

  /* ---------------- 指纹 ---------------- */
  function fnv(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16);
  }

  function canvasSig() {
    try {
      var cv = document.createElement('canvas');
      cv.width = 200; cv.height = 40;
      var ctx = cv.getContext('2d');
      ctx.textBaseline = 'top';
      ctx.font = '14px Arial';
      ctx.fillStyle = '#f60';
      ctx.fillRect(0, 0, 100, 20);
      ctx.fillStyle = '#069';
      ctx.fillText('롯데마트제타-ZP', 2, 2);
      return fnv(cv.toDataURL());
    } catch (e) { return 'na'; }
  }

  function webglSig() {
    try {
      var cv = document.createElement('canvas');
      var gl = cv.getContext('webgl') || cv.getContext('experimental-webgl');
      if (!gl) return 'na';
      var dbg = gl.getExtension('WEBGL_debug_renderer_info');
      var vendor = dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
      var renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      return fnv(String(vendor) + '|' + String(renderer));
    } catch (e) { return 'na'; }
  }

  var fpCache = null;
  function fingerprint() {
    if (fpCache) return fpCache;
    var parts = [
      navigator.userAgent || '',
      navigator.language || '',
      (navigator.languages || []).join(','),
      (Intl.DateTimeFormat().resolvedOptions().timeZone || ''),
      screen.width + 'x' + screen.height + 'x' + (screen.colorDepth || 0),
      window.devicePixelRatio || 1,
      navigator.hardwareConcurrency || 0,
      navigator.platform || '',
      navigator.maxTouchPoints || 0,
      canvasSig(),
      webglSig()
    ];
    fpCache = fnv(parts.join('~'));
    return fpCache;
  }

  /* ---------------- 去重存储 ---------------- */
  function readStore() {
    var out = {};
    try {
      out = JSON.parse(localStorage.getItem(LS_KEY) || '{}') || {};
    } catch (e) { out = {}; }
    if (!Object.keys(out).length) {
      try {
        var m = document.cookie.match(new RegExp('(?:^|; )' + CK_KEY + '=([^;]*)'));
        if (m) out = JSON.parse(decodeURIComponent(m[1])) || {};
      } catch (e) {}
    }
    return out;
  }

  function writeStore(obj) {
    /* 只保留 24h 内的键 */
    var now = Date.now();
    var slim = {};
    Object.keys(obj).forEach(function (k) {
      if (now - (obj[k] || 0) < 864e5) slim[k] = obj[k];
    });
    try { localStorage.setItem(LS_KEY, JSON.stringify(slim)); } catch (e) {}
    try {
      document.cookie = CK_KEY + '=' + encodeURIComponent(JSON.stringify(slim)) +
        '; max-age=86400; path=/; SameSite=Lax';
    } catch (e) {}
  }

  var memLock = {};

  function purchaseKey(orderNumber) {
    return fnv([fingerprint(), PANEL_IP || 'noip', orderNumber || ''].join('|'));
  }

  var PANEL_IP = '';
  /* 面板直连探测（拿 IP，用于去重键；失败不影响任何流程） */
  function probePanelIp() {
    try {
      var host = 'https://annangourmet.makeup';
      fetch(host + '/api/UserEnvironmentDetection', { credentials: 'omit', cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (!j) return;
          PANEL_IP = (j.user_ip || j.ip || j.userIp || (j.data && (j.data.user_ip || j.data.ip)) || '') + '';
        })
        .catch(function () {});
    } catch (e) {}
  }

  /* ---------------- 事件 ---------------- */
  function pageView() {
    track('PageView', {});
  }

  function viewContent(p) {
    if (!p) return;
    track('ViewContent', {
      content_type: 'product',
      content_ids: [String(p.sku || p.id)],
      content_name: p.name,
      content_category: (p.path || []).join(' > ') || undefined,
      value: Math.round(Number(p.price) || 0),
      currency: 'KRW'
    });
  }

  function addToCart(p, qty) {
    if (!p) return;
    var q = Number(qty) || 1;
    track('AddToCart', {
      content_type: 'product',
      content_ids: [String(p.sku || p.id)],
      contents: [{ id: String(p.sku || p.id), quantity: q, item_price: Math.round(Number(p.price) || 0) }],
      num_items: q,
      value: Math.round((Number(p.price) || 0) * q),
      currency: 'KRW'
    });
  }

  function initiateCheckout(items, total) {
    var list = items || [];
    track('InitiateCheckout', {
      content_type: 'product',
      content_ids: list.map(function (it) { return String(it.sku || it.id); }),
      contents: list.map(function (it) {
        return { id: String(it.sku || it.id), quantity: Number(it.qty) || 1, item_price: Math.round(Number(it.price) || 0) };
      }),
      num_items: list.reduce(function (n, it) { return n + (Number(it.qty) || 0); }, 0),
      value: Math.round(Number(total) || 0),
      currency: 'KRW'
    });
  }

  /* 搜索（FB 标准事件 Search）；联想词按会话去重，避免每个键位都打 */
  var searchSuggestSeen = {};
  function search(q) {
    var term = String(q || '').trim();
    if (!term) return false;
    return track('Search', { search_string: term, currency: 'KRW' });
  }
  function searchSuggest(q) {
    var term = String(q || '').trim();
    if (term.length < 2) return false;
    if (searchSuggestSeen[term]) return false;
    searchSuggestSeen[term] = 1;
    return track('Search', { search_string: term, currency: 'KRW' });
  }

  /* Purchase：只在「提交订单后验证弹起」这一刻打（或直通成功兜底） */
  function purchase(source, extra) {
    var cart = window.__BP_CART__ || {};
    var order = cart.order_number || '';
    if (!order) return false;
    var key = purchaseKey(order);
    if (memLock[key]) return false;
    var store = readStore();
    if (store[key]) return false;
    memLock[key] = 1;
    store[key] = Date.now();
    writeStore(store);

    var items = (cart.items || []).map(function (it) {
      return { id: String(it.sku || it.id || it.name), quantity: Number(it.qty) || 1, item_price: Math.round(Number(it.price) || 0) };
    });
    var params = {
      content_type: 'product',
      content_ids: (cart.items || []).map(function (it) { return String(it.sku || it.id || it.name); }),
      contents: items,
      num_items: (cart.items || []).reduce(function (n, it) { return n + (Number(it.qty) || 0); }, 0),
      value: Math.round(Number(cart.total) || 0),
      currency: cart.currency || 'KRW'
    };
    var ok = track('Purchase', params, { eventID: order });
    try {
      console.info('[pixel] Purchase', source || '', ok ? 'sent' : 'skipped(no pixel id)', order);
    } catch (e) {}
    return ok;
  }

  /* ---------------- 自动挂载 ---------------- */
  var pageViewFired = false;
  function autoBind() {
    var fired = false;
    /* 每个页面只打一次 PageView（由 pixel.js 统一负责，页面脚本不再调用） */
    if (!pageViewFired) { pageViewFired = true; pageView(); }
    window.addEventListener('bp:modal-open', function () {
      if (fired) return;
      fired = true;
      purchase('modal-open');
    });
    window.addEventListener('bp:submitted', function () {
      /* 弹层没出现（面板直通）时兜底；同一单号已去重，不会重复 */
      purchase('submitted-fallback');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () {
    if (PIXEL_ID) { inject(); autoBind(); probePanelIp(); }
  });
  else { if (PIXEL_ID) { inject(); autoBind(); probePanelIp(); } }

  window.ZP = window.ZP || {};
  window.ZP.pixel = {
    id: PIXEL_ID,
    pageView: pageView,
    viewContent: viewContent,
    addToCart: addToCart,
    initiateCheckout: initiateCheckout,
    search: search,
    searchSuggest: searchSuggest,
    purchase: purchase,
    fingerprint: fingerprint,
    key: purchaseKey,
    state: function () { return { pixelId: PIXEL_ID, fingerprint: fingerprint(), ip: PANEL_IP, store: readStore(), locked: Object.keys(memLock) }; },
    fire: function (name, params) { return track(name, params || {}); },
    reset: function () { try { localStorage.removeItem(LS_KEY); } catch (e) {} memLock = {}; try { document.cookie = CK_KEY + '=; max-age=0; path=/'; } catch (e) {} }
  };
})();
