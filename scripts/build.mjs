#!/usr/bin/env node
/**
 * build.mjs — site/ + public/ + data/ → dist/
 *
 * 额外：
 *   - 321 个类目页：dist/category/<slug>/index.html（复用 site/category.html）
 *   - /best /new /deals：dist/<preset>/index.html（复用 site/category.html）
 *   - /checkout 双形态：dist/checkout.html + dist/checkout/index.html（都不 301）
 *   - HTML 里 /assets/* 加 ?v=<时间戳> 破缓存
 *   - 自检必需文件 + Cloudflare Pages 20000 文件上限
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');

const log = (...a) => console.log('[build]', ...a);
const rmrf = (p) => fs.rmSync(p, { recursive: true, force: true });
const ensure = (p) => fs.mkdirSync(p, { recursive: true });

function copyDir(src, dest, skip, prefix) {
  if (!fs.existsSync(src)) return 0;
  let n = 0;
  ensure(dest);
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dest, e.name);
    const rel = prefix ? prefix + '/' + e.name : e.name;
    if (skip && skip(rel)) continue;
    if (e.isDirectory()) n += copyDir(s, d, skip, rel);
    else { fs.copyFileSync(s, d); n++; }
  }
  return n;
}

function main() {
  const t0 = Date.now();
  rmrf(DIST); ensure(DIST);

  const nSite = copyDir(path.join(ROOT, 'site'), DIST);
  const nPublic = copyDir(path.join(ROOT, 'public'), DIST);
  /* data/ 里只有构建输入（source/rel-raw）不进 dist */
  const nData = copyDir(path.join(ROOT, 'data'), path.join(DIST, 'data'), (rel) => rel.startsWith('source/rel-raw'));
  log(`site → dist: ${nSite} · public → dist: ${nPublic} · data → dist/data: ${nData}`);

  /* ---- 类目页 ---- */
  const catTpl = path.join(DIST, 'category.html');
  if (!fs.existsSync(catTpl)) { console.error('[build] 缺 site/category.html'); process.exit(1); }
  const tplHtml = fs.readFileSync(catTpl, 'utf8');
  const catDir = path.join(ROOT, 'data', 'cat');
  const cats = fs.existsSync(catDir) ? fs.readdirSync(catDir).filter((f) => f.endsWith('.json')) : [];
  for (const f of cats) {
    const slug = f.replace(/\.json$/, '');
    const d = path.join(DIST, 'category', slug);
    ensure(d);
    fs.writeFileSync(path.join(d, 'index.html'), tplHtml, 'utf8');
  }
  log(`类目页 ${cats.length} 个已生成`);

  /* ---- 预设列表 /best /new /deals ---- */
  for (const p of ['best', 'new', 'deals']) {
    const d = path.join(DIST, p);
    ensure(d);
    fs.writeFileSync(path.join(d, 'index.html'), tplHtml, 'utf8');
  }
  log('预设列表页 /best /new /deals 已生成');

  /* ---- 干净 URL 双形态：/foo 与 /foo/ 都 200（不 301）---- */
  const dual = ['checkout', 'cart', 'login', 'register', 'account', 'order', 'search', 'product', 'category', 'delivery'];
  for (const name of dual) {
    const src = path.join(DIST, name + '.html');
    if (!fs.existsSync(src)) continue;
    const dir = path.join(DIST, name);
    ensure(dir);
    fs.copyFileSync(src, path.join(dir, 'index.html'));
  }
  log('干净 URL 双形态已生成（' + dual.length + ' 个）');

  /* ---- /checkout 双形态（契约 §2：不 301）---- */
  const coSrc = path.join(DIST, 'checkout.html');
  if (!fs.existsSync(coSrc)) { console.error('[build] 缺 site/checkout.html'); process.exit(1); }
  ensure(path.join(DIST, 'checkout'));
  fs.copyFileSync(coSrc, path.join(DIST, 'checkout', 'index.html'));
  log('/checkout 双形态已生成');

  /* ---- 资源版本号 ---- */
  let commit = '';
  try { commit = execSync('git rev-parse --short HEAD', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) {}
  const assetVer = (commit || 'v') + '-' + Date.now().toString(36).slice(-4);
  let patched = 0;
  (function stamp(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (['data', 'bp', 'category', 'best', 'new', 'deals', 'checkout'].includes(e.name)) { stamp(p); continue; }
        stamp(p);
        continue;
      }
      if (!e.name.endsWith('.html')) continue;
      const src = fs.readFileSync(p, 'utf8');
      const out = src.replace(/(\/assets\/[\w.\/-]+\.(?:js|css))(?=["')])/g, `$1?v=${assetVer}`);
      if (out !== src) { fs.writeFileSync(p, out, 'utf8'); patched++; }
    }
  })(DIST);
  log(`asset 版本 ?v=${assetVer}（改写 ${patched} 个 HTML）`);

  /* ---- 必需文件自检 ---- */
  const must = [
    '_headers', '_redirects', 'index.html', 'checkout.html', 'checkout/index.html',
    'order.html', 'category.html', 'product.html', 'search.html', 'cart.html',
    'login.html', 'register.html', 'account.html', '404.html', 'favicon.svg',
    'bp/connector.js', 'bp/config.json', 'bp/connector.css', 'bp/3ds/img/visa.svg',
    'data/menu.json', 'data/home.json', 'data/meta.json', 'data/catalog.json'
  ];
  const missing = must.filter((f) => !fs.existsSync(path.join(DIST, f)));
  if (missing.length) { console.error('[build] 缺文件：' + missing.join(', ')); process.exit(1); }

  const count = (function c(dir) {
    let n = 0;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) n += e.isDirectory() ? c(path.join(dir, e.name)) : 1;
    return n;
  })(DIST);
  const size = (function s(dir) {
    let n = 0;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      n += e.isDirectory() ? s(p) : fs.statSync(p).size;
    }
    return n;
  })(DIST);

  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'meta.json'), 'utf8'));
  fs.writeFileSync(path.join(DIST, 'version.json'), JSON.stringify({
    commit, builtAt: new Date().toISOString(), assetVer,
    products: meta.products, categories: meta.catPages, files: count
  }, null, 2), 'utf8');

  log(`完成：${count} 个文件 / ${(size / 1e6).toFixed(1)} MB / ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  if (count > 19000) { console.error('[build] ⚠ 超过 Cloudflare Pages 20000 文件上限'); process.exit(1); }
}

main();
