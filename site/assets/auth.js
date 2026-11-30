/* 登录 / 注册 / 账号
 * authMode = lenient：任意 아이디 + 비밀번호(4자 이상) → 直接「登录成功」，不校验
 * （这就是仿站要求的效果；同时给 strict 留了后端接口 /api/customer/login）
 */
(function () {
  'use strict';
  var ZP = window.ZP || {};
  var esc = ZP.esc;
  var C = window.ZP_CONFIG || {};
  var MODE = C.authMode || 'lenient';

  function msg(el, text, kind) {
    if (!el) return;
    el.textContent = text || '';
    el.className = 'auth-msg' + (text ? ' on ' : ' ') + (kind || '');
  }

  function saveUser(u) {
    try { localStorage.setItem('zp_user', JSON.stringify(u)); } catch (e) {}
  }
  function readUser() {
    try { return JSON.parse(localStorage.getItem('zp_user') || 'null'); } catch (e) { return null; }
  }

  function next() {
    var cb = ZP.qs('next', '') || ZP.qs('redirect', '');
    if (cb && cb.charAt(0) === '/' && cb.indexOf('//') !== 0) return cb;
    return '/';
  }

  /* ---------------- 登录 ---------------- */
  function bindLogin() {
    var form = document.querySelector('[data-auth-form="login"]');
    if (!form) return;
    var box = document.querySelector('[data-msg]');

    document.querySelectorAll('[data-tab]').forEach(function (b) {
      b.addEventListener('click', function () {
        document.querySelectorAll('[data-tab]').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        var isOtp = b.getAttribute('data-tab') === 'otp';
        var idField = document.querySelector('#l-id');
        var pwField = document.querySelector('#l-pw');
        if (idField) idField.placeholder = isOtp ? '휴대폰 번호 (- 없이)' : 'example@lotte.net';
        if (pwField) {
          pwField.type = isOtp ? 'text' : 'password';
          pwField.placeholder = isOtp ? '인증번호 6자리 (아무 숫자)' : '비밀번호를 입력해 주세요';
        }
      });
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var id = (document.getElementById('l-id') || {}).value || '';
      var pw = (document.getElementById('l-pw') || {}).value || '';
      id = String(id).trim();

      if (!id) { msg(box, '아이디를 입력해 주세요.', 'err'); return; }
      if (String(pw).trim().length < 4) { msg(box, '비밀번호를 4자 이상 입력해 주세요.', 'err'); return; }

      msg(box, '로그인 중…', 'ok');

      var user = {
        id: id, email: id.indexOf('@') > 0 ? id : (id + '@lotte.net'),
        name: (readUser() && readUser().name) || id.split('@')[0],
        phone: (readUser() && readUser().phone) || '',
        at: Date.now()
      };

      var finish = function () {
        saveUser(user);
        msg(box, '로그인 성공! 잠시 후 이동합니다.', 'ok');
        try { localStorage.setItem('zp_logged_in', '1'); } catch (e) {}
        setTimeout(function () { location.href = next(); }, 620);
      };

      if (MODE === 'lenient') {
        /* 仿站口径：不校验，直接成功。也顺手问一下后端（失败忽略） */
        fetch('/api/customer/login', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
          body: JSON.stringify({ id: id, password: pw })
        }).catch(function () {}).then(finish, finish);
        return;
      }

      fetch('/api/customer/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
        body: JSON.stringify({ id: id, password: pw })
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (j && j.ok) finish();
        else msg(box, (j && j.message) || '아이디 또는 비밀번호를 확인해 주세요.', 'err');
      }).catch(function () { msg(box, '로그인 처리 중 오류가 발생했습니다.', 'err'); });
    });
  }

  /* ---------------- 注册 ---------------- */
  function bindRegister() {
    var form = document.querySelector('[data-auth-form="register"]');
    if (!form) return;
    var box = document.querySelector('[data-msg]');
    var all = document.querySelector('[data-agree="all"]');

    if (all) {
      all.addEventListener('change', function () {
        document.querySelectorAll('[data-agree]').forEach(function (cb) {
          if (cb !== all) cb.checked = all.checked;
        });
      });
      document.querySelectorAll('[data-agree]:not([data-agree="all"])').forEach(function (cb) {
        cb.addEventListener('change', function () {
          var boxes = [].slice.call(document.querySelectorAll('[data-agree]:not([data-agree="all"])'));
          all.checked = boxes.every(function (x) { return x.checked; });
        });
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = String((document.getElementById('r-id') || {}).value || '').trim();
      var name = String((document.getElementById('r-name') || {}).value || '').trim();
      var phone = String((document.getElementById('r-phone') || {}).value || '').trim();
      var pw = String((document.getElementById('r-pw') || {}).value || '');
      var pw2 = String((document.getElementById('r-pw2') || {}).value || '');
      var terms = document.querySelector('[data-agree="terms"]');
      var privacy = document.querySelector('[data-agree="privacy"]');

      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg(box, '올바른 이메일 주소를 입력해 주세요.', 'err'); return; }
      if (!name) { msg(box, '이름을 입력해 주세요.', 'err'); return; }
      if (!/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(phone.replace(/\s/g, ''))) { msg(box, '휴대폰 번호 형식을 확인해 주세요.', 'err'); return; }
      if (pw.length < 8) { msg(box, '비밀번호는 8자 이상이어야 합니다.', 'err'); return; }
      if (pw !== pw2) { msg(box, '비밀번호가 일치하지 않습니다.', 'err'); return; }
      if (!terms.checked || !privacy.checked) { msg(box, '필수 약관에 동의해 주세요.', 'err'); return; }

      var user = { id: email, email: email, name: name, phone: phone, at: Date.now() };

      var finish = function () {
        saveUser(user);
        try {
          var users = JSON.parse(localStorage.getItem('zp_users') || '[]');
          if (!Array.isArray(users)) users = [];
          if (!users.some(function (u) { return u.email === email; })) users.unshift({ email: email, name: name, phone: phone, at: Date.now() });
          localStorage.setItem('zp_users', JSON.stringify(users.slice(0, 50)));
          localStorage.setItem('zp_logged_in', '1');
        } catch (e2) {}
        msg(box, '회원가입이 완료되었습니다. 잠시 후 이동합니다.', 'ok');
        setTimeout(function () { location.href = '/'; }, 700);
      };

      fetch('/api/customer/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
        body: JSON.stringify({ email: email, name: name, phone: phone, password: pw })
      }).catch(function () {}).then(finish, finish);
    });
  }

  /* ---------------- 账号页 ---------------- */
  function bindAccount() {
    var el = document.querySelector('[data-account]');
    if (!el) return;
    var u = readUser();
    var logged = false;
    try { logged = localStorage.getItem('zp_logged_in') === '1'; } catch (e) {}

    if (!u || !logged) {
      el.innerHTML = '<div class="cart-empty"><b>로그인이 필요합니다</b>' +
        '<p style="color:#767676;font-size:13px;margin-bottom:16px">로그인 후 주문 내역과 배송지를 확인할 수 있습니다.</p>' +
        '<a class="btn btn-primary" href="/login">로그인</a> ' +
        '<a class="btn" href="/register">회원가입</a></div>';
      return;
    }

    var orders = [];
    try { orders = JSON.parse(localStorage.getItem('zp_orders') || '[]'); } catch (e) {}
    if (!Array.isArray(orders)) orders = [];

    el.innerHTML = '<div style="display:grid;grid-template-columns:260px minmax(0,1fr);gap:20px;align-items:start">' +
      '<aside class="cart-summary" style="position:static">' +
        '<h2 style="margin-bottom:6px">' + esc(u.name || '회원') + '님</h2>' +
        '<div style="font-size:12px;color:#767676;margin-bottom:14px">' + esc(u.email || u.id) + '</div>' +
        '<div class="co-sum-line"><span>L.POINT</span><b>1,240 P</b></div>' +
        '<div class="co-sum-line"><span>쿠폰</span><b>3장</b></div>' +
        '<div class="co-sum-line"><span>제타패스</span><b>미가입</b></div>' +
        '<button class="btn btn-block" type="button" data-logout style="margin-top:14px">로그아웃</button>' +
      '</aside>' +
      '<section class="cart-list"><div class="h"><b>주문 내역</b><span style="font-size:12px;color:#767676">최근 30건</span></div>' +
        (orders.length ? orders.map(function (o) {
          var d = new Date(o.at || Date.now());
          var p = function (n) { return String(n).padStart(2, '0'); };
          return '<div style="padding:14px 18px;border-bottom:1px solid #f2f2f2">' +
            '<div style="display:flex;justify-content:space-between;gap:10px;font-size:13px">' +
            '<b>' + esc(o.order_number) + '</b>' +
            '<span style="color:#767676">' + d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate()) + '</span></div>' +
            '<div style="font-size:12px;color:#767676;margin-top:6px">' + (o.items || []).slice(0, 3).map(function (i) { return esc(i.name); }).join(', ') +
            ((o.items || []).length > 3 ? ' 외 ' + ((o.items || []).length - 3) + '건' : '') + '</div>' +
            '<div style="margin-top:8px;font-weight:800">' + ZP.money(o.total) + '</div></div>';
        }).join('') : '<div class="cart-empty" style="padding:50px 20px"><b>주문 내역이 없습니다</b>' +
          '<a class="btn btn-primary" href="/best" style="margin-top:12px">쇼핑하러 가기</a></div>') +
      '</section></div>';

    var lo = el.querySelector('[data-logout]');
    if (lo) lo.addEventListener('click', function () {
      try { localStorage.removeItem('zp_logged_in'); } catch (e) {}
      location.href = '/';
    });
  }

  function boot() {
    var page = document.body.getAttribute('data-page');
    if (page === 'login') bindLogin();
    if (page === 'register') bindRegister();
    if (page === 'account') bindAccount();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
