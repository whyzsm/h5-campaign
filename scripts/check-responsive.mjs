#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const htmlIndex = args.indexOf('--html');
if (htmlIndex === -1 || !args[htmlIndex + 1]) {
  console.error('用法: node scripts/check-responsive.mjs --html <index.html路径>');
  process.exit(1);
}

const htmlPath = path.resolve(args[htmlIndex + 1]);
if (!fs.existsSync(htmlPath)) {
  console.error(`[FAIL] HTML 文件不存在: ${htmlPath}`);
  process.exit(1);
}

const content = fs.readFileSync(htmlPath, 'utf8');
const errors = [];
const warnings = [];

const viewportMatch = content.match(/<meta\s+name=["']viewport["']\s+content=["']([^"']+)["']\s*\/?>/i);
if (!viewportMatch) {
  errors.push('缺少 viewport meta 标签');
} else {
  const vp = viewportMatch[1];
  if (!/width\s*=\s*device-width/.test(vp)) errors.push('viewport 缺少 width=device-width');
  if (!/viewport-fit\s*=\s*cover/.test(vp)) errors.push('viewport 缺少 viewport-fit=cover（刘海屏适配必需）');
}

if (!/env\(\s*safe-area-inset-(?:top|bottom)/.test(content)) {
  errors.push('缺少 env(safe-area-inset-top/bottom) 安全区绑定');
}
if (!/prefers-reduced-motion\s*:\s*reduce/.test(content)) {
  errors.push('缺少 prefers-reduced-motion: reduce 降级规则');
}
if (!/@media\s*\([^)]*max-height\s*:\s*700px/.test(content)) {
  errors.push('缺少短屏（max-height: 700px）紧凑适配规则');
}
if (!/100dvh/.test(content)) {
  warnings.push('建议使用 100dvh 以适配移动端动态地址栏');
}

const externalScripts = [...content.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]);
const externalStyles = [...content.matchAll(/<link\b[^>]*\brel\s*=\s*["']stylesheet["'][^>]*\bhref\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]);
const externalFonts = [...content.matchAll(/@import\s+url\(["']?([^"')]+)/gi)].map((m) => m[1]);
const externalAssets = [...externalScripts, ...externalStyles, ...externalFonts].filter(
  (u) => /^(https?:)?\/\//.test(u)
);
if (externalAssets.length) {
  errors.push(`单文件 H5 不得引用外部资源: ${externalAssets.join(', ')}`);
}
if (externalScripts.length || externalStyles.length) {
  errors.push('单文件 H5 的 CSS/JS 必须内联，不得有外部 script/link');
}

const requiredMotion = ['spring-drop', 'float-loop', 'heartbeat-scale'];
for (const name of requiredMotion) {
  if (!content.includes(name)) {
    warnings.push(`未发现动效契约标识 ${name}（若本页无该图层可忽略）`);
  }
}
if (!/spinning/.test(content) || !/wonPrize|prize/.test(content)) {
  warnings.push('未发现交互状态变量，确认页面是否具备真实交互');
}

console.log('=== H5 单文件适配与自包含校验 ===');
warnings.forEach((w) => console.log(`⚠️  ${w}`));
if (errors.length) {
  errors.forEach((e) => console.error(`❌ ${e}`));
  process.exit(1);
}
console.log('✅ H5 校验通过：viewport-fit=safe-area · 短屏/弱动效适配 · 零外部资源 · 自包含');
