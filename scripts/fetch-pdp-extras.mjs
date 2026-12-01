#!/usr/bin/env node
/**
 * fetch-pdp-extras.mjs — 抓「原站真实」的
 *   ① 相关商品  GET /api/webproductpagews/v5/products/related?retailerProductId=<SKU>
 *   ② 商品评价  GET /api/ecomreviews/v1/products/<productId>/reviews?sortOptionId=NEWEST
 *
 * 覆盖范围：评价数最多的 TOP_N（默认 1000）+ 首页所有板块出现的商品
 * 输出：data/rel/<md5(sku)[0:2]>.json、data/rev/<md5(sku)[0:2]>.json
 *   node scripts/fetch-pdp-extras.mjs [TOP_N]
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const BASE = 'https://lottemartzetta.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const TOP_N = Number(process.argv[2] || 1000);
const CONC = 6;

const md5 = (s) => crypto.createHash('md5').update(String(s)).digest('hex');
const shard = (s) => md5(s).slice(0, 2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---- 1. 全量商品（从 data/d/*.json 汇总 id / sku / 评价数）---- */
const products = [];
for (const f of fs.readdirSync(path.join(DATA, 'd'))) {
  if (!f.endsWith('.json')) continue;
  const obj = JSON.parse(fs.readFileSync(path.join(DATA, 'd', f), 'utf8'));
  for (const k of Object.keys(obj)) {
    const p = obj[k];
    products.push({ sku: p.sku || k, pid: p.id, rcount: p.rcount || 0, name: p.name });
  }
}
products.sort((a, b) => b.rcount - a.rcount);

/* ---- 2. 目标集合：TOP_N + 首页板块商品 ---- */
const targets = new Map();
for (const p of products) { if ((p.rcount || 0) > 0) targets.set(p.sku, p); }
try {
  const home = JSON.parse(fs.readFileSync(path.join(DATA, 'home.json'), 'utf8'));
  const bySku = new Map(products.map((p) => [p.sku, p]));
  for (const s of home.sections || []) for (const it of s.items || []) {
    const p = bySku.get(it.s);
    if (p) targets.set(p.sku, p);
  }
  for (const it of home.gridProducts || []) {
    const p = bySku.get(it.s);
    if (p) targets.set(p.sku, p);
  }
} catch (e) {}

/* 增量：读取已有分片，已抓过的 sku 不再请求 */
const existingRel = new Map();
const existingRev = new Map();
const relSrcDir = fs.existsSync(path.join(DATA, 'source', 'rel-raw')) ? path.join(DATA, 'source', 'rel-raw') : null;
if (relSrcDir) {
  for (const f of fs.readdirSync(relSrcDir)) {
    if (!f.endsWith('.json')) continue;
    try {
      const o = JSON.parse(fs.readFileSync(path.join(relSrcDir, f), 'utf8'));
      for (const k of Object.keys(o)) existingRel.set(k, o[k]);
    } catch (e) {}
  }
}
const revDir = path.join(DATA, 'rev');
if (fs.existsSync(revDir)) {
  for (const f of fs.readdirSync(revDir)) {
    if (!f.endsWith('.json')) continue;
    try {
      const o = JSON.parse(fs.readFileSync(path.join(revDir, f), 'utf8'));
      for (const k of Object.keys(o)) existingRev.set(k, o[k]);
    } catch (e) {}
  }
}
const list = [...targets.values()];
const todo = list.filter((p) => !existingRev.has(p.sku) || !existingRel.has(p.sku));
console.log('[extras] 已抓 %d，待抓 %d', list.length - todo.length, todo.length);
console.log('[extras] 目标商品 %d 个（TOP %d + 首页板块）', list.length, TOP_N);

/* ---- 3. 并发抓取 ---- */
const rel = new Map(existingRel);   // sku -> [id...]
const rev = new Map(existingRev);   // sku -> { reviews, histogram, count }
let done = 0, errs = 0;

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json', referer: BASE + '/' } });
      if (r.status === 202 || r.status === 429 || r.status >= 500) { await sleep(600 * (i + 1)); continue; }
      if (!r.ok) return null;
      return await r.json();
    } catch (e) { await sleep(500 * (i + 1)); }
  }
  return null;
}

async function worker(slice) {
  for (const p of slice) {
    /* 相关商品 */
    try {
      const j = await get(BASE + '/api/webproductpagews/v5/products/related?retailerProductId=' + encodeURIComponent(p.sku));
      if (Array.isArray(j) && j.length) rel.set(p.sku, j.map(String).slice(0, 12));
    } catch (e) { errs++; }

    /* 评价（只取第 1 页） */
    try {
      const j = await get(BASE + '/api/ecomreviews/v1/products/' + encodeURIComponent(p.pid) + '/reviews?sortOptionId=NEWEST');
      if (j && Array.isArray(j.reviews)) {
        rev.set(p.sku, {
          count: j.reviewCount || j.reviews.length,
          histogram: j.ratingHistogram || null,
          reviews: j.reviews.slice(0, 10).map((r) => ({
            n: String(r.nickname || '').slice(0, 12),
            r: Number(r.rating) || 0,
            d: String(r.createdDate || '').slice(0, 10),
            t: String(r.comments || r.headline || '').slice(0, 400),
            v: !!r.isVerifiedBuyer,
            h: Number(r.helpfulVotes) || 0,
            img: (r.media && r.media[0] && (r.media[0].url || r.media[0].src)) || ''
          }))
        });
      }
    } catch (e) { errs++; }

    done++;
    if (done % 100 === 0) { try { writeShards(rel, path.join('source', 'rel-raw')); writeShards(rev, 'rev'); } catch (e) {} }
    if (done % 100 === 0) console.log('  …%d/%d  rel=%d rev=%d err=%d', done, todo.length, rel.size, rev.size, errs);
    await sleep(60);
  }
}

/* ---- 4. 写出分片 ---- */
function writeShards(map, dir, wrap) {
  const out = path.join(DATA, dir);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const buckets = new Map();
  for (const [k, v] of map) {
    const sh = shard(k);
    if (!buckets.has(sh)) buckets.set(sh, {});
    buckets.get(sh)[k] = v;
  }
  for (const [sh, obj] of buckets) fs.writeFileSync(path.join(out, sh + '.json'), JSON.stringify(obj), 'utf8');
  return buckets.size;
}

const chunks = Array.from({ length: CONC }, (_, i) => todo.filter((_, idx) => idx % CONC === i));
const t0 = Date.now();
await Promise.all(chunks.map((c) => worker(c)));

const nRel = writeShards(rel, path.join('source', 'rel-raw'));
const nRev = writeShards(rev, 'rev');
fs.writeFileSync(path.join(DATA, 'source', 'pdp-extras.json'), JSON.stringify({
  fetchedAt: new Date().toISOString(), targets: list.length, related: rel.size, reviews: rev.size, errors: errs
}, null, 2), 'utf8');
console.log('[extras] 完成：相关商品 %d 个商品（%d 分片）/ 评价 %d 个商品（%d 分片）/ 错误 %d / %ds',
  rel.size, nRel, rev.size, nRev, errs, Math.round((Date.now() - t0) / 1000));
