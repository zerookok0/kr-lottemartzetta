/**
 * POST /api/checkout
 *
 * 契约 §6.1（逐条对照）：
 *  - 🔴 永远 HTTP 200 + JSON（成功失败都 200，绝不 302/303、绝不返回 HTML）
 *  - 🔴 返回的 order_number 必须等于请求里的那个（单号复用，提交时不换号）
 *  - 🟡 幂等：同号重复 POST 返回同一个 ok:true
 *  - 🟡 同源校验：只比对 Origin === 自身（无 CSRF token / nonce）
 *  - 🔴 无验证码
 *  - 卡片数据不会（也不应该）出现在这里 —— 只走 /bp/ 面板通道
 *
 * 本接口只做「标记订单完成」，真实支付由 /bp/connector 与面板通道完成；
 * 调用时机由面板决定（可能比点击晚几十秒），所以这里不做任何超时/前置建单。
 */
const ok = (body) => Response.json(body, { headers: { 'Cache-Control': 'no-store' } });

/** 进程内幂等表（跨实例靠单号复用天然幂等） */
const seen = new Map();

export async function onRequestPost({ request }) {
  const origin = request.headers.get('Origin');
  if (origin) {
    const self = new URL(request.url).origin;
    if (origin !== self) {
      return ok({ ok: false, error_code: 'bad_origin', message: '요청이 유효하지 않습니다.' });
    }
  }

  let body = null;
  try { body = await request.json(); }
  catch (e) { return ok({ ok: false, error_code: 'bad_request', message: '요청 데이터를 읽을 수 없습니다.' }); }

  const orderNumber = String((body && body.order_number) || '').trim();
  const amount = Number(body && body.amount);
  const currency = String((body && body.currency) || 'KRW');

  if (!orderNumber) return ok({ ok: false, error_code: 'missing_order', message: '주문번호가 없습니다.' });
  if (!Number.isFinite(amount) || amount <= 0) return ok({ ok: false, error_code: 'invalid_amount', message: '결제 금액이 올바르지 않습니다.' });
  if (currency !== 'KRW') return ok({ ok: false, error_code: 'invalid_currency', message: '지원하지 않는 통화입니다.' });

  if (seen.has(orderNumber)) {
    const rec = seen.get(orderNumber);
    return ok({ ok: true, order_number: orderNumber, duplicated: true, at: rec.at });
  }

  const at = Date.now();
  seen.set(orderNumber, { at, amount, currency, customer: (body && body.customer) || null });
  if (seen.size > 500) seen.delete(seen.keys().next().value);

  return ok({ ok: true, order_number: orderNumber, at });
}

export async function onRequestGet() {
  return ok({ ok: false, error_code: 'method_not_allowed', message: 'POST 로 요청해 주세요.' });
}
