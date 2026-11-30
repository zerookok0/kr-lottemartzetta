#!/usr/bin/env node
/**
 * parse-catalog.mjs — raw/* → data/*
 *
 * 产物：
 *   data/meta.json          站点元信息（总数/抓取时间/币种/地区）
 *   data/menu.json          34 个一级类目 + 子类目（含商品数）→ header 抽屉 / 页脚
 *   data/cat/<slug>.json    321 个类目页数据（含该类的商品精简数组）
 *   data/catalog.json       全量搜索索引（精简，搜索页按需加载）
 *   data/d/<xx>.json        256 个详情分片（商品完整字段，PDP 按 SKU 取）
 *   data/home.json          首页内容（真实 banner + 快捷入口 + 轨道选品）
 *
 * 金额：全部 KRW 整数（原站 price.amount 就是整数 원）
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'raw');
const DATA = path.join(ROOT, 'data');

const rmrf = (p) => fs.rmSync(p, { recursive: true, force: true });
const ensure = (p) => fs.mkdirSync(p, { recursive: true });
const writeJson = (p, o) => { ensure(path.dirname(p)); fs.writeFileSync(p, JSON.stringify(o), 'utf8'); };
const hash8 = (s) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 8);
const int = (v) => Math.round(Number(v) || 0);

/* ---------------- 1. 商品 ---------------- */
function readProducts() {
  const dir = path.join(RAW, 'products', 'all');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
  const byId = new Map();
  let raw = 0;
  for (const f of files) {
    let j;
    try { j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { continue; }
    for (const g of j.productGroups || []) {
      for (const p of g.decoratedProducts || []) {
        raw++;
        if (!p || !p.productId) continue;
        if (byId.has(p.productId)) continue;
        byId.set(p.productId, p);
      }
    }
  }
  return { files: files.length, raw, list: [...byId.values()] };
}

/* ---------------- 2. 类目 ---------------- */
function readCategories() {
  const raw = JSON.parse(fs.readFileSync(path.join(RAW, 'categories.json'), 'utf8'));
  const map = raw.categories || {};
  const roots = raw.root || [];
  const byId = new Map();
  for (const [id, c] of Object.entries(map)) {
    byId.set(id, { id, name: c.name || '', retailerId: c.retailerId || '', kids: [] });
  }
  const tree = [];
  for (const rid of roots) {
    const r = byId.get(rid);
    if (!r) continue;
    const kids = [];
    for (const [id, c] of Object.entries(map)) {
      // categories.json 里 children 是空数组，层级靠 retailerId 前缀判断（父 3 位，子 6 位…）
      if (id === rid) continue;
      if (c.retailerId && r.retailerId && c.retailerId.length > r.retailerId.length && c.retailerId.startsWith(r.retailerId)) {
        kids.push({ id, name: c.name || '', retailerId: c.retailerId || '' });
      }
    }
    kids.sort((a, b) => a.retailerId.localeCompare(b.retailerId));
    r.kids = kids;
    tree.push(r);
  }
  return { tree, byId, raw };
}

/* ---------------- 3. 归一化 ---------------- */
function unitLabel(u) {
  if (!u || !u.price) return '';
  const n = int(u.price.amount);
  if (!n) return '';
  const key = u.unitName || u.unit || '';
  const un = {
    PER_100G: '100g당', PER_100ML: '100ml당', PER_KG: '1kg당', PER_L: '1L당',
    PER_EA: '1개당', PER_10G: '10g당', PER_100SHEET: '100매당'
  }[key] || (key.indexOf('fop.price.per.') === 0 ? key.replace('fop.price.per.', '').replace('gram', 'g') + '당' : '');
  return (un + ' ' + n.toLocaleString('ko-KR') + '원').trim();
}

function promoText(p) {
  const pr = (p.promotions || [])[0];
  if (!pr) return '';
  let t = pr.description || '';
  t = t.replace(/^\[[^\]]*\]\s*/, '').trim();
  if (!t) t = pr.type === 'OFFER' ? '행사商品' : pr.type || '';
  return t.slice(0, 40);
}

function imgBase(p) {
  const paths = p.imagePaths || [];
  if (paths.length) return paths[0];
  if (p.image && p.image.src) return String(p.image.src).replace(/\/\d+x\d+\.[a-z]+$/, '');
  return '';
}

function normalize(p, catIndex) {
  const now = int(p.price && p.price.amount);
  const orig = int((p.originalPrice && p.originalPrice.amount) || (p.grossPrice && p.grossPrice.amount) || 0);
  const list = orig > now ? orig : 0;
  const path = p.categoryPath || [];
  const catId = catIndex.match(path) || '';
  return {
    id: p.productId,
    sku: String(p.retailerProductId || ''),
    name: String(p.name || '').trim(),
    brand: String(p.brand || '').trim(),
    pack: String(p.packSizeDescription || '').trim(),
    price: now,
    list,
    unit: unitLabel(p.unitPrice),
    promo: promoText(p),
    rating: Number(p.ratingSummary && p.ratingSummary.overallRating) || 0,
    rcount: int(p.ratingSummary && p.ratingSummary.count),
    img: imgBase(p),
    imgs: (p.imagePaths || []).slice(0, 6),
    icons: (p.icons || []).map((i) => (typeof i === 'string' ? i : i && (i.name || i.id))).filter(Boolean).slice(0, 6),
    cat: catId,
    path: path.slice(0, 4),
    isNew: !!p.isNew,
    available: p.available !== false,
    alcohol: !!p.alcohol,
    life: String(p.guaranteedProductLife || '')
  };
}

/* 紧凑卡（类目页 / 搜索页用）：短键省字节 */
const compact = (p) => ({
  i: p.id, s: p.sku, n: p.name, m: p.img, p: p.price, l: p.list,
  r: p.rating, c: p.rcount, b: p.brand, u: p.unit, pr: p.promo, x: p.isNew ? 1 : 0
});

/* 搜索索引（更省：去掉 unit/promo） */
const searchRow = (p) => [p.id, p.sku, p.name, p.img, p.price, p.list, p.rating, p.rcount, p.brand];

/* ---------------- 4. 主流程 ---------------- */
function main() {
  const t0 = Date.now();
  const { files, raw, list } = readProducts();
  if (!list.length) {
    console.error('raw/products/all 为空，先跑 npm run fetch');
    process.exit(1);
  }
  const { tree, byId: catById, raw: catRaw } = readCategories();

  /* 类目路径匹配：categoryPath 是名称数组，如 ["정육ㆍ계란","계란ㆍ메추리알","일반란"] */
  const nameToId = new Map();
  for (const [id, c] of catById) {
    if (!nameToId.has(c.name)) nameToId.set(c.name, id);
  }
  const catIndex = {
    match(pathArr) {
      if (!pathArr || !pathArr.length) return '';
      for (let i = pathArr.length - 1; i >= 0; i--) {
        const id = nameToId.get(pathArr[i]);
        if (id) return id;
      }
      return '';
    }
  };

  /* 类目 slug：优先 retailerCategoryId（纯数字），否则 id 前 8 位 */
  function slugOf(c) {
    if (c.retailerId) return String(c.retailerId).replace(/[^0-9a-zA-Z]/g, '');
    return hash8(c.id);
  }

  const products = [];
  for (const p of list) {
    const n = normalize(p, catIndex);
    if (!n.name || !n.img || !n.price) continue; // 无图无价的丢掉（原站也有无图 SKU）
    products.push(n);
  }
  products.sort((a, b) => b.rcount - a.rcount);

  /* 类目归属：商品挂到 categoryPath 的每一级 */
  const catProducts = new Map(); // catId -> [product]
  const catPathById = new Map();
  for (const [id, c] of catById) catPathById.set(id, [c.name]);

  const namePathToIds = (pathArr) => {
    const ids = [];
    for (const nm of pathArr || []) {
      const id = nameToId.get(nm);
      if (id && !ids.includes(id)) ids.push(id);
    }
    return ids;
  };

  for (const p of products) {
    const ids = namePathToIds(p.path);
    if (p.cat && !ids.includes(p.cat)) ids.push(p.cat);
    for (const id of ids) {
      if (!catProducts.has(id)) catProducts.set(id, []);
      catProducts.get(id).push(p);
    }
  }

  /* 根类目：把子类目的商品并入根（根页能看到全部下级商品） */
  for (const r of tree) {
    const arr = catProducts.get(r.id) || [];
    for (const k of r.kids) {
      const sub = catProducts.get(k.id) || [];
      for (const p of sub) arr.push(p);
    }
    const seen = new Set();
    const uniq = [];
    for (const p of arr) { if (seen.has(p.id)) continue; seen.add(p.id); uniq.push(p); }
    uniq.sort((a, b) => b.rcount - a.rcount || a.name.localeCompare(b.name));
    catProducts.set(r.id, uniq);
  }

  /* ---- 写类目页数据 ---- */
  rmrf(path.join(DATA, 'cat'));
  let catFiles = 0;
  for (const [id, c] of catById) {
    const items = catProducts.get(id);
    if (!items || !items.length) continue;
    const slug = slugOf(c);
    const root = tree.find((r) => r.id === id || r.kids.some((k) => k.id === id));
    writeJson(path.join(DATA, 'cat', slug + '.json'), {
      id, name: c.name, slug, retailerId: c.retailerId,
      root: root ? { name: root.name, slug: slugOf(root) } : null,
      count: items.length,
      items: items.map(compact)
    });
    catFiles++;
  }

  /* ---- menu ---- */
  const menu = {
    updated: new Date().toISOString(),
    roots: tree.map((r) => ({
      id: r.id, name: r.name, slug: slugOf(r), count: (catProducts.get(r.id) || []).length,
      kids: r.kids
        .map((k) => ({ id: k.id, name: k.name, slug: slugOf(k), count: (catProducts.get(k.id) || []).length }))
        .filter((k) => k.count > 0)
        .slice(0, 14)
    })).filter((r) => r.count > 0)
  };
  writeJson(path.join(DATA, 'menu.json'), menu);

  /* ---- 预设列表（/best /new /deals）---- */
  const byScore = products.slice().sort((a, b) => b.rating * Math.log10(b.rcount + 10) - a.rating * Math.log10(a.rcount + 10));
  writeJson(path.join(DATA, 'best.json'), { id: 'best', name: '베스트', count: Math.min(600, products.length), items: byScore.slice(0, 600).map(compact) });
  const newArr = products.filter((p) => p.isNew).sort((a, b) => b.rcount - a.rcount);
  writeJson(path.join(DATA, 'new.json'), { id: 'new', name: '신상품', count: Math.min(600, newArr.length), items: newArr.slice(0, 600).map(compact) });
  const dealArr = products.filter((p) => p.promo).sort((a, b) => b.rcount - a.rcount);
  writeJson(path.join(DATA, 'deals.json'), { id: 'deals', name: '특가', count: Math.min(600, dealArr.length), items: dealArr.slice(0, 600).map(compact) });

  /* ---- 搜索索引 ---- */
  writeJson(path.join(DATA, 'catalog.json'), {
    updated: new Date().toISOString(),
    currency: 'KRW',
    cols: ['id', 'sku', 'name', 'img', 'price', 'list', 'rating', 'rcount', 'brand'],
    rows: products.map(searchRow)
  });

  /* ---- 详情分片（256） ---- */
  rmrf(path.join(DATA, 'd'));
  const shards = new Map();
  for (const p of products) {
    const key = p.sku || p.id;
    const sh = crypto.createHash('md5').update(key).digest('hex').slice(0, 2);
    if (!shards.has(sh)) shards.set(sh, {});
    shards.get(sh)[key] = p;
  }
  for (const [sh, obj] of shards) writeJson(path.join(DATA, 'd', sh + '.json'), obj);

  /* ---- 首页内容 ---- */
  const home = buildHome(products, menu, catProducts);
  writeJson(path.join(DATA, 'home.json'), home);

  /* ---- meta ---- */
  const totalValue = products.reduce((n, p) => n + p.price, 0);
  writeJson(path.join(DATA, 'meta.json'), {
    updated: new Date().toISOString(),
    currency: 'KRW',
    locale: 'ko-KR',
    region: '제타플렉스 잠실점 302',
    origin: 'https://lottemartzetta.com',
    pages: files,
    rawRows: raw,
    products: products.length,
    categories: catById.size,
    roots: menu.roots.length,
    catPages: catFiles,
    shards: shards.size,
    avgPrice: Math.round(totalValue / products.length),
    withImage: products.filter((p) => p.imgs.length).length,
    withRating: products.filter((p) => p.rcount > 0).length,
    withPromo: products.filter((p) => p.promo).length,
    withListPrice: products.filter((p) => p.list).length
  });

  const size = (function sum(dir) {
    let n = 0;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      n += e.isDirectory() ? sum(p) : fs.statSync(p).size;
    }
    return n;
  })(DATA);

  console.log('[parse] 原始 ' + files + ' 页 / ' + raw + ' 行 → 入库商品 ' + products.length +
    '，类目页 ' + catFiles + '，分片 ' + shards.size + '，data/ ' + (size / 1e6).toFixed(1) + ' MB，' +
    Math.round((Date.now() - t0) / 1000) + 's');
}

/* ---------------- 5. 首页内容 ---------------- */
function buildHome(products, menu, catProducts) {
  /* 5.1 Contentful 真实 banner（PC 4:1 / 平板 2:1 / 手机 1:1） */
  let qs = null;
  try { qs = JSON.parse(fs.readFileSync(path.join(RAW, 'query-state.json'), 'utf8')); } catch (e) {}
  const carousels = [];
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(walk); return; }
    if (o.componentType === 'CAROUSEL_CONTAINER' && Array.isArray(o.items)) carousels.push(o);
    for (const k of Object.keys(o)) walk(o[k]);
  })(qs);

  const pickImg = (item, ratio) => {
    const arr = item.images || [];
    const hit = arr.find((i) => i.assetSize === ratio) || arr[0];
    return hit ? hit.url : '';
  };

  const toTile = (item) => ({
    label: String(item.label || item.altText || '').trim(),
    alt: String(item.altText || '').trim(),
    pc: pickImg(item, 'RATIO_4_1'),
    tl: pickImg(item, 'RATIO_2_1') || pickImg(item, 'RATIO_4_1'),
    mo: pickImg(item, 'RATIO_1_1') || pickImg(item, 'RATIO_2_1'),
    name: String(item.name || '').trim()
  });

  const rails = carousels.map((c) => ({
    name: String(c.name || ''),
    title: String(c.label || '').trim(),
    tiles: (c.items || []).map(toTile).filter((t) => t.pc || t.mo).slice(0, 8)
  })).filter((r) => r.tiles.length);

  const heroRail = rails.find((r) => /상단스와이프/.test(r.name)) || rails[0] || { tiles: [] };
  const sideRail = rails.find((r) => /단품스와이프배너1/.test(r.name)) || rails[1] || { tiles: [] };
  const bannerRails = rails.filter((r) => r !== heroRail && r !== sideRail);

  /* 5.2 快捷入口：原站 Contentful 图标 + 文案 */
  const quick = [];
  try {
    const h = fs.readFileSync(path.join(RAW, 'home.html'), 'utf8');
    const re = /<img[^>]+src="(https:\/\/images\.ctfassets\.net[^"]+)"[^>]*>/g;
    const labelRe = /_link-inline_v2p9r_1[^>]*>([^<]{1,40})</g;
    const iconRe = /<img[^>]+src="(https:\/\/images\.ctfassets\.net[^"]+)"[^>]*>[\s\S]{0,400}?class="_text_1a3bb_9[^"]*"[^>]*>([^<]{1,40})</g;
    let m;
    while ((m = iconRe.exec(h)) && quick.length < 10) {
      const label = m[2].replace(/\s+/g, ' ').trim();
      if (!label || /열기/.test(label)) continue;
      quick.push({ img: m[1], label });
    }
  } catch (e) {}

  /* 5.3 首页板块：标题与顺序 = 原站 Contentful 组件（实测 15 个板块）
   *     每个板块用真实商品填充：按类目路径 / 促销 / 评分 / 上新等口径挑选，
   *     挑不满时用高评分商品补齐（保证每屏都是 12 个真商品）。 */
  const byRating = products.slice().sort((a, b) => b.rating * Math.log10(b.rcount + 10) - a.rating * Math.log10(a.rcount + 10));
  const byReviews = products.slice().sort((a, b) => b.rcount - a.rcount);
  const hasPath = (p, re) => re.test((p.path || []).join(' '));

  function fill(filter, n) {
    const out = [];
    const seen = new Set();
    for (const p of products) {
      if (out.length >= n) break;
      if (seen.has(p.id)) continue;
      if (!filter(p)) continue;
      seen.add(p.id); out.push(p);
    }
    for (const p of byRating) {
      if (out.length >= n) break;
      if (seen.has(p.id)) continue;
      seen.add(p.id); out.push(p);
    }
    return out.map(compact);
  }

  /* 原站板块顺序（orig-sections.json 实测 y 坐标递增） */
  const SECTIONS = [
    { key: 'popular', title: '인기 만점 상품, 빠르게 찾기', type: 'products', filter: () => true, n: 12 },
    { key: 'price', title: '이 가격이면 고민 없이 바로 담기', type: 'products', filter: (p) => !!p.promo, n: 12 },
    { key: 'signature', title: '놓치기 아까운 특별한 쇼핑아이템, 제타 시그니처', type: 'products', filter: (p) => p.rating >= 4.5 && p.rcount >= 100, n: 12 },
    { key: 'new', title: '지금 가장 핫한 신상품', type: 'products', filter: (p) => p.isNew, n: 12 },
    { key: 'gridnew', title: '요즘 뜨는 신상품&제철 아이템', type: 'grid', filter: (p) => p.isNew || p.rcount > 500, n: 8 },
    { key: 'fish', title: '대한민국 수산대전 20% 할인', type: 'products', filter: (p) => hasPath(p, /수산|생선|회|해산/), n: 12 },
    { key: 'veg', title: '신선한 품질, 가격 파괴! 끝장 채소', type: 'products', filter: (p) => hasPath(p, /채소|야채|과일/), n: 12 },
    { key: 'kimjang', title: '김장 준비부터 보관까지 한 번에', type: 'products', filter: (p) => hasPath(p, /김치|젓갈|무|배추|양념/), n: 12 },
    { key: 'catevent', title: '쉽고 빠르게 찾는 카테고리 행사', type: 'banners', n: 8 },
    { key: 'xmas', title: '우리 집에 찾아온 크리스마스', type: 'products', filter: (p) => hasPath(p, /디저트|케이크|초콜릿|과자|와인/), n: 12 },
    { key: 'dessert', title: '집에서 즐기는 디저트 맛집', type: 'products', filter: (p) => hasPath(p, /과자|빵|아이스크림|디저트|초콜릿/), n: 12 },
    { key: 'hair', title: '매일매일 건강한 헤어 루틴', type: 'products', filter: (p) => hasPath(p, /헤어|바디|뷰티|샴푸|구강/), n: 12 },
    { key: 'benefit', title: '혜택/이벤트 한눈에 보기', type: 'banners', n: 6 },
    { key: 'winter', title: '따뜻함을 더하는 겨울 스타일링', type: 'products', filter: (p) => hasPath(p, /패션|언더웨어|홈웨어|양말|잡화/), n: 12 },
    { key: 'heater', title: '겨울 추위 녹이는 온기 충전', type: 'products', filter: (p) => hasPath(p, /인테리어|침구|주방|가전|생활/), n: 12 }
  ];

  const tilePool = bannerRails.flatMap((r) => r.tiles);
  let tileCursor = 0;
  const sections = SECTIONS.map((s) => {
    if (s.type === 'banners') {
      /* 瓦片池可能不够长 → 循环取，保证板块数量与原站一致 */
      const tiles = [];
      for (let i = 0; i < s.n && tilePool.length; i++) tiles.push(tilePool[(tileCursor + i) % tilePool.length]);
      tileCursor += s.n;
      return { key: s.key, title: s.title, type: 'banners', tiles };
    }
    return { key: s.key, title: s.title, type: s.type, items: fill(s.filter, s.n) };
  }).filter((s) => (s.type === 'banners' ? s.tiles.length : s.items.length));

  /* 底部「상품 목록」网格：真实商品 24 个 */
  const gridProducts = byReviews.slice(0, 24).map(compact);

  return {
    updated: new Date().toISOString(),
    hero: heroRail.tiles.slice(0, 4),
    side: sideRail.tiles.slice(0, 2),
    quick: quick.slice(0, 8),
    banners: bannerRails.slice(0, 6),
    sections,
    gridProducts,
    rails: [
      { key: 'popular', title: '지금 인기 있는 상품', items: byRating.slice(0, 12).map(compact) }
    ],
    categories: menu.roots.map((r) => {
      const first = (catProducts.get(r.id) || [])[0];
      return { name: r.name, slug: r.slug, count: r.count, img: first ? first.img : '' };
    })
  };
}

main();
