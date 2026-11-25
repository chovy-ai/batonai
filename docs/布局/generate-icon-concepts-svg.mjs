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

function iconA(idPrefix) {
  return {
    defs: `
      <clipPath id="${idPrefix}_sq"><path d="${SQUIRCLE_PATH}"/></clipPath>
      <linearGradient id="${idPrefix}_bg" x1="64" y1="24" x2="448" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#131b2b"/>
        <stop offset="52%" stop-color="#0a0e17"/>
        <stop offset="100%" stop-color="#05070c"/>
      </linearGradient>
      <radialGradient id="${idPrefix}_glow" cx="50%" cy="48%" r="54%">
        <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.36"/>
        <stop offset="50%" stop-color="#0284c7" stop-opacity="0.12"/>
        <stop offset="100%" stop-color="#0284c7" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${idPrefix}_rim" x1="256" y1="0" x2="256" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#bae6fd" stop-opacity="0.5"/>
        <stop offset="38%" stop-color="#ffffff" stop-opacity="0.12"/>
        <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.18"/>
      </linearGradient>
      <linearGradient id="${idPrefix}_bar1" x1="110" y1="370" x2="275" y2="205" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#475569"/>
        <stop offset="45%" stop-color="#cbd5e1"/>
        <stop offset="100%" stop-color="#f8fafc"/>
      </linearGradient>
      <linearGradient id="${idPrefix}_bar2" x1="238" y1="305" x2="404" y2="140" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#0284c7"/>
        <stop offset="52%" stop-color="#38bdf8"/>
        <stop offset="100%" stop-color="#e0f2fe"/>
      </linearGradient>
      <linearGradient id="${idPrefix}_bridge" x1="244" y1="220" x2="268" y2="292" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#38bdf8"/>
        <stop offset="50%" stop-color="#ffffff"/>
        <stop offset="100%" stop-color="#7dd3fc"/>
      </linearGradient>
      <filter id="${idPrefix}_blur" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="16"/>
      </filter>
      <filter id="${idPrefix}_soft" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="8"/>
      </filter>`,
    body: `
      <g clip-path="url(#${idPrefix}_sq)">
        <rect width="512" height="512" fill="url(#${idPrefix}_bg)"/>
        <rect width="512" height="512" fill="url(#${idPrefix}_glow)"/>
        <circle cx="256" cy="256" r="186" stroke="#7dd3fc" stroke-opacity="0.11" stroke-width="1.5" fill="none"/>
        <circle cx="256" cy="256" r="134" stroke="#ffffff" stroke-opacity="0.06" stroke-width="1" stroke-dasharray="4 8" fill="none"/>
        <path d="M124 124 A186 186 0 0 1 388 124" stroke="#38bdf8" stroke-opacity="0.34" stroke-width="2.5" stroke-linecap="round" fill="none"/>
        <path d="M388 388 A186 186 0 0 1 124 388" stroke="#38bdf8" stroke-opacity="0.22" stroke-width="2.5" stroke-linecap="round" fill="none"/>
        <circle cx="256" cy="256" r="68" fill="#38bdf8" fill-opacity="0.38" filter="url(#${idPrefix}_blur)"/>
        <g transform="rotate(-45 256 256)">
          <rect x="64" y="192" width="214" height="56" rx="28" fill="#000000" fill-opacity="0.45" transform="translate(0 12)" filter="url(#${idPrefix}_soft)"/>
          <rect x="64" y="192" width="214" height="56" rx="28" fill="url(#${idPrefix}_bar1)"/>
          <rect x="66" y="194" width="210" height="22" rx="11" fill="#ffffff" fill-opacity="0.34"/>
          <rect x="104" y="214" width="40" height="12" rx="6" fill="#0f172a" fill-opacity="0.48"/>
          <rect x="234" y="264" width="214" height="56" rx="28" fill="#0284c7" fill-opacity="0.52" filter="url(#${idPrefix}_blur)"/>
          <rect x="234" y="264" width="214" height="56" rx="28" fill="url(#${idPrefix}_bar2)"/>
          <rect x="236" y="266" width="210" height="22" rx="11" fill="#ffffff" fill-opacity="0.45"/>
          <circle cx="406" cy="292" r="9.5" fill="#082f49" fill-opacity="0.55"/>
          <path d="M244 220 L268 292" stroke="#38bdf8" stroke-width="24" stroke-linecap="round" opacity="0.48" filter="url(#${idPrefix}_soft)"/>
          <path d="M244 220 L268 292" stroke="url(#${idPrefix}_bridge)" stroke-width="10" stroke-linecap="round"/>
          <path d="M256 234 L272 256 L256 278 L240 256 Z" fill="#ffffff" filter="url(#${idPrefix}_soft)"/>
          <path d="M256 240 L268 256 L256 272 L244 256 Z" fill="#ffffff"/>
        </g>
        <path d="${SQUIRCLE_RIM_PATH}" stroke="url(#${idPrefix}_rim)" stroke-width="4" fill="none"/>
      </g>`,
    mono: `<g transform="rotate(-45 12 12)">
      <rect x="2" y="7.5" width="11.5" height="3.4" rx="1.7" fill="currentColor" opacity="0.72"/>
      <rect x="10.5" y="13.1" width="11.5" height="3.4" rx="1.7" fill="currentColor"/>
      <circle cx="12" cy="12" r="1.5" fill="currentColor"/>
    </g>`,
  };
}

function iconB(idPrefix) {
  return {
    defs: `
      <clipPath id="${idPrefix}_sq"><path d="${SQUIRCLE_PATH}"/></clipPath>
      <linearGradient id="${idPrefix}_bg" x1="32" y1="0" x2="480" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#171b24"/>
        <stop offset="55%" stop-color="#0c0f16"/>
        <stop offset="100%" stop-color="#07080c"/>
      </linearGradient>
      <radialGradient id="${idPrefix}_glow" cx="62%" cy="38%" r="58%">
        <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.30"/>
        <stop offset="55%" stop-color="#6366f1" stop-opacity="0.14"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${idPrefix}_rim" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.34"/>
        <stop offset="45%" stop-color="#38bdf8" stop-opacity="0.24"/>
        <stop offset="100%" stop-color="#818cf8" stop-opacity="0.24"/>
      </linearGradient>
      <linearGradient id="${idPrefix}_spine" x1="152" y1="98" x2="152" y2="414" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#f8fafc"/>
        <stop offset="55%" stop-color="#cbd5e1"/>
        <stop offset="100%" stop-color="#64748b"/>
      </linearGradient>
      <linearGradient id="${idPrefix}_upper" x1="184" y1="98" x2="388" y2="246" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#e0f2fe"/>
        <stop offset="45%" stop-color="#38bdf8"/>
        <stop offset="100%" stop-color="#0284c7"/>
      </linearGradient>
      <linearGradient id="${idPrefix}_lower" x1="184" y1="264" x2="404" y2="414" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#38bdf8"/>
        <stop offset="55%" stop-color="#6366f1"/>
        <stop offset="100%" stop-color="#312e81"/>
      </linearGradient>
      <filter id="${idPrefix}_blur" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="14"/>
      </filter>`,
    body: `
      <g clip-path="url(#${idPrefix}_sq)">
        <rect width="512" height="512" fill="url(#${idPrefix}_bg)"/>
        <rect width="512" height="512" fill="url(#${idPrefix}_glow)"/>
        <path d="M132 0V512M380 0V512M0 256H512" stroke="#ffffff" stroke-opacity="0.045" stroke-width="1"/>
        <ellipse cx="284" cy="256" rx="116" ry="132" fill="#38bdf8" fill-opacity="0.22" filter="url(#${idPrefix}_blur)"/>
        <rect x="132" y="98" width="48" height="316" rx="24" fill="url(#${idPrefix}_spine)"/>
        <rect x="135" y="102" width="16" height="308" rx="8" fill="#ffffff" fill-opacity="0.34"/>
        <circle cx="156" cy="136" r="6.5" fill="#0f172a" fill-opacity="0.55"/>
        <circle cx="156" cy="376" r="6.5" fill="#0f172a" fill-opacity="0.45"/>
        <path d="M184 98 H296 C356 98 388 128 388 174 C388 216 358 246 304 246 H184 V98 Z M232 144 V200 H292 C320 200 336 189 336 172 C336 155 320 144 292 144 H232 Z" fill-rule="evenodd" fill="url(#${idPrefix}_upper)"/>
        <path d="M190 104 H296 C348 104 379 131 381 170" stroke="#ffffff" stroke-opacity="0.55" stroke-width="4" stroke-linecap="round" fill="none"/>
        <path d="M184 264 H308 C370 264 404 295 404 340 C404 386 370 414 308 414 H184 V264 Z M232 310 V368 H304 C334 368 350 356 350 339 C350 322 334 310 304 310 H232 Z" fill-rule="evenodd" fill="url(#${idPrefix}_lower)"/>
        <path d="M190 270 H306 C362 270 393 296 396 332" stroke="#bae6fd" stroke-opacity="0.5" stroke-width="3.5" stroke-linecap="round" fill="none"/>
        <rect x="180" y="252" width="152" height="6" rx="3" fill="#ffffff" fill-opacity="0.92"/>
        <rect x="180" y="250" width="152" height="10" rx="5" fill="#38bdf8" fill-opacity="0.7" filter="url(#${idPrefix}_blur)"/>
        <path d="${SQUIRCLE_RIM_PATH}" stroke="url(#${idPrefix}_rim)" stroke-width="4" fill="none"/>
      </g>`,
    mono: `<rect x="5" y="4" width="2.8" height="16" rx="1.4" fill="currentColor"/>
      <path d="M9.2 4H14.5C17 4 18.6 5.4 18.6 7.6C18.6 9.8 17 11.2 14.5 11.2H9.2V4ZM11.6 6.3V8.9H14.2C15.5 8.9 16.3 8.4 16.3 7.6C16.3 6.8 15.5 6.3 14.2 6.3H11.6Z" fill-rule="evenodd" fill="currentColor" opacity="0.88"/>
      <path d="M9.2 12.8H15.2C17.9 12.8 19.6 14.2 19.6 16.4C19.6 18.6 17.9 20 15.2 20H9.2V12.8ZM11.6 15.1V17.7H14.8C16.2 17.7 17.1 17.2 17.1 16.4C17.1 15.6 16.2 15.1 14.8 15.1H11.6Z" fill-rule="evenodd" fill="currentColor"/>`,
  };
}

function iconC(idPrefix) {
  return {
    defs: `
      <clipPath id="${idPrefix}_sq"><path d="${SQUIRCLE_PATH}"/></clipPath>
      <linearGradient id="${idPrefix}_bg" x1="80" y1="0" x2="432" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#0d1929"/>
        <stop offset="50%" stop-color="#070d16"/>
        <stop offset="100%" stop-color="#04070d"/>
      </linearGradient>
      <radialGradient id="${idPrefix}_glow" cx="68%" cy="30%" r="60%">
        <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.40"/>
        <stop offset="45%" stop-color="#0ea5e9" stop-opacity="0.14"/>
        <stop offset="100%" stop-color="#0ea5e9" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${idPrefix}_rim" x1="256" y1="0" x2="256" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#7dd3fc" stop-opacity="0.45"/>
        <stop offset="50%" stop-color="#ffffff" stop-opacity="0.10"/>
        <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.18"/>
      </linearGradient>
      <linearGradient id="${idPrefix}_wave1" x1="82" y1="294" x2="398" y2="112" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.06"/>
        <stop offset="55%" stop-color="#38bdf8" stop-opacity="0.88"/>
        <stop offset="100%" stop-color="#e0f2fe" stop-opacity="1"/>
      </linearGradient>
      <linearGradient id="${idPrefix}_wave2" x1="120" y1="365" x2="432" y2="175" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#818cf8" stop-opacity="0.08"/>
        <stop offset="60%" stop-color="#38bdf8" stop-opacity="0.72"/>
        <stop offset="100%" stop-color="#bae6fd" stop-opacity="0.95"/>
      </linearGradient>
      <linearGradient id="${idPrefix}_wand" x1="106" y1="408" x2="378" y2="134" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#64748b"/>
        <stop offset="35%" stop-color="#cbd5e1"/>
        <stop offset="78%" stop-color="#f8fafc"/>
        <stop offset="100%" stop-color="#38bdf8"/>
      </linearGradient>
      <filter id="${idPrefix}_blur" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="14"/>
      </filter>
      <filter id="${idPrefix}_spark" x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation="8"/>
      </filter>`,
    body: `
      <g clip-path="url(#${idPrefix}_sq)">
        <rect width="512" height="512" fill="url(#${idPrefix}_bg)"/>
        <rect width="512" height="512" fill="url(#${idPrefix}_glow)"/>
        <path d="M84 282 C152 172 246 128 368 130" stroke="url(#${idPrefix}_wave1)" stroke-width="15" stroke-linecap="round" fill="none"/>
        <path d="M126 364 C204 246 290 198 416 184" stroke="url(#${idPrefix}_wave2)" stroke-width="11.5" stroke-linecap="round" fill="none"/>
        <path d="M186 416 C256 320 328 272 432 254" stroke="url(#${idPrefix}_wave2)" stroke-width="8.5" stroke-linecap="round" opacity="0.72" fill="none"/>
        <circle cx="370" cy="134" r="56" fill="#38bdf8" fill-opacity="0.44" filter="url(#${idPrefix}_blur)"/>
        <path d="M100 390 C91 399 91 413 100 422 C109 431 123 431 132 422 L380 144 C385 138 384 129 378 124 C372 119 363 120 358 126 L100 390 Z" fill="url(#${idPrefix}_wand)"/>
        <path d="M140 352 L168 380" stroke="#0f172a" stroke-width="8.5" stroke-linecap="round" opacity="0.55"/>
        <path d="M370 84 L381 122 L419 133 L381 144 L370 182 L359 144 L321 133 L359 122 Z" fill="#38bdf8" opacity="0.75" filter="url(#${idPrefix}_spark)"/>
        <path d="M370 94 L379 124 L409 133 L379 142 L370 172 L361 142 L331 133 L361 124 Z" fill="#ffffff"/>
        <path d="${SQUIRCLE_RIM_PATH}" stroke="url(#${idPrefix}_rim)" stroke-width="4" fill="none"/>
      </g>`,
    mono: `<path d="M5.5 18.5L17.5 6.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M4.5 13.2C7.4 8.6 11.4 6.6 16.5 6.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity="0.58"/>
      <path d="M9.5 18.5C12.4 14.5 15.4 12.4 19.6 11.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity="0.58"/>
      <circle cx="17.8" cy="6.2" r="2.1" fill="currentColor"/>`,
  };
}

function iconD(idPrefix) {
  return {
    defs: `
      <clipPath id="${idPrefix}_sq"><path d="${SQUIRCLE_PATH}"/></clipPath>
      <linearGradient id="${idPrefix}_bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#111524"/>
        <stop offset="55%" stop-color="#090c14"/>
        <stop offset="100%" stop-color="#05070b"/>
      </linearGradient>
      <radialGradient id="${idPrefix}_glow" cx="50%" cy="50%" r="54%">
        <stop offset="0%" stop-color="#22d3ee" stop-opacity="0.28"/>
        <stop offset="52%" stop-color="#3b82f6" stop-opacity="0.10"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${idPrefix}_rim" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#67e8f9" stop-opacity="0.42"/>
        <stop offset="50%" stop-color="#ffffff" stop-opacity="0.10"/>
        <stop offset="100%" stop-color="#34d399" stop-opacity="0.24"/>
      </linearGradient>
      <linearGradient id="${idPrefix}_circuit" x1="120" y1="120" x2="392" y2="392" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#e0f2fe"/>
        <stop offset="48%" stop-color="#38bdf8"/>
        <stop offset="100%" stop-color="#34d399"/>
      </linearGradient>
      <filter id="${idPrefix}_blur" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="12"/>
      </filter>`,
    body: `
      <g clip-path="url(#${idPrefix}_sq)">
        <rect width="512" height="512" fill="url(#${idPrefix}_bg)"/>
        <rect width="512" height="512" fill="url(#${idPrefix}_glow)"/>
        <path d="M256 54 L430 154 V358 L256 458 L82 358 V154 Z" stroke="#38bdf8" stroke-opacity="0.20" stroke-width="2" fill="#0f172a" fill-opacity="0.34"/>
        <path d="M256 88 L402 172 V340 L256 424 L110 340 V172 Z" stroke="#ffffff" stroke-opacity="0.06" stroke-width="1" fill="none"/>
        <path d="M164 134 V378 M164 134 H288 C336 134 360 158 360 194 C360 228 338 252 294 256 C344 260 374 286 374 324 C374 360 344 378 294 378 H164" stroke="#38bdf8" stroke-width="26" stroke-linecap="round" stroke-linejoin="round" opacity="0.28" fill="none" filter="url(#${idPrefix}_blur)"/>
        <path d="M164 140 V372" stroke="#e2e8f0" stroke-width="22" stroke-linecap="round"/>
        <path d="M164 140 H286 C330 140 352 162 352 196 C352 228 330 250 286 250 H216" stroke="url(#${idPrefix}_circuit)" stroke-width="20" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <path d="M216 262 H296 C342 262 368 284 368 318 C368 352 342 372 296 372 H164" stroke="url(#${idPrefix}_circuit)" stroke-width="20" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <circle cx="164" cy="140" r="22" fill="#0b1220" stroke="#e0f2fe" stroke-width="7"/>
        <circle cx="164" cy="372" r="22" fill="#0b1220" stroke="#34d399" stroke-width="7"/>
        <circle cx="216" cy="256" r="24" fill="#38bdf8" filter="url(#${idPrefix}_blur)" opacity="0.7"/>
        <circle cx="216" cy="256" r="18" fill="#ffffff"/>
        <circle cx="216" cy="256" r="8" fill="#0284c7"/>
        <path d="${SQUIRCLE_RIM_PATH}" stroke="url(#${idPrefix}_rim)" stroke-width="4" fill="none"/>
      </g>`,
    mono: `<path d="M7 5V19M7 5H13.5C15.8 5 17 6.3 17 8.2C17 10.1 15.8 11.4 13.5 11.4H10M10 12.6H14.2C16.6 12.6 18 13.9 18 15.8C18 17.7 16.6 19 14.2 19H7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <circle cx="10" cy="12" r="2" fill="currentColor"/>`,
  };
}

const concepts = [
  {
    id: 'A',
    name: 'A · 轨道接力光束（Kinetic Relay）',
    tag: 'RECOMMENDED',
    sub: '多 Agent 接力传递 · 等离子能量桥 · 最贴合 Baton 语义',
    icon: iconA('iconA'),
  },
  {
    id: 'B',
    name: 'B · 光学棱镜 B 核（Prism Baton B）',
    tag: 'MONOGRAM',
    sub: '指挥棒主轴 + 光学棱镜环 · 小尺寸辨识度最高',
    icon: iconB('iconB'),
  },
  {
    id: 'C',
    name: 'C · 指挥脉冲（Conductor Arc）',
    tag: 'ORCHESTRATION',
    sub: '指挥棒挥出三轨并行光弧与星芒 · 动态 AI 科技感最强',
    icon: iconC('iconC'),
  },
  {
    id: 'D',
    name: 'D · 量子编排矩阵（Quantum Node）',
    tag: 'DEVTOOL',
    sub: '六边形芯片框 + 青绿渐变拓扑电路 · 极客工程风',
    icon: iconD('iconD'),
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

    return `<g id="方案_${c.id}">
      <rect x="${x}" y="${y}" width="${cardW}" height="${cardH}" rx="16" fill="#12151d" stroke="#ffffff" stroke-opacity="0.10" stroke-width="1"/>
      ${text(x + 24, y + 36, c.name, { fill: '#eef1f6', size: 17, weight: 600 })}
      ${text(x + cardW - 24, y + 34, c.tag, { fill: '#38bdf8', size: 11, weight: 600, font: MONO, anchor: 'end' })}
      ${text(x + 24, y + 58, c.sub, { fill: '#8b94a3', size: 13 })}

      <!-- Hero 216px 展示区 -->
      <rect x="${x + 24}" y="${y + 78}" width="268" height="276" rx="12" fill="#0b0d13" stroke="#ffffff" stroke-opacity="0.07" stroke-width="1"/>
      <g transform="translate(${x + 50} ${y + 108}) scale(${scaleHero.toFixed(5)})">
        ${c.icon.body}
      </g>

      <!-- 右侧尺寸与单色标验收区 -->
      <rect x="${x + 308}" y="${y + 78}" width="352" height="276" rx="12" fill="#0f1219" stroke="#ffffff" stroke-opacity="0.07" stroke-width="1"/>
      ${text(x + 328, y + 108, 'DOCK & FAVICON 缩放检验', { fill: '#8b94a3', size: 11, weight: 600, font: MONO })}

      <!-- 48px & 28px 实景缩放 -->
      <g transform="translate(${x + 328} ${y + 124}) scale(${scaleDock.toFixed(5)})">
        ${c.icon.body}
      </g>
      ${text(x + 352, y + 190, '48px', { fill: '#64748b', size: 10.5, font: MONO, anchor: 'middle' })}

      <g transform="translate(${x + 400} ${y + 134}) scale(${scaleMini.toFixed(5)})">
        ${c.icon.body}
      </g>
      ${text(x + 414, y + 190, '28px', { fill: '#64748b', size: 10.5, font: MONO, anchor: 'middle' })}

      <!-- 亮底卡片对比（检视浅色桌面/官网效果） -->
      <rect x="${x + 456}" y="${y + 116}" width="184" height="72" rx="10" fill="#eaedf2"/>
      <g transform="translate(${x + 476} ${y + 128}) scale(${scaleDock.toFixed(5)})">
        ${c.icon.body}
      </g>
      ${text(x + 538, y + 151, 'BatonAI', { fill: '#111418', size: 15, weight: 600 })}
      ${text(x + 538, y + 169, '亮色背景对比', { fill: '#616a78', size: 11 })}

      <line x1="${x + 328}" y1="${y + 214}" x2="${x + 640}" y2="${y + 214}" stroke="#ffffff" stroke-opacity="0.08" stroke-width="1"/>
      ${text(x + 328, y + 240, '单色向量标（菜单栏 / 侧边栏 / Favicon）', { fill: '#8b94a3', size: 11.5 })}

      <!-- 深色单色标 -->
      <rect x="${x + 328}" y="${y + 256}" width="146" height="56" rx="10" fill="#090a0d" stroke="#ffffff" stroke-opacity="0.10" stroke-width="1"/>
      <g transform="translate(${x + 344} ${y + 272}) scale(1.0)">
        ${c.icon.mono.replaceAll('currentColor', '#eef1f6')}
      </g>
      ${text(x + 378, y + 289, 'BatonAI', { fill: '#eef1f6', size: 14, weight: 600 })}

      <!-- 浅色单色标 -->
      <rect x="${x + 490}" y="${y + 256}" width="150" height="56" rx="10" fill="#f6f8fa" stroke="#0f1720" stroke-opacity="0.12" stroke-width="1"/>
      <g transform="translate(${x + 506} ${y + 272}) scale(1.0)">
        ${c.icon.mono.replaceAll('currentColor', '#111418')}
      </g>
      ${text(x + 540, y + 289, 'BatonAI', { fill: '#111418', size: 14, weight: 600 })}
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
      <circle cx="${ix + 24}" cy="${dockBarY + 76}" r="2.2" fill="#eef1f6" fill-opacity="0.72"/>
      ${text(ix + 24, dockBarY + 94, c.id, { fill: '#8b94a3', size: 11, font: MONO, anchor: 'middle' })}`;
  })
  .join('\n');

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <title>BatonAI 产品 Icon 科技风方案</title>
  <defs>${defsSvg}</defs>
  <rect width="${W}" height="${H}" fill="#090a0d"/>
  ${text(padX, 46, 'BatonAI 产品 Icon 科技风方案（Affinity 可编辑矢量稿）', { fill: '#eef1f6', size: 22, weight: 600 })}
  ${text(padX, 70, 'macOS 连续超椭圆（Squircle）· 暗色金属高光 + 品牌青蓝发光 · 附 48px / 28px 缩放与深浅单色标', { fill: '#8b94a3', size: 13 })}
  ${cardsSvg}

  <g id="macOS_Dock_同屏对比">
    <rect x="${padX}" y="${dockBarY}" width="${W - padX * 2}" height="108" rx="16" fill="#12151d" stroke="#ffffff" stroke-opacity="0.10" stroke-width="1"/>
    ${text(padX + 24, dockBarY + 46, 'macOS Dock 48px 同屏实景对比', { fill: '#eef1f6', size: 15, weight: 600 })}
    ${text(padX + 24, dockBarY + 68, '同尺寸并排检验识别度、轮廓重心与发光克制度；任选其一即可导出 1024px .icns 与单色 SVG', { fill: '#8b94a3', size: 12.5 })}
    <rect x="1074" y="${dockBarY + 10}" width="320" height="88" rx="18" fill="#1b1f29" stroke="#ffffff" stroke-opacity="0.14" stroke-width="1"/>
    ${dockItemsSvg}
  </g>
</svg>
`;

const outPath = path.join(OUT_DIR, 'batonai-icon-concepts-v1.svg');
fs.writeFileSync(outPath, svg, 'utf8');
process.stdout.write(`Written icon concepts SVG: ${outPath} (${Buffer.byteLength(svg)} bytes)\n`);
