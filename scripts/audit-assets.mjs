#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const dirIndex = args.indexOf('--dir');
if (dirIndex === -1 || !args[dirIndex + 1]) {
  console.error('用法: node scripts/audit-assets.mjs --dir <01-design-elements目录路径> [--policy <license-policy.yaml路径>]');
  process.exit(1);
}

const targetDir = path.resolve(args[dirIndex + 1]);
const manifestPath = path.join(targetDir, 'manifest.json');
const policyIndex = args.indexOf('--policy');
const policyPath = policyIndex !== -1 && args[policyIndex + 1]
  ? path.resolve(args[policyIndex + 1])
  : path.resolve(process.cwd(), 'compliance/license-policy.yaml');

const DEFAULT_LICENSES = [
  'AI-Generated-Commercial',
  'CC0-Public-Domain',
  'Unsplash-License',
  'Pexels-License',
  'Brand-Owned',
];
const DEFAULT_BLOCKED = [
  'shutterstock.com', 'gettyimages.com', 'istockphoto.com',
  'vcg.com', '58pic.com', 'nipic.com', 'huaban.com', 'pinterest.com',
];
const DEFAULT_STRIP_PATTERNS = [
  '(?i)disney|pixar|marvel|nintendo|pokemon|sanrio|hello kitty',
  '(?i)greg rutkowski|alphonse mucha|hayao miyazaki|makoto shinkai',
  '(?i)getty|shutterstock|watermark|trademark|copyright',
];

// 极简 YAML 列表提取：只读顶层键下的 "- 值" 行，避免引入第三方依赖。
function readYamlStringList(text, key) {
  const lines = text.split(/\r?\n/);
  const result = [];
  let inBlock = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const keyMatch = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (keyMatch) {
      inBlock = keyMatch[1] === key && keyMatch[2].trim() === '';
      continue;
    }
    if (inBlock && line.startsWith('- ')) {
      let value = line.slice(2).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      result.push(value);
    }
  }
  return result;
}

function loadPolicy() {
  const policy = {
    licenses: DEFAULT_LICENSES,
    blocked: DEFAULT_BLOCKED,
    stripPatterns: DEFAULT_STRIP_PATTERNS,
    source: 'builtin-default',
  };
  if (fs.existsSync(policyPath)) {
    const text = fs.readFileSync(policyPath, 'utf8');
    const licenses = readYamlStringList(text, 'valid_license_types');
    const blocked = readYamlStringList(text, 'blocked_image_domains');
    const strip = readYamlStringList(text, 'strip_patterns');
    if (licenses.length) policy.licenses = licenses;
    if (blocked.length) policy.blocked = blocked;
    if (strip.length) policy.stripPatterns = strip;
    policy.source = path.basename(policyPath);
  }
  return policy;
}

function compilePattern(raw) {
  const isInlineCi = raw.startsWith('(?i)');
  const body = isInlineCi ? raw.slice(4) : raw;
  try {
    return new RegExp(body, isInlineCi ? 'i' : '');
  } catch {
    return null;
  }
}

function inspectImageHeader(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const buf = fs.readFileSync(filePath);

  if (ext === '.svg') {
    const content = buf.toString('utf8');
    const viewBoxMatch = content.match(/viewBox=["'][\d.\s-]+?\s+([\d.]+)\s+([\d.]+)["']/i);
    return {
      format: 'svg',
      width: viewBoxMatch ? Number(viewBoxMatch[1]) : null,
      height: viewBoxMatch ? Number(viewBoxMatch[2]) : null,
      hasAlpha: true,
    };
  }

  if (ext === '.png' && buf.length >= 26) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    const colorType = buf[25];
    return { format: 'png', width, height, hasAlpha: colorType === 4 || colorType === 6 };
  }

  if (ext === '.webp' && buf.length >= 30) {
    const chunkHeader = buf.toString('ascii', 12, 16);
    if (chunkHeader === 'VP8X') {
      const flags = buf[20];
      const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      return { format: 'webp', width, height, hasAlpha: Boolean(flags & 0x10) };
    }
    if (chunkHeader === 'VP8L') {
      const bits = buf.readUInt32LE(21);
      return {
        format: 'webp',
        width: (bits & 0x3fff) + 1,
        height: ((bits >> 14) & 0x3fff) + 1,
        hasAlpha: Boolean((bits >> 28) & 0x1),
      };
    }
  }

  return { format: ext.replace('.', ''), width: null, height: null, hasAlpha: null };
}

function runAudit() {
  const errors = [];
  const warnings = [];
  const policy = loadPolicy();
  const licensed = new Set(policy.licenses);
  const stripRegexes = policy.stripPatterns.map(compilePattern).filter(Boolean);

  if (!fs.existsSync(manifestPath)) {
    console.error(`[FAIL] 缺少设计元素清单文件: ${manifestPath}`);
    process.exit(1);
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    console.error(`[FAIL] manifest.json 不是合法 JSON: ${err.message}`);
    process.exit(1);
  }
  if (!Array.isArray(manifest.assets) || manifest.assets.length === 0) {
    errors.push('manifest.json 中 assets 数组为空，未登记任何设计元素。');
  }

  for (const item of manifest.assets || []) {
    const assetPath = path.join(targetDir, item.file);
    if (!fs.existsSync(assetPath)) {
      errors.push(`[缺失文件] 图层 "${item.layer_id}" 引用的文件不存在: ${item.file}`);
      continue;
    }
    if (!licensed.has(item.license_type)) {
      errors.push(`[版权风险] 文件 "${item.file}" 的 license_type ("${item.license_type}") 不在商业白名单中。`);
    }
    if (item.source_url) {
      const hitBlocked = policy.blocked.find((d) => item.source_url.includes(d));
      if (hitBlocked) {
        errors.push(`[侵权域名] 文件 "${item.file}" 来源命中高风险图库黑名单: ${hitBlocked}`);
      }
    }
    for (const field of ['source_url', 'prompt_id', 'license_type']) {
      const value = item[field];
      if (typeof value !== 'string') continue;
      for (const regex of stripRegexes) {
        if (regex.test(value)) {
          errors.push(`[侵权提示词] 文件 "${item.file}" 的 ${field} 命中侵权词过滤: ${value}`);
          break;
        }
      }
    }
    const meta = inspectImageHeader(assetPath);
    if (item.require_alpha && meta.hasAlpha === false) {
      errors.push(`[通道错误] 前景/艺术字元素 "${item.file}" 必须包含透明通道 (Alpha)。`);
    }
    if (item.layer_id === 'bg-scene' && meta.width && meta.width < 750) {
      warnings.push(`[清晰度预警] 背景图 "${item.file}" 宽度 ${meta.width}px 低于 750px 基准。`);
    }
  }

  console.log('=== H5 活动设计元素合规与技术审计报告 ===');
  console.log(`策略来源: ${policy.source}`);
  if (warnings.length > 0) warnings.forEach((w) => console.log(`⚠️  ${w}`));
  if (errors.length > 0) {
    errors.forEach((e) => console.error(`❌ ${e}`));
    process.exit(1);
  }
  console.log('✅ 审计通过：所有设计元素均符合商业版权白名单与图层物理规格要求。');
}

runAudit();
