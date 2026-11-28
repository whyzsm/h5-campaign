#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const res = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i]?.replace(/^--/, '');
    if (key) res[key] = argv[i + 1];
  }
  return res;
}

const args = parseArgs(process.argv.slice(2));
if (!args.layout || !args.out) {
  console.error('用法: node scripts/compose-svg.mjs --layout <layout.json> [--elements <dir>] [--brand <brand.json>] [--title "主标题"] [--subtitle "副标题"] [--cta "立即抽奖"] --out <output.svg>');
  process.exit(1);
}

const layout = JSON.parse(fs.readFileSync(path.resolve(args.layout), 'utf8'));
const brand = args.brand && fs.existsSync(path.resolve(args.brand))
  ? JSON.parse(fs.readFileSync(path.resolve(args.brand), 'utf8'))
  : {
      brand_name: 'BRAND',
      tokens: { primary: '#FF4D2D', secondary: '#FFD666', surface_dark: '#1E0906', text_on_primary: '#FFFFFF', text_on_secondary: '#3D1200' },
      typography: { licensed_display_font: 'PingFang SC, sans-serif', licensed_body_font: 'PingFang SC, sans-serif' },
    };

const elementsDir = args.elements ? path.resolve(args.elements) : null;
const campaignTitle = args.title || '狂欢盛典 豪礼相送';
const campaignSubtitle = args.subtitle || '每日登录领好礼 · 最高赢千元大奖';
const ctaText = args.cta || '立即参与抽奖';

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function resolveImageHref(relFile) {
  if (!elementsDir || !relFile) return null;
  const fullPath = path.join(elementsDir, relFile);
  if (!fs.existsSync(fullPath)) return null;
  const ext = path.extname(fullPath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.svg' ? 'image/svg+xml' : 'image/webp';
  const base64 = fs.readFileSync(fullPath).toString('base64');
  return `data:${mime};base64,${base64}`;
}

const { width, height } = layout.artboard;
const { primary, secondary, surface_dark, text_on_primary, text_on_secondary } = brand.tokens;
const displayFont = brand.typography.licensed_display_font;

const sortedLayers = [...layout.layers].sort((a, b) => (a.z_index || 0) - (b.z_index || 0));

const layerNodes = sortedLayers.map((layer) => {
  const { x, y, w, h } = layer.frame;

  if (layer.id === 'bg-scene') {
    const href = resolveImageHref(layer.asset_file);
    if (href) {
      return `  <g id="layer-bg-scene">
    <image href="${href}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" />
  </g>`;
    }
    return `  <g id="layer-bg-scene">
    <rect x="0" y="0" width="${width}" height="${height}" fill="url(#default-bg-grad)" />
    <ellipse cx="${width / 2}" cy="760" rx="340" ry="260" fill="url(#stage-glow)" opacity="0.55" />
  </g>`;
  }

  if (layer.type === 'header-bar') {
    return `  <g id="layer-${layer.id}" transform="translate(${x}, ${y})">
    <rect x="0" y="6" width="168" height="44" rx="22" fill="rgba(0,0,0,0.32)" stroke="rgba(255,255,255,0.25)" />
    <text x="84" y="34" text-anchor="middle" fill="#FFFFFF" font-family="${escapeXml(displayFont)}" font-size="22" font-weight="700">${escapeXml(brand.brand_name)}</text>
    <rect x="${w - 124}" y="8" width="124" height="40" rx="20" fill="rgba(255,255,255,0.18)" />
    <text x="${w - 62}" y="34" text-anchor="middle" fill="#FFFFFF" font-family="${escapeXml(displayFont)}" font-size="20">活动规则</text>
  </g>`;
  }

  if (layer.id === 'hero-typography') {
    const href = resolveImageHref(layer.asset_file);
    if (href) {
      return `  <g id="layer-hero-typography">
    <image href="${href}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" />
  </g>`;
    }
    return `  <g id="layer-hero-typography" filter="url(#hero-drop-shadow)">
    <text x="${x + w / 2}" y="${y + h * 0.62}" text-anchor="middle" font-family="${escapeXml(displayFont)}" font-size="76" font-weight="900" fill="url(#hero-text-grad)" stroke="#5C1200" stroke-width="10" paint-order="stroke fill">${escapeXml(campaignTitle)}</text>
  </g>`;
  }

  if (layer.type === 'pill-badge') {
    return `  <g id="layer-${layer.id}" transform="translate(${x}, ${y})">
    <rect x="0" y="0" width="${w}" height="${h}" rx="${h / 2}" fill="rgba(0,0,0,0.38)" stroke="${secondary}" stroke-width="2" />
    <text x="${w / 2}" y="${h * 0.66}" text-anchor="middle" fill="${secondary}" font-family="${escapeXml(displayFont)}" font-size="24" font-weight="600">${escapeXml(campaignSubtitle)}</text>
  </g>`;
  }

  if (layer.id === 'ambient-props' && Array.isArray(layer.children)) {
    const childTags = layer.children.map((child) => {
      const href = resolveImageHref(child.asset_file);
      const cf = child.frame;
      if (href) {
        return `    <image id="layer-${child.id}" href="${href}" x="${cf.x}" y="${cf.y}" width="${cf.w}" height="${cf.h}" preserveAspectRatio="xMidYMid meet" />`;
      }
      return `    <circle id="layer-${child.id}" cx="${cf.x + cf.w / 2}" cy="${cf.y + cf.h / 2}" r="${cf.w / 2.4}" fill="${secondary}" opacity="0.28" />`;
    });
    return `  <g id="layer-ambient-props">\n${childTags.join('\n')}\n  </g>`;
  }

  if (layer.type === 'component') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.min(w, h) / 2 - 16;
    return `  <g id="layer-${layer.id}">
    <circle cx="${cx}" cy="${cy}" r="${r + 14}" fill="${secondary}" opacity="0.35" />
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#FFFDF8" stroke="${primary}" stroke-width="14" />
    <circle cx="${cx}" cy="${cy}" r="64" fill="${primary}" stroke="${secondary}" stroke-width="6" />
    <text x="${cx}" y="${cy + 8}" text-anchor="middle" fill="${text_on_primary}" font-family="${escapeXml(displayFont)}" font-size="24" font-weight="800">GO</text>
  </g>`;
  }

  if (layer.type === 'cta-button') {
    return `  <g id="layer-${layer.id}" transform="translate(${x}, ${y})" filter="url(#hero-drop-shadow)">
    <rect x="0" y="0" width="${w}" height="${h}" rx="${h / 2}" fill="url(#cta-btn-grad)" stroke="#FFF3C4" stroke-width="4" />
    <text x="${w / 2}" y="${h * 0.62}" text-anchor="middle" fill="${text_on_secondary}" font-family="${escapeXml(displayFont)}" font-size="38" font-weight="900">${escapeXml(ctaText)}</text>
  </g>`;
  }

  return `  <g id="layer-${layer.id}">
    <text x="${x + w / 2}" y="${y + 24}" text-anchor="middle" fill="rgba(255,255,255,0.65)" font-family="${escapeXml(displayFont)}" font-size="20">活动最终解释权归主办方所有 · 视觉效果仅供参考</text>
  </g>`;
});

const svgOutput = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="default-bg-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${surface_dark}" />
      <stop offset="50%" stop-color="${primary}" />
      <stop offset="100%" stop-color="${surface_dark}" />
    </linearGradient>
    <radialGradient id="stage-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${secondary}" stop-opacity="0.9" />
      <stop offset="100%" stop-color="${secondary}" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="hero-text-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FFF7CC" />
      <stop offset="55%" stop-color="${secondary}" />
      <stop offset="100%" stop-color="#FF9900" />
    </linearGradient>
    <linearGradient id="cta-btn-grad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FFF099" />
      <stop offset="50%" stop-color="${secondary}" />
      <stop offset="100%" stop-color="#FFAA00" />
    </linearGradient>
    <filter id="hero-drop-shadow" x="-15%" y="-15%" width="130%" height="140%">
      <feDropShadow dx="0" dy="10" stdDeviation="8" flood-color="#2B0500" flood-opacity="0.45" />
    </filter>
  </defs>

${layerNodes.join('\n\n')}

  <g id="layer-safe-zone-guides" display="none">
    <rect x="48" y="120" width="654" height="1120" fill="none" stroke="#00FF88" stroke-width="3" stroke-dasharray="12 8" />
    <line x1="0" y1="1334" x2="750" y2="1334" stroke="#FF3366" stroke-width="3" stroke-dasharray="10 6" />
  </g>
</svg>
`;

const outPath = path.resolve(args.out);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, svgOutput, 'utf8');
console.log(`✅ 完整分层 SVG 效果图已生成: ${outPath}`);
