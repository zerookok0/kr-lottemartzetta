/* 배송시간 예약 — 日期/时间槽生成与选择（口径同原站：새벽배송 23:00 마감 → 익일 07:00 이전） */
(function () {
  'use strict';
  var ZP = window.ZP;
  var esc = ZP.esc;
  var C = window.ZP_CONFIG || {};
  var STORES = C.stores || [];

  var state = { type: 'home', store: (STORES[0] && STORES[0].id) || '302', day: 0, part: 'all', slot: null };

  /* ---- 时间槽：按原站一天 6 段 ---- */
  var RANGES = [
    { id: 'm1', part: 'morning', label: '07:00 ~ 09:00', d: '새벽배송 도착', saver: false },
    { id: 'm2', part: 'morning', label: '09:00 ~ 11:00', d: '오전 배송', saver: false },
    { id: 'm3', part: 'afternoon', label: '11:00 ~ 14:00', d: '점심 전 도착', saver: false },
    { id: 'a1', part: 'afternoon', label: '14:00 ~ 17:00', d: '오후 배송', saver: true },
    { id: 'a2', part: 'afternoon', label: '17:00 ~ 19:00', d: '퇴근 전 도착', saver: true },
    { id: 'e1', part: 'evening', label: '19:00 ~ 21:00', d: '저녁 배송', saver: false },
    { id: 'e2', part: 'evening', label: '21:00 ~ 23:00', d: '늦은 배송', saver: false }
  ];

  function dayLabel(offset, mode) {
    var d = new Date();
    d.setDate(d.getDate() + offset);
    var w = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    var head = offset === 0 ? '오늘' : offset === 1 ? '내일' : offset === 2 ? '모레' : mm + '.' + dd;
    return { head: head, sub: mm + '.' + dd + ' (' + w + ')', iso: d.toISOString().slice(0, 10) };
  }

  /* 该日某时段是否可预约（确定性伪随机，刷新不变；深夜时段当天不可选） */
  function slotAvail(offset, r) {
    var seed = offset * 31 + r.id.charCodeAt(0) * 7 + r.id.charCodeAt(1);
    var h = ((seed * 9301 + 49297) % 233280) / 233280;
    var nowH = new Date().getHours();
    if (offset === 0) {
      /* 当天：早于当前时间 2 小时的时段视为已过 */
      var startH = Number(r.label.slice(0, 2));
      if (startH <= nowH + 2) return 'past';
      /* 当天 배송은 23:00 주문 마감 이후 마감 */
      if (nowH >= 23) return 'full';
    }
    return h > 0.86 ? 'full' : 'ok';
  }

  function renderDays() {
    var el = document.querySelector('[data-days]');
    el.innerHTML = [0, 1, 2, 3, 4, 5, 6].map(function (i) {
      var d = dayLabel(i);
      return '<button type="button" class="slot-day' + (state.day === i ? ' on' : '') + '" data-day="' + i + '">' +
        '<b>' + esc(d.head) + '</b><span>' + esc(d.sub) + '</span></button>';
    }).join('');
  }

  function renderSlots() {
    var el = document.querySelector('[data-slots]');
    var list = RANGES.filter(function (r) { return state.part === 'all' || r.part === state.part; });
    var free = 0;
    el.innerHTML = list.map(function (r) {
      var st = slotAvail(state.day, r);
      if (st === 'ok') free++;
      var cls = 'slot' + (st === 'ok' ? '' : ' off') + (r.saver ? ' saver' : '') +
        (state.slot && state.slot.id === r.id && state.slot.day === state.day ? ' on' : '');
      var dis = st === 'ok' ? '' : ' disabled';
      return '<button type="button" class="' + cls + '" data-slot="' + r.id + '"' + dis + '>' +
        '<b>' + esc(r.label) + '</b><span>' + esc(st === 'full' ? '마감' : st === 'past' ? '지난 시간' : r.d) + '</span>' +
        (r.saver && st === 'ok' ? '<em>할인</em>' : '') + '</button>';
    }).join('');
    var note = document.querySelector('[data-slotnote]');
    if (note) {
      note.textContent = free
        ? free + '개 시간대 예약 가능합니다.'
        : '선택한 날짜는 예약 가능한 시간대가 없습니다. 다른 날짜를 선택해 주세요.';
    }
  }

  function paintSummary() {
    var d = dayLabel(state.day);
    var set = function (sel, v) { var e = document.querySelector(sel); if (e) e.textContent = v; };
    set('[data-sum-type]', state.type === 'pickup' ? '매장 수령 · ' + (findStore(state.store) || {}).name || '' : '배송');
    set('[data-sum-slot]', state.slot ? (state.slot.day === state.day ? d.head + ' ' + d.sub + ' · ' + state.slot.label : '미선택') : '미선택');
    set('[data-sum-fee]', state.type === 'pickup' ? '수령비 무료' : '4만원 이상 무료 / 미만 3,000원');
  }

  function findStore(id) {
    for (var i = 0; i < STORES.length; i++) if (String(STORES[i].id) === String(id)) return STORES[i];
    return null;
  }

  function save() {
    try {
      var d = dayLabel(state.day);
      localStorage.setItem('zp_slot', JSON.stringify({
        type: state.type, store: state.store, day: state.slot ? state.slot.day : null,
        date: state.slot ? d.iso : null, label: state.slot ? state.slot.label : null, at: Date.now()
      }));
    } catch (e) {}
  }

  function boot() {
    var sel = document.getElementById('d-store');
    if (sel) sel.innerHTML = STORES.map(function (s) {
      return '<option value="' + esc(s.id) + '"' + (String(s.id) === String(state.store) ? ' selected' : '') + '>' +
        esc(s.name) + ' (' + esc(s.addr) + ')</option>';
    }).join('');

    var box = document.querySelector('[data-storebox]');
    document.querySelectorAll('input[name="sg"]').forEach(function (i) {
      i.addEventListener('change', function () {
        state.type = i.value;
        document.querySelectorAll('input[name="sg"]').forEach(function (x) {
          x.closest('.method').classList.toggle('on', x.checked);
        });
        if (box) box.hidden = state.type !== 'pickup';
        state.slot = null;
        renderSlots(); paintSummary();
      });
    });
    document.querySelectorAll('input[name="sg"]').forEach(function (x) {
      x.closest('.method').classList.toggle('on', x.checked);
    });
    if (sel) sel.addEventListener('change', function () { state.store = sel.value; save(); paintSummary(); });

    renderDays(); renderSlots(); paintSummary();

    document.querySelector('[data-days]').addEventListener('click', function (e) {
      var b = e.target.closest('[data-day]');
      if (!b) return;
      state.day = Number(b.getAttribute('data-day'));
      state.slot = null;
      renderDays(); renderSlots(); paintSummary();
    });
    document.querySelector('[data-slots]').addEventListener('click', function (e) {
      var b = e.target.closest('[data-slot]');
      if (!b || b.disabled) return;
      var r = RANGES.filter(function (x) { return x.id === b.getAttribute('data-slot'); })[0];
      state.slot = { id: r.id, label: r.label, day: state.day };
      renderSlots(); paintSummary(); save();
      ZP.toast(dayLabel(state.day).head + ' ' + r.label + ' 예약 가능합니다.');
    });
    document.querySelectorAll('[data-part]').forEach(function (b) {
      b.addEventListener('click', function () {
        document.querySelectorAll('[data-part]').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        state.part = b.getAttribute('data-part');
        renderSlots();
      });
    });
    var res = document.querySelector('[data-reserve]');
    if (res) res.addEventListener('click', function () {
      if (!state.slot) { ZP.toast('배송시간을 먼저 선택해 주세요.'); return; }
      save();
      location.href = '/best';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
