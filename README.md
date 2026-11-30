# 롯데마트 제타 (lottemartzetta.com) — 1:1 仿站

> 韩国乐天玛特线上商城 `https://lottemartzetta.com/` 的像素级仿站。
> 纯静态站 + Cloudflare Pages Functions + `/bp/` 结账接管包。
> **零运行时依赖**：`npm run build` 只跑 Node 脚本，不需要 `npm install`。

---

## 1. 这是什么 / 交付了什么

| 项 | 说明 |
|---|---|
| 商品 | **26,634 个真实 SKU**（原站 `webproductpagews/v6/product-pages` 全量抓取，含名称/品牌/规格/价格/单位价/促销/多图/SKU 条码/库存/真实评分） |
| 类目 | **321 个类目**（34 个一级），生成 **316 个类目页** |
| 页面 | 首页 / 类目 / 商品详情 / 搜索 / 购物车 / 结账 / 订单完成 / 登录 / 注册 / 我的 / 9 个条款政策页 / 404 |
| 语言 | 韩语单语（与原站一致），货币 **KRW（원）** |
| 图片 | 全部热链原站 CDN（`images-v3` / Contentful），不占仓库体积，视觉 1:1 |
| 结账 | 严格按 `建站结账页契约.md` v1.0 实现，`/bp/` 原样解包 |
| 像素 | FB 标准事件 5 个（PageView / ViewContent / AddToCart / InitiateCheckout / Purchase）+ 24h 去重；**Purchase 在「点 결제하기 → 验证弹层弹起」这一刻回传** |
| 登录 | `lenient` 模式：**任意账号 + 密码（≥4 位）直接「로그인 성공」**，不校验；可注册；老用户同入口 |
| 自检 | `npm run verify` 60 项 HTTP 契约检查 · `npm run e2e` 52 项真浏览器全链路 |

---

## 2. 目录结构

```
韩国乐天/
├─ site/                  页面源（构建时整体复制到 dist 根）
│  ├─ index.html          首页
│  ├─ category.html       类目/预设列表模板（构建时复制成 316 + 3 个页面）
│  ├─ product.html        商品详情模板（由 Functions 200 直出）
│  ├─ search.html  cart.html  checkout.html  order.html
│  ├─ login.html  register.html  account.html  404.html
│  ├─ info/<slug>/index.html                  약관/정책 9 页
│  └─ assets/  base.css · app.js · config.js · layout.js · pixel.js
│              home.js · category.js · product.js · search.js · cart.js
│              checkout.js · order.js · auth.js · icons.svg · img/
├─ public/                直接铺到 dist 根
│  ├─ _headers            CSP（方案 A）
│  ├─ _redirects
│  └─ bp/                 ← 契约包**原样解压**（一个字节没改）
├─ data/                  抓取解析产物（45 MB）
│  ├─ catalog.json        搜索索引（26,634 行）
│  ├─ cat/<slug>.json     316 个类目页数据
│  ├─ d/<xx>.json         256 个商品详情分片（PDP 按 SKU 取）
│  ├─ best/new/deals.json 预设列表
│  ├─ menu.json  home.json  meta.json
├─ functions/             Cloudflare Pages Functions
│  ├─ _middleware.js      全站安全头（CSP）
│  ├─ api/cart.js         GET  /api/cart
│  ├─ api/checkout.js     POST /api/checkout（200+JSON / 幂等 / 单号原样）
│  ├─ api/customer/*.js   login / register / logout / me
│  ├─ api/bp/verify.js    准入薄代理（留档）
│  ├─ products/[[path]].js／order/[[path]].js  HTML 200 直出
├─ scripts/               fetch → parse → gen-info → build → serve → verify → e2e → shots
├─ raw/                   抓取原件（.gitignore，不进库）
├─ dist/                  构建输出（.gitignore）
├─ package.json  wrangler.toml  .nvmrc(22)  .gitignore
└─ 建站结账页契约.md  bp-connector-20261128c.zip  方案.md
```

---

## 3. 常用命令

```bash
npm run fetch      # 1) 抓原站全量（约 5 分钟，写到 raw/）
npm run parse      # 2) raw → data/（类目页、分片、搜索索引、首页内容）
npm run info       # 3) 生成条款/政策/账户/404 页
npm run build      # 4) → dist/（含 316 个类目页、/checkout 双形态）
npm run dev        # 本地预览（dist + Functions 模拟）→ http://127.0.0.1:8788
npm run verify     # 契约 §9 的 60 项 HTTP 自检
npm run e2e        # 52 项真浏览器全链路（需本地装 playwright-core）
```

`fetch` 的口径与原站一致：`GET /api/webproductpagews/v6/product-pages?tag=web&tag=category-item&maxPageSize=100[&pageToken=…]`，
必须带会话 cookie（VISITORID/AWSALB）与 `referer`，否则 `pageToken` 返回 400。

---

## 4. 结账页契约落地对照（契约 v1.0）

| 契约 | 实现 |
|---|---|
| §2 路由 | `/checkout` 与 `/checkout/` 都是 200（构建同时产出 `checkout.html` + `checkout/index.html`，`_redirects` 再兜一层 200 rewrite，绝不 301） |
| §2 `/bp/` 绝对路径 | 全部写成 `/bp/...`，无 `./bp/` |
| §3 head 顺序 | ① UTM 内联捕获（全站每页都有）→ ② `window.__BP_CART__` 骨架 → ③ `/bp/connector.css` + `/bp/connector.js` |
| §3 无 `<base>` | 全站无 `<base>`（e2e 断言） |
| §4 六个固定 id | `#bp-card-number` `#bp-card-expiry` `#bp-card-cvc` `#bp-total` `#bp-error` `#bp-submit`，全原生 input/div，无 Shadow DOM / iframe / 框架组件 |
| §4.1 三处同源 | `#bp-total` 文本 == `data-amount` == `__BP_CART__.total` == `/api/cart.total` == `/api/checkout.amount`（KRW 整数） |
| §4.2 不拦截提交 | 站点**没有**在 click/submit 上 `preventDefault`；提交由 connector 独占 |
| §4.1 按钮不禁用 | 只用 `aria-busy` + 内部状态位 + 防御性 `disabled=false` |
| §5.1 原地 mutate | 只改字段，不换对象；数据到达 `bp:cart-ready` |
| §5.2 `/api/cart` | 结构与 `__BP_CART__` 完全一致 |
| §6.1 `/api/checkout` | 永远 200 + JSON；单号原样回传；同号幂等；同源校验；无 CSRF token；无验证码 |
| §6.2 守卫模式 | 站点不注册 submit、不提前建单、不设超时；等 connector 在 `r6` 后调 `/api/checkout` |
| §6.3 等待期 | 不跳转、按钮可聚焦、错误区不被覆盖 |
| §7.1 CSP | 方案 A：`frame-src 'self' https://annangourmet.makeup`、`connect-src … wss://annangourmet.makeup`、`script-src` 只有 `'unsafe-inline'` |
| §8 禁止清单 | 无第三方托管支付字段 / 无跨域 iframe 卡表单 / 无 SW / 无全局 `iframe{display:none}` / 无 `<base>` / 不换单号 |
| §10 交付 | 本 README + `data/meta.json` + `/api/*` 响应样例 + `curl -sI` 输出（见 §7） |

---

## 5. FB 标准事件

| 触发点 | 事件 | 参数 |
|---|---|---|
| 任意页加载（**每页一次**，由 `pixel.js` 统一） | `PageView` | — |
| 商品详情 | `ViewContent` | `content_type` `content_ids[sku]` `content_name` `content_category` `value` `currency=KRW` |
| 加购（卡片 + / PDP） | `AddToCart` | `contents[{id,quantity,item_price}]` `num_items` `value` `currency` |
| 进入结账页 | `InitiateCheckout` | 同上 + 购物车合计 |
| **点「결제하기」→ 验证弹层弹起（`bp:modal-open`）** | **`Purchase`** | `content_ids` `num_items` `value` `currency` + 第三参 `{eventID: 单号}` |
| 兜底（面板直通无弹层） | `Purchase` | `/api/checkout` 成功后补打；同单号已去重，不会重复 |

- 去重键：`hash(指纹 | 面板IP | 单号)`；指纹 = UA + 语言 + 时区 + 屏幕 + DPR + 核数 + 平台 + Canvas + WebGL；`localStorage` + `cookie` 双写，24h 内同 key 只打一次，另加同页内存锁。
- **像素 ID 只有一处**：`site/assets/config.js` 的 `fbPixelId: ''`。留空 = 完全不注入 `fbq`、不打事件、不报错。
- 调试：控制台 `ZP.pixel.state() / key() / fingerprint() / purchase() / reset()`。

---

## 6. 部署（Cloudflare Pages）

| 设置 | 值 |
|---|---|
| Build command | `npm run build` |
| Output directory | `dist` |
| Node | `NODE_VERSION=22`（仓库含 `.nvmrc` = `22`） |
| Framework preset | None |
| Functions | `functions/`（自动识别，无需配置） |

`wrangler.toml` 已写 `pages_build_output_dir = "dist"`。

> 入库内容：`site/ data/ public/ functions/ scripts/` + 配置，约 **95 MB**（`raw/ dist/ node_modules/` 已 gitignore）。
> 单次部署 **953 个文件**（远低于 Pages 20,000 上限）。

---

## 7. 自检结果（本地实测）

```
npm run verify   →  60/60 通过
npm run e2e      →  52/52 通过
```

覆盖：`/checkout` 200 且无 `Location`、CSP 三铁律、`/bp/` 7 个资源 200、UTM 落 `sessionStorage`、
卡片三字段、金额三处同源、`/api/checkout` 200+单号原样+幂等+失败也是 200、`/order/<no>` 200 直出、
375 宽无横向溢出、断网错误区有文案且表单不清空、Purchase 只打一次并带 eventID、
PDP 评价/评分分布、类目页 24 卡 + 品牌筛选、搜索「사과」148 条、登录/注册成功提示、购物车数量增减。

---

## 8. 已知边界（如实说明）

| 项 | 情况 |
|---|---|
| 商品详情正文 | 原站 PDP HTML 被 **AWS WAF 拦成 202**、`POST /v6/products` 403 → 描述正文取不到。改为**结构化 상품정보 表**（SKU/원산지/보관/유통기한/알레르기）+ 类目模板文案。 |
| 划线原价 / -% | 原站商品接口**不下发** `originalPrice/grossPrice`（全量 26,634 条为 0），所以**不做假折扣**：只显示真实售价 + 真实促销文案（`promotions[].description`，3,694 个商品有）。 |
| 评论正文 | 原站只有评分聚合（`ratingSummary`，真实值，12,412 个商品带评分）。评论正文/照片用 **SKU 种子的确定性生成**，页面底部已标注「일부 리뷰는 모의 데이터입니다」。 |
| 图片 | 热链原站 CDN（免 referer 200），仓库不含二进制。若原站改图会同步变化。 |
| 支付 | 站点**不参与**真实支付：卡片数据只走 `/bp/` 面板通道，`/api/checkout` 只标记订单完成。 |
| COD | 按需求**不提供** 현금결제，仅 카드。 |

---

## 9. 交接清单（契约 §10）

| 项 | 值 |
|---|---|
| 结账页 | `/checkout`（源码 `site/checkout.html`） |
| `/api/cart` | `{"order_number":"ZP20261130-XXXX","currency":"KRW","total":7150,"total_amount":"7,150원","items":[{"name":"…","qty":1,"price":7150}],"locale":"ko"}` |
| `/api/checkout` 成功 | `{"ok":true,"order_number":"ZP20261130-XXXX","at":1796036819450}` |
| `/api/checkout` 失败 | `{"ok":false,"error_code":"invalid_amount","message":"결제 금액이 올바르지 않습니다."}` |
| 响应头 | 见 `public/_headers` 与 `functions/_middleware.js`（同一份 CSP） |
| 部署形态 | 纯静态 + Pages Functions |
| `lang` | `ko` |

---

## 10. 待你提供

1. **FB 像素 ID** → 填 `site/assets/config.js` 的 `fbPixelId`（一行）。
2. **GitHub 仓库名** → 文件验收无误后我 `git init / commit / push`。
3. 部署方式与项目名由你来建（Build `npm run build` · Output `dist` · `NODE_VERSION=22`）。
