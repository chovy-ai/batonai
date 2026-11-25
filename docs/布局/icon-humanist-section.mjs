const SQUIRCLE_PATH =
  'M256 0C394 0 444 0 478 34C512 68 512 118 512 256C512 394 512 444 478 478C444 512 394 512 256 512C118 512 68 512 34 478C0 444 0 394 0 256C0 118 0 68 34 34C68 0 118 0 256 0Z';
const SQUIRCLE_RIM_PATH =
  'M256 3C392 3 442 3 475 36C509 70 509 120 509 256C509 392 509 442 475 475C442 509 392 509 256 509C120 509 70 509 36 475C3 442 3 392 3 256C3 120 3 70 36 36C70 3 120 3 256 3Z';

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
        <circle cx="312" cy="176" r="68" fill="#7dd3fc" fill-opacity="0.22" filter="url(#${id}_glow)"/>
        <circle cx="322" cy="336" r="76" fill="#eb965a" fill-opacity="0.26" filter="url(#${id}_glow)"/>
        <rect x="122" y="96" width="80" height="320" rx="40" fill="url(#${id}_baton)"/>
        <rect x="130" y="104" width="24" height="304" rx="12" fill="#ffffff" fill-opacity="0.42"/>
        <circle cx="312" cy="174" r="72" fill="url(#${id}_skyOrb)"/>
        <ellipse cx="292" cy="146" rx="26" ry="15" transform="rotate(-24 292 146)" fill="#ffffff" fill-opacity="0.45"/>
        <circle cx="322" cy="336" r="80" fill="url(#${id}_warmOrb)"/>
        <ellipse cx="298" cy="304" rx="30" ry="17" transform="rotate(-24 298 304)" fill="#ffffff" fill-opacity="0.36"/>
        <path d="${SQUIRCLE_RIM_PATH}" stroke="url(#${id}_rim)" stroke-width="3.5" fill="none"/>
      </g>`,
    mono: `<rect x="4.5" y="3.5" width="4.4" height="17" rx="2.2" fill="currentColor"/>
      <circle cx="15" cy="8.2" r="4" fill="currentColor" opacity="0.72"/>
      <circle cx="15.5" cy="16" r="4.5" fill="currentColor"/>`,
  };
}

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
        <g transform="rotate(-38 256 256)">
          <rect x="64" y="192" width="218" height="68" rx="34" fill="#683d25" fill-opacity="0.16" transform="translate(0 14)" filter="url(#${id}_shadow)"/>
          <rect x="230" y="264" width="218" height="68" rx="34" fill="#0f172a" fill-opacity="0.20" transform="translate(0 14)" filter="url(#${id}_shadow)"/>
          <rect x="64" y="184" width="218" height="68" rx="34" fill="url(#${id}_humanBar)"/>
          <rect x="70" y="190" width="206" height="22" rx="11" fill="#ffffff" fill-opacity="0.26"/>
          <rect x="230" y="260" width="218" height="68" rx="34" fill="url(#${id}_aiBar)"/>
          <rect x="236" y="266" width="206" height="20" rx="10" fill="#ffffff" fill-opacity="0.14"/>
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
        <path d="M174 238 H298 C366 238 402 274 402 326 C402 378 366 414 298 414 H174 V238 Z M228 290 V362 H294 C326 362 346 348 346 326 C346 304 326 290 294 290 H228 Z" fill-rule="evenodd" fill="url(#${id}_amber)"/>
        <path d="M174 98 H286 C350 98 386 132 386 184 C386 236 350 270 286 270 H174 V98 Z M228 148 V220 H282 C312 220 330 206 330 184 C330 162 312 148 282 148 H228 Z" fill-rule="evenodd" fill="url(#${id}_sky)" fill-opacity="0.92"/>
        <rect x="174" y="240" width="132" height="28" rx="14" fill="#fff8ef" fill-opacity="0.78"/>
        <rect x="128" y="96" width="56" height="320" rx="28" fill="url(#${id}_ivory)"/>
        <rect x="133" y="102" width="16" height="308" rx="8" fill="#ffffff" fill-opacity="0.45"/>
        <path d="${SQUIRCLE_RIM_PATH}" stroke="url(#${id}_rim)" stroke-width="3.5" fill="none"/>
      </g>`,
    mono: `<rect x="4.6" y="3.8" width="3.4" height="16.4" rx="1.7" fill="currentColor"/>
      <path d="M9.4 4H14.5C17.2 4 18.8 5.6 18.8 8C18.8 10.4 17.2 12 14.5 12H9.4V4ZM12 6.5V9.5H14.3C15.6 9.5 16.4 8.9 16.4 8C16.4 7.1 15.6 6.5 14.3 6.5H12Z" fill-rule="evenodd" fill="currentColor" opacity="0.72"/>
      <path d="M9.4 11.4H15.2C18.1 11.4 19.8 13.1 19.8 15.7C19.8 18.3 18.1 20 15.2 20H9.4V11.4ZM12 13.9V17.5H14.9C16.3 17.5 17.2 16.8 17.2 15.7C17.2 14.6 16.3 13.9 14.9 13.9H12Z" fill-rule="evenodd" fill="currentColor"/>`,
  };
}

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
        <path d="M90 278 C142 170 242 126 364 134" stroke="url(#${id}_arc)" stroke-width="18" stroke-linecap="round" fill="none"/>
        <path d="M180 332 L374 138 C379 133 379 125 374 120 C369 115 361 115 356 120 L162 314 Z" fill="url(#${id}_shaft)"/>
        <path d="M100 384 C88 396 88 414 100 426 C112 438 130 438 142 426 L196 368 C203 361 203 350 196 343 L183 330 C176 323 165 323 158 330 Z" fill="url(#${id}_handle)"/>
        <path d="M156 326 L198 368" stroke="#fff8ef" stroke-width="5.5" stroke-linecap="round" opacity="0.9"/>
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

export function buildMaestroIconH(id = 'batonMaestroH') {
  return iconH(id);
}

export function buildHumanistIconSection(totalW, helpers) {
  const { text, MONO } = helpers;
  const concepts = [
    {
      id: 'E',
      name: 'E · Baton & Two Beats',
      tag: 'TOP PICK · 3 STROKES',
      sub: 'Warm ivory baton + sky/amber orbs = instant B',
      icon: iconE('masterIconE'),
    },
    {
      id: 'F',
      name: 'F · Ceramic Relay',
      tag: 'BRAUN CRAFT',
      sub: 'Warm ceramic base × terracotta & obsidian relay',
      icon: iconF('masterIconF'),
    },
    {
      id: 'G',
      name: 'G · Crafted B',
      tag: 'WARM MONOGRAM',
      sub: 'Warm ivory stem + layered sky & amber translucency',
      icon: iconG('masterIconG'),
    },
    {
      id: 'H',
      name: 'H · Maestro',
      tag: 'POETIC · 3 STROKES',
      sub: 'Piano charcoal × copper baton + arc glow + star',
      icon: iconH('masterIconH'),
    },
  ];

  const gap = 24;
  const cardW = (totalW - gap * 3) / 4;
  const cardH = 340;
  const cardTop = 52;
  const scaleHero = 188 / 512;
  const scaleDock = 44 / 512;
  const scaleMini = 26 / 512;

  const defs = concepts.map((c) => c.icon.defs).join('\n');

  const cardsSvg = concepts
    .map((c, idx) => {
      const x = idx * (cardW + gap);
      const y = cardTop;
      return `<g id="产品Icon_科技人文_${c.id}">
        <rect x="${x}" y="${y}" width="${cardW}" height="${cardH}" rx="14" fill="#151413" stroke="#f5e6d3" stroke-opacity="0.11" stroke-width="1"/>
        ${text(x + 20, y + 32, c.name, { fill: '#f5efe6', size: 15.5, weight: 600 })}
        ${text(x + cardW - 20, y + 30, c.tag, { fill: '#e8a472', size: 10, weight: 600, font: MONO, anchor: 'end' })}
        ${text(x + 20, y + 52, c.sub, { fill: '#9c958c', size: 12 })}

        <rect x="${x + 20}" y="${y + 70}" width="232" height="248" rx="11" fill="#0d0c0b" stroke="#f5e6d3" stroke-opacity="0.07" stroke-width="1"/>
        <g transform="translate(${x + 42} ${y + 100}) scale(${scaleHero.toFixed(5)})">
          ${c.icon.body}
        </g>

        <rect x="${x + 266}" y="${y + 70}" width="${cardW - 286}" height="248" rx="11" fill="#11100f" stroke="#f5e6d3" stroke-opacity="0.07" stroke-width="1"/>
        ${text(x + 284, y + 96, 'DOCK & LIGHT PREVIEW', { fill: '#9c958c', size: 10.5, weight: 600, font: MONO })}
        <g transform="translate(${x + 284} ${y + 112}) scale(${scaleDock.toFixed(5)})">
          ${c.icon.body}
        </g>
        ${text(x + 306, y + 172, '44px', { fill: '#7c766e', size: 10, font: MONO, anchor: 'middle' })}

        <g transform="translate(${x + 346} ${y + 121}) scale(${scaleMini.toFixed(5)})">
          ${c.icon.body}
        </g>
        ${text(x + 359, y + 172, '26px', { fill: '#7c766e', size: 10, font: MONO, anchor: 'middle' })}

        <rect x="${x + 394}" y="${y + 106}" width="${cardW - 430}" height="64" rx="9" fill="#edeae4"/>
        <g transform="translate(${x + 408} ${y + 116}) scale(${scaleDock.toFixed(5)})">
          ${c.icon.body}
        </g>
        ${text(x + 464, y + 143, 'BatonAI', { fill: '#181715', size: 14, weight: 600 })}

        <line x1="${x + 284}" y1="${y + 194}" x2="${x + cardW - 36}" y2="${y + 194}" stroke="#f5e6d3" stroke-opacity="0.09" stroke-width="1"/>
        ${text(x + 284, y + 218, 'Monochrome mark (Menu bar / Sidebar)', { fill: '#9c958c', size: 11 })}

        <rect x="${x + 284}" y="${y + 234}" width="154" height="52" rx="9" fill="#0b0a0a" stroke="#f5e6d3" stroke-opacity="0.11" stroke-width="1"/>
        <g transform="translate(${x + 300} ${y + 248}) scale(1.0)">
          ${c.icon.mono.replaceAll('currentColor', '#f5efe6')}
        </g>
        ${text(x + 334, y + 265, 'BatonAI', { fill: '#f5efe6', size: 13.5, weight: 600 })}

        <rect x="${x + 450}" y="${y + 234}" width="152" height="52" rx="9" fill="#f7f5f0" stroke="#181715" stroke-opacity="0.12" stroke-width="1"/>
        <g transform="translate(${x + 466} ${y + 248}) scale(1.0)">
          ${c.icon.mono.replaceAll('currentColor', '#181715')}
        </g>
        ${text(x + 500, y + 265, 'BatonAI', { fill: '#181715', size: 13.5, weight: 600 })}
      </g>`;
    })
    .join('\n');

  const dockY = cardTop + cardH + 20;
  const dockItems = concepts
    .map((c, idx) => {
      const ix = totalW - 328 + idx * 74;
      return `<g transform="translate(${ix} ${dockY + 14}) scale(${(44 / 512).toFixed(5)})">
          ${c.icon.body}
        </g>
        <circle cx="${ix + 22}" cy="${dockY + 66}" r="2.2" fill="#f5efe6" fill-opacity="0.72"/>
        ${text(ix + 22, dockY + 82, c.id, { fill: '#9c958c', size: 10.5, font: MONO, anchor: 'middle' })}`;
    })
    .join('\n');

  const body = `
    <rect x="0" y="0" width="${totalW}" height="${dockY + 94}" rx="16" fill="#0c0b0a"/>
    <g transform="translate(24 18)">
      ${text(0, 18, 'BatonAI Product Icons · Tech-Humanist × 3-Stroke Recall', { fill: '#f5efe6', size: 18, weight: 600 })}
      ${text(totalW - 48, 18, 'Overview alongside full-page UI and 6-state composer panels', { fill: '#9c958c', size: 12.5, anchor: 'end' })}
    </g>
    <g transform="translate(0 8)">
      ${cardsSvg}
      <rect x="0" y="${dockY}" width="${totalW}" height="90" rx="14" fill="#151413" stroke="#f5e6d3" stroke-opacity="0.11" stroke-width="1"/>
      ${text(24, dockY + 40, 'macOS Dock 44px Live Comparison', { fill: '#f5efe6', size: 14.5, weight: 600 })}
      ${text(24, dockY + 62, 'Warm Ivory / Terracotta Amber (Human Warmth) × Obsidian / Azure (AI Precision) · ≤ 3 primitives per icon', { fill: '#9c958c', size: 12 })}
      <rect x="${totalW - 348}" y="${dockY + 8}" width="324" height="74" rx="16" fill="#1f1d1b" stroke="#f5e6d3" stroke-opacity="0.14" stroke-width="1"/>
      ${dockItems}
    </g>
  `;

  return { defs, body, height: dockY + 106 };
}
