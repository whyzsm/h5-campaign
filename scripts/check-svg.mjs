#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const svgIndex = args.indexOf('--svg');
if (svgIndex === -1 || !args[svgIndex + 1]) {
  console.error('用法: node scripts/check-svg.mjs --svg <campaign-full-mockup.svg路径>');
  process.exit(1);
}

const svgPath = path.resolve(args[svgIndex + 1]);
if (!fs.existsSync(svgPath)) {
  console.error(`[FAIL] SVG 文件不存在: ${svgPath}`);
  process.exit(1);
}

const content = fs.readFileSync(svgPath, 'utf8');
const errors = [];
const warnings = [];

const rootMatch = content.match(/<svg\b[^>]*>/i);
if (!rootMatch) {
  console.error('[FAIL] 未找到 <svg> 根元素');
  process.exit(1);
}
const rootTag = rootMatch[0];

if (!/xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/.test(rootTag)) {
  errors.push('SVG 根元素缺少正确的 xmlns 命名空间声明');
}
if (/\[http:\/\/www\.w3\.org\/2000\/svg\]/.test(content)) {
  errors.push('SVG 命名空间被 Markdown 链接语法污染');
}
const vbMatch = rootTag.match(/viewBox\s*=\s*["']([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)["']/i);
if (!vbMatch) {
  errors.push('缺少 viewBox 属性');
} else {
  const [, , , w, h] = vbMatch;
  if (Number(w) !== 750 || Number(h) !== 1624) {
    errors.push(`viewBox 尺寸应为 750x1624，实际为 ${w}x${h}`);
  }
}
const wMatch = rootTag.match(/\bwidth\s*=\s*["'](\d+)["']/);
const hMatch = rootTag.match(/\bheight\s*=\s*["'](\d+)["']/);
if (!wMatch || !hMatch || wMatch[1] !== '750' || hMatch[1] !== '1624') {
  errors.push('width/height 属性应为 750 与 1624');
}

const layerIds = [...content.matchAll(/<g\s+id="(layer-[^"]+)"/g)].map((m) => m[1]);
if (layerIds.length < 3) {
  errors.push(`分层 <g id="layer-xxx"> 数量不足（至少 3 个，实际 ${layerIds.length}）`);
}
if (!layerIds.includes('layer-safe-zone-guides')) {
  errors.push('缺少安全区参考线图层 layer-safe-zone-guides');
} else {
  const guideMatch = content.match(/<g\s+id="layer-safe-zone-guides"[^>]*>/);
  if (guideMatch && !/display\s*=\s*["']none["']/.test(guideMatch[0])) {
    warnings.push('安全区参考线图层默认应 display=none');
  }
}
const nonAsciiTitle = /<title\b/i.test(content);
const hasDesc = /<desc\b/i.test(content);
if (!nonAsciiTitle || !hasDesc) {
  warnings.push('建议补充 <title> 与 <desc> 以提升可访问性');
}

const externalRefs = [...content.matchAll(/(?:href|src)\s*=\s*["']((?:https?:)?\/\/[^"']+)["']/gi)].map((m) => m[1]);
if (externalRefs.length) {
  errors.push(`发现外部资源引用，SVG 应自包含: ${externalRefs.join(', ')}`);
}

console.log('=== SVG 效果图结构校验 ===');
warnings.forEach((w) => console.log(`⚠️  ${w}`));
if (errors.length) {
  errors.forEach((e) => console.error(`❌ ${e}`));
  process.exit(1);
}
console.log(`✅ SVG 校验通过：750x1624 · ${layerIds.length} 个分层 · 无外部引用`);
