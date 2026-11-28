import fs from 'node:fs';
import path from 'node:path';
import { batonIcon, renderBatonIcon } from './baton-icons-svg.mjs';
import {
  CANVAS_PAD,
  CANVAS_W,
  claudeIcon,
  DARK,
  DARK_X,
  LIGHT,
  LIGHT_X,
  MONO,
  panelSurface,
  ROW_PITCH,
  ROW_START_Y,
  renderShell,
  SANS,
  SCRIPT_DIR,
  SHEET_H,
  SHEET_W,
  SHEET_X,
  SHEET_Y,
  SPEC_H,
  SPEC_Y,
  TOTAL_H,
  tx,
  WIN_H,
  WIN_W,
} from './task-board-v3-shared.mjs';

const OUT_FILE = path.join(SCRIPT_DIR, `batonai-agent-config-v2-${CANVAS_W}x${TOTAL_H}.svg`);

// Refined tonal palette extension on top of BatonAI's canonical LIGHT / DARK tokens.
// Eliminates "white box on white canvas" flatness by establishing clear 3-step surface depth.
function tones(theme) {
  const dark = theme.slug === 'dark';
  return {
    dark,
    // Soft grouped surface (sits gently distinct from canvas without loud borders)
    groupFill: dark ? '#1a1f2a' : '#f7f8fa',
    groupStroke: dark ? '#ffffff' : '#0f1720',
    groupStrokeOp: dark ? '0.075' : '0.065',
    // Control surface (crisp white on light soft card; deep recessed field on dark card)
    fieldFill: dark ? '#12161f' : '#ffffff',
    fieldStroke: dark ? '#ffffff' : '#0f1720',
    fieldStrokeOp: dark ? '0.11' : '0.1',
    // Raised interactive surface (segmented active thumb, elevated icon well)
    raisedFill: dark ? '#252c3b' : '#ffffff',
    raisedStroke: dark ? '#ffffff' : '#0f1720',
    raisedStrokeOp: dark ? '0.14' : '0.09',
    // Subtle pill fill
    chipFill: dark ? '#232938' : '#eef1f5',
    // Indigo semantic tint for MCP / technical capabilities
    mcpFill: dark ? '#1a1d36' : '#eef2ff',
    mcpText: dark ? '#a5b4fc' : '#4338ca',
    // Hairline divider
    divColor: dark ? '#ffffff' : '#0f1720',
    divOp: dark ? '0.065' : '0.055',
    // Warm scrim
    scrimFill: dark ? '#050608' : '#0f1720',
    scrimOp: dark ? '0.64' : '0.36',
  };
}

function bIcon(x, y, size, color, batonName, opts = {}) {
  return renderBatonIcon(
    x,
    y,
    size,
    color,
    batonIcon(batonName, { weight: opts.weight ?? 'regular', strokeWidth: opts.strokeWidth }),
    opts.opacity,
  );
}

function charWidthUnit(ch, font) {
  const code = ch.codePointAt(0) ?? 0;
  if (code >= 0x2e80) {
    return 1.02;
  }
  if (font === MONO) {
    return 0.61;
  }
  if ('ijlI1.,:;|!·/ '.includes(ch)) {
    return 0.32;
  }
  if ('frt()-'.includes(ch)) {
    return 0.4;
  }
  if ('mwMW@%#&+×"'.includes(ch)) {
    return 0.84;
  }
  if (ch >= '0' && ch <= '9') {
    return 0.62;
  }
  if (ch >= 'A' && ch <= 'Z') {
    return 0.68;
  }
  return 0.54;
}

// CJK-aware text width estimator
function estW(text, size, font = SANS, weight = 400) {
  let units = 0;
  for (const ch of String(text)) {
    units += charWidthUnit(ch, font);
  }
  const boost = weight >= 700 ? 1.08 : weight >= 600 ? 1.05 : weight >= 500 ? 1.02 : 1;
  return Math.ceil(units * size * boost);
}

function pill(x, y, text, opts = {}) {
  const {
    h = 22,
    px = 8,
    rx = 6,
    bg,
    bgOp,
    textColor,
    borderColor,
    borderOp = '0.09',
    size = 11.5,
    weight = 500,
    dotColor,
    leadingIcon,
    leadingSize = 13,
    leadingColor,
    trailingIcon,
    trailingSize = 12,
    trailingColor,
    font = SANS,
    minW = 0,
  } = opts;
  const textW = estW(text, size, font, weight);
  const dotW = dotColor ? 11 : 0;
  const leadW = leadingIcon ? leadingSize + 6 : 0;
  const trailW = trailingIcon ? trailingSize + 6 : 0;
  const w = Math.max(minW, textW + px * 2 + dotW + leadW + trailW);
  const stroke = borderColor
    ? ` stroke="${borderColor}" stroke-opacity="${borderOp}" stroke-width="0.75"`
    : '';
  const fillOp = bgOp !== undefined ? ` fill-opacity="${bgOp}"` : '';
  const parts = [
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(rx, h / 2)}" fill="${bg}"${fillOp}${stroke}/>`,
  ];
  let cx = x + px;
  if (dotColor) {
    parts.push(`<circle cx="${cx + 3}" cy="${y + h / 2}" r="3.2" fill="${dotColor}"/>`);
    cx += 11;
  }
  if (leadingIcon) {
    parts.push(
      bIcon(cx, y + (h - leadingSize) / 2, leadingSize, leadingColor ?? textColor, leadingIcon),
    );
    cx += leadingSize + 6;
  }
  parts.push(tx(cx, y + h / 2 + size * 0.35, text, { size, weight, fill: textColor, font }));
  if (trailingIcon) {
    parts.push(
      bIcon(
        x + w - px - trailingSize,
        y + (h - trailingSize) / 2,
        trailingSize,
        trailingColor ?? textColor,
        trailingIcon,
      ),
    );
  }
  return { w, svg: `<g>${parts.join('')}</g>` };
}

function btn(x, y, label, theme, opts = {}) {
  const t = tones(theme);
  const {
    variant = 'outline',
    h = 28,
    size = 12.5,
    px = 11,
    iconName,
    iconSize = 14,
    minW = 0,
  } = opts;
  const lead = iconName ? iconSize + 6 : 0;
  const textW = estW(label, size, SANS, 500);
  const w = Math.max(minW, textW + px * 2 + lead);

  let fill = t.raisedFill;
  let textColor = theme.text;
  let stroke = ` stroke="${t.fieldStroke}" stroke-opacity="${t.fieldStrokeOp}" stroke-width="0.8"`;
  if (variant === 'primary') {
    fill = theme.actionFill;
    textColor = theme.actionText;
    stroke = '';
  } else if (variant === 'subtle') {
    fill = t.chipFill;
    textColor = theme.text;
    stroke = '';
  } else if (variant === 'ghost') {
    fill = 'none';
    textColor = theme.textMuted;
    stroke = '';
  } else if (variant === 'danger') {
    fill = theme.dangerBg;
    textColor = theme.dangerText;
    stroke = ` stroke="${theme.dangerText}" stroke-opacity="0.24" stroke-width="0.8"`;
  }

  const parts = [
    fill === 'none'
      ? ''
      : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6.5" fill="${fill}"${stroke}/>`,
  ];
  let cx = x + px;
  if (iconName) {
    parts.push(bIcon(cx, y + (h - iconSize) / 2, iconSize, textColor, iconName));
    cx += iconSize + 6;
  }
  parts.push(tx(cx, y + h / 2 + size * 0.35, label, { size, weight: 500, fill: textColor }));
  return { w, svg: `<g>${parts.join('')}</g>` };
}

function hDiv(x1, y, x2, theme) {
  const t = tones(theme);
  return `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${t.divColor}" stroke-opacity="${t.divOp}" stroke-width="1"/>`;
}

function vDiv(x, y1, y2, theme) {
  const t = tones(theme);
  return `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="${t.divColor}" stroke-opacity="${t.divOp}" stroke-width="1"/>`;
}

function tonalCard(x, y, w, h, theme, rx = 10) {
  const t = tones(theme);
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${t.groupFill}" stroke="${t.groupStroke}" stroke-opacity="${t.groupStrokeOp}" stroke-width="0.8"/>`;
}

function fieldBox(x, y, w, h, theme, opts = {}) {
  const t = tones(theme);
  const rx = opts.rx ?? 7;
  const focused = opts.focused ?? false;
  const stroke = focused ? theme.accent : t.fieldStroke;
  const strokeOp = focused ? '0.85' : t.fieldStrokeOp;
  const sw = focused ? '1.25' : '0.8';
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${t.fieldFill}" stroke="${stroke}" stroke-opacity="${strokeOp}" stroke-width="${sw}"/>`;
}

function switchCtrl(x, y, on, theme) {
  const t = tones(theme);
  const bg = on ? theme.accent : t.divColor;
  const bgOp = on ? '1' : t.dark ? '0.2' : '0.18';
  const knobX = on ? x + 26 : x + 10;
  return `<g>
    <rect x="${x}" y="${y}" width="36" height="20" rx="10" fill="${bg}" fill-opacity="${bgOp}"/>
    <circle cx="${knobX}" cy="${y + 10}" r="7.5" fill="#ffffff"/>
  </g>`;
}

// Signature refined agent avatar medallion (gradient tile + inner highlight + crisp Bot mark)
function agentMedallion(x, y, size, theme, opts = {}) {
  const {
    showStatus = false,
    showCamera = false,
    rx = size >= 48 ? 14 : size >= 30 ? 9 : 5.5,
  } = opts;
  const gradId = `agent-grad-${theme.slug}`;
  const icoSize = Math.round(size * 0.5);
  const dot = showStatus
    ? `<circle cx="${x + size - 3}" cy="${y + size - 3}" r="6.5" fill="${theme.successText}" stroke="${theme.canvas}" stroke-width="2.5"/>`
    : '';
  const cam = showCamera
    ? `<g>
        <circle cx="${x + size - 2}" cy="${y + size - 2}" r="11" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.9"/>
        ${bIcon(x + size - 8, y + size - 8, 12, theme.text, 'Pencil')}
      </g>`
    : '';
  return `<g>
    <rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${rx}" fill="url(#${gradId})" stroke="${theme.accent}" stroke-opacity="${theme.slug === 'dark' ? '0.32' : '0.22'}" stroke-width="0.9"/>
    ${bIcon(x + (size - icoSize) / 2, y + (size - icoSize) / 2, icoSize, theme.accent, 'Bot', { weight: 'duotone' })}
    ${dot}
    ${cam}
  </g>`;
}

/**
 * ROW 0: Agent Detail Page — Pure Left–Right Layout (Unified with BatonAI Task Board v3!)
 * Left 1066px (44px header + centered 760px editorial body) | Right 320px Full-Height Inspector
 */
function renderAgentDetailBody(theme) {
  const t = tones(theme);
  const hx = SHEET_X;
  const hy = SHEET_Y;
  const inspW = 320;
  const mainW = SHEET_W - inspW; // 1066
  const sideX = hx + mainW;
  const hh = 44;
  const bodyW = 760;
  const bx = hx + Math.round((mainW - bodyW) / 2);

  // Left-only 44px PageHeader (matching task-board-v3 pure left–right headerPlacement="content"!)
  const rightEdge = sideX - 16;
  const toggleX = rightEdge - 28;
  const moreX = toggleX - 32;
  const setX = moreX - 32;
  const divX = setX - 10;
  const chatMeasure = btn(0, 0, '发起对话', theme, {
    variant: 'primary',
    h: 28,
    size: 12.5,
    iconName: 'MessageSquare',
    iconSize: 13.5,
  });
  const chatX = divX - 12 - chatMeasure.w;
  const crumbW = estW('智能体', 13, SANS, 400);

  const headerSvg = `<g>
    ${tx(hx + 20, hy + 26.5, '智能体', { size: 13, fill: theme.textMuted })}
    ${bIcon(hx + 20 + crumbW + 6, hy + 16, 12, theme.textFaint, 'ChevronRight')}
    ${agentMedallion(hx + 20 + crumbW + 24, hy + 12, 20, theme)}
    ${tx(hx + 20 + crumbW + 52, hy + 26.5, '代码审查员', { size: 13.5, weight: 500, fill: theme.text })}

    ${btn(chatX, hy + 8, '发起对话', theme, { variant: 'primary', h: 28, size: 12.5, iconName: 'MessageSquare', iconSize: 13.5 }).svg}
    <line x1="${divX}" y1="${hy + 14}" x2="${divX}" y2="${hy + 30}" stroke="${t.divColor}" stroke-opacity="${t.fieldStrokeOp}" stroke-width="1"/>
    ${bIcon(setX + 6, hy + 14, 16, theme.textMuted, 'SlidersHorizontal')}
    ${bIcon(moreX + 6, hy + 14, 16, theme.textMuted, 'Ellipsis')}
    <rect x="${toggleX}" y="${hy + 8}" width="28" height="28" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${bIcon(toggleX + 6, hy + 14, 16, theme.text, 'PanelRight')}

    <!-- Bottom hairline ONLY across main content pane (pure left–right aesthetic) -->
    ${hDiv(hx, hy + hh, sideX, theme)}
  </g>`;

  // Editorial Centered Reading Body (760px)
  let cy = hy + hh + 34;

  // 1. Hero Identity + Compact Meta Strip
  const availPill = pill(bx + 76, cy + 56, '可用', {
    h: 22,
    px: 8,
    rx: 11,
    bg: theme.successBg,
    textColor: theme.successText,
    dotColor: theme.successText,
    size: 11.5,
  });
  const provPillX = bx + 76 + availPill.w + 8;
  const provTextW = estW('Claude Code', 12, SANS, 500);
  const provPillW = 8 + 13 + 6 + provTextW + 9;
  const modelPillX = provPillX + provPillW + 8;
  const modelPill = pill(modelPillX, cy + 56, 'claude-opus-4-6', {
    h: 22,
    px: 8,
    rx: 6,
    bg: t.chipFill,
    textColor: theme.textSecondary,
    size: 11.5,
    font: MONO,
  });
  const permPill = pill(modelPillX + modelPill.w + 8, cy + 56, '自动编辑', {
    h: 22,
    px: 8,
    rx: 6,
    bg: t.chipFill,
    textColor: theme.textMuted,
    leadingIcon: 'ShieldCheck',
    leadingSize: 12.5,
    size: 11.5,
  });

  const heroSvg = `<g>
    ${agentMedallion(bx, cy + 2, 58, theme, { showStatus: true })}
    ${tx(bx + 76, cy + 22, '代码审查员', { size: 22, weight: 600, fill: theme.text })}
    ${tx(bx + 76, cy + 44, '审查前端 PR 与架构边界，重点检查可访问性、状态流和性能回归。', { size: 14, fill: theme.textMuted })}
    ${availPill.svg}
    <rect x="${provPillX}" y="${cy + 56}" width="${provPillW}" height="22" rx="6" fill="${t.chipFill}"/>
    ${claudeIcon(provPillX + 8, cy + 60.5, 13, theme.claude)}
    ${tx(provPillX + 27, cy + 71, 'Claude Code', { size: 12, weight: 500, fill: theme.text })}
    ${modelPill.svg}
    ${permPill.svg}
  </g>`;
  cy += 108;

  // 2. Editorial Instructions Block (Soft tonal surface + subtle left accent bar + syntax pills)
  const editInstBtn = btn(0, 0, '编辑指令', theme, {
    variant: 'ghost',
    h: 24,
    size: 12,
    px: 8,
    iconName: 'Pencil',
    iconSize: 13,
  });
  const instH = 156;
  const instFadeId = `inst-tonal-fade-${theme.slug}`;
  const instructionsSvg = `<g>
    ${tx(bx, cy + 15, '指令', { size: 13.5, weight: 600, fill: theme.text })}
    ${tx(bx + 36, cy + 15, 'Markdown · 186 字', { size: 12, fill: theme.textFaint })}
    ${btn(bx + bodyW - editInstBtn.w, cy - 2, '编辑指令', theme, { variant: 'ghost', h: 24, size: 12, px: 8, iconName: 'Pencil', iconSize: 13 }).svg}

    ${tonalCard(bx, cy + 28, bodyW, instH, theme, 10)}
    <rect x="${bx + 1}" y="${cy + 40}" width="2.5" height="${instH - 24}" rx="1.25" fill="${theme.accent}" fill-opacity="0.45"/>

    ${tx(bx + 20, cy + 54, '角色职责', { size: 13, weight: 600, fill: theme.text })}
    ${tx(bx + 80, cy + 54, '你是 BatonAI 的前端代码与架构审查员，负责在合并前核查改动质量。', { size: 13.5, fill: theme.textSecondary })}

    ${tx(bx + 20, cy + 82, '审查重点', { size: 13, weight: 600, fill: theme.text })}
    ${tx(bx + 80, cy + 82, '1) 检查五层单向依赖方向；2) 核对描边是否全量使用 ring-shadow* 且无 outline；', { size: 13.5, fill: theme.textSecondary })}
    ${tx(bx + 80, cy + 106, '3) 检查 MobX 状态写入是否包裹在 runInAction 内，禁止跨 feature 引用 views。', { size: 13.5, fill: theme.textSecondary })}

    ${tx(bx + 20, cy + 132, '输出格式', { size: 13, weight: 600, fill: theme.textMuted, opacity: t.dark ? 0.7 : 0.55 })}
    ${tx(bx + 80, cy + 132, '按「阻断问题 / 建议优化 / 验证缺口」三段给出具体文件路径与行号。', { size: 13.5, fill: theme.textMuted, opacity: t.dark ? 0.6 : 0.48 })}

    <rect x="${bx + 4}" y="${cy + 114}" width="${bodyW - 8}" height="32" fill="url(#${instFadeId})"/>
    ${tx(bx + 20, cy + 168, '展开完整指令', { size: 12.5, weight: 500, fill: theme.accent })}
    ${bIcon(bx + 100, cy + 157, 12, theme.accent, 'ChevronDown')}
  </g>`;
  cy += 28 + instH + 30;

  // 3. Skills Section (Clean tonal card with inset rows — zero nested box clutter)
  const addSk = btn(0, 0, '添加', theme, {
    variant: 'ghost',
    h: 24,
    size: 12,
    px: 8,
    iconName: 'Plus',
    iconSize: 13,
  });
  const mngSk = btn(0, 0, '管理', theme, {
    variant: 'ghost',
    h: 24,
    size: 12,
    px: 8,
    iconName: 'SlidersHorizontal',
    iconSize: 13,
  });
  const skillChips = [
    { name: 'verify-ui', paused: false },
    { name: 'arch-boundary-check', paused: false },
    { name: 'copy-polish', paused: true },
  ];
  let sx = bx;
  const chipsSvg = skillChips
    .map((s) => {
      const label = s.paused ? `${s.name} · 已暂停` : s.name;
      const p = pill(sx, cy + 30, label, {
        h: 30,
        px: 10,
        rx: 7,
        bg: s.paused ? theme.canvas : t.groupFill,
        textColor: s.paused ? theme.textMuted : theme.text,
        borderColor: t.groupStroke,
        borderOp: s.paused ? '0.09' : t.groupStrokeOp,
        size: 13,
        weight: s.paused ? 400 : 500,
        leadingIcon: 'BookOpen',
        leadingSize: 14,
        leadingColor: s.paused ? theme.textFaint : theme.accent,
        trailingIcon: 'X',
        trailingSize: 12,
        trailingColor: theme.textFaint,
      });
      sx += p.w + 8;
      return p.svg;
    })
    .join('');

  const skillsSvg = `<g>
    ${tx(bx, cy + 15, '技能', { size: 13.5, weight: 600, fill: theme.text })}
    ${pill(bx + 36, cy + 2, '3', { h: 18, px: 6, rx: 9, bg: t.chipFill, textColor: theme.textMuted, size: 11 }).svg}
    ${btn(bx + bodyW - addSk.w, cy - 2, '添加', theme, { variant: 'ghost', h: 24, size: 12, px: 8, iconName: 'Plus', iconSize: 13 }).svg}
    ${btn(bx + bodyW - addSk.w - mngSk.w - 4, cy - 2, '管理', theme, { variant: 'ghost', h: 24, size: 12, px: 8, iconName: 'SlidersHorizontal', iconSize: 13 }).svg}
    ${chipsSvg}
  </g>`;
  cy += 30 + 30 + 30;

  // 4. Rich Capability Cards: MCP Services & Local Memory (Tonal cards with real preview rows!)
  const tileW = (bodyW - 14) / 2; // 373
  const tileH = 138;

  const capCardsSvg = `<g>
    ${tx(bx, cy + 15, '扩展能力与记忆', { size: 13.5, weight: 600, fill: theme.text })}

    <!-- Left Card: MCP Services -->
    ${tonalCard(bx, cy + 28, tileW, tileH, theme, 10)}
    <rect x="${bx + 14}" y="${cy + 42}" width="26" height="26" rx="6.5" fill="${t.mcpFill}"/>
    ${bIcon(bx + 20, cy + 48, 14, t.mcpText, 'Terminal')}
    ${tx(bx + 48, cy + 59.5, 'MCP 服务', { size: 13.5, weight: 600, fill: theme.text })}
    ${pill(bx + tileW - 58, cy + 45, '2 + 1', { h: 20, px: 7, rx: 10, bg: t.raisedFill, borderColor: t.fieldStroke, borderOp: t.fieldStrokeOp, textColor: theme.textMuted, size: 11, font: MONO }).svg}
    ${hDiv(bx + 14, cy + 80, bx + tileW - 14, theme)}
    <circle cx="${bx + 20}" cy="${cy + 98}" r="3" fill="${theme.successText}"/>
    ${tx(bx + 30, cy + 102, 'playwright-local', { size: 12.5, weight: 500, fill: theme.text, font: MONO })}
    ${tx(bx + tileW - 14, cy + 102, 'STDIO', { size: 11, fill: t.mcpText, anchor: 'end', font: MONO })}
    <circle cx="${bx + 20}" cy="${cy + 124}" r="3" fill="${theme.successText}"/>
    ${tx(bx + 30, cy + 128, 'figma-design-tokens', { size: 12.5, weight: 500, fill: theme.text, font: MONO })}
    ${tx(bx + tileW - 14, cy + 128, 'HTTP', { size: 11, fill: theme.textMuted, anchor: 'end', font: MONO })}
    ${tx(bx + 14, cy + 151, '另继承本机 1 个服务 · 点击管理 ›', { size: 11.5, fill: theme.textFaint })}

    <!-- Right Card: Local Memory -->
    ${tonalCard(bx + tileW + 14, cy + 28, tileW, tileH, theme, 10)}
    <rect x="${bx + tileW + 28}" y="${cy + 42}" width="26" height="26" rx="6.5" fill="${theme.accentBg}"/>
    ${bIcon(bx + tileW + 34, cy + 48, 14, theme.accent, 'Layers')}
    ${tx(bx + tileW + 62, cy + 59.5, '本地记忆', { size: 13.5, weight: 600, fill: theme.text })}
    ${pill(bx + bodyW - 64, cy + 45, '12 条', { h: 20, px: 7, rx: 10, bg: t.raisedFill, borderColor: t.fieldStroke, borderOp: t.fieldStrokeOp, textColor: theme.textMuted, size: 11 }).svg}
    ${hDiv(bx + tileW + 28, cy + 80, bx + bodyW - 14, theme)}
    ${bIcon(bx + tileW + 28, cy + 91, 13, theme.textMuted, 'FileText')}
    ${tx(bx + tileW + 48, cy + 102, 'pr-review-style.md', { size: 12.5, weight: 500, fill: theme.text, font: MONO })}
    ${tx(bx + bodyW - 14, cy + 102, '昨天', { size: 11.5, fill: theme.textFaint, anchor: 'end' })}
    ${bIcon(bx + tileW + 28, cy + 117, 13, theme.textMuted, 'FileText')}
    ${tx(bx + tileW + 48, cy + 128, 'ring-shadow-rules.md', { size: 12.5, weight: 500, fill: theme.text, font: MONO })}
    ${tx(bx + bodyW - 14, cy + 128, '3 天前', { size: 11.5, fill: theme.textFaint, anchor: 'end' })}
    ${tx(bx + tileW + 28, cy + 151, '仅存储在此设备 · 共 3.4 KB ›', { size: 11.5, fill: theme.textFaint })}
  </g>`;

  // =========================================================================
  // RIGHT 320px FULL-HEIGHT INSPECTOR (Zero dead void, balanced 3-group hierarchy)
  // =========================================================================
  const px = sideX;
  const py = hy;
  const ph = SHEET_H;

  // Group 1: 执行环境 (top-aligned rows)
  const execProps = [
    { key: '状态', val: '可用', dot: theme.successText },
    { key: 'Provider', val: 'Claude Code', claude: true },
    { key: '模型', val: 'claude-opus-4-6', mono: true },
    { key: '推理强度', val: '高', bars: 3 },
    { key: '权限', val: '自动编辑', ico: 'ShieldCheck' },
    { key: '创建时间', val: '11 月 24 日', muted: true },
  ];
  const execRowsSvg = execProps
    .map((r, i) => {
      const ry = py + 52 + i * 36;
      let val = '';
      if (r.dot) {
        val = `<circle cx="${px + 114}" cy="${ry + 12}" r="3.5" fill="${r.dot}"/>
          ${tx(px + 124, ry + 16.5, r.val, { size: 13, weight: 500, fill: theme.text })}`;
      } else if (r.claude) {
        val = `${claudeIcon(px + 110, ry + 5, 14, theme.claude)}
          ${tx(px + 130, ry + 16.5, r.val, { size: 13, weight: 500, fill: theme.text })}`;
      } else if (r.bars) {
        const barsSvg = [0, 1, 2]
          .map((bi) => {
            const bh = 6 + bi * 3.5;
            return `<rect x="${px + 110 + bi * 5}" y="${ry + 17 - bh}" width="3" height="${bh}" rx="1.2" fill="${theme.accent}"/>`;
          })
          .join('');
        val = `${barsSvg}${tx(px + 130, ry + 16.5, r.val, { size: 13, weight: 500, fill: theme.text })}`;
      } else if (r.ico) {
        val = `${bIcon(px + 110, ry + 5, 14, theme.textMuted, r.ico)}
          ${tx(px + 130, ry + 16.5, r.val, { size: 13, fill: theme.text })}`;
      } else {
        val = tx(px + 110, ry + 16.5, r.val, {
          size: r.mono ? 12.5 : 13,
          fill: r.muted ? theme.textMuted : theme.text,
          font: r.mono ? MONO : SANS,
        });
      }
      return `<g>
        ${tx(px + 20, ry + 16.5, r.key, { size: 13, fill: theme.textMuted })}
        ${val}
      </g>`;
    })
    .join('');

  // Group 2: 配置摘要 (Interactive quick jump rows to SettingsDialog sections)
  const g2Y = py + 292;
  const capSummary = [
    { icon: 'BookOpen', label: '技能', meta: '2 / 3 已启用' },
    { icon: 'Terminal', label: 'MCP 服务', meta: '2 管理 · 1 继承' },
    { icon: 'Layers', label: '记忆', meta: '12 条 · 3.4 KB' },
    { icon: 'Lock', label: '环境变量', meta: '已锁定 · 3 项' },
    { icon: 'FileCode', label: '自定义参数', meta: '2 个参数' },
  ];
  const g2RowsSvg = capSummary
    .map((item, i) => {
      const ry = g2Y + 30 + i * 38;
      return `<g>
        <rect x="${px + 14}" y="${ry}" width="${inspW - 28}" height="34" rx="7" fill="${t.dark ? '#171c26' : '#ffffff'}" stroke="${t.groupStroke}" stroke-opacity="${t.groupStrokeOp}" stroke-width="0.75"/>
        ${bIcon(px + 24, ry + 10, 14, theme.textMuted, item.icon)}
        ${tx(px + 46, ry + 21.5, item.label, { size: 13, weight: 500, fill: theme.text })}
        ${tx(px + inspW - 36, ry + 21, item.meta, { size: 11.5, fill: theme.textMuted, anchor: 'end' })}
        ${bIcon(px + inspW - 30, ry + 11, 12, theme.textFaint, 'ChevronRight')}
      </g>`;
    })
    .join('');

  // Group 3: Bottom Settings CTA + Quick Utilities
  const g3Y = py + ph - 134;
  const inspectorSvg = `<g>
    <rect x="${px}" y="${py}" width="${inspW}" height="${ph}" fill="${theme.sidebar}"/>
    ${vDiv(px, py, py + ph, theme)}

    ${tx(px + 20, py + 28, '属性', { size: 12, weight: 600, fill: theme.textMuted })}
    ${execRowsSvg}

    ${hDiv(px + 20, g2Y - 10, px + inspW - 20, theme)}
    ${tx(px + 20, g2Y + 14, '配置总览', { size: 12, weight: 600, fill: theme.textMuted })}
    ${g2RowsSvg}

    <!-- Bottom Anchor: All Settings + Agent ID -->
    <rect x="${px + 14}" y="${g3Y}" width="${inspW - 28}" height="36" rx="8" fill="${t.raisedFill}" stroke="${t.fieldStroke}" stroke-opacity="${t.fieldStrokeOp}" stroke-width="0.85"/>
    ${bIcon(px + 26, g3Y + 10, 16, theme.text, 'SlidersHorizontal')}
    ${tx(px + 50, g3Y + 22.5, '打开全部设置', { size: 13.5, weight: 500, fill: theme.text })}
    ${bIcon(px + inspW - 34, g3Y + 12, 12, theme.textMuted, 'ChevronRight')}

    ${hDiv(px + 20, g3Y + 54, px + inspW - 20, theme)}
    ${tx(px + 20, g3Y + 80, '智能体 ID', { size: 11.5, fill: theme.textFaint })}
    ${tx(px + 20, g3Y + 99, 'agt_9f2a8c1d4b', { size: 12, fill: theme.textMuted, font: MONO })}
    <rect x="${px + inspW - 74}" y="${g3Y + 76}" width="58" height="26" rx="6" fill="${t.chipFill}"/>
    ${bIcon(px + inspW - 65, g3Y + 82.5, 13, theme.textMuted, 'Copy')}
    ${tx(px + inspW - 47, g3Y + 93, '复制', { size: 11.5, weight: 500, fill: theme.text })}
  </g>`;

  return `${headerSvg}${heroSvg}${instructionsSvg}${skillsSvg}${capCardsSvg}${inspectorSvg}`;
}

/**
 * PREMIUM MACOS / LINEAR-STYLE SETTINGS DIALOG (1024 × 765)
 * Full-height left 208px navigation rail with agent mini-card + iconified nav items;
 * right 816px clean airy single-column workspace (NO right preview sidebar!).
 */
function renderSettingsDialogOverlay(theme, activeSec, rightContentFn) {
  const t = tones(theme);
  const dlgW = 1024;
  const dlgH = 765;
  const dx = Math.round((WIN_W - dlgW) / 2); // 208
  const dy = Math.round((WIN_H - dlgH) / 2); // 68
  const navW = 208;
  const contentX = dx + navW;
  const contentW = dlgW - navW; // 816

  const groups = [
    {
      label: '设置',
      items: [
        { id: 'general', label: '通用', icon: 'SlidersHorizontal' },
        { id: 'env', label: '环境变量', icon: 'Lock', count: '3' },
        { id: 'args', label: '自定义参数', icon: 'FileCode', count: '2' },
        { id: 'memory', label: '记忆', icon: 'Layers', count: '12' },
      ],
    },
    {
      label: '能力',
      items: [
        { id: 'skills', label: '技能', icon: 'BookOpen', count: '3' },
        { id: 'mcp', label: 'MCP', icon: 'Terminal', count: '2' },
      ],
    },
  ];

  function renderNavItem(ny, item) {
    const active = item.id === activeSec;
    const activeBg = active
      ? `<rect x="${dx + 12}" y="${ny}" width="${navW - 24}" height="32" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
         <rect x="${dx + 12}" y="${ny + 7}" width="2.5" height="18" rx="1.25" fill="${theme.accent}"/>`
      : '';
    const countSvg = item.count
      ? tx(dx + navW - 22, ny + 20.5, item.count, {
          size: 11.5,
          fill: active ? theme.textMuted : theme.textFaint,
          anchor: 'end',
          font: MONO,
        })
      : '';
    return `${activeBg}
      ${bIcon(dx + 22, ny + 8.5, 15, active ? theme.text : theme.textMuted, item.icon)}
      ${tx(dx + 45, ny + 21, item.label, {
        size: 13.5,
        weight: active ? 500 : 400,
        fill: active ? theme.text : theme.textMuted,
      })}
      ${countSvg}`;
  }

  let ny = dy + 88;
  const navSvg = groups
    .map((g) => {
      const parts = [
        tx(dx + 22, ny + 10, g.label, { size: 11, weight: 600, fill: theme.textFaint }),
      ];
      ny += 20;
      for (const item of g.items) {
        parts.push(renderNavItem(ny, item));
        ny += 35;
      }
      ny += 16;
      return parts.join('');
    })
    .join('');

  const paneClipId = `dlg-v2-clip-${activeSec}-${theme.slug}`;
  const rightSvg = rightContentFn(contentX, dy, contentW, dlgH, theme);

  return {
    clipDef: `<clipPath id="${paneClipId}"><rect x="${dx}" y="${dy}" width="${dlgW}" height="${dlgH}" rx="14"/></clipPath>`,
    svg: `<g>
      <rect x="0" y="0" width="${WIN_W}" height="${WIN_H}" rx="12" fill="${t.scrimFill}" fill-opacity="${t.scrimOp}"/>
      ${panelSurface(dx, dy, dlgW, dlgH, 14, theme, 'lg')}
      <g clip-path="url(#${paneClipId})">
        <!-- Full-height Left Navigation Sidebar -->
        <rect x="${dx}" y="${dy}" width="${navW}" height="${dlgH}" fill="${theme.sidebar}"/>
        ${vDiv(contentX, dy, dy + dlgH, theme)}

        <!-- Sidebar Agent Mini Header -->
        ${agentMedallion(dx + 16, dy + 18, 34, theme)}
        ${tx(dx + 60, dy + 32, '代码审查员', { size: 13.5, weight: 600, fill: theme.text })}
        ${tx(dx + 60, dy + 48, '智能体设置', { size: 11.5, fill: theme.textMuted })}
        ${hDiv(dx + 16, dy + 68, dx + navW - 16, theme)}
        ${navSvg}

        <!-- Subtle footer hint -->
        ${tx(dx + 20, dy + dlgH - 18, 'Esc 关闭设置', { size: 11.5, fill: theme.textFaint })}

        <!-- Right Workspace -->
        <rect x="${contentX}" y="${dy}" width="${contentW}" height="${dlgH}" fill="${theme.canvas}"/>
        ${rightSvg}

        <!-- Top-right Close Button -->
        <rect x="${dx + dlgW - 44}" y="${dy + 16}" width="28" height="28" rx="6" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
        ${bIcon(dx + dlgW - 38, dy + 22, 16, theme.textMuted, 'X')}
      </g>
    </g>`,
  };
}

/**
 * ROW 1: Settings -> General (Editorial Single-Column, NO right preview sidebar!)
 * - Asymmetric Identity Header Card (avatar + name + description integrated gracefully)
 * - Flat Single-Layer Conversation Starters Card (zero nested boxes!)
 * - Tonal Execution Config Card (soft card + crisp elevated controls)
 * - Subtle Lifecycle Row
 */
function renderGeneralPane(cx, cy, cw, _ch, theme) {
  const t = tones(theme);
  const colW = 736;
  const x = cx + Math.round((cw - colW) / 2); // generous 40px horizontal breathing room
  let y = cy + 24;

  // Section Header + Auto-save badge
  const headSvg = `<g>
    ${tx(x, y + 18, '通用', { size: 18, weight: 600, fill: theme.text })}
    ${pill(x + 48, y + 2, '已保存', { h: 22, px: 8, rx: 11, bg: theme.successBg, textColor: theme.successText, leadingIcon: 'CircleCheck', leadingSize: 13, size: 11.5 }).svg}
  </g>`;
  y += 40;

  // 1. Unified Profile Identity Card (No mechanical 3-row tax form! Avatar left + Name/Desc right)
  const profH = 140;
  const fieldX = x + 104;
  const fieldW = colW - 124;
  const profileSvg = `<g>
    ${tx(x + 2, y + 13, '资料', { size: 12.5, weight: 600, fill: theme.textMuted })}
    ${tonalCard(x, y + 22, colW, profH, theme, 10)}

    <!-- Left 60px Editable Avatar Medallion -->
    ${agentMedallion(x + 22, y + 46, 60, theme, { showCamera: true })}
    ${tx(x + 52, y + 126, '点击更换', { size: 11, fill: theme.textFaint, anchor: 'middle' })}

    <!-- Right Name + Description Stack -->
    ${tx(fieldX, y + 42, '名称', { size: 12, weight: 500, fill: theme.textMuted })}
    ${fieldBox(fieldX, y + 49, fieldW, 32, theme)}
    ${tx(fieldX + 11, y + 69.5, '代码审查员', { size: 14, weight: 500, fill: theme.text })}

    ${tx(fieldX, y + 100, '描述', { size: 12, weight: 500, fill: theme.textMuted })}
    ${tx(fieldX + fieldW, y + 100, '33 / 255', { size: 11.5, fill: theme.textFaint, anchor: 'end', font: MONO })}
    ${fieldBox(fieldX, y + 107, fieldW, 38, theme)}
    ${tx(fieldX + 11, y + 130.5, '审查前端 PR 与架构边界，重点检查可访问性、状态流和性能回归。', { size: 13, fill: theme.text })}
  </g>`;
  y += 22 + profH + 20;

  // 2. Conversation Starters (Flat single-layer card with inset dividers — ZERO nested boxes!)
  const addStBtn = btn(0, 0, '添加建议', theme, {
    variant: 'ghost',
    h: 24,
    size: 12,
    px: 8,
    iconName: 'Plus',
    iconSize: 13,
  });
  const stCardY = y + 24;
  const stRowH = 52;
  const stCardH = stRowH * 2;
  const starters = [
    { idx: '1', title: '审查当前分支改动', prompt: '检查 git diff 的架构边界与潜在回归风险' },
    { idx: '2', title: '核对 design.md 规范', prompt: '检查描边、密度、对比度与术语一致性' },
  ];
  const startersSvg = `<g>
    ${tx(x + 2, y + 14, '对话开场建议', { size: 12.5, weight: 600, fill: theme.textMuted })}
    ${tx(x + 88, y + 14, '新建对话时显示 · 2 / 3', { size: 12, fill: theme.textFaint })}
    ${btn(x + colW - addStBtn.w, y - 2, '添加建议', theme, { variant: 'ghost', h: 24, size: 12, px: 8, iconName: 'Plus', iconSize: 13 }).svg}

    ${tonalCard(x, stCardY, colW, stCardH, theme, 10)}
    ${starters
      .map((s, i) => {
        const ry = stCardY + i * stRowH;
        return `${i > 0 ? hDiv(x + 16, ry, x + colW - 16, theme) : ''}
          <circle cx="${x + 28}" cy="${ry + 26}" r="10" fill="${t.raisedFill}" stroke="${t.fieldStroke}" stroke-opacity="${t.fieldStrokeOp}" stroke-width="0.75"/>
          ${tx(x + 28, ry + 30, s.idx, { size: 11.5, weight: 600, fill: theme.textMuted, anchor: 'middle', font: MONO })}
          ${tx(x + 50, ry + 22, s.title, { size: 13.5, weight: 500, fill: theme.text })}
          ${tx(x + 50, ry + 40, s.prompt, { size: 12, fill: theme.textMuted })}
          ${bIcon(x + colW - 32, ry + 19, 14, theme.textMuted, 'Pencil')}`;
      })
      .join('')}
  </g>`;
  y = stCardY + stCardH + 20;

  // 3. Execution Config Card (Clean tonal card + crisp elevated 280px controls)
  const selW = 280;
  const selX = x + colW - 16 - selW;
  const exCardY = y + 24;
  const exRowH = 48;
  const exCardH = exRowH * 4;

  const segY = exCardY + exRowH * 2 + 9;
  const segOptW = (selW - 6) / 4;
  const effortSvg = `<g>
    <rect x="${selX}" y="${segY}" width="${selW}" height="30" rx="7" fill="${t.fieldFill}" stroke="${t.fieldStroke}" stroke-opacity="${t.fieldStrokeOp}" stroke-width="0.8"/>
    ${['默认', '低', '中', '高']
      .map((lbl, idx) => {
        const ox = selX + 3 + idx * segOptW;
        const act = idx === 3;
        return `${act ? `<rect x="${ox}" y="${segY + 3}" width="${segOptW}" height="24" rx="5" fill="${t.raisedFill}" stroke="${t.raisedStroke}" stroke-opacity="${t.raisedStrokeOp}" stroke-width="0.8"/>` : ''}
          ${tx(ox + segOptW / 2, segY + 19.5, lbl, { size: 12, weight: act ? 600 : 400, fill: act ? theme.text : theme.textMuted, anchor: 'middle' })}`;
      })
      .join('')}
  </g>`;

  const execSvg = `<g>
    ${tx(x + 2, y + 14, '执行配置', { size: 12.5, weight: 600, fill: theme.textMuted })}
    ${tx(x + 64, y + 14, '未指定的选项沿用 Provider 的默认值', { size: 12, fill: theme.textFaint })}
    ${tonalCard(x, exCardY, colW, exCardH, theme, 10)}

    <!-- Provider -->
    ${tx(x + 18, exCardY + 29, 'Provider', { size: 14, weight: 500, fill: theme.text })}
    ${fieldBox(selX, exCardY + 8, selW, 32, theme)}
    ${claudeIcon(selX + 11, exCardY + 17, 14, theme.claude)}
    ${tx(selX + 32, exCardY + 28.5, 'Claude Code', { size: 13.5, weight: 500, fill: theme.text })}
    ${pill(selX + selW - 48, exCardY + 14, '本机', { h: 20, px: 7, rx: 4, bg: theme.successBg, textColor: theme.successText, size: 11 }).svg}
    ${hDiv(x + 16, exCardY + exRowH, x + colW - 16, theme)}

    <!-- Model -->
    ${tx(x + 18, exCardY + exRowH + 29, '模型', { size: 14, weight: 500, fill: theme.text })}
    ${fieldBox(selX, exCardY + exRowH + 8, selW, 32, theme)}
    ${tx(selX + 11, exCardY + exRowH + 28.5, 'claude-opus-4-6', { size: 13, fill: theme.text, font: MONO })}
    ${bIcon(selX + selW - 22, exCardY + exRowH + 18, 12, theme.textMuted, 'ChevronDown')}
    ${hDiv(x + 16, exCardY + exRowH * 2, x + colW - 16, theme)}

    <!-- Reasoning Effort -->
    ${tx(x + 18, exCardY + exRowH * 2 + 29, '推理强度', { size: 14, weight: 500, fill: theme.text })}
    ${effortSvg}
    ${hDiv(x + 16, exCardY + exRowH * 3, x + colW - 16, theme)}

    <!-- Permissions -->
    ${tx(x + 18, exCardY + exRowH * 3 + 29, '权限', { size: 14, weight: 500, fill: theme.text })}
    ${fieldBox(selX, exCardY + exRowH * 3 + 8, selW, 32, theme)}
    ${bIcon(selX + 10, exCardY + exRowH * 3 + 17, 14, theme.textMuted, 'ShieldCheck')}
    ${tx(selX + 30, exCardY + exRowH * 3 + 28.5, '自动编辑（命令需确认）', { size: 13, fill: theme.text })}
    ${bIcon(selX + selW - 22, exCardY + exRowH * 3 + 18, 12, theme.textMuted, 'ChevronDown')}
  </g>`;
  y = exCardY + exCardH + 20;

  // 4. Lifecycle Row (Restrained soft danger surface)
  const archBtn = btn(0, 0, '归档智能体', theme, {
    variant: 'danger',
    h: 30,
    size: 12.5,
    iconName: 'Archive',
    iconSize: 14,
  });
  const lifecycleSvg = `<g>
    ${tonalCard(x, y, colW, 60, theme, 10)}
    ${tx(x + 18, y + 26, '归档智能体', { size: 14, weight: 500, fill: theme.text })}
    ${tx(x + 18, y + 45, '归档后无法修改配置或发起对话，可随时从已归档列表恢复。', { size: 12, fill: theme.textMuted })}
    ${btn(x + colW - 16 - archBtn.w, y + 15, '归档智能体', theme, { variant: 'danger', h: 30, size: 12.5, iconName: 'Archive', iconSize: 14 }).svg}
  </g>`;

  return `${headSvg}${profileSvg}${startersSvg}${execSvg}${lifecycleSvg}`;
}

/**
 * ROW 2: Settings -> Skills (Tonal surfaces, semantic icon wells, inset dividers)
 */
function renderSkillsPane(cx, cy, cw, _ch, theme) {
  const t = tones(theme);
  const colW = 736;
  const x = cx + Math.round((cw - colW) / 2);
  let y = cy + 26;

  const headSvg = tx(x, y + 18, '技能', { size: 18, weight: 600, fill: theme.text });
  y += 44;

  const addBtn = btn(0, 0, '添加技能', theme, {
    variant: 'outline',
    h: 28,
    size: 12.5,
    iconName: 'Plus',
    iconSize: 14,
  });
  const assigned = [
    {
      name: 'verify-ui',
      desc: '在真实 Chromium 中按 design.md 验收项核对 Storybook 截图与交互',
      on: true,
    },
    {
      name: 'arch-boundary-check',
      desc: '核查前端五层依赖边界与 daemon 微服务模块单向依赖',
      on: true,
    },
    {
      name: 'copy-polish',
      desc: '检查界面中文术语、全角标点与中英文空格规范',
      on: false,
      paused: true,
    },
  ];
  const rowH = 66;
  const c1Y = y + 42;
  const c1H = rowH * assigned.length;

  const assignedSvg = `<g>
    ${tx(x + 2, y + 14, '已分配的技能', { size: 13.5, weight: 600, fill: theme.text })}
    ${tx(x + 2, y + 32, '关闭后将暂停使用，但仍保留分配关系。', { size: 12, fill: theme.textMuted })}
    ${btn(x + colW - addBtn.w, y + 6, '添加技能', theme, { variant: 'outline', h: 28, size: 12.5, iconName: 'Plus', iconSize: 14 }).svg}
    ${tonalCard(x, c1Y, colW, c1H, theme, 10)}
    ${assigned
      .map((s, i) => {
        const ry = c1Y + i * rowH;
        const pausedTag = s.paused
          ? pill(x + 68 + estW(s.name, 14, SANS, 500) + 8, ry + 13, '已暂停', {
              h: 19,
              px: 7,
              rx: 5,
              bg: t.chipFill,
              textColor: theme.textMuted,
              size: 11,
            }).svg
          : '';
        return `${i > 0 ? hDiv(x + 16, ry, x + colW - 16, theme) : ''}
          <rect x="${x + 16}" y="${ry + 15}" width="36" height="36" rx="8" fill="${s.on ? theme.accentBg : t.raisedFill}" stroke="${t.groupStroke}" stroke-opacity="${t.groupStrokeOp}" stroke-width="0.75"/>
          ${bIcon(x + 26, ry + 25, 16, s.on ? theme.accent : theme.textFaint, 'BookOpen')}
          ${tx(x + 68, ry + 28, s.name, { size: 14, weight: 500, fill: s.on ? theme.text : theme.textMuted })}
          ${pausedTag}
          ${tx(x + 68, ry + 48, s.desc, { size: 12, fill: theme.textMuted })}
          ${switchCtrl(x + colW - 88, ry + 23, s.on, theme)}
          ${bIcon(x + colW - 34, ry + 26, 15, theme.textMuted, 'Trash')}`;
      })
      .join('')}
  </g>`;

  y = c1Y + c1H + 28;
  const refBtn = btn(0, 0, '刷新', theme, {
    variant: 'outline',
    h: 28,
    size: 12.5,
    iconName: 'RefreshCw',
    iconSize: 14,
  });
  const inherited = [
    { name: 'git-commit-helper', path: '~/.claude/skills/git-commit-helper/SKILL.md', on: true },
    { name: 'frontend-design', path: '~/.claude/skills/frontend-design/SKILL.md', on: true },
  ];
  const c2Y = y + 42;
  const c2H = rowH * inherited.length;

  const inheritedSvg = `<g>
    ${tx(x + 2, y + 14, '从 Provider 继承', { size: 13.5, weight: 600, fill: theme.text })}
    ${tx(x + 2, y + 32, '来自本机的 Claude Code。关闭后的技能不会提供给此智能体使用。', { size: 12, fill: theme.textMuted })}
    ${btn(x + colW - refBtn.w, y + 6, '刷新', theme, { variant: 'outline', h: 28, size: 12.5, iconName: 'RefreshCw', iconSize: 14 }).svg}
    ${tonalCard(x, c2Y, colW, c2H, theme, 10)}
    ${inherited
      .map((s, i) => {
        const ry = c2Y + i * rowH;
        return `${i > 0 ? hDiv(x + 16, ry, x + colW - 16, theme) : ''}
          <rect x="${x + 16}" y="${ry + 15}" width="36" height="36" rx="8" fill="${t.raisedFill}" stroke="${t.groupStroke}" stroke-opacity="${t.groupStrokeOp}" stroke-width="0.75"/>
          ${claudeIcon(x + 26, ry + 25, 16, theme.claude)}
          ${tx(x + 68, ry + 28, s.name, { size: 14, weight: 500, fill: theme.text })}
          ${tx(x + 68, ry + 48, s.path, { size: 12, fill: theme.textMuted, font: MONO })}
          ${switchCtrl(x + colW - 56, ry + 23, s.on, theme)}`;
      })
      .join('')}
  </g>`;

  return `${headSvg}${assignedSvg}${inheritedSvg}`;
}

/**
 * ROW 3: Settings -> MCP (Managed by BatonAI + Inherited Local Provider MCP)
 */
function renderMcpPane(cx, cy, cw, _ch, theme) {
  const t = tones(theme);
  const colW = 736;
  const x = cx + Math.round((cw - colW) / 2);
  let y = cy + 26;

  const headSvg = tx(x, y + 18, 'MCP', { size: 18, weight: 600, fill: theme.text });
  y += 44;

  const addBtn = btn(0, 0, '添加 MCP 服务', theme, {
    variant: 'outline',
    h: 28,
    size: 12.5,
    iconName: 'Plus',
    iconSize: 14,
  });
  const managed = [
    {
      name: 'playwright-local',
      transport: 'STDIO',
      endpoint: 'npx -y @playwright/mcp@latest --headless',
      accent: true,
      icon: 'Terminal',
    },
    {
      name: 'figma-design-tokens',
      transport: 'HTTP',
      endpoint: 'http://127.0.0.1:3845/mcp',
      accent: false,
      icon: 'Link',
    },
  ];
  const rowH = 68;
  const c1Y = y + 36;
  const c1H = rowH * managed.length;

  const managedSvg = `<g>
    ${tx(x + 2, y + 18, '由 BatonAI 管理', { size: 13.5, weight: 600, fill: theme.text })}
    ${btn(x + colW - addBtn.w, y, '添加 MCP 服务', theme, { variant: 'outline', h: 28, size: 12.5, iconName: 'Plus', iconSize: 14 }).svg}
    ${tonalCard(x, c1Y, colW, c1H, theme, 10)}
    ${managed
      .map((m, i) => {
        const ry = c1Y + i * rowH;
        const badge = pill(x + 68 + estW(m.name, 14, SANS, 500) + 10, ry + 14, m.transport, {
          h: 19,
          px: 7,
          rx: 5,
          bg: m.accent ? t.mcpFill : t.chipFill,
          textColor: m.accent ? t.mcpText : theme.textMuted,
          size: 11,
          font: MONO,
        }).svg;
        return `${i > 0 ? hDiv(x + 16, ry, x + colW - 16, theme) : ''}
          <rect x="${x + 16}" y="${ry + 16}" width="36" height="36" rx="8" fill="${m.accent ? t.mcpFill : t.raisedFill}" stroke="${t.groupStroke}" stroke-opacity="${t.groupStrokeOp}" stroke-width="0.75"/>
          ${bIcon(x + 26, ry + 26, 16, m.accent ? t.mcpText : theme.textMuted, m.icon)}
          ${tx(x + 68, ry + 29, m.name, { size: 14, weight: 500, fill: theme.text })}
          ${badge}
          ${tx(x + 68, ry + 49, m.endpoint, { size: 12, fill: theme.textMuted, font: MONO })}
          ${bIcon(x + colW - 64, ry + 26, 15, theme.textMuted, 'Pencil')}
          ${bIcon(x + colW - 34, ry + 26, 15, theme.textMuted, 'Trash')}`;
      })
      .join('')}
  </g>`;

  y = c1Y + c1H + 28;
  const inherited = [
    {
      name: 'github',
      transport: 'STDIO',
      src: '~/.claude.json',
      status: '继承中',
      overridden: false,
    },
    {
      name: 'playwright-local',
      transport: 'STDIO',
      src: '~/.claude.json',
      status: '已覆盖',
      overridden: true,
    },
  ];
  const c2Y = y + 42;
  const c2H = rowH * inherited.length;

  const inheritedSvg = `<g>
    ${tx(x + 2, y + 14, '本机 Claude Code 继承', { size: 13.5, weight: 600, fill: theme.text })}
    ${tx(x + 2, y + 32, '只读预览本机 CLI 的全局 MCP，同名项将由上方 BatonAI 配置覆盖。', { size: 12, fill: theme.textMuted })}
    ${tonalCard(x, c2Y, colW, c2H, theme, 10)}
    ${inherited
      .map((m, i) => {
        const ry = c2Y + i * rowH;
        const stPill = pill(x + colW - 72, ry + 23, m.status, {
          h: 22,
          px: 8,
          rx: 6,
          bg: m.overridden ? theme.warningBg : t.chipFill,
          textColor: m.overridden ? theme.warningText : theme.textMuted,
          size: 11.5,
        }).svg;
        return `${i > 0 ? hDiv(x + 16, ry, x + colW - 16, theme) : ''}
          <g${m.overridden ? ' opacity="0.62"' : ''}>
            <rect x="${x + 16}" y="${ry + 16}" width="36" height="36" rx="8" fill="${t.raisedFill}" stroke="${t.groupStroke}" stroke-opacity="${t.groupStrokeOp}" stroke-width="0.75"/>
            ${bIcon(x + 26, ry + 26, 16, theme.textMuted, 'Terminal')}
            ${tx(x + 68, ry + 29, m.name, { size: 14, weight: 500, fill: m.overridden ? theme.textMuted : theme.text })}
            ${tx(x + 68, ry + 49, `${m.transport} · ${m.src}`, { size: 12, fill: theme.textMuted, font: MONO })}
          </g>
          ${stPill}`;
      })
      .join('')}
  </g>`;

  return `${headSvg}${managedSvg}${inheritedSvg}`;
}

/**
 * ROW 4: Settings -> Memory (Editorial Knowledge Workbench: 268px Semantic Navigator + 548px Document/Source Canvas)
 * Replaces cramped 3-column raw file tree + cold YAML dump with human-first knowledge browsing,
 * category filters, pinned MEMORY.md index, bottom-anchored Trash, and Document/Source dual-mode canvas.
 */
function renderMemoryPane(cx, cy, cw, ch, theme) {
  const t = tones(theme);
  const navW = 268;
  const docX = cx + navW;
  const docW = cw - navW; // 548
  const docHeadH = 56;
  const docFootH = 36;

  // Semantic category dot colors & Chinese display labels
  const catMeta = {
    feedback: { color: theme.accent, label: '反馈' },
    project: { color: t.mcpText, label: '项目' },
    reference: { color: theme.successText, label: '参考' },
  };

  // Inline code chip helper for editorial markdown rendering
  function inlineCode(x, y, text) {
    const w = estW(text, 12, MONO, 500) + 12;
    return {
      w,
      svg: `<g>
        <rect x="${x}" y="${y - 14}" width="${w}" height="20" rx="5" fill="${t.chipFill}"/>
        ${tx(x + 6, y - 0.5, text, { size: 12, weight: 500, fill: theme.text, font: MONO })}
      </g>`,
    };
  }

  // Category filter pills (全部 / 反馈 / 项目 / 参考)
  const filterItems = [
    { label: '全部', active: true },
    { label: '反馈', active: false },
    { label: '项目', active: false },
    { label: '参考', active: false },
  ];
  let fx = cx + 14;
  const filtersSvg = filterItems
    .map((f) => {
      const w = estW(f.label, 12, SANS, f.active ? 600 : 400) + 18;
      const out = f.active
        ? `<g>
            <rect x="${fx}" y="${cy + 92}" width="${w}" height="24" rx="6" fill="${t.raisedFill}" stroke="${t.raisedStroke}" stroke-opacity="${t.raisedStrokeOp}" stroke-width="0.8"/>
            ${tx(fx + w / 2, cy + 108, f.label, { size: 12, weight: 600, fill: theme.text, anchor: 'middle' })}
          </g>`
        : tx(fx + w / 2, cy + 108, f.label, { size: 12, fill: theme.textMuted, anchor: 'middle' });
      fx += w + 4;
      return out;
    })
    .join('');

  // 2-Line Semantic Memory Cards (Human title + category/subdir + slug + relative time)
  const memCards = [
    {
      title: 'PR 审查优先给出可执行修复方案',
      cat: 'feedback',
      sub: '反馈',
      slug: 'pr-review-style',
      time: '昨天',
      active: true,
    },
    {
      title: '描边统一使用 ring-shadow*',
      cat: 'feedback',
      sub: '反馈',
      slug: 'ring-shadow-rules',
      time: '3 天前',
      active: false,
    },
    {
      title: '前端五层单向依赖架构边界',
      cat: 'project',
      sub: '项目/general',
      slug: 'frontend-layers',
      time: '11/24',
      active: false,
    },
    {
      title: 'Daemon 模块间单向契约规范',
      cat: 'project',
      sub: '项目/batonai',
      slug: 'daemon-contracts',
      time: '11/22',
      active: false,
    },
    {
      title: 'Mac 14" 标尺与图标尺寸下限',
      cat: 'reference',
      sub: '参考',
      slug: 'mac14-scale-spec',
      time: '11/20',
      active: false,
    },
    {
      title: '对话流排队消息原地编辑约定',
      cat: 'reference',
      sub: '参考',
      slug: 'queued-messages',
      time: '11/18',
      active: false,
    },
  ];

  const listTop = cy + 198;
  const cardPitch = 62;
  const cardsSvg = memCards
    .map((m, idx) => {
      const ry = listTop + idx * cardPitch;
      const cm = catMeta[m.cat];
      const dotCol = cm.color;
      const subW = estW(m.sub, 11, SANS, m.active ? 500 : 400);
      const slugX = cx + 35 + subW + 5;
      const maxSlugW = cx + navW - 22 - estW(m.time, 11, SANS, 400) - 10 - slugX;
      let slugTxt = `· ${m.slug}`;
      while (slugTxt.length > 4 && estW(slugTxt, 11, MONO, 400) > maxSlugW) {
        slugTxt = `${slugTxt.slice(0, -2)}…`;
      }
      if (m.active) {
        return `<g>
          <rect x="${cx + 12}" y="${ry}" width="${navW - 24}" height="56" rx="8.5" fill="${t.raisedFill}" stroke="${t.raisedStroke}" stroke-opacity="${t.raisedStrokeOp}" stroke-width="0.85"/>
          <rect x="${cx + 13}" y="${ry + 13}" width="2.5" height="30" rx="1.25" fill="${theme.accent}"/>
          ${tx(cx + 24, ry + 23.5, m.title, { size: 12.5, weight: 600, fill: theme.text })}
          <circle cx="${cx + 27.5}" cy="${ry + 40.5}" r="3" fill="${dotCol}"/>
          ${tx(cx + 35, ry + 44, m.sub, { size: 11, weight: 500, fill: theme.textMuted })}
          ${tx(slugX, ry + 44, slugTxt, { size: 11, fill: theme.textFaint, font: MONO })}
          ${tx(cx + navW - 22, ry + 44, m.time, { size: 11, fill: theme.textFaint, anchor: 'end' })}
        </g>`;
      }
      return `<g>
        ${idx > 1 ? hDiv(cx + 22, ry - 3, cx + navW - 22, theme) : ''}
        ${tx(cx + 24, ry + 23.5, m.title, { size: 12.5, weight: 500, fill: theme.textSecondary })}
        <circle cx="${cx + 27.5}" cy="${ry + 40.5}" r="3" fill="${dotCol}" opacity="0.8"/>
        ${tx(cx + 35, ry + 44, m.sub, { size: 11, fill: theme.textMuted })}
        ${tx(slugX, ry + 44, slugTxt, { size: 11, fill: theme.textFaint, font: MONO })}
        ${tx(cx + navW - 22, ry + 44, m.time, { size: 11, fill: theme.textFaint, anchor: 'end' })}
      </g>`;
    })
    .join('');

  // Right Document Toolbar positioning (cleanly left of modal's top-right X at dx+dlgW-44)
  const closeDividerX = docX + docW - 55;
  const savedBadge = pill(0, 0, '已保存', {
    h: 26,
    px: 8,
    rx: 6,
    bg: theme.successBg,
    textColor: theme.successText,
    leadingIcon: 'CircleCheck',
    leadingSize: 12.5,
    size: 11.5,
  });
  const savedX = closeDividerX - 12 - savedBadge.w;
  const trashX = savedX - 28;
  const segX = trashX - 14 - 96;

  // Pure Markdown typography coordinates (no decorative cards, pills, or numbered circles)
  const padX = 34;
  const bx = docX + padX;
  const bw = docW - padX * 2; // 480

  const r1Y = cy + 216;
  const r2Y = cy + 246;
  const r3Y = cy + 276;

  const p2a = '凡描边使用硬 border，统一替换为';
  const codeRingX = bx + 20 + estW(p2a, 13.5, SANS, 400) + 5;
  const codeRing = inlineCode(codeRingX, r2Y, 'ring-shadow*');
  const p2bX = codeRingX + codeRing.w + 5;

  const p3a = '聚焦禁止出现';
  const codeOutlineX = bx + 20 + estW(p3a, 13.5, SANS, 400) + 5;
  const codeOutline = inlineCode(codeOutlineX, r3Y, 'outline');
  const p3b = '，状态写入须包裹于';
  const p3bX = codeOutlineX + codeOutline.w + 3;
  const codeMobxX = p3bX + estW(p3b, 13.5, SANS, 400) + 5;
  const codeMobx = inlineCode(codeMobxX, r3Y, 'runInAction');
  const p3cX = codeMobxX + codeMobx.w + 5;

  const u1Y = cy + 356;
  const u2Y = cy + 386;
  const u3Y = cy + 416;
  const bqY = cy + 454;

  return `<g>
    <!-- Left 268px Semantic Memory Navigator -->
    <rect x="${cx}" y="${cy}" width="${navW}" height="${ch}" fill="${t.groupFill}"/>
    ${vDiv(docX, cy, cy + ch, theme)}

    <!-- Navigator Header (Title + Count + List/Tree View Toggle + Copy + More) -->
    ${tx(cx + 16, cy + 32, '记忆', { size: 15, weight: 600, fill: theme.text })}
    ${pill(cx + 54, cy + 17, '12', { h: 20, px: 7, rx: 10, bg: t.raisedFill, borderColor: t.fieldStroke, borderOp: t.fieldStrokeOp, textColor: theme.textMuted, size: 11, font: MONO }).svg}
    <!-- Segmented View Toggle: Flat List (active) | Directory Tree -->
    <rect x="${cx + navW - 118}" y="${cy + 15}" width="50" height="24" rx="6" fill="${t.fieldFill}" stroke="${t.fieldStroke}" stroke-opacity="${t.fieldStrokeOp}" stroke-width="0.8"/>
    <rect x="${cx + navW - 116}" y="${cy + 17}" width="23" height="20" rx="4.5" fill="${t.raisedFill}" stroke="${t.raisedStroke}" stroke-opacity="${t.raisedStrokeOp}" stroke-width="0.75"/>
    ${bIcon(cx + navW - 110.5, cy + 21, 12, theme.text, 'List')}
    ${bIcon(cx + navW - 86.5, cy + 21, 12, theme.textMuted, 'Folder')}
    ${bIcon(cx + navW - 56, cy + 20, 14, theme.textMuted, 'Copy')}
    ${bIcon(cx + navW - 30, cy + 20, 14, theme.textMuted, 'Ellipsis')}

    <!-- Search Input -->
    ${fieldBox(cx + 14, cy + 52, navW - 28, 30, theme, { rx: 7 })}
    ${bIcon(cx + 24, cy + 60, 14, theme.textMuted, 'Search')}
    ${tx(cx + 44, cy + 71.5, '搜索记忆标题或内容…', { size: 12.5, fill: theme.textFaint })}

    <!-- Category Filter Pills -->
    ${filtersSvg}
    ${hDiv(cx + 14, cy + 124, cx + navW - 14, theme)}

    <!-- Pinned Auto Index Card (MEMORY.md) -->
    <rect x="${cx + 12}" y="${cy + 132}" width="${navW - 24}" height="36" rx="8" fill="${t.dark ? '#161b26' : '#eff2f6'}"/>
    ${bIcon(cx + 22, cy + 143, 14, theme.accent, 'BookOpen')}
    ${tx(cx + 42, cy + 154, 'MEMORY.md', { size: 12.5, weight: 500, fill: theme.text, font: MONO })}
    ${pill(cx + navW - 76, cy + 140, '自动索引', { h: 20, px: 7, rx: 5, bg: t.raisedFill, textColor: theme.textMuted, size: 11 }).svg}

    <!-- List Micro-Header -->
    ${tx(cx + 16, cy + 188, '最近记忆', { size: 11, weight: 600, fill: theme.textFaint })}
    ${tx(cx + navW - 16, cy + 188, '按更新时间', { size: 11, fill: theme.textFaint, anchor: 'end' })}

    <!-- 2-Line Semantic Memory Cards -->
    ${cardsSvg}

    <!-- Bottom Anchored Trash Row + Local Storage Footer -->
    ${hDiv(cx, cy + ch - 78, docX, theme)}
    ${bIcon(cx + 18, cy + ch - 65, 14, theme.textMuted, 'Trash')}
    ${tx(cx + 38, cy + ch - 53.5, '回收站', { size: 13, fill: theme.textSecondary })}
    ${pill(cx + navW - 52, cy + ch - 67, '1', { h: 19, px: 6.5, rx: 9.5, bg: t.chipFill, textColor: theme.textMuted, size: 11, font: MONO }).svg}
    ${bIcon(cx + navW - 28, cy + ch - 63, 12, theme.textFaint, 'ChevronRight')}

    ${hDiv(cx, cy + ch - docFootH, docX, theme)}
    ${bIcon(cx + 16, cy + ch - 24, 12.5, theme.textFaint, 'Lock')}
    ${tx(cx + 34, cy + ch - 13, '仅存储在此设备 · 共 3.4 KB', { size: 11.5, fill: theme.textFaint })}

    <!-- Right 548px Editorial Document / Source Canvas -->
    <rect x="${docX}" y="${cy}" width="${docW}" height="${ch}" fill="${theme.canvas}"/>
    ${hDiv(docX, cy + docHeadH, docX + docW, theme)}

    <!-- Top Breadcrumb + Dual-Mode Toolbar -->
    ${bIcon(docX + 22, cy + 21, 14, theme.accent, 'FileText')}
    ${tx(docX + 42, cy + 32.5, 'feedback / pr-review-style.md', { size: 12.5, weight: 500, fill: theme.textMuted, font: MONO })}

    <rect x="${segX}" y="${cy + 14}" width="96" height="28" rx="6.5" fill="${t.groupFill}" stroke="${t.groupStroke}" stroke-opacity="${t.groupStrokeOp}" stroke-width="0.8"/>
    <rect x="${segX + 3}" y="${cy + 17}" width="44" height="22" rx="4.5" fill="${t.raisedFill}" stroke="${t.raisedStroke}" stroke-opacity="${t.raisedStrokeOp}" stroke-width="0.8"/>
    ${tx(segX + 25, cy + 32, '文档', { size: 12, weight: 600, fill: theme.text, anchor: 'middle' })}
    ${tx(segX + 71, cy + 32, '源码', { size: 12, fill: theme.textMuted, anchor: 'middle' })}

    ${bIcon(trashX, cy + 20.5, 15, theme.textMuted, 'Trash')}
    ${pill(savedX, cy + 15, '已保存', { h: 26, px: 8, rx: 6, bg: theme.successBg, textColor: theme.successText, leadingIcon: 'CircleCheck', leadingSize: 12.5, size: 11.5 }).svg}
    <line x1="${closeDividerX}" y1="${cy + 19}" x2="${closeDividerX}" y2="${cy + 37}" stroke="${t.divColor}" stroke-opacity="${t.fieldStrokeOp}" stroke-width="1"/>

    <!-- Clean Markdown Document Body -->
    ${tx(bx, cy + 104, 'PR 审查结论优先给出可执行修复方案', { size: 19, weight: 600, fill: theme.text })}
    ${tx(bx, cy + 130, '先指出跨层依赖与视觉回归，再附带最小可执行改动建议。', { size: 13.5, fill: theme.textMuted })}
    ${hDiv(bx, cy + 150, bx + bw, theme)}

    <!-- H2: 审查原则 -->
    ${tx(bx, cy + 184, '审查原则', { size: 15, weight: 600, fill: theme.text })}

    ${tx(bx, r1Y, '1.', { size: 13.5, fill: theme.textFaint, font: MONO })}
    ${tx(bx + 20, r1Y, '审查意见保持克制直接，每条问题附带具体文件路径与行号。', { size: 13.5, fill: theme.textSecondary })}

    ${tx(bx, r2Y, '2.', { size: 13.5, fill: theme.textFaint, font: MONO })}
    ${tx(bx + 20, r2Y, p2a, { size: 13.5, fill: theme.textSecondary })}
    ${codeRing.svg}
    ${tx(p2bX, r2Y, '语义 token。', { size: 13.5, fill: theme.textSecondary })}

    ${tx(bx, r3Y, '3.', { size: 13.5, fill: theme.textFaint, font: MONO })}
    ${tx(bx + 20, r3Y, p3a, { size: 13.5, fill: theme.textSecondary })}
    ${codeOutline.svg}
    ${tx(p3bX, r3Y, p3b, { size: 13.5, fill: theme.textSecondary })}
    ${codeMobx.svg}
    ${tx(p3cX, r3Y, '内。', { size: 13.5, fill: theme.textSecondary })}

    <!-- H2: 推荐输出结构 -->
    ${tx(bx, cy + 324, '推荐输出结构', { size: 15, weight: 600, fill: theme.text })}

    <circle cx="${bx + 5}" cy="${u1Y - 4.5}" r="2.2" fill="${theme.textFaint}"/>
    ${tx(bx + 18, u1Y, '阻断问题：', { size: 13.5, weight: 600, fill: theme.text })}
    ${tx(bx + 86, u1Y, '跨层依赖违规、状态竞态、可访问性或安全边界问题。', { size: 13.5, fill: theme.textSecondary })}

    <circle cx="${bx + 5}" cy="${u2Y - 4.5}" r="2.2" fill="${theme.textFaint}"/>
    ${tx(bx + 18, u2Y, '建议优化：', { size: 13.5, weight: 600, fill: theme.text })}
    ${tx(bx + 86, u2Y, '视觉色深层次、ring-shadow 一致性与组件职责拆分。', { size: 13.5, fill: theme.textSecondary })}

    <circle cx="${bx + 5}" cy="${u3Y - 4.5}" r="2.2" fill="${theme.textFaint}"/>
    ${tx(bx + 18, u3Y, '验证缺口：', { size: 13.5, weight: 600, fill: theme.text })}
    ${tx(bx + 86, u3Y, '缺失的边界单测、typecheck 或 1:1 截图核对项。', { size: 13.5, fill: theme.textSecondary })}

    <!-- Standard Markdown Blockquote -->
    <rect x="${bx}" y="${bqY}" width="2.5" height="36" rx="1.25" fill="${t.divColor}" fill-opacity="0.22"/>
    ${tx(bx + 14, bqY + 15, '修改内容后按 ⌘S 保存；如需编辑 title、description 等 Frontmatter 字段，', { size: 12.5, fill: theme.textMuted })}
    ${tx(bx + 14, bqY + 33, '可切换至右上角「源码」模式。', { size: 12.5, fill: theme.textMuted })}

    <!-- Bottom Status & Capacity Bar -->
    <rect x="${docX}" y="${cy + ch - docFootH}" width="${docW}" height="${docFootH}" fill="${theme.sidebar}"/>
    ${hDiv(docX, cy + ch - docFootH, docX + docW, theme)}
    ${bIcon(docX + 20, cy + ch - 24.5, 13, theme.successText, 'CircleCheck')}
    ${tx(docX + 38, cy + ch - 13, 'YAML 元数据正常 · 快捷键 ⌘S 保存', { size: 11.5, fill: theme.textMuted })}
    ${tx(docX + docW - 76, cy + ch - 13, '318 B / 8 KB', { size: 11.5, fill: theme.textMuted, anchor: 'end', font: MONO })}
    <rect x="${docX + docW - 66}" y="${cy + ch - 20}" width="46" height="5" rx="2.5" fill="${t.chipFill}"/>
    <rect x="${docX + docW - 66}" y="${cy + ch - 20}" width="10" height="5" rx="2.5" fill="${theme.accent}"/>
  </g>`;
}

/**
 * Bottom Spec Row (Light left / Dark right)
 */
function renderAgentSpecRow(x, y, w, h, theme) {
  const colW = Math.floor((w - 16) / 2);
  const rx = x + colW + 16;

  const leftItems = [
    ['表面三阶色深', '画布 → 柔底分组卡（#f7f8fa / #1a1f2a）→ 清晰控件，彻底消除白框套白框'],
    ['纯左右结构', '详情页对齐 Task v3：左侧 44px 页头独立停在分隔线前，右侧 320px 检查器满高直通'],
    [
      '满高设置侧栏',
      '1024×765 弹窗采用 208px 满高导航（头像头卡 + 图标导航 + 强调色左条），零沉重顶栏',
    ],
    ['纯单列通用页', '移除右侧新对话预览侧栏；资料采用「左 60px 头像 + 右表单」非对称抬头卡'],
    ['零嵌套边框', '开场建议、技能、MCP 均使用单层柔底卡片 + 左右内缩 16px 发丝分隔线'],
    ['Mac 14" 标尺', '1440×900 基准 · 14/13/12/11px 字阶 · 20/16/14/12px 图标 · 32px 输入框'],
  ];

  const rightItems = [
    [
      'Hero 身份锚点',
      '58px 渐变微光头像徽章 + 22px 排印标题 + 一行状态/Provider/模型/权限元信息胶囊',
    ],
    ['编辑质感指令块', '柔底衬块 + 左侧 2.5px 强调色引导条 + 结构化标题加粗 + 底部丝滑渐隐展开'],
    ['有内容的摘要卡', 'MCP 与记忆摘要卡直接预览真实服务/记忆文件与更新时间，取代空洞计数块'],
    [
      '充实右侧检查器',
      '三段分层（属性 + 5 项配置总览快跳 + 底部设置与 ID 复制），彻底消除空白死区',
    ],
    [
      '语义色彩克制',
      '高对比中性主按钮 · 珊瑚橙 Claude 标 · 靛蓝 MCP 标 · 强调蓝仅用于开关/焦点/链接',
    ],
    ['Multica 上游对齐', '吸收 ObjectPage、顶对齐属性行（MUL-9233）、生命周期归档（MUL-10292）'],
  ];

  const renderLines = (bx, items) =>
    items
      .map(([k, v], i) => {
        const ly = y + 72 + i * 40;
        return `${tx(bx + 18, ly, k, { size: 12.5, weight: 600, fill: theme.text })}
          ${tx(bx + 140, ly, v, { size: 12, fill: theme.textMuted })}`;
      })
      .join('');

  return `<g>
    <rect x="${x}" y="${y}" width="${colW}" height="${h}" rx="10" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${tx(x + 18, y + 30, 'A. 视觉升级要点与 Mac 14" 尺寸标尺', { size: 15, weight: 600, fill: theme.text })}
    ${hDiv(x + 18, y + 46, x + colW - 18, theme)}
    ${renderLines(x, leftItems)}

    <rect x="${rx}" y="${y}" width="${colW}" height="${h}" rx="10" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${tx(rx + 18, y + 30, 'B. 信息层次重构与 Multica 源仓库对齐', { size: 15, weight: 600, fill: theme.text })}
    ${hDiv(rx + 18, y + 46, rx + colW - 18, theme)}
    ${renderLines(rx, rightItems)}
  </g>`;
}

function buildRow(rowIndex, label, subtitle, renderWindowFn) {
  const rowY = ROW_START_Y + rowIndex * ROW_PITCH;
  const y = rowY + 36;
  const lightRes = renderWindowFn(LIGHT, `clip-agentv2-r${rowIndex}-light`);
  const darkRes = renderWindowFn(DARK, `clip-agentv2-r${rowIndex}-dark`);
  const labelW = estW(label, 15, SANS, 700);

  return {
    clipDefs: `${lightRes.clipDef}\n${darkRes.clipDef}`,
    svg: `<g>
      ${tx(LIGHT_X, rowY + 16, label, { size: 15, weight: 700, fill: '#111418' })}
      ${tx(LIGHT_X + labelW + 20, rowY + 16, subtitle, { size: 13, fill: '#646e7c' })}
      ${tx(DARK_X, rowY + 16, `${label} · Dark`, { size: 15, weight: 700, fill: '#111418' })}
      <g transform="translate(${LIGHT_X} ${y})">${lightRes.svg}</g>
      <g transform="translate(${DARK_X} ${y})">${darkRes.svg}</g>
    </g>`,
  };
}

function renderDetailShell(theme, clipId) {
  return renderShell(theme, {
    activeRail: 'agents',
    tabs: [
      { title: '智能体', icon: 'bot', active: false },
      { title: '代码审查员', icon: 'bot', active: true },
    ],
    clipId,
    bodySvg: renderAgentDetailBody(theme),
  });
}

function renderDialogShell(theme, clipId, activeSec, rightFn) {
  const base = renderDetailShell(theme, clipId);
  const dlg = renderSettingsDialogOverlay(theme, activeSec, rightFn);
  return {
    clipDef: `${base.clipDef}\n${dlg.clipDef}`,
    svg: `${base.svg}${dlg.svg}`,
  };
}

function generate() {
  const rows = [
    buildRow(
      0,
      '01 · 智能体详情页（纯左右结构 · 760px 文档流 + 320px 满高检查器）',
      '对齐 Task v3 纯左右架构 · 58px 渐变头像徽章 + 元信息胶囊 · 柔底编辑质感指令块 · 实景 MCP/记忆预览卡 · 充实三段式属性检查器',
      (theme, clipId) => renderDetailShell(theme, clipId),
    ),
    buildRow(
      1,
      '02 · 设置弹窗 · 通用（1024×765 · 208px 满高侧栏 + 736px 纯单列）',
      'macOS/Linear 满高图标侧栏 · 非对称资料抬头卡 · 零嵌套平铺开场建议 · 三阶表面色深执行配置 · 克制生命周期行',
      (theme, clipId) => renderDialogShell(theme, clipId, 'general', renderGeneralPane),
    ),
    buildRow(
      2,
      '03 · 设置弹窗 · 技能（柔底单层分组 + 语义图标块）',
      '已分配技能开关与快删 · 本机 Claude Code 继承技能按项开关 · 左右内缩 16px 发丝分隔线',
      (theme, clipId) => renderDialogShell(theme, clipId, 'skills', renderSkillsPane),
    ),
    buildRow(
      3,
      '04 · 设置弹窗 · MCP（由 BatonAI 管理 + 本机继承只读预览）',
      '靛蓝语义微标区分 STDIO / HTTP · 本机全局配置只读透出 · 同名项以琥珀微标明示「已覆盖」',
      (theme, clipId) => renderDialogShell(theme, clipId, 'mcp', renderMcpPane),
    ),
    buildRow(
      4,
      '05 · 设置弹窗 · 记忆（268px 平铺/目录树双视图导航 + 548px 文档/源码双模工作台）',
      '默认平铺双行标题卡（副行标注子目录，顶栏支持一键切目录树）+ 置顶 MEMORY.md + 底栏回收站；右侧文档/源码双模与容量进度条',
      (theme, clipId) => renderDialogShell(theme, clipId, 'memory', renderMemoryPane),
    ),
  ];

  const badgeSpec = {
    h: 32,
    px: 14,
    rx: 8,
    bg: '#edf7fe',
    textColor: '#0369a1',
    size: 12.5,
    weight: 600,
  };
  const badgeText = 'v2 · 视觉精修版 · Mac 14" (1440×900)';
  const badgeMeasure = pill(0, 0, badgeText, badgeSpec);
  const badgeX = CANVAS_W - CANVAS_PAD - 22 - badgeMeasure.w;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${CANVAS_W}" height="${TOTAL_H}" viewBox="0 0 ${CANVAS_W} ${TOTAL_H}">
  <title>BatonAI Agent Config v2 — Refined Visual Craft, Mac 14" Scale (1440×900), Light &amp; Dark</title>
  <defs>
    <filter id="shadow-md-light" x="-20%" y="-20%" width="140%" height="160%">
      <feGaussianBlur stdDeviation="10"/>
    </filter>
    <filter id="shadow-lg-light" x="-20%" y="-20%" width="140%" height="160%">
      <feGaussianBlur stdDeviation="20"/>
    </filter>
    <filter id="shadow-md-dark" x="-20%" y="-20%" width="140%" height="160%">
      <feGaussianBlur stdDeviation="12"/>
    </filter>
    <filter id="shadow-lg-dark" x="-20%" y="-20%" width="140%" height="160%">
      <feGaussianBlur stdDeviation="22"/>
    </filter>
    <linearGradient id="agent-grad-light" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#e0f2fe"/>
      <stop offset="100%" stop-color="#eef2ff"/>
    </linearGradient>
    <linearGradient id="agent-grad-dark" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#14293d"/>
      <stop offset="100%" stop-color="#1b213a"/>
    </linearGradient>
    <linearGradient id="inst-tonal-fade-light" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#f7f8fa" stop-opacity="0"/>
      <stop offset="100%" stop-color="#f7f8fa" stop-opacity="1"/>
    </linearGradient>
    <linearGradient id="inst-tonal-fade-dark" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1a1f2a" stop-opacity="0"/>
      <stop offset="100%" stop-color="#1a1f2a" stop-opacity="1"/>
    </linearGradient>
    ${rows.map((r) => r.clipDefs).join('\n    ')}
  </defs>

  <!-- Artboard Backdrop -->
  <rect x="0" y="0" width="${CANVAS_W}" height="${TOTAL_H}" fill="#e6eaef"/>

  <!-- Top Board Title Banner -->
  <rect x="24" y="20" width="${CANVAS_W - 48}" height="86" rx="12" fill="#ffffff" stroke="#0f1720" stroke-opacity="0.08" stroke-width="1"/>
  ${tx(48, 54, 'BatonAI 智能体配置页 v2 · 视觉精修版 · Mac 14" 标尺（1440×900）', { size: 21, weight: 700, fill: '#111418' })}
  ${tx(48, 82, '三阶柔底表面色深 · 纯左右满高检查器 · 208px 满高图标设置侧栏 · 非对称资料抬头卡 · 零嵌套卡片 · 纯单列无右侧预览栏', { size: 13.5, fill: '#646e7c' })}
  ${pill(badgeX, 47, badgeText, badgeSpec).svg}

  ${rows.map((r) => r.svg).join('\n\n  ')}

  <!-- Bottom Spec Row -->
  ${renderAgentSpecRow(LIGHT_X, SPEC_Y, WIN_W, SPEC_H, LIGHT)}
  ${renderAgentSpecRow(DARK_X, SPEC_Y, WIN_W, SPEC_H, DARK)}
</svg>
`;

  fs.writeFileSync(OUT_FILE, svg, 'utf8');
  process.stdout.write(
    `Generated ${OUT_FILE} (${(svg.length / 1024).toFixed(1)} KB, ${CANVAS_W}x${TOTAL_H})\n`,
  );
}

generate();
