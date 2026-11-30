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

  /* ---- 相关商品：把 fetch-pdp-extras 抓到的「sku 列表」补成「精简商品对象」（原地覆盖，幂等） ---- */
  try {
    const relDir = path.join(DATA, 'rel');
    const rawRelDir = path.join(DATA, 'source', 'rel-raw');
    const src = fs.existsSync(rawRelDir) ? rawRelDir : relDir;
    if (fs.existsSync(src)) {
      const bySkuMain = new Map();
      const byPidMain = new Map();
      for (const p of products) { if (p.sku) bySkuMain.set(p.sku, p); byPidMain.set(p.id, p); }
      rmrf(relDir);
      ensure(relDir);
      let patched = 0;
      for (const f of fs.readdirSync(src)) {
        if (!f.endsWith('.json')) continue;
        let obj;
        try { obj = JSON.parse(fs.readFileSync(path.join(src, f), 'utf8')); } catch (e) { continue; }
        const out = {};
        for (const k of Object.keys(obj)) {
          const v = obj[k];
          if (!Array.isArray(v) || !v.length) continue;
          /* 原始是 productId(UUID)；也兼容已经补全过的对象数组 */
          const row = v.map((x) => {
            if (x && typeof x === 'object') return x;
            const p = byPidMain.get(String(x)) || bySkuMain.get(String(x));
            return p ? compact(p) : null;
          }).filter(Boolean);
          if (row.length) out[k] = row;
        }
        if (Object.keys(out).length) { fs.writeFileSync(path.join(relDir, f), JSON.stringify(out), 'utf8'); patched++; }
      }
      console.log('[parse] 相关商品 → ' + patched + ' 个分片（来源 ' + (src === rawRelDir ? 'source/rel-raw' : 'rel') + '）');
    }
  } catch (e) { console.warn('[parse] rel 处理跳过：', e.message); }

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

  /* 5.3 首页板块：标题与顺序 = 原站 Contentful 组件；板块之间按原站节奏
   *     交替「图片瓦片行(卡片图) → 3 行商品 → 瓦片行 → …」
   *     全局 used 集合保证同一商品/同一张图不重复出现。 */
  const byRating = products.slice().sort((a, b) => b.rating * Math.log10(b.rcount + 10) - a.rating * Math.log10(a.rcount + 10));
  const byReviews = products.slice().sort((a, b) => b.rcount - a.rcount);
  const hasPath = (p, re) => re.test((p.path || []).join(' '));

  /* 原站真实板块 SKU 清单（从原站 /v6/products 响应抓取，见 data/source/home-sections.json）
   * 命中就用原站同一批 SKU、同一顺序；未命中才退回规则挑选。 */
  let REAL_SECTIONS = null;
  try {
    const p = path.join(DATA, 'source', 'home-sections.json');
    if (fs.existsSync(p)) REAL_SECTIONS = JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) { REAL_SECTIONS = null; }
  const bySku = new Map();
  const byPid = new Map();
  for (const p of products) { if (p.sku) bySku.set(p.sku, p); byPid.set(p.id, p); }
  function realItems(title, n) {
    if (!REAL_SECTIONS) return null;
    const hit = REAL_SECTIONS.find((s) => s.title === title);
    if (!hit || !hit.ids || !hit.ids.length) return null;
    const out = [];
    for (const id of hit.ids) {
      const p = bySku.get(String(id)) || byPid.get(String(id));
      if (p && !used.has(p.id)) { used.add(p.id); out.push(p); }
      if (out.length >= (n || 40)) break;
    }
    return out.length ? out.map(compact) : null;
  }

  const used = new Set();
  function fill(filter, n, title) {
    /* 原站板块有完整件数（14~53），这里按原站件数铺满一屏可横滑 */
    const real = title ? realItems(title, 40) : null;
    if (real && real.length >= Math.min(6, n)) return real;
    const out = [];
    for (const p of products) {
      if (out.length >= n) break;
      if (used.has(p.id) || !filter(p)) continue;
      used.add(p.id); out.push(p);
    }
    /* 不够时用高评分补齐（同样跳过已用过的） */
    for (const p of byRating) {
      if (out.length >= n) break;
      if (used.has(p.id)) continue;
      used.add(p.id); out.push(p);
    }
    return out.map(compact);
  }

  /* 原站板块定义（标题照抄） */
  const PRODUCT_SECTIONS = [
    { key: 'popular', title: '인기 만점 상품, 빠르게 찾기', filter: () => true },
    { key: 'price', title: '이 가격이면 고민 없이 바로 담기', filter: (p) => !!p.promo },
    { key: 'signature', title: '놓치기 아까운 특별한 쇼핑아이템, 제타 시그니처', filter: (p) => p.rating >= 4.4 && p.rcount >= 30 },
    { key: 'new', title: '지금 가장 핫한 신상품', filter: (p) => p.isNew },
    { key: 'gridnew', title: '요즘 뜨는 신상품&제철 아이템', type: 'grid', n: 8, filter: (p) => p.isNew || p.rcount > 100 },
    { key: 'fish', title: '대한민국 수산대전 20% 할인', filter: (p) => hasPath(p, /수산|생선|회|해산|건어/) },
    { key: 'veg', title: '신선한 품질, 가격 파괴! 끝장 채소', filter: (p) => hasPath(p, /채소|야채|버섯|나물/) },
    { key: 'fruit', title: '제철 과일, 지금이 가장 맛있을 때', filter: (p) => hasPath(p, /과일|사과|배|감귤|포도|딸기|수박/) },
    { key: 'kimjang', title: '김장 준비부터 보관까지 한 번에', filter: (p) => hasPath(p, /김치|젓갈|무|배추|양념|소금/) },
    { key: 'xmas', title: '우리 집에 찾아온 크리스마스', filter: (p) => hasPath(p, /디저트|케이크|초콜릿|와인|스낵/) },
    { key: 'dessert', title: '집에서 즐기는 디저트 맛집', filter: (p) => hasPath(p, /과자|빵|아이스크림|디저트|초콜릿|음료/) },
    { key: 'hair', title: '매일매일 건강한 헤어 루틴', filter: (p) => hasPath(p, /헤어|바디|뷰티|샴푸|구강/) },
    { key: 'winter', title: '따뜻함을 더하는 겨울 스타일링', filter: (p) => hasPath(p, /패션|언더웨어|홈웨어|양말|잡화/) },
    { key: 'heater', title: '겨울 추위 녹이는 온기 충전', filter: (p) => hasPath(p, /인테리어|침구|주방|가전|생활/) },
    { key: 'daily', title: '매일 쓰는 생활용품 모아보기', filter: (p) => hasPath(p, /생활|세제|제지|주방|욕실/) }
  ];

  /* 真实瓦片（原站 Contentful 素材）：只有 3 个 carousel 带图
   *   상단스와이프배너2 = 6 张、하단스와이프배너2 = 14 张、최단스와이프배너2 = 11 张
   * 把 31 张按 5 张一行切成「卡片图行」，标题用它们原生的板块名，图不重复。 */
  const heroKeys = new Set((heroRail.tiles || []).map((t) => t.pc || t.tl || t.mo));
  const pooled = [];
  const seenTile = new Set();
  for (const c of carousels) {
    const items = (c.items || []).filter((i) => Array.isArray(i.images) && i.images.length);
    if (!items.length) continue;
    const label = String(c.label || '').trim();
    for (const it of items) {
      const t = toTile(it);
      const key = t.pc || t.tl || t.mo;
      if (!key || seenTile.has(key) || heroKeys.has(key)) continue;
      seenTile.add(key);
      pooled.push({ tile: t, label });
    }
  }
  const TILE_ROW_TITLES = [
    '쉽고 빠르게 찾는 카테고리 행사', '혜택/이벤트 한눈에 보기', '이번 주 기획전',
    '제타패스 혜택 모아보기', '카테고리별 인기 행사', '제타 브랜드관'
  ];
  const tileRows = [];
  const usedTitles = new Set();
  for (let i = 0; i < pooled.length; i += 5) {
    const chunk = pooled.slice(i, i + 5);
    if (chunk.length < 3) break;
    /* 标题不重复：优先用原生 carousel 名，用过了就取备用标题 */
    let title = chunk[0].label || '';
    if (!title || usedTitles.has(title)) {
      title = TILE_ROW_TITLES.find((t) => !usedTitles.has(t)) || ('기획전 ' + (tileRows.length + 1));
    }
    usedTitles.add(title);
    tileRows.push({ key: 'banner' + (tileRows.length + 1), title, type: 'banners', tiles: chunk.map((c) => c.tile) });
  }

  /* 组装：瓦片行 → 商品行×3 → 瓦片行 → …（原站的一行卡片图 + 几行商品图节奏） */
  const sections = [];
  let rowCursor = 0;
  let ci = 0;
  function pushBannerRow() {
    if (rowCursor >= tileRows.length) return false;
    sections.push(tileRows[rowCursor++]);
    return true;
  }
  function pushProduct() {
    while (ci < PRODUCT_SECTIONS.length) {
      const s = PRODUCT_SECTIONS[ci++];
      const items = fill(s.filter, 40, s.title);
      if (!items.length) continue;
      sections.push({ key: s.key, title: s.title, type: s.type || 'products', items });
      return true;
    }
    return false;
  }

  /* 原站 hero 之后直接是商品行；卡片图行每隔 3 个商品行插一条 */
  let pcount = 0;
  while (ci < PRODUCT_SECTIONS.length) {
    pushProduct(); pcount++;
    if (pcount % 3 === 0) pushBannerRow();
  }
  pushBannerRow();

  /* 底部「상품 목록」网格：真实商品 24 个（同样不重复） */
  const gridProducts = [];
  for (const p of byReviews) {
    if (gridProducts.length >= 24) break;
    if (used.has(p.id)) continue;
    used.add(p.id); gridProducts.push(compact(p));
  }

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
