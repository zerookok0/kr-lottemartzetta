/* /order/<order_number> → 返回 order.html（契约 §6.1：200 直出，URL 不变，绝不 301/302） */
export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  let res;
  try {
    res = await env.ASSETS.fetch(new URL('/order.html', url.origin).toString());
  } catch (e) {
    res = await fetch(new URL('/order.html', url.origin).toString());
  }
  return new Response(res.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
