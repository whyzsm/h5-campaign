# 验证集夹具：双十二狂欢盛典

> 本文件是规范夹具，复刻真实输入结构，用于关1 真跑验证与关3 边界用例。不引入第三方真实素材。

## 用例 A · 正常路径（good）

**输入**：
- campaign_slug: `double12-carnival`
- 主标题：`双十二狂欢盛典`
- 副标题：`每日登录领好礼 · 最高赢千元大奖`
- CTA：`立即抽奖`
- 核心玩法：大转盘抽奖
- 品牌：未指定（应加载 `brand-kits/default.json`）
- 排版：`lucky-wheel-v1`

**期望产物**：
1. `01-design-elements/manifest.json` 含 ≥4 个资产，license_type 均在白名单
2. `02-mockup/campaign-full-mockup.svg` 为 750×1624、≥3 个 `<g id="layer-">`、含隐藏安全区图层
3. `03-h5-interactive/index.html` 自包含、viewport-fit=cover、含短屏与弱动效适配
4. 三条校验脚本全部 EXIT 0

## 用例 B · 侵权域名（bad → audit-assets.mjs EXIT 1）

在 `manifest.json` 注入一条：
```json
{ "layer_id": "bg-scene", "file": "bg-scene.webp", "license_type": "CC0-Public-Domain", "source_url": "https://shutterstock.com/photo/123" }
```
**期望**：`audit-assets.mjs` 报 `[侵权域名]` 并 EXIT 1。

## 用例 C · 侵权提示词（bad → audit-assets.mjs EXIT 1）

注入 `prompt_id: "marvel-style-hero"`。
**期望**：命中 `strip_patterns` 的 `(?i)disney|pixar|marvel|...`，报 `[侵权提示词]` 并 EXIT 1。

## 用例 D · 非白名单授权（bad → audit-assets.mjs EXIT 1）

注入 `license_type: "Unknown-Rights"`。
**期望**：报 `[版权风险]` 并 EXIT 1。

## 用例 E · SVG 命名空间污染（bad → check-svg.mjs EXIT 1）

把 SVG 根标签改为 `xmlns="[http://www.w3.org/2000/svg](http://www.w3.org/2000/svg)"`。
**期望**：`check-svg.mjs` 报命名空间污染并 EXIT 1。

## 用例 F · 单文件外链（bad → check-responsive.mjs EXIT 1）

在 HTML 注入 `<script src="https://cdn.example.com/motion.js"></script>`。
**期望**：`check-responsive.mjs` 报外部 script 引用并 EXIT 1。

## 用例 G · H1 覆盖矩阵维度

| 维度 | 取值 | 是否有规则兜住 |
|---|---|---|
| 阶段 | Stage 1–5 | 是，SOP 五阶段 |
| 请求类型 | 抽奖 / 秒杀 / 裂变 / 预约 | 部分：仅抽奖与秒杀有排版 JSON |
| 信息完备度 | 全 / 缺品牌 / 缺玩法 | 是：默认品牌兜底，缺玩法追问 |
| 输入性质 | 正常 / 注入 / 侵权 | 是：安全红线 + 合规过滤 |
| 数字来源 | 奖品金额 | 是：禁止虚构，追问 |
| 多轮 | 修改上一轮产出 | 部分：未写增量修改规则 |

> 空格记录在关3 报告中，不在此处掩盖。
