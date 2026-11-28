# h5-campaign-skill-meta

移动 H5 活动页面全链路构建技能的 Git 元数据仓。仓即发布包：`SKILL.md` 位于根，clone 后可直接作为技能包使用。

## 目录

- `SKILL.md` — 技能主文件（五阶段 SOP、降级、红线）
- `manifest.yaml` — 全局基准、资料库索引、交付契约、设备矩阵
- `compliance/license-policy.yaml` — 图源白/黑名单、授权类型、侵权词过滤
- `brand-kits/default.json` — 默认品牌套件
- `prompts/` — 艺术字 / 背景 / 配件提示词配方（文件名前缀区分，扁平化）
- `layouts/` — 排版拓扑 JSON（大转盘、限时秒杀）
- `scripts/` — 合规审计、SVG 合成与三项校验脚本
- `templates/h5-campaign.html` — 单文件交互动效 H5 模板
- `examples/demo-campaign.md` — 真跑验证集夹具

## 快速开始

```bash
node scripts/audit-assets.mjs --dir <交付目录>/01-design-elements
node scripts/check-svg.mjs      --svg <交付目录>/02-mockup/campaign-full-mockup.svg
node scripts/check-responsive.mjs --html <交付目录>/03-h5-interactive/index.html
```

## 设计约束

- 平台仅支持两级目录，所有文件深度 ≤1；新增资料请用文件名前缀而非子目录。
- 仓内只放文本与脚本；生成的二进制素材落在 `deliverables/`，不进版本库。
- 单文件 H5 的 CSS/JS 必须内联，不引用任何外链资源。
