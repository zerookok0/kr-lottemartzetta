#!/usr/bin/env node
/**
 * shots.mjs — 用本地 chromium 截桌面 + 移动截图，检查渲染（自检用，不入库）
 *   node scripts/shots.mjs [baseUrl]
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '.shots');
fs.mkdirSync(OUT, { recursive: true });

const BASE = process.argv[2] || 'http://127.0.0.1:8788';

/* 找本机已缓存的 chromium */
function findChromium() {
  const base = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  if (!fs.existsSync(base)) throw new Error('no ms-playwright cache');
  const dirs = fs.readdirSync(base).filter((d) => d.startsWith('chromium-'));
  for (const d of dirs) {
    for (const rel of ['chrome-win/chrome.exe', 'chrome-win64/chrome.exe']) {
      const p = path.join(base, d, rel);
      if (fs.existsSync(p)) return p;
    }
  }
  throw new Error('chromium.exe not found');
}

const pages = [
  ['home', '/'],
  ['category', '/category/001'],
  ['pdp', '/products/OS8801043014830'],
  ['search', '/products/search?q=%EC%82%AC%EA%B3%BC'],
  ['cart', '/cart'],
  ['checkout', '/checkout'],
  ['login', '/login'],
  ['register', '/register'],
  ['order', '/order/ZP20261130-TEST']
];

const browser = await chromium.launch({ executablePath: findChromium(), headless: true });

for (const [vp, size] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const ctx = await browser.newContext({
    viewport: size,
    deviceScaleFactor: 1,
    locale: 'ko-KR',
    userAgent: vp === 'mobile'
      ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
      : undefined,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

  for (const [name, url] of pages) {
    try {
      await page.goto(BASE + url, { waitUntil: 'networkidle', timeout: 25000 });
      await page.waitForTimeout(700);
      const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
      const innerW = await page.evaluate(() => window.innerWidth);
      const overflow = scrollW > innerW + 1;
      await page.screenshot({ path: path.join(OUT, `${vp}-${name}.png`), fullPage: false });
      console.log(`${vp} ${name.padEnd(9)} ${overflow ? 'OVERFLOW(' + scrollW + '>' + innerW + ')' : 'ok'}`);
    } catch (e) {
      console.log(`${vp} ${name.padEnd(9)} FAIL ${e.message.split('\n')[0]}`);
    }
  }
  if (errors.length) console.log(`[${vp}] console errors:\n  ` + [...new Set(errors)].slice(0, 12).join('\n  '));
  await ctx.close();
}

await browser.close();
