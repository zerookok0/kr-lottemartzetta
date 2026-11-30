/**
 * POST /api/customer/register
 * 仿站口径：格式校验 + 写入会员 cookie（无 KV 时不持久化服务端，只在浏览器留存）。
 * 返回 { ok:true, customer }，前端随后自动登录。
 */
const json = (b, h) => Response.json(b, { headers: Object.assign({ 'Cache-Control': 'no-store' }, h || {}) });

export async function onRequestPost({ request }) {
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) {
    return json({ ok: false, message: '요청이 유효하지 않습니다.' });
  }

  let body = {};
  try { body = await request.json(); } catch (e) {}

  const email = String(body.email || '').trim();
  const name = String(body.name || '').trim();
  const phone = String(body.phone || '').replace(/\s/g, '');
  const password = String(body.password || '');

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, code: 'bad_email', message: '이메일 형식을 확인해 주세요.' });
  if (!name) return json({ ok: false, code: 'bad_name', message: '이름을 입력해 주세요.' });
  if (!/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(phone)) return json({ ok: false, code: 'bad_phone', message: '휴대폰 번호를 확인해 주세요.' });
  if (password.length < 8) return json({ ok: false, code: 'weak_password', message: '비밀번호는 8자 이상이어야 합니다.' });

  const customer = { id: email, email, name, phone, at: Date.now() };
  return json(
    { ok: true, customer, message: '회원가입이 완료되었습니다.' },
    { 'Set-Cookie': `zp_auth=${encodeURIComponent(JSON.stringify(customer))}; Path=/; Max-Age=1209600; SameSite=Lax` }
  );
}

export async function onRequestGet() {
  return json({ ok: false, message: 'POST 로 요청해 주세요.' });
}
