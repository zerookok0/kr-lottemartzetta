/**
 * POST /api/customer/logout — 清 zp_auth cookie
 */
export async function onRequestPost({ request }) {
  return Response.json(
    { ok: true },
    {
      headers: {
        'Cache-Control': 'no-store',
        'Set-Cookie': 'zp_auth=; Path=/; Max-Age=0; SameSite=Lax',
      },
    }
  );
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  return Response.redirect(new URL('/', url.origin).toString(), 302);
}
