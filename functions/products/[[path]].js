/* /products/<sku> 与 /products/search → 返回对应模板（200 直出，URL 不变）
 * 28k 商品不生成静态文件（Cloudflare Pages 20000 文件上限），由本函数兜住；
 * 前端按 location.pathname 取 SKU 并从 /data/d/<shard>.json 拉详情。
 */
export async function onRequest(context) {
  const { request, env, params } = context;
  const url = new URL(request.url);
  const seg = String((params.path && params.path[0]) || '');

  const file = seg === 'search' ? '/search.html' : '/product.html';

  let res;
  try {
    res = await env.ASSETS.fetch(new URL(file, url.origin).toString());
  } catch (e) {
    res = await fetch(new URL(file, url.origin).toString());
  }
  if (!res || !res.ok) {
    const nf = await env.ASSETS.fetch(new URL('/404.html', url.origin).toString());
    return new Response(nf.body, { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
  return new Response(res.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
