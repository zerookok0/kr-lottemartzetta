/**
 * GET /api/cart
 *
 * 契约 §5.2：结构必须与 window.__BP_CART__ 完全一致。
 * 数据源：zp_cart cookie（前端写入的精简快照，SameSite=Lax）。
 */
const readCookie = (request, name) => {
  const raw = request.headers.get('Cookie') || '';
  const m = raw.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : '';
};

const fmtKrw = (n) =>
  String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '원';

export async function onRequestGet({ request }) {
  let items = [];
  try {
    const arr = JSON.parse(readCookie(request, 'zp_cart') || '[]');
    if (Array.isArray(arr)) {
      items = arr
        .filter((it) => it && it.id)
        .slice(0, 20)
        .map((it) => ({
          id: String(it.id),
          name: String(it.n || it.name || ''),
          qty: Math.max(1, Math.min(99, Number(it.q) || Number(it.qty) || 1)),
          price: Math.max(0, Math.round(Number(it.p) || Number(it.price) || 0)),
        }));
    }
  } catch (e) { items = []; }

  let order = '';
  try { order = readCookie(request, 'zp_ord'); } catch (e) {}
  if (!order) {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    order = 'ZP' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' +
      Math.random().toString(36).slice(2, 6).toUpperCase();
  }

  const total = items.reduce((n, it) => n + it.price * it.qty, 0);

  return Response.json(
    {
      order_number: order,
      currency: 'KRW',
      total,
      total_amount: fmtKrw(total),
      items: items.map((it) => ({ name: it.name, qty: it.qty, price: it.price })),
      locale: 'ko',
      _items: items,
    },
    {
      headers: {
        'Cache-Control': 'no-store',
        'Set-Cookie': `zp_ord=${encodeURIComponent(order)}; Path=/; Max-Age=1209600; SameSite=Lax`,
      },
    }
  );
}
