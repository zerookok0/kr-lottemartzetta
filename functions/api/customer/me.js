/**
 * GET /api/customer/me — 读 zp_auth cookie 返回当前会员（无则 {customer:null}）
 */
const readCookie = (request, name) => {
  const raw = request.headers.get('Cookie') || '';
  const m = raw.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : '';
};

export async function onRequestGet({ request }) {
  let customer = null;
  try { customer = JSON.parse(readCookie(request, 'zp_auth') || 'null'); } catch (e) {}
  return Response.json({ ok: !!customer, customer }, { headers: { 'Cache-Control': 'no-store' } });
}
