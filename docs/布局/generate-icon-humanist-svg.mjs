import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT_DIR = path.dirname(fileURLToPath(import.meta.url));
const SANS = 'Inter, -apple-system, BlinkMacSystemFont, PingFang SC, Helvetica Neue, sans-serif';
const MONO = 'JetBrains Mono, SF Mono, Menlo, monospace';
const SQUIRCLE_PATH =
  'M256 0C394 0 444 0 478 34C512 68 512 118 512 256C512 394 512 444 478 478C444 512 394 512 256 512C118 512 68 512 34 478C0 444 0 394 0 256C0 118 0 68 34 34C68 0 118 0 256 0Z';
const SQUIRCLE_RIM_PATH =
  'M256 3C392 3 442 3 475 36C509 70 509 120 509 256C509 392 509 442 475 475C442 509 392 509 256 509C120 509 70 509 36 475C3 442 3 392 3 256C3 120 3 70 36 36C70 3 120 3 256 3Z';

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function text(x, y, content, opts = {}) {
  const {
    fill = '#eef1f6',
    size = 14,
    weight = 400,
    font = SANS,
    anchor = 'start',
    opacity,
  } = opts;
  const op = opacity !== undefined ? ` fill-opacity="${opacity}"` : '';
  return `<text x="${x}" y="${y}" fill="${fill}"${op} font-family="${font}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${esc(content)}</text>`;
}

// 方案 E: 一棒双珠 B (Baton & Two Beats — 极简 3 几何体：1 根象牙指挥棒 + 2 颗冷暖圆珠 = 一眼 B)
function iconE(id) {
  return {
    defs: `
      <clipPath id="${id}_sq"><path d="${SQUIRCLE_PATH}"/></clipPath>
      <linearGradient id="${id}_bg" x1="48" y1="0" x2="464" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#201e1c"/>
        <stop offset="55%" stop-color="#141312"/>
        <stop offset="100%" stop-color="#0b0a0a"/>
      </linearGradient>
      <radialGradient id="${id}_amb" cx="56%" cy="52%" r="56%">
        <stop offset="0%" stop-color="#f2b884" stop-opacity="0.16"/>
        <stop offset="58%" stop-color="#7dd3fc" stop-opacity="0.08"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${id}_rim" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#f8efe4" stop-opacity="0.34"/>
        <stop offset="50%" stop-color="#ffffff" stop-opacity="0.08"/>
        <stop offset="100%" stop-color="#e89c63" stop-opacity="0.22"/>
      </linearGradient>
      <linearGradient id="${id}_baton" x1="158" y1="92" x2="158" y2="420" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fffdf9"/>
        <stop offset="58%" stop-color="#eae3d8"/>
        <stop offset="100%" stop-color="#c2b8aa"/>
      </linearGradient>
      <radialGradient id="${id}_skyOrb" cx="34%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#eff8ff"/>
        <stop offset="46%" stop-color="#7dd3fc"/>
        <stop offset="100%" stop-color="#0284c7"/>
      </radialGradient>
      <radialGradient id="${id}_warmOrb" cx="34%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#fff0dc"/>
        <stop offset="48%" stop-color="#eb965a"/>
        <stop offset="100%" stop-color="#b85124"/>
      </radialGradient>
      <filter id="${id}_glow" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="16"/>
      </filter>`,
    body: `
      <g clip-path="url(#${id}_sq)">
        <rect width="512" height="512" fill="url(#${id}_bg)"/>
        <rect width="512" height="512" fill="url(#${id}_amb)"/>

        <!-- 柔光底衬（克制、温润） -->
        <circle cx="312" cy="176" r="68" fill="#7dd3fc" fill-opacity="0.22" filter="url(#${id}_glow)"/>
        <circle cx="322" cy="336" r="76" fill="#eb965a" fill-opacity="0.26" filter="url(#${id}_glow)"/>

        <!-- 元素 1：暖象牙指挥棒主柱 -->
        <rect x="122" y="96" width="80" height="320" rx="40" fill="url(#${id}_baton)"/>
        <rect x="130" y="104" width="24" height="304" rx="12" fill="#ffffff" fill-opacity="0.42"/>

        <!-- 元素 2：右上天青圆珠（AI 理性） -->
        <circle cx="312" cy="174" r="72" fill="url(#${id}_skyOrb)"/>
        <ellipse cx="292" cy="146" rx="26" ry="15" transform="rotate(-24 292 146)" fill="#ffffff" fill-opacity="0.45"/>

        <!-- 元素 3：右下琥珀圆珠（人类温度，略大一档稳住 B 字重心） -->
        <circle cx="322" cy="336" r="80" fill="url(#${id}_warmOrb)"/>
        <ellipse cx="298" cy="304" rx="30" ry="17" transform="rotate(-24 298 304)" fill="#ffffff" fill-opacity="0.36"/>

        <path d="${SQUIRCLE_RIM_PATH}" stroke="url(#${id}_rim)" stroke-width="3.5" fill="none"/>
      </g>`,
    mono: `<rect x="4.5" y="3.5" width="4.4" height="17" rx="2.2" fill="currentColor"/>
      <circle cx="15" cy="8.2" r="4" fill="currentColor" opacity="0.72"/>
      <circle cx="15.5" cy="16" r="4.5" fill="currentColor"/>`,
  };
}

// 方案 F: 暖瓷双棒传火 (Ceramic Relay — 暖瓷白底 × 极简两根斜棒 + 一颗金点，2秒能画出来)
function iconF(id) {
  return {
    defs: `
      <clipPath id="${id}_sq"><path d="${SQUIRCLE_PATH}"/></clipPath>
      <linearGradient id="${id}_bg" x1="48" y1="0" x2="464" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fbf8f3"/>
        <stop offset="58%" stop-color="#f0ebe2"/>
        <stop offset="100%" stop-color="#e4ddd1"/>
      </linearGradient>
      <linearGradient id="${id}_rim" x1="256" y1="0" x2="256" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95"/>
        <stop offset="55%" stop-color="#ffffff" stop-opacity="0.25"/>
        <stop offset="100%" stop-color="#9e9588" stop-opacity="0.35"/>
      </linearGradient>
      <linearGradient id="${id}_humanBar" x1="68" y1="220" x2="278" y2="220" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#cc6234"/>
        <stop offset="55%" stop-color="#e6824d"/>
        <stop offset="100%" stop-color="#f4ab79"/>
      </linearGradient>
      <linearGradient id="${id}_aiBar" x1="234" y1="292" x2="444" y2="292" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#151820"/>
        <stop offset="55%" stop-color="#252e3d"/>
        <stop offset="100%" stop-color="#3a4a62"/>
      </linearGradient>
      <filter id="${id}_shadow" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="10"/>
      </filter>`,
    body: `
      <g clip-path="url(#${id}_sq)">
        <rect width="512" height="512" fill="url(#${id}_bg)"/>

        <!-- 极简 3 元素：陶土暖棒 + 深曜石棒 + 中央温润白金交接点（零杂讯） -->
        <g transform="rotate(-38 256 256)">
          <rect x="64" y="192" width="218" height="68" rx="34" fill="#683d25" fill-opacity="0.16" transform="translate(0 14)" filter="url(#${id}_shadow)"/>
          <rect x="230" y="264" width="218" height="68" rx="34" fill="#0f172a" fill-opacity="0.20" transform="translate(0 14)" filter="url(#${id}_shadow)"/>

          <!-- 人类暖棒 -->
          <rect x="64" y="184" width="218" height="68" rx="34" fill="url(#${id}_humanBar)"/>
          <rect x="70" y="190" width="206" height="22" rx="11" fill="#ffffff" fill-opacity="0.26"/>

          <!-- AI 曜石棒 -->
          <rect x="230" y="260" width="218" height="68" rx="34" fill="url(#${id}_aiBar)"/>
          <rect x="236" y="266" width="206" height="20" rx="10" fill="#ffffff" fill-opacity="0.14"/>

          <!-- 中央交接光珠 -->
          <circle cx="256" cy="256" r="24" fill="#fbf8f3"/>
          <circle cx="256" cy="256" r="14" fill="#e6824d"/>
        </g>

        <path d="${SQUIRCLE_RIM_PATH}" stroke="url(#${id}_rim)" stroke-width="4" fill="none"/>
      </g>`,
    mono: `<g transform="rotate(-38 12 12)">
      <rect x="2" y="7" width="11.4" height="4" rx="2" fill="currentColor" opacity="0.58"/>
      <rect x="10.6" y="13" width="11.4" height="4" rx="2" fill="currentColor"/>
      <circle cx="12" cy="12" r="2" fill="currentColor"/>
    </g>`,
  };
}

// 方案 G: 温润光匣 B (Crafted B — 极简圆润雕塑字母 B，暖象牙脊柱 + 晴空/琥珀双环)
function iconG(id) {
  return {
    defs: `
      <clipPath id="${id}_sq"><path d="${SQUIRCLE_PATH}"/></clipPath>
      <linearGradient id="${id}_bg" x1="36" y1="0" x2="476" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#1e2025"/>
        <stop offset="55%" stop-color="#131519"/>
        <stop offset="100%" stop-color="#0b0c0f"/>
      </linearGradient>
      <linearGradient id="${id}_rim" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#f8efe4" stop-opacity="0.34"/>
        <stop offset="50%" stop-color="#ffffff" stop-opacity="0.08"/>
        <stop offset="100%" stop-color="#e8a472" stop-opacity="0.22"/>
      </linearGradient>
      <linearGradient id="${id}_ivory" x1="152" y1="96" x2="152" y2="416" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fffdf9"/>
        <stop offset="60%" stop-color="#eae2d7"/>
        <stop offset="100%" stop-color="#bfb4a5"/>
      </linearGradient>
      <linearGradient id="${id}_sky" x1="176" y1="96" x2="386" y2="266" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#e0f2fe"/>
        <stop offset="50%" stop-color="#60a5fa"/>
        <stop offset="100%" stop-color="#2563eb"/>
      </linearGradient>
      <linearGradient id="${id}_amber" x1="176" y1="242" x2="402" y2="416" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fde7c8"/>
        <stop offset="48%" stop-color="#e89358"/>
        <stop offset="100%" stop-color="#b85024"/>
      </linearGradient>
      <filter id="${id}_blur" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="14"/>
      </filter>`,
    body: `
      <g clip-path="url(#${id}_sq)">
        <rect width="512" height="512" fill="url(#${id}_bg)"/>
        <circle cx="292" cy="184" r="88" fill="#60a5fa" fill-opacity="0.16" filter="url(#${id}_blur)"/>
        <circle cx="300" cy="330" r="96" fill="#e89358" fill-opacity="0.20" filter="url(#${id}_blur)"/>

        <!-- 下环：人文暖琥珀 -->
        <path d="M174 238 H298 C366 238 402 274 402 326 C402 378 366 414 298 414 H174 V238 Z M228 290 V362 H294 C326 362 346 348 346 326 C346 304 326 290 294 290 H228 Z" fill-rule="evenodd" fill="url(#${id}_amber)"/>
        <!-- 上环：理性天青（柔和叠透） -->
        <path d="M174 98 H286 C350 98 386 132 386 184 C386 236 350 270 286 270 H174 V98 Z M228 148 V220 H282 C312 220 330 206 330 184 C330 162 312 148 282 148 H228 Z" fill-rule="evenodd" fill="url(#${id}_sky)" fill-opacity="0.92"/>
        <!-- 中部温润交叠桥 -->
        <rect x="174" y="240" width="132" height="28" rx="14" fill="#fff8ef" fill-opacity="0.78"/>
        <!-- 左侧暖象牙脊柱 -->
        <rect x="128" y="96" width="56" height="320" rx="28" fill="url(#${id}_ivory)"/>
        <rect x="133" y="102" width="16" height="308" rx="8" fill="#ffffff" fill-opacity="0.45"/>

        <path d="${SQUIRCLE_RIM_PATH}" stroke="url(#${id}_rim)" stroke-width="3.5" fill="none"/>
      </g>`,
    mono: `<rect x="4.6" y="3.8" width="3.4" height="16.4" rx="1.7" fill="currentColor"/>
      <path d="M9.4 4H14.5C17.2 4 18.8 5.6 18.8 8C18.8 10.4 17.2 12 14.5 12H9.4V4ZM12 6.5V9.5H14.3C15.6 9.5 16.4 8.9 16.4 8C16.4 7.1 15.6 6.5 14.3 6.5H12Z" fill-rule="evenodd" fill="currentColor" opacity="0.72"/>
      <path d="M9.4 11.4H15.2C18.1 11.4 19.8 13.1 19.8 15.7C19.8 18.3 18.1 20 15.2 20H9.4V11.4ZM12 13.9V17.5H14.9C16.3 17.5 17.2 16.8 17.2 15.7C17.2 14.6 16.3 13.9 14.9 13.9H12Z" fill-rule="evenodd" fill="currentColor"/>`,
  };
}

// 方案 H: 指挥棒与孤星 (Maestro & Spark — 钢琴黑 × 极简 3 笔：暖铜柄指挥棒 + 单弧光 + 四角温星)
function iconH(id) {
  return {
    defs: `
      <clipPath id="${id}_sq"><path d="${SQUIRCLE_PATH}"/></clipPath>
      <linearGradient id="${id}_bg" x1="60" y1="0" x2="452" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#221f1d"/>
        <stop offset="55%" stop-color="#141312"/>
        <stop offset="100%" stop-color="#0b0a0a"/>
      </linearGradient>
      <radialGradient id="${id}_spot" cx="70%" cy="28%" r="55%">
        <stop offset="0%" stop-color="#f4c58e" stop-opacity="0.32"/>
        <stop offset="48%" stop-color="#7dd3fc" stop-opacity="0.12"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${id}_rim" x1="64" y1="0" x2="448" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#f5e6d3" stop-opacity="0.36"/>
        <stop offset="50%" stop-color="#ffffff" stop-opacity="0.08"/>
        <stop offset="100%" stop-color="#e8a472" stop-opacity="0.22"/>
      </linearGradient>
      <linearGradient id="${id}_arc" x1="88" y1="274" x2="366" y2="128" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#e68a52" stop-opacity="0.12"/>
        <stop offset="48%" stop-color="#f3b884" stop-opacity="0.92"/>
        <stop offset="100%" stop-color="#e0f2fe" stop-opacity="1"/>
      </linearGradient>
      <linearGradient id="${id}_handle" x1="94" y1="418" x2="190" y2="322" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#a65d32"/>
        <stop offset="52%" stop-color="#e39a62"/>
        <stop offset="100%" stop-color="#f7d4ae"/>
      </linearGradient>
      <linearGradient id="${id}_shaft" x1="176" y1="336" x2="386" y2="126" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#e7dfd5"/>
        <stop offset="60%" stop-color="#fffaf3"/>
        <stop offset="100%" stop-color="#e0f2fe"/>
      </linearGradient>
      <filter id="${id}_blur" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="14"/>
      </filter>
      <filter id="${id}_soft" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="7"/>
      </filter>`,
    body: `
      <g clip-path="url(#${id}_sq)">
        <rect width="512" height="512" fill="url(#${id}_bg)"/>
        <rect width="512" height="512" fill="url(#${id}_spot)"/>

        <!-- 笔触 1：单道舒展的指挥弧光 -->
        <path d="M90 278 C142 170 242 126 364 134" stroke="url(#${id}_arc)" stroke-width="18" stroke-linecap="round" fill="none"/>

        <!-- 笔触 2：暖铜木柄 + 象牙锥形指挥棒 -->
        <path d="M180 332 L374 138 C379 133 379 125 374 120 C369 115 361 115 356 120 L162 314 Z" fill="url(#${id}_shaft)"/>
        <path d="M100 384 C88 396 88 414 100 426 C112 438 130 438 142 426 L196 368 C203 361 203 350 196 343 L183 330 C176 323 165 323 158 330 Z" fill="url(#${id}_handle)"/>
        <path d="M156 326 L198 368" stroke="#fff8ef" stroke-width="5.5" stroke-linecap="round" opacity="0.9"/>

        <!-- 笔触 3：棒尖温润四角孤星（AI 灵感落点） -->
        <circle cx="372" cy="130" r="46" fill="#f5c086" fill-opacity="0.42" filter="url(#${id}_blur)"/>
        <path d="M372 78 L385 117 L424 130 L385 143 L372 182 L359 143 L320 130 L359 117 Z" fill="#f5c086" opacity="0.72" filter="url(#${id}_soft)"/>
        <path d="M372 88 L382 120 L414 130 L382 140 L372 172 L362 140 L330 130 L362 120 Z" fill="#fffdf9"/>

        <path d="${SQUIRCLE_RIM_PATH}" stroke="url(#${id}_rim)" stroke-width="3.5" fill="none"/>
      </g>`,
    mono: `<path d="M5 19L17.4 6.6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M4.2 13.4C7 8.2 11.6 6.2 17 6.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none" opacity="0.6"/>
      <path d="M17.5 3.6L18.2 5.9L20.5 6.6L18.2 7.3L17.5 9.6L16.8 7.3L14.5 6.6L16.8 5.9Z" fill="currentColor"/>`,
  };
}

const concepts = [
  {
    id: 'E',
    name: 'E · 一棒双珠 B（Baton & Two Beats）',
    tag: 'TOP PICK · 3 笔过目不忘',
    sub: '1 根暖象牙指挥棒 + 天青与琥珀 2 颗圆珠 = 一眼 B，像 Figma 一样 2 秒能画出来',
    icon: iconE('iconE'),
  },
  {
    id: 'F',
    name: 'F · 暖瓷双棒传火（Ceramic Relay）',
    tag: 'BRAUN CRAFT · 暖瓷辨识度',
    sub: 'Dieter Rams 暖瓷白底 × 陶土棒（人）与曜石棒（AI）+ 金点传火，在暗色 Dock 中极醒目',
    icon: iconF('iconF'),
  },
  {
    id: 'G',
    name: 'G · 温润光匣 B（Crafted Monogram B）',
    tag: 'WARM B · 强字母记忆',
    sub: '暖象牙主轴 + 天青与琥珀柔和叠透，把冷峻科技 B 变成有温度的建筑光影',
    icon: iconG('iconG'),
  },
  {
    id: 'H',
    name: 'H · 指挥棒与孤星（Maestro & Spark）',
    tag: 'POETIC · 3 笔直觉语义',
    sub: '钢琴炭黑底 × 暖铜柄指挥棒 + 一道暖光弧 + 棒尖温润星芒，零多余装饰',
    icon: iconH('iconH'),
  },
];

const W = 1480;
const H = 1040;
const cardW = 684;
const cardH = 380;
const padX = 44;
const topY = 92;
const gap = 24;

const defsSvg = concepts.map((c) => c.icon.defs).join('\n');

const cardsSvg = concepts
  .map((c, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = padX + col * (cardW + gap);
    const y = topY + row * (cardH + gap);
    const scaleHero = 216 / 512;
    const scaleDock = 48 / 512;
    const scaleMini = 28 / 512;

    return `<g id="科技人文方案_${c.id}">
      <rect x="${x}" y="${y}" width="${cardW}" height="${cardH}" rx="16" fill="#151413" stroke="#f5e6d3" stroke-opacity="0.11" stroke-width="1"/>
      ${text(x + 24, y + 36, c.name, { fill: '#f5efe6', size: 17, weight: 600 })}
      ${text(x + cardW - 24, y + 34, c.tag, { fill: '#e8a472', size: 10.5, weight: 600, font: MONO, anchor: 'end' })}
      ${text(x + 24, y + 58, c.sub, { fill: '#9c958c', size: 12.2 })}

      <!-- Hero 216px 展示区 -->
      <rect x="${x + 24}" y="${y + 78}" width="268" height="276" rx="12" fill="#0d0c0b" stroke="#f5e6d3" stroke-opacity="0.07" stroke-width="1"/>
      <g transform="translate(${x + 50} ${y + 108}) scale(${scaleHero.toFixed(5)})">
        ${c.icon.body}
      </g>

      <!-- 右侧缩放与深浅单色标验收区 -->
      <rect x="${x + 308}" y="${y + 78}" width="352" height="276" rx="12" fill="#11100f" stroke="#f5e6d3" stroke-opacity="0.07" stroke-width="1"/>
      ${text(x + 328, y + 108, 'DOCK & 浅色场景实景检验', { fill: '#9c958c', size: 11, weight: 600, font: MONO })}

      <g transform="translate(${x + 328} ${y + 124}) scale(${scaleDock.toFixed(5)})">
        ${c.icon.body}
      </g>
      ${text(x + 352, y + 190, '48px', { fill: '#7c766e', size: 10.5, font: MONO, anchor: 'middle' })}

      <g transform="translate(${x + 400} ${y + 134}) scale(${scaleMini.toFixed(5)})">
        ${c.icon.body}
      </g>
      ${text(x + 414, y + 190, '28px', { fill: '#7c766e', size: 10.5, font: MONO, anchor: 'middle' })}

      <!-- 暖浅桌面卡片对比 -->
      <rect x="${x + 456}" y="${y + 116}" width="184" height="72" rx="10" fill="#edeae4"/>
      <g transform="translate(${x + 476} ${y + 128}) scale(${scaleDock.toFixed(5)})">
        ${c.icon.body}
      </g>
      ${text(x + 538, y + 151, 'BatonAI', { fill: '#181715', size: 15, weight: 600 })}
      ${text(x + 538, y + 169, '浅色桌面效果', { fill: '#6c665e', size: 11 })}

      <line x1="${x + 328}" y1="${y + 214}" x2="${x + 640}" y2="${y + 214}" stroke="#f5e6d3" stroke-opacity="0.09" stroke-width="1"/>
      ${text(x + 328, y + 240, '单色向量标（菜单栏 / 侧边栏 / Favicon）', { fill: '#9c958c', size: 11.5 })}

      <!-- 深色单色标 -->
      <rect x="${x + 328}" y="${y + 256}" width="146" height="56" rx="10" fill="#0b0a0a" stroke="#f5e6d3" stroke-opacity="0.11" stroke-width="1"/>
      <g transform="translate(${x + 344} ${y + 272}) scale(1.0)">
        ${c.icon.mono.replaceAll('currentColor', '#f5efe6')}
      </g>
      ${text(x + 378, y + 289, 'BatonAI', { fill: '#f5efe6', size: 14, weight: 600 })}

      <!-- 浅色单色标 -->
      <rect x="${x + 490}" y="${y + 256}" width="150" height="56" rx="10" fill="#f7f5f0" stroke="#181715" stroke-opacity="0.12" stroke-width="1"/>
      <g transform="translate(${x + 506} ${y + 272}) scale(1.0)">
        ${c.icon.mono.replaceAll('currentColor', '#181715')}
      </g>
      ${text(x + 540, y + 289, 'BatonAI', { fill: '#181715', size: 14, weight: 600 })}
    </g>`;
  })
  .join('\n');

const dockBarY = topY + 2 * (cardH + gap) + 4;
const dockItemsSvg = concepts
  .map((c, idx) => {
    const ix = 1094 + idx * 72;
    const scaleDock = 48 / 512;
    return `<g transform="translate(${ix} ${dockBarY + 18}) scale(${scaleDock.toFixed(5)})">
        ${c.icon.body}
      </g>
      <circle cx="${ix + 24}" cy="${dockBarY + 76}" r="2.2" fill="#f5efe6" fill-opacity="0.72"/>
      ${text(ix + 24, dockBarY + 94, c.id, { fill: '#9c958c', size: 11, font: MONO, anchor: 'middle' })}`;
  })
  .join('\n');

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <title>BatonAI 科技人文风 × 高记忆度产品 Icon 方案 v2</title>
  <defs>${defsSvg}</defs>
  <rect width="${W}" height="${H}" fill="#0c0b0a"/>
  ${text(padX, 46, 'BatonAI 产品 Icon · 科技人文 × 一眼记住（v2）', { fill: '#f5efe6', size: 22, weight: 600 })}
  ${text(padX, 70, '全部遵循「3 笔餐巾纸记忆法则」：去除冷峻电路与多余背景杂讯，以暖象牙 / 陶土琥珀（人）× 曜石 / 天青（AI）打造可信赖的精密器物', { fill: '#9c958c', size: 13 })}
  ${cardsSvg}

  <g id="macOS_Dock_同屏对比_v2">
    <rect x="${padX}" y="${dockBarY}" width="${W - padX * 2}" height="108" rx="16" fill="#151413" stroke="#f5e6d3" stroke-opacity="0.11" stroke-width="1"/>
    ${text(padX + 24, dockBarY + 46, 'macOS Dock 48px 同屏实景对比（科技人文 × 高记忆度）', { fill: '#f5efe6', size: 15, weight: 600 })}
    ${text(padX + 24, dockBarY + 68, '每套均控制在 3 个核心几何元素以内，缩放至 28px 依然轮廓鲜明、过目不忘', { fill: '#9c958c', size: 12.5 })}
    <rect x="1074" y="${dockBarY + 10}" width="320" height="88" rx="18" fill="#1f1d1b" stroke="#f5e6d3" stroke-opacity="0.14" stroke-width="1"/>
    ${dockItemsSvg}
  </g>
</svg>
`;

const outPath = path.join(OUT_DIR, 'batonai-icon-humanist-v2.svg');
fs.writeFileSync(outPath, svg, 'utf8');
process.stdout.write(
  `Written humanist icon concepts SVG: ${outPath} (${Buffer.byteLength(svg)} bytes)\n`,
);
