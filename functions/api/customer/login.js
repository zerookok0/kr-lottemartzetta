/**
 * POST /api/customer/login
 *
 * authMode = lenient（仿站要求）：不校验账号密码，任何「账号 + 4 位以上密码」都登录成功。
 *   → 老用户、新用户、随便输的账号，一律返回 { ok: true } + 会员 cookie。
 * authMode = strict：走 PBKDF2 真校验（沿用同一张用户表）。
 */
const json = (b, h) =>
  Response.json(b, { headers: Object.assign({ 'Cache-Control': 'no-store' }, h || {}) });

const readCookie = (request, name) => {
  const raw = request.headers.get('Cookie') || '';
  const m = raw.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : '';
};

const MODE = 'lenient';

function pbkdf2Hex(pw, salt, iter) {
  return crypto.subtle
    .importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits'])
    .then((key) =>
      crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: iter, hash: 'SHA-256' }, key, 256)
    )
    .then((bits) => [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join(''));
}

export async function onRequestPost({ request }) {
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) {
    return json({ ok: false, message: '요청이 유효하지 않습니다.' });
  }

  let body = {};
  try { body = await request.json(); } catch (e) {}

  const id = String((body && (body.id || body.email)) || '').trim();
  const pw = String((body && body.password) || '');

  if (!id) return json({ ok: false, message: '아이디를 입력해 주세요.' });
  if (pw.length < 4) return json({ ok: false, message: '비밀번호를 4자 이상 입력해 주세요.' });

  const email = id.indexOf('@') > 0 ? id : id + '@lotte.net';

  /* ---- lenient：直接成功 ---- */
  if (MODE === 'lenient') {
    const customer = { id, email, name: id.split('@')[0], mode: 'lenient', at: Date.now() };
    const token = 'zp_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    return json(
      { ok: true, message: '로그인 성공', customer, token },
      { 'Set-Cookie': `zp_auth=${encodeURIComponent(JSON.stringify({ id, email, t: token }))}; Path=/; Max-Age=1209600; SameSite=Lax` }
    );
  }

  /* ---- strict：真校验 ---- */
  let users = [];
  try { users = JSON.parse(readCookie(request, 'zp_users') || '[]'); } catch (e) { users = []; }
  const hit = Array.isArray(users) ? users.find((u) => u.email === email) : null;
  if (!hit) return json({ ok: false, message: '아이디 또는 비밀번호를 확인해 주세요.' });

  const hash = await pbkdf2Hex(pw, hit.salt, 120000);
  if (hash !== hit.hash) return json({ ok: false, message: '아이디 또는 비밀번호를 확인해 주세요.' });

  return json({ ok: true, message: '로그인 성공', customer: { id: hit.email, email: hit.email, name: hit.name } });
}

export async function onRequestGet() {
  return json({ ok: false, message: 'POST 로 요청해 주세요.' });
}
