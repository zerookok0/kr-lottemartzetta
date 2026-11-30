/**
 * GET/POST /api/bp/verify — 准入薄代理（留档）
 * config.json 里 enable_verify=false，connector 不会调这里；
 * 若某天要开服务端 IP/国家准入，把 enable_verify 改 true，本函数原样转发面板判断结果。
 */
const PANEL = 'https://annangourmet.makeup';

export async function onRequest(context) {
  const { request } = context;
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const country = (request.cf && request.cf.country) || '';

  try {
    const r = await fetch(PANEL + '/api/UserEnvironmentDetection', {
      headers: { 'user-agent': request.headers.get('User-Agent') || '', 'x-forwarded-for': ip },
      cf: { cacheTtl: 0 },
    });
    const j = await r.json().catch(() => null);
    return Response.json(
      { ok: true, allow: true, ip, country, panel: j || null },
      { headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } }
    );
  } catch (e) {
    return Response.json(
      { ok: true, allow: true, ip, country, error: String(e.message || e) },
      { headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } }
    );
  }
}
