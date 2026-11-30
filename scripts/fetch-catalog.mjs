#!/usr/bin/env node
/**
 * fetch-catalog.mjs — 抓 롯데마트 제타 全量商品 / 类目 / 首页内容
 *
 * 数据源（本机实测）：
 *   GET /api/webproductpagews/v6/product-pages?category=<uuid>&tag=web&tag=category-item
 *       &maxProductsToDecorate=N&maxPageSize=N[&pageToken=<token>]
 *   → { productGroups:[{type,decoratedProducts:[...]}], metadata:{nextPageToken}, additionalPageInfo:{categories:[]} }
 *
 * 关键约束（踩过的坑）：
 *   1) pageToken 只在带 VISITORID/AWSALB 会话 cookie 时有效，否则 400 CC-001 → 必须先打首页拿 cookie
 *   2) 必须带 referer: https://lottemartzetta.com/
 *   3) 分页 token 与 maxPageSize 绑定，翻页时其它参数必须完全一致
 *   4) PDP HTML 被 AWS WAF 拦（202），详情正文不抓
 *
 * 输出：raw/*（.gitignore，不进库）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'raw');
const BASE = 'https://lottemartzetta.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const PAGE = Number(process.env.PAGE_SIZE || 100);
const CONC = Number(process.env.CONC || 3);
const MAX_PAGES = Number(process.env.MAX_PAGES || 60);

fs.mkdirSync(RAW, { recursive: true });
fs.mkdirSync(path.join(RAW, 'products'), { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------------- cookie jar（token 会话绑定） ---------------- */
let jar = '';
function absorb(res) {
  const sc = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  for (const c of sc) {
    const kv = String(c).split(';')[0];
    if (!kv || !kv.includes('=')) continue;
    const k = kv.split('=')[0];
    jar = jar.split('; ').filter((x) => x && !x.startsWith(k + '=')).concat(kv).join('; ');
  }
}
/* 每个 worker 用自己的会话，避免 pageToken 互相打架 */
function newSession() {
  const s = { jar: '' };
  s.absorb = (res) => {
    const sc = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const c of sc) {
      const kv = String(c).split(';')[0];
      if (!kv || !kv.includes('=')) continue;
      const k = kv.split('=')[0];
      s.jar = s.jar.split('; ').filter((x) => x && !x.startsWith(k + '=')).concat(kv).join('; ');
    }
  };
  s.headers = (extra = {}) => {
    const h = { 'user-agent': UA, accept: '*/*', referer: BASE + '/', 'accept-language': 'ko-KR,ko;q=0.9' };
    if (s.jar) h.cookie = s.jar;
    return Object.assign(h, extra);
  };
  return s;
}

async function get(s, url, { json = true, tries = 4 } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: s.headers(json ? { accept: 'application/json' } : {}), redirect: 'follow' });
      s.absorb(r);
      const st = r.status;
      if (st === 202 || st === 429 || st >= 500) { await sleep(600 * (i + 1) + Math.random() * 400); lastErr = new Error('status ' + st); continue; }
      const text = await r.text();
      if (!json) return { status: st, text };
      try { return { status: st, data: JSON.parse(text), text }; }
      catch { lastErr = new Error('bad json ' + text.slice(0, 80)); await sleep(400); }
    } catch (e) { lastErr = e; await sleep(500 * (i + 1)); }
  }
  throw lastErr || new Error('fetch failed ' + url);
}

/* ---------------- 1. 首页会话 + 内嵌状态 ---------------- */
function extractInitState(html) {
  const i = html.indexOf('window.__INITIAL_STATE__=');
  if (i < 0) return null;
  const start = html.indexOf('{', i);
  let depth = 0, inStr = false, esc = false, end = -1;
  for (let p = start; p < html.length; p++) {
    const ch = html[p];
    if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '{') depth++; else if (ch === '}') { depth--; if (depth === 0) { end = p; break; } }
  }
  if (end < 0) return null;
  return JSON.parse(html.slice(start, end + 1));
}

async function mainStep1() {
  const s = newSession();
  const home = await get(s, BASE + '/', { json: false });
  fs.writeFileSync(path.join(RAW, 'home.html'), home.text, 'utf8');
  const state = extractInitState(home.text);
  if (!state) throw new Error('INITIAL_STATE 解析失败');
  fs.writeFileSync(path.join(RAW, 'initial-state.json'), JSON.stringify(state), 'utf8');
  const cats = state.data && state.data.categories;
  if (!cats) throw new Error('categories 缺失');
  fs.writeFileSync(path.join(RAW, 'categories.json'), JSON.stringify(cats), 'utf8');

  // 首页 Contentful 组件（轮播/banner/宫格）
  const qi = home.text.indexOf('window.__QUERY_INITIAL_STATE__=');
  if (qi >= 0) {
    const st = home.text.indexOf('{', qi);
    let depth = 0, inStr = false, esc = false, end = -1;
    for (let p = st; p < home.text.length; p++) {
      const ch = home.text[p];
      if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
      if (ch === '"') { inStr = true; continue; }
      if (ch === '{') depth++; else if (ch === '}') { depth--; if (depth === 0) { end = p; break; } }
    }
    if (end > 0) fs.writeFileSync(path.join(RAW, 'query-state.json'), JSON.stringify(JSON.parse(home.text.slice(st, end + 1))), 'utf8');
  }
  const rs = state.retailerSettings || (state.data && state.data.retailerSettings) || {};
  const themeAsset = rs['theme-asset-version'] || '39596298-1795522722-bG90dGUK';
  const tv = await get(s, `${BASE}/theme-assets/${themeAsset}/css/theme-variables.css`, { json: false });
  fs.writeFileSync(path.join(RAW, 'theme-variables.css'), tv.text, 'utf8');
  console.log('[1/3] 首页 OK  类目节点=%d  根=%d', Object.keys(cats.categories || {}).length, (cats.root || []).length);
  return { s, rootIds: cats.root, state };
}

/* ---------------- 2. 全量商品（线性游标翻页） ----------------
 * 实测：`category` 过滤对根类目 uuid 不生效（传不传都返回全站商品），
 *       所以这里只翻一条游标链拿全量，商品归类靠每条自带的 `categoryPath`
 *       （如 ["정육ㆍ계란","계란ㆍ메추리알","일반란"]）。
 *       分页 token 只在**同一个会话**里有效，且必须带同样的 maxPageSize。
 */
async function mainStep2() {
  const dir = path.join(RAW, 'products', 'all');
  fs.mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  let s = newSession();
  await get(s, BASE + '/', { json: false });

  const seen = new Set();
  const stats = { pages: 0, items: 0, dup: 0, errors: 0 };
  let token = '';
  const maxPages = Number(process.env.MAX_PAGES || 400);

  for (let page = 0; page < maxPages; page++) {
    const qs = new URLSearchParams({ tag: 'web', maxProductsToDecorate: String(PAGE), maxPageSize: String(PAGE) });
    qs.append('tag', 'category-item');
    if (token) qs.set('pageToken', token);
    const url = `${BASE}/api/webproductpagews/v6/product-pages?${qs.toString()}`;

    let res;
    try { res = await get(s, url); }
    catch (e) {
      stats.errors++;
      console.error('  ! p%d %s → 换会话重试', page + 1, e.message);
      s = newSession();
      await get(s, BASE + '/', { json: false });
      page--; // 同一 token 用新会话再试一次
      await sleep(800);
      if (stats.errors > 12) break;
      continue;
    }
    if (res.status !== 200 || !res.data || !res.data.productGroups) {
      console.error('  ! p%d status=%s', page + 1, res.status);
      break;
    }

    const file = path.join(dir, String(page).padStart(4, '0') + '.json');
    fs.writeFileSync(file, JSON.stringify(res.data), 'utf8');
    if (page === 0 && res.data.additionalPageInfo) {
      fs.writeFileSync(path.join(RAW, 'apinfo.json'), JSON.stringify(res.data.additionalPageInfo), 'utf8');
    }

    const ps = res.data.productGroups.flatMap((g) => g.decoratedProducts || []);
    for (const p of ps) {
      if (seen.has(p.productId)) { stats.dup++; continue; }
      seen.add(p.productId);
    }
    stats.pages++;
    stats.items += ps.length;

    if (page % 10 === 0 || ps.length < PAGE) {
      console.log('  · page=%d 本页 %d 件 去重累计 %d', page + 1, ps.length, seen.size);
    }
    const next = res.data.metadata && res.data.metadata.nextPageToken;
    if (!next || ps.length === 0) { console.log('  · 游标到底（page=%d）', page + 1); break; }
    token = next;
    await sleep(60 + Math.random() * 60);
  }

  fs.writeFileSync(path.join(RAW, 'products', '_stats.json'), JSON.stringify({ ...stats, unique: seen.size }, null, 2), 'utf8');
  console.log('[2/3] 商品抓取完成：%d 页 / %d 条 / 去重 %d / 重复 %d / %d 错误 / %ds',
    stats.pages, stats.items, seen.size, stats.dup, stats.errors, Math.round((Date.now() - t0) / 1000));
}

/* ---------------- 3. 清单 ---------------- */
async function mainStep3(state) {
  const rs = state.retailerSettings || {};
  const sess = state.session || {};
  const meta = sess.metadata || {};
  const rcfg = (state.data && state.data.retailer && state.data.retailer.retailerConfig) || {};
  const manifest = {
    fetchedAt: new Date().toISOString(),
    origin: BASE,
    region: meta.regionName,
    locale: rcfg.languages,
    currency: rcfg.currency,
    themeAsset: rs['theme-asset-version'],
  };
  fs.writeFileSync(path.join(RAW, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log('[3/3] manifest 写入完成');
}

const { rootIds, state } = await mainStep1();
await mainStep2();
await mainStep3(state);
