import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { batonIcon, renderAntigravityLogo, renderBatonIcon } from './baton-icons-svg.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '../..');
const OUT_DIR = SCRIPT_DIR;

const SANS = 'Inter, -apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif';
const MONO = 'SF Mono, Menlo, Monaco, monospace';

function extractPathD(relPath) {
  const raw = fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
  const match = raw.match(/\bd="([^"]+)"/);
  if (!match) {
    throw new Error(`Could not extract SVG path from ${relPath}`);
  }
  return match[1].replace(/\s+/g, ' ').trim();
}

const CLAUDE_PATH_D = extractPathD('packages/ui/src/icons/assets/claude.svg');
const OPENAI_PATH_D = extractPathD('packages/ui/src/icons/assets/openai-blossom-black.svg');

const LIGHT = {
  slug: 'light',
  shell: '#eef1f5',
  sidebar: '#f8f9fb',
  canvas: '#ffffff',
  popover: '#ffffff',
  codeBg: '#f8fafc',
  codeHeaderBg: '#f3f6fa',
  bubbleBg: '#f3f5f8',
  chipBg: '#f1f4f8',
  composerTray: '#f5f7fa',
  composerInner: '#ffffff',
  selection: '#0f1720',
  selectionOp: '0.048',
  selectionSoftOp: '0.034',
  hover: '#0f1720',
  hoverOp: '0.03',
  borderShell: '#0f1720',
  borderShellOp: '0.085',
  borderSubtle: '#0f1720',
  borderSubtleOp: '0.085',
  borderDivider: '#0f1720',
  borderDividerOp: '0.065',
  borderControl: '#0f1720',
  borderControlOp: '0.12',
  railLine: '#0f1720',
  railLineOp: '0.11',
  text: '#111418',
  textSecondary: '#333b47',
  textMuted: '#646e7c',
  textFaint: '#8b95a5',
  actionFill: '#111418',
  actionText: '#ffffff',
  accent: '#0369a1',
  accentBg: '#edf7fe',
  accentText: '#0369a1',
  successText: '#047857',
  successBg: '#e8f9f1',
  diffAddBg: '#ecfdf3',
  diffAddText: '#047857',
  diffDelBg: '#fef2f2',
  diffDelText: '#be123c',
  warnText: '#b45309',
  warnBg: '#fef8e6',
  warnBorder: '#f59e0b',
  dangerText: '#be123c',
  dangerBg: '#fff1f2',
  mcpBg: '#eef2ff',
  mcpText: '#4338ca',
  claude: '#D97757',
  openai: '#111418',
  antigravity: '#2563eb',
};

const DARK = {
  slug: 'dark',
  shell: '#08090c',
  sidebar: '#0f1117',
  canvas: '#151821',
  popover: '#1c212c',
  codeBg: '#10131a',
  codeHeaderBg: '#131720',
  bubbleBg: '#1b202b',
  chipBg: '#1e2431',
  composerTray: '#1b202b',
  composerInner: '#232937',
  selection: '#ffffff',
  selectionOp: '0.055',
  selectionSoftOp: '0.036',
  hover: '#ffffff',
  hoverOp: '0.032',
  borderShell: '#ffffff',
  borderShellOp: '0.1',
  borderSubtle: '#ffffff',
  borderSubtleOp: '0.09',
  borderDivider: '#ffffff',
  borderDividerOp: '0.075',
  borderControl: '#ffffff',
  borderControlOp: '0.14',
  railLine: '#ffffff',
  railLineOp: '0.12',
  text: '#eef1f6',
  textSecondary: '#c6cdd9',
  textMuted: '#8b94a3',
  textFaint: '#646d7d',
  actionFill: '#eef1f6',
  actionText: '#0b0d11',
  accent: '#38bdf8',
  accentBg: '#132030',
  accentText: '#7dd3fc',
  successText: '#6ee7b7',
  successBg: '#10261e',
  diffAddBg: '#10261e',
  diffAddText: '#6ee7b7',
  diffDelBg: '#29151b',
  diffDelText: '#fda4af',
  warnText: '#fbbf24',
  warnBg: '#261e12',
  warnBorder: '#f59e0b',
  dangerText: '#fda4af',
  dangerBg: '#271519',
  mcpBg: '#1a1c34',
  mcpText: '#a5b4fc',
  claude: '#D97757',
  openai: '#eef1f6',
  antigravity: '#60a5fa',
};

const ICONS = {
  sparkle: batonIcon('Sparkle'),
  terminal: batonIcon('Terminal'),
  wrench: batonIcon('Wrench'),
  fileText: batonIcon('FileText'),
  fileCode: batonIcon('FileCode'),
  search: batonIcon('Search'),
  link: batonIcon('Link'),
  shapes: batonIcon('Shapes'),
  gitDiff: batonIcon('GitDiff'),
  gitFork: batonIcon('GitFork'),
  gitBranch: batonIcon('GitBranch'),
  gitPr: batonIcon('GitPullRequest'),
  layers: batonIcon('Layers'),
  shieldWarn: batonIcon('ShieldWarning'),
  shieldCheck: batonIcon('ShieldCheck'),
  question: batonIcon('Question'),
  check: batonIcon('Check', { strokeWidth: 2.3 }),
  copy: batonIcon('Copy'),
  quote: batonIcon('Quote'),
  chevRight: batonIcon('ChevronRight'),
  chevDown: batonIcon('ChevronDown'),
  arrowUpRight: batonIcon('ArrowUpRight'),
  arrowUpLeft: batonIcon('ArrowUpRight', { mirrored: true }),
  panelRight: batonIcon('PanelRightOpen'),
  ellipsis: batonIcon('Ellipsis'),
  bot: batonIcon('Bot'),
  messageSquare: batonIcon('MessageSquare'),
  loader: batonIcon('LoaderCircle'),
  alert: batonIcon('CircleAlert'),
  refresh: batonIcon('RefreshCw'),
  plus: batonIcon('Plus'),
  arrowUp: batonIcon('ArrowUp', { strokeWidth: 2.2 }),
  folder: batonIcon('Folder'),
  eye: batonIcon('Eye'),
  listChecks: batonIcon('ListChecks'),
  play: batonIcon('Play', { weight: 'fill' }),
};

function esc(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function tx(x, y, content, opts = {}) {
  const {
    fill = '#eef1f6',
    size = 12,
    weight = 400,
    font = SANS,
    anchor = 'start',
    opacity,
  } = opts;
  const op = opacity !== undefined ? ` fill-opacity="${opacity}"` : '';
  return `<text x="${x}" y="${y}" fill="${fill}"${op} font-family="${font}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${esc(content)}</text>`;
}

function ic(x, y, size, color, descriptor, opacity) {
  return renderBatonIcon(x, y, size, color, descriptor, opacity);
}

function claudeLogo(x, y, size, fill = '#D97757', opacity = 1) {
  const scale = size / 24;
  const op = opacity < 1 ? ` fill-opacity="${opacity}"` : '';
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(5)})"><path fill="${fill}"${op} d="${CLAUDE_PATH_D}"/></g>`;
}

function openaiLogo(x, y, size, fill, opacity = 1) {
  const scale = size / 358;
  const op = opacity < 1 ? ` fill-opacity="${opacity}"` : '';
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(5)}) translate(-179 -179)"><path fill="${fill}"${op} d="${OPENAI_PATH_D}"/></g>`;
}

function hline(x1, y, x2, theme, opOverride) {
  return `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${theme.borderDivider}" stroke-opacity="${opOverride ?? theme.borderDividerOp}" stroke-width="1"/>`;
}

function ringRect(x, y, w, h, rx, fill, theme, kind = 'divider', fillOp) {
  const stroke =
    kind === 'control'
      ? theme.borderControl
      : kind === 'shell'
        ? theme.borderShell
        : kind === 'warn'
          ? theme.warnBorder
          : theme.borderDivider;
  const strokeOp =
    kind === 'control'
      ? theme.borderControlOp
      : kind === 'shell'
        ? theme.borderShellOp
        : kind === 'warn'
          ? '0.36'
          : theme.borderDividerOp;
  const fOp = fillOp !== undefined ? ` fill-opacity="${fillOp}"` : '';
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"${fOp} stroke="${stroke}" stroke-opacity="${strokeOp}" stroke-width="0.7"/>`;
}

function buildDefs() {
  return `
    <filter id="cs-shadow-sm-light" x="-45%" y="-45%" width="190%" height="190%">
      <feGaussianBlur stdDeviation="6"/>
    </filter>
    <filter id="cs-shadow-sm-dark" x="-45%" y="-45%" width="190%" height="190%">
      <feGaussianBlur stdDeviation="7"/>
    </filter>
    <filter id="cs-shadow-key-light" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="2"/>
    </filter>
    <filter id="cs-shadow-key-dark" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="2.4"/>
    </filter>
    <filter id="cs-shadow-tray-light" x="-20%" y="-45%" width="140%" height="190%">
      <feGaussianBlur stdDeviation="7"/>
    </filter>
    <filter id="cs-shadow-tray-dark" x="-20%" y="-45%" width="140%" height="190%">
      <feGaussianBlur stdDeviation="8"/>
    </filter>
  `;
}

function renderFloatingSurface(x, y, w, h, rx, theme) {
  const isDark = theme.slug === 'dark';
  const sc = isDark ? '#000000' : '#0f1720';
  const ambOp = isDark ? '0.46' : '0.11';
  const keyOp = isDark ? '0.28' : '0.055';
  const ambFilter = isDark ? 'cs-shadow-sm-dark' : 'cs-shadow-sm-light';
  const keyFilter = isDark ? 'cs-shadow-key-dark' : 'cs-shadow-key-light';
  const strokeOp = isDark ? '0.12' : '0.09';
  return `
    <rect x="${x}" y="${y + 4.5}" width="${w}" height="${h}" rx="${rx}" fill="${sc}" fill-opacity="${ambOp}" filter="url(#${ambFilter})"/>
    <rect x="${x}" y="${y + 1.2}" width="${w}" height="${h}" rx="${rx}" fill="${sc}" fill-opacity="${keyOp}" filter="url(#${keyFilter})"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${theme.popover}" stroke="${theme.borderControl}" stroke-opacity="${strokeOp}" stroke-width="0.65"/>
  `;
}

function renderBadgePill(rightX, y, label, bg, fg, theme) {
  const w = Math.round(label.length * 6.1 + 16);
  const x = rightX - w;
  return `
    <rect x="${x}" y="${y}" width="${w}" height="18" rx="9" fill="${bg}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.6"/>
    ${tx(x + w / 2, y + 12.5, label, { fill: fg, size: 9.5, weight: 600, font: MONO, anchor: 'middle' })}
  `;
}

function renderCardFrame(id, x, y, w, h, title, badge, theme) {
  return `
    <g id="${id}">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.8"/>
      ${tx(x + 18, y + 25, title, { fill: theme.text, size: 13, weight: 600 })}
      ${renderBadgePill(x + w - 16, y + 11, badge, theme.accentBg, theme.accentText, theme)}
      ${hline(x, y + 39, x + w, theme)}
  `;
}

function renderKindBadge(x, y, letter, kind, theme) {
  const map = {
    M: { bg: theme.accentBg, fg: theme.accentText },
    A: { bg: theme.successBg, fg: theme.successText },
    D: { bg: theme.dangerBg, fg: theme.dangerText },
    R: { bg: theme.warnBg, fg: theme.warnText },
  };
  const style = map[kind] ?? map.M;
  return `
    <rect x="${x}" y="${y}" width="15" height="15" rx="4" fill="${style.bg}"/>
    ${tx(x + 7.5, y + 11, letter, { fill: style.fg, size: 9.5, weight: 600, font: MONO, anchor: 'middle' })}
  `;
}

function renderInlineCode(x, y, codeText, theme) {
  const w = Math.round(codeText.length * 7.1 + 10);
  return {
    w,
    svg: `
      <rect x="${x}" y="${y - 11.5}" width="${w}" height="16" rx="4" fill="${theme.chipBg}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.6"/>
      ${tx(x + 5, y, codeText, { fill: theme.text, size: 11.5, font: MONO })}
    `,
  };
}

// ============================================================================
// SECTION A · HERO FULL-COLUMN SHOWCASE (Completed Turn + Live Streaming Turn)
// ============================================================================
function renderHeroShowcase(x, y, w, h, theme) {
  const colX = x + 44;
  const colW = 720;
  const resX = colX + colW + 44;
  const resW = 248;
  const railTickX = x + w - 18;
  const isDark = theme.slug === 'dark';
  const trayFilter = isDark ? 'cs-shadow-tray-dark' : 'cs-shadow-tray-light';
  const trayShadowOp = isDark ? '0.38' : '0.085';

  const c1 = renderInlineCode(colX + 202, y + 236, 'preservePosition', theme);

  return `
    <g id="00_整窗对话流实景_${theme.slug}">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="0.9"/>

      <!-- 40px Conversation Page Header (T3 Breadcrumb: Project / Parent Thread / Active Thread) -->
      <rect x="${x + 18}" y="${y + 11}" width="18" height="18" rx="4.5" fill="${isDark ? '#1e293b' : '#e0f2fe'}"/>
      ${tx(x + 27, y + 23.2, 'NM', { fill: isDark ? '#93c5fd' : '#0369a1', size: 8.5, weight: 700, font: MONO, anchor: 'middle' })}
      ${tx(x + 44, y + 24.5, 'new-multica', { fill: theme.textMuted, size: 12.5 })}
      ${tx(x + 123, y + 24.5, '/', { fill: theme.textMuted, size: 12.5, opacity: '0.45' })}
      <rect x="${x + 133}" y="${y + 9.5}" width="208" height="21" rx="5" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
      ${tx(x + 140, y + 24.5, 'Main conversation GUI alignment', { fill: theme.textMuted, size: 12.5 })}
      ${tx(x + 349, y + 24.5, '/', { fill: theme.textMuted, size: 12.5, opacity: '0.45' })}
      ${tx(x + 361, y + 24.5, 'Refactor assistant work timeline & diff rendering', { fill: theme.text, size: 13, weight: 600 })}
      <rect x="${x + w - 166}" y="${y + 10.5}" width="84" height="19" rx="5" fill="${theme.chipBg}"/>
      ${claudeLogo(x + w - 159, y + 14, 12, theme.claude)}
      ${tx(x + w - 143, y + 23.5, 'Claude 4.6', { fill: theme.textMuted, size: 10.5, weight: 500 })}
      ${ic(x + w - 62, y + 13, 14, theme.textMuted, ICONS.ellipsis)}
      ${ic(x + w - 36, y + 13, 14, theme.textMuted, ICONS.panelRight)}
      ${hline(x, y + 40, x + w, theme)}

      <!-- T3-Style In-Stream Origin Pill Divider (TimelineSystemDivider inside 720px lane, NO sticky sub-bar) -->
      <line x1="${colX}" y1="${y + 62}" x2="${colX + 188}" y2="${y + 62}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${ringRect(colX + 196, y + 50, 328, 24, 12, theme.canvas, theme, 'control')}
      ${ic(colX + 208, y + 56, 12, theme.textMuted, ICONS.gitFork)}
      ${tx(colX + 226, y + 66, 'Forked from', { fill: theme.textSecondary, size: 11.5, weight: 500 })}
      ${tx(colX + 300, y + 66, '·  Main conversation GUI alignment', { fill: theme.textMuted, size: 11.5, opacity: '0.8' })}
      <line x1="${colX + 532}" y1="${y + 62}" x2="${colX + colW}" y2="${y + 62}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <!-- TURN 01: Completed Turn (Collapsed Single-Line Work Summary + Visible Subagent + Final Reply) -->
      <g id="回合01_已完成默认折叠态_${theme.slug}">
        <!-- Right-aligned User Bubble -->
        <rect x="${colX + 196}" y="${y + 86}" width="524" height="58" rx="12" fill="${theme.bubbleBg}"/>
        <line x1="${colX + 210}" y1="${y + 96}" x2="${colX + 210}" y2="${y + 110}" stroke="${theme.textMuted}" stroke-opacity="0.45" stroke-width="2" stroke-linecap="round"/>
        ${tx(colX + 218, y + 107, 'Keep intermediate reasoning and tool logs compact on completed turns', { fill: theme.textMuted, size: 11.5 })}
        ${tx(colX + 210, y + 131, 'Audit scroll anchoring in', { fill: theme.text, size: 13.5 })}
        ${ic(colX + 372, y + 120, 12, theme.accent, ICONS.fileCode)}
        ${tx(colX + 388, y + 131, 'conversation-turn-panel.tsx', { fill: theme.accent, size: 12.5, font: MONO, weight: 500 })}
        ${tx(colX + 602, y + 131, 'and subagents.', { fill: theme.text, size: 13.5 })}

        <!-- NEW Single-Line Quiet Work Toggle (NO full-width horizontal divider) -->
        <rect x="${colX - 6}" y="${y + 154}" width="432" height="24" rx="6" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
        ${tx(colX + 2, y + 170, 'Worked for 48s', { fill: theme.textSecondary, size: 12, weight: 500 })}
        ${tx(colX + 94, y + 170, '·', { fill: theme.textFaint, size: 12 })}
        ${tx(colX + 104, y + 170, 'Edited 2 files', { fill: theme.textMuted, size: 12 })}
        ${tx(colX + 185, y + 170, '+42', { fill: theme.diffAddText, size: 11.5, font: MONO, weight: 600 })}
        ${tx(colX + 214, y + 170, '-11', { fill: theme.diffDelText, size: 11.5, font: MONO, weight: 600 })}
        ${tx(colX + 240, y + 170, '·  3 commands  ·  4 reads', { fill: theme.textMuted, size: 12 })}
        ${ic(colX + 404, y + 160, 12, theme.textMuted, ICONS.chevRight)}

        <!-- Subagent Delegation Card (Stays visible outside collapsed work toggle) -->
        ${ringRect(colX, y + 185, colW, 34, 8, theme.sidebar, theme, 'divider')}
        <rect x="${colX + 10}" y="${y + 192}" width="20" height="20" rx="5" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.6"/>
        ${openaiLogo(colX + 13.5, y + 195.5, 13, theme.openai)}
        <circle cx="${colX + 29}" cy="${y + 211}" r="3.2" fill="${theme.successText}" stroke="${theme.sidebar}" stroke-width="1.2"/>
        ${tx(colX + 38, y + 206, 'Verify virtualizer height measurement', { fill: theme.text, size: 12, weight: 500 })}
        ${tx(colX + 266, y + 206, '·  Checked 120-turn dynamic resize without drift', { fill: theme.textMuted, size: 12 })}
        ${tx(colX + colW - 26, y + 206, 'Done · 19s', { fill: theme.successText, size: 11, font: MONO, anchor: 'end' })}
        ${ic(colX + colW - 20, y + 196, 12, theme.textMuted, ICONS.chevRight)}

        <!-- Final Reply Prose (14px / 22.75px) + Turn Actions Footer -->
        ${tx(colX, y + 236, 'Updated work toggling to call', { fill: theme.text, size: 14 })}
        ${c1.svg}
        ${tx(colX + 202 + c1.w + 8, y + 236, 'before collapsing intermediate rows so the viewport stays locked.', { fill: theme.text, size: 14 })}
        ${tx(colX, y + 256, 'Today 13:25', { fill: theme.textFaint, size: 11, font: MONO })}
        ${ic(colX + 78, y + 246.5, 12, theme.textMuted, ICONS.copy)}
        ${ic(colX + 98, y + 246.5, 12, theme.textMuted, ICONS.gitFork)}
      </g>

      <!-- TURN 02: Active Streaming Turn (24px whitespace gap, live left rail, auto-collapsed thought + live bash tail) -->
      <g id="回合02_运行中流式展开态_${theme.slug}">
        <rect x="${colX + 278}" y="${y + 274}" width="442" height="36" rx="12" fill="${theme.bubbleBg}"/>
        ${tx(colX + 292, y + 296.5, 'Now wire tool input previews and run the transcript unit tests.', { fill: theme.text, size: 13.5 })}

        <!-- Live Vertical Work Rail -->
        <line x1="${colX + 7}" y1="${y + 322}" x2="${colX + 7}" y2="${y + 462}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>

        <!-- Step 1: Completed Thought (auto-collapsed to 1 quiet line) -->
        ${ic(colX + 18, y + 322, 12.5, theme.textMuted, ICONS.sparkle)}
        ${tx(colX + 36, y + 332.5, 'Thought', { fill: theme.textMuted, size: 12, weight: 500 })}
        ${tx(colX + 90, y + 332.5, 'Extract primary path, search query, and MCP server from Item.input…', { fill: theme.textMuted, size: 12 })}
        ${tx(colX + colW - 18, y + 332.5, '1.4s', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
        ${ic(colX + colW - 13, y + 322.5, 11.5, theme.textMuted, ICONS.chevRight)}

        <!-- Step 2: Batched Explore Row -->
        ${ic(colX + 18, y + 346, 12.5, theme.textMuted, ICONS.fileText)}
        ${tx(colX + 36, y + 356.5, 'Read', { fill: theme.text, size: 12, weight: 500 })}
        ${tx(colX + 72, y + 356.5, 'conversation-tool-entry.tsx, conversation-tool-details.tsx', { fill: theme.textMuted, size: 12, font: MONO })}
        ${tx(colX + colW - 18, y + 356.5, '2 files', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
        ${ic(colX + colW - 13, y + 346.5, 11.5, theme.textMuted, ICONS.chevRight)}

        <!-- Step 3: Code Modification Row -->
        ${renderKindBadge(colX + 17, y + 369, 'M', 'M', theme)}
        ${tx(colX + 38, y + 380.5, 'packages/features/.../transcript/conversation-tool-entry.tsx', { fill: theme.text, size: 12, font: MONO })}
        ${tx(colX + colW - 52, y + 380.5, '+28', { fill: theme.diffAddText, size: 11, font: MONO, weight: 600, anchor: 'end' })}
        ${tx(colX + colW - 28, y + 380.5, '-9', { fill: theme.diffDelText, size: 11, font: MONO, weight: 600, anchor: 'end' })}
        ${ic(colX + colW - 13, y + 370.5, 11.5, theme.textMuted, ICONS.chevRight)}

        <!-- Step 4: Active Streaming Bash with 3-Line Live Tail -->
        <circle cx="${colX + 24}" cy="${y + 400}" r="3.5" fill="${theme.accent}"/>
        ${tx(colX + 36, y + 404, 'pnpm --filter @batonai/ui test conversation-tool', { fill: theme.text, size: 12, font: MONO, weight: 500 })}
        ${tx(colX + colW, y + 404, 'Running · 2.4s', { fill: theme.accent, size: 11, font: MONO, weight: 500, anchor: 'end' })}

        ${ringRect(colX + 36, y + 412, colW - 36, 52, 7, theme.codeBg, theme, 'divider')}
        ${tx(colX + 46, y + 427, 'RUN  v3.0.5  packages/ui', { fill: theme.textFaint, size: 11, font: MONO })}
        ${tx(colX + 46, y + 442, '✓ conversation-file-change-entry.test.tsx (4 tests) 118ms', { fill: theme.successText, size: 11, font: MONO })}
        ${tx(colX + 46, y + 457, '› running conversation-tool-details.test.tsx…', { fill: theme.textMuted, size: 11, font: MONO })}
      </g>

      <!-- Bottom Compact Running Composer Bar -->
      <rect x="${colX}" y="${y + 480}" width="${colW}" height="46" rx="14" fill="${theme.shadowColor ?? '#000'}" fill-opacity="${trayShadowOp}" filter="url(#${trayFilter})"/>
      ${ringRect(colX, y + 478, colW, 46, 14, theme.composerInner, theme, 'control')}
      ${tx(colX + 16, y + 505, 'Send a message to steer or queue for next turn…', { fill: theme.textMuted, size: 13, opacity: '0.8' })}
      <circle cx="${colX + colW - 23}" cy="${y + 501}" r="13" fill="${theme.actionFill}"/>
      <rect x="${colX + colW - 27.5}" y="${y + 496.5}" width="9" height="9" rx="1.8" fill="${theme.actionText}"/>

      <!-- Right Reserved 248px Resource Overview Card -->
      <g id="右栏资源浮框_248px_${theme.slug}">
        ${ringRect(resX, y + 86, resW, 138, 10, theme.sidebar, theme, 'divider')}
        ${ic(resX + 12, y + 98, 13, theme.textMuted, ICONS.gitDiff)}
        ${tx(resX + 30, y + 109, 'Changes', { fill: theme.text, size: 12, weight: 600 })}
        ${tx(resX + 84, y + 109, '3', { fill: theme.textMuted, size: 11, font: MONO })}
        ${tx(resX + resW - 12, y + 109, '+70  -20', { fill: theme.diffAddText, size: 11, font: MONO, anchor: 'end' })}
        ${hline(resX, y + 119, resX + resW, theme)}

        ${renderKindBadge(resX + 12, y + 128, 'M', 'M', theme)}
        ${tx(resX + 33, y + 139.5, 'conversation-turn-panel.tsx', { fill: theme.text, size: 11, font: MONO })}
        ${renderKindBadge(resX + 12, y + 150, 'M', 'M', theme)}
        ${tx(resX + 33, y + 161.5, 'conversation-tool-entry.tsx', { fill: theme.text, size: 11, font: MONO })}
        ${renderKindBadge(resX + 12, y + 172, 'A', 'A', theme)}
        ${tx(resX + 33, y + 183.5, 'tool-input-summary.ts', { fill: theme.text, size: 11, font: MONO })}
        ${hline(resX, y + 195, resX + resW, theme)}
        ${ic(resX + 12, y + 203.5, 12.5, theme.successText, ICONS.gitPr)}
        ${tx(resX + 30, y + 214, 'PR #83 · Open', { fill: theme.textSecondary, size: 11.5, weight: 500 })}
        ${ic(resX + resW - 22, y + 204, 12, theme.textMuted, ICONS.arrowUpRight)}
      </g>

      <!-- Right-Edge Turn Navigator Ticks + Hover Preview -->
      <g id="右边缘回合刻度轨_${theme.slug}">
        <rect x="${railTickX - 8}" y="${y + 124}" width="10" height="2" rx="1" fill="${theme.textMuted}" fill-opacity="0.35"/>
        <rect x="${railTickX - 8}" y="${y + 138}" width="10" height="2" rx="1" fill="${theme.textMuted}" fill-opacity="0.35"/>
        <rect x="${railTickX - 12}" y="${y + 152}" width="14" height="2.4" rx="1.2" fill="${theme.text}"/>
        <rect x="${railTickX - 8}" y="${y + 166}" width="10" height="2" rx="1" fill="${theme.accent}"/>
        ${renderFloatingSurface(railTickX - 216, y + 244, 198, 42, 8, theme)}
        ${tx(railTickX - 205, y + 261, 'Turn 3 · Audit scroll anchoring', { fill: theme.text, size: 11, weight: 600 })}
        ${tx(railTickX - 205, y + 276, 'Worked for 48s · Edited 2 files', { fill: theme.textMuted, size: 10.5 })}
      </g>
    </g>
  `;
}

// ============================================================================
// CARD 01 · THINKING (REASONING) UI — 3 LIFECYCLE STATES
// ============================================================================
function renderCard01Thinking(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;
  const railX = ix + 7;
  const c1 = renderInlineCode(ix + 128, y + 301, 'Item.input', theme);
  const c2 = renderInlineCode(ix + 300, y + 322, 'CodeBlock', theme);

  return `
    ${renderCardFrame('01_Thinking思考三态规范', x, y, w, h, '01 · Thinking UI (Reasoning Lifecycle)', 'SPARKLE · 13PX PROSE', theme)}

      <!-- State A: Streaming (in_progress) -->
      ${tx(ix, y + 58, 'A · STREAMING (IN_PROGRESS — 2-LINE LIVE WINDOW, AUTO-COLLAPSES ON NEXT STEP)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${y + 68}" x2="${railX}" y2="${y + 144}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>
      ${ic(ix + 18, y + 71, 13, theme.accent, ICONS.sparkle)}
      ${tx(ix + 36, y + 82, 'Thinking…', { fill: theme.text, size: 12, weight: 500 })}
      ${tx(ix + 102, y + 82, 'Checking virtualizer dynamic height measurement', { fill: theme.textMuted, size: 12 })}
      ${tx(ix + iw, y + 82, '2.8s', { fill: theme.accent, size: 11, font: MONO, anchor: 'end' })}

      ${tx(ix + 36, y + 105, 'When a user expands a single tool row inside a completed turn, TanStack Virtual', { fill: theme.textMuted, size: 12.5 })}
      ${tx(ix + 36, y + 124, 're-measures the turn container via ResizeObserver without resetting scrollTop…', { fill: theme.textMuted, size: 12.5, opacity: '0.82' })}

      ${hline(ix, y + 156, ix + iw, theme)}

      <!-- State B: Completed & Collapsed (Default 1-line inside timeline) -->
      ${tx(ix, y + 175, 'B · COMPLETED · COLLAPSED (1-LINE EXTRACTED SUMMARY · QUIETER THAN TOOLS)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      <rect x="${ix + 12}" y="${y + 185}" width="${iw - 12}" height="25" rx="6" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
      <line x1="${railX}" y1="${y + 184}" x2="${railX}" y2="${y + 212}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>
      ${ic(ix + 18, y + 191, 13, theme.textMuted, ICONS.sparkle)}
      ${tx(ix + 36, y + 202, 'Thought', { fill: theme.textMuted, size: 12, weight: 500 })}
      ${tx(ix + 90, y + 202, 'Trace how ConversationToolEntry maps Item.input to subtitle…', { fill: theme.textMuted, size: 12 })}
      ${tx(ix + iw - 18, y + 202, '1.9s', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 191.5, 12, theme.textMuted, ICONS.chevRight)}

      ${hline(ix, y + 224, ix + iw, theme)}

      <!-- State C: Completed & Expanded (13px Natural Markdown Prose — NEVER CodeBlock) -->
      ${tx(ix, y + 243, 'C · COMPLETED · EXPANDED (13PX / 20.8PX NATURAL PROSE · NO CODEBLOCK WRAPPER)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${y + 254}" x2="${railX}" y2="${y + 382}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>
      ${ic(ix + 18, y + 256, 13, theme.textMuted, ICONS.sparkle)}
      ${tx(ix + 36, y + 267, 'Thought', { fill: theme.textSecondary, size: 12, weight: 500 })}
      ${tx(ix + 90, y + 267, 'Trace how ConversationToolEntry maps Item.input to subtitle', { fill: theme.textMuted, size: 12 })}
      ${tx(ix + iw - 18, y + 267, '1.9s', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 256.5, 12, theme.textMuted, ICONS.chevDown)}

      <!-- Indented 13px prose with bullets & inline code -->
      ${tx(ix + 36, y + 301, 'Inspecting raw', { fill: theme.textSecondary, size: 13 })}
      ${c1.svg}
      ${tx(ix + 128 + c1.w + 8, y + 301, 'across Claude Code and Codex adapters:', { fill: theme.textSecondary, size: 13 })}
      ${tx(ix + 44, y + 322, '• Keep reasoning in 13px prose (never inside a', { fill: theme.textMuted, size: 13 })}
      ${c2.svg}
      ${tx(ix + 300 + c2.w + 6, y + 322, 'header);', { fill: theme.textMuted, size: 13 })}
      ${tx(ix + 44, y + 343, '• Strip leading **bold** headings to populate the collapsed 1-line preview;', { fill: theme.textMuted, size: 13 })}
      ${tx(ix + 44, y + 364, '• Use muted foreground so Bash & FileEdit rows anchor visual scanning.', { fill: theme.textMuted, size: 13 })}

      <!-- Design Rule Strip -->
      ${ringRect(ix, y + 398, iw, 36, 8, theme.sidebar, theme, 'divider')}
      ${tx(ix + 12, y + 420, 'Rule: Thought rows use muted title weight; auto-collapse when next tool starts; 0px box border.', { fill: theme.textMuted, size: 11.5 })}
    </g>
  `;
}

// ============================================================================
// CARD 02 · BASH / COMMAND EXECUTION — 4 STATES
// ============================================================================
function renderCard02Bash(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;
  const railX = ix + 7;

  return `
    ${renderCardFrame('02_Bash命令执行四态', x, y, w, h, '02 · Bash / Command Execution (4 States)', 'MINI-TERMINAL · AUTO-FAIL', theme)}

      <line x1="${railX}" y1="${y + 56}" x2="${railX}" y2="${y + 432}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>

      <!-- 1. Running (Live 2-3 Line Tail) -->
      ${ic(ix + 18, y + 56, 13, theme.accent, ICONS.terminal)}
      ${tx(ix + 36, y + 67, 'pnpm --filter @batonai/desktop typecheck', { fill: theme.text, size: 12, font: MONO, weight: 500 })}
      <rect x="${ix + 338}" y="${y + 54.5}" width="78" height="16" rx="4" fill="${theme.chipBg}"/>
      ${tx(ix + 377, y + 66, 'apps/desktop', { fill: theme.textMuted, size: 10, font: MONO, anchor: 'middle' })}
      ${tx(ix + iw, y + 67, 'Running · 3.2s', { fill: theme.accent, size: 11, font: MONO, weight: 500, anchor: 'end' })}

      ${ringRect(ix + 36, y + 75, iw - 36, 38, 7, theme.codeBg, theme, 'divider')}
      ${tx(ix + 46, y + 90.5, '> @batonai/desktop@0.1.0 typecheck', { fill: theme.textFaint, size: 11, font: MONO })}
      ${tx(ix + 46, y + 105.5, '> tsc --noEmit --pretty false', { fill: theme.textMuted, size: 11, font: MONO })}

      <!-- 2. Succeeded · Collapsed (Exit 0 — Calm Neutral 1-Line) -->
      <rect x="${ix + 12}" y="${y + 124}" width="${iw - 12}" height="24" rx="6" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
      ${ic(ix + 18, y + 130, 13, theme.textMuted, ICONS.terminal)}
      ${tx(ix + 36, y + 140.5, 'pnpm lint && pnpm test:boundaries', { fill: theme.text, size: 12, font: MONO, weight: 500 })}
      ${tx(ix + iw - 18, y + 140.5, '640ms', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 130, 12, theme.textMuted, ICONS.chevRight)}

      <!-- 3. Succeeded · Expanded (Unified Mini-Terminal Card instead of 2 CodeBlocks) -->
      ${ic(ix + 18, y + 160, 13, theme.textMuted, ICONS.terminal)}
      ${tx(ix + 36, y + 170.5, 'pnpm --filter @batonai/ui test conversation-tool', { fill: theme.text, size: 12, font: MONO, weight: 500 })}
      ${tx(ix + iw - 18, y + 170.5, '412ms', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 160, 12, theme.textMuted, ICONS.chevDown)}

      ${ringRect(ix + 36, y + 179, iw - 36, 84, 8, theme.codeBg, theme, 'divider')}
      <rect x="${ix + 36.5}" y="${y + 179.5}" width="${iw - 37}" height="25" rx="7.5" fill="${theme.codeHeaderBg}"/>
      ${tx(ix + 46, y + 196, '$ pnpm --filter @batonai/ui test conversation-tool', { fill: theme.textSecondary, size: 11, font: MONO })}
      ${tx(ix + iw - 28, y + 196, 'Exit 0', { fill: theme.successText, size: 10.5, font: MONO, weight: 600, anchor: 'end' })}
      ${ic(ix + iw - 20, y + 186, 11.5, theme.textMuted, ICONS.copy)}
      ${hline(ix + 36, y + 205, ix + iw, theme)}
      ${tx(ix + 46, y + 223, '✓ src/components/conversation-transcript/tool-details.test.tsx (6)', { fill: theme.successText, size: 11.5, font: MONO })}
      ${tx(ix + 46, y + 241, '✓ src/components/conversation-transcript/file-change.test.tsx (5)', { fill: theme.successText, size: 11.5, font: MONO })}
      ${tx(ix + 46, y + 257, 'Test Files  2 passed (2)  ·  Duration  412ms', { fill: theme.textMuted, size: 11, font: MONO })}

      <!-- 4. Failed / Non-Zero Exit (Exit != 0 — Auto-Expanded in Danger Tone) -->
      ${ic(ix + 18, y + 279, 13, theme.dangerText, ICONS.terminal)}
      ${tx(ix + 36, y + 289.5, 'go test ./internal/modules/agentconversation', { fill: theme.text, size: 12, font: MONO, weight: 500 })}
      <rect x="${ix + 368}" y="${y + 277}" width="48" height="16" rx="4" fill="${theme.chipBg}"/>
      ${tx(ix + 392, y + 288.5, 'daemon', { fill: theme.textMuted, size: 10, font: MONO, anchor: 'middle' })}
      <rect x="${ix + iw - 92}" y="${y + 276.5}" width="72" height="17" rx="4.5" fill="${theme.dangerBg}"/>
      ${tx(ix + iw - 56, y + 288.5, 'Exit 1 · 1.4s', { fill: theme.dangerText, size: 10.5, font: MONO, weight: 600, anchor: 'middle' })}
      ${ic(ix + iw - 13, y + 279, 12, theme.textMuted, ICONS.chevDown)}

      ${ringRect(ix + 36, y + 299, iw - 36, 98, 8, theme.codeBg, theme, 'divider')}
      <rect x="${ix + 36.5}" y="${y + 299.5}" width="${iw - 37}" height="24" rx="7.5" fill="${theme.dangerBg}" fill-opacity="0.55"/>
      ${tx(ix + 46, y + 315, '$ go test ./internal/modules/agentconversation/...', { fill: theme.textSecondary, size: 11, font: MONO })}
      ${tx(ix + iw - 28, y + 315, 'Auto-expanded on failure', { fill: theme.dangerText, size: 10.5, weight: 500, anchor: 'end' })}
      ${ic(ix + iw - 20, y + 305.5, 11.5, theme.textMuted, ICONS.copy)}
      ${hline(ix + 36, y + 324, ix + iw, theme)}
      ${tx(ix + 46, y + 343, '--- FAIL: TestTurnProjection_Order (0.02s)', { fill: theme.dangerText, size: 11.5, font: MONO, weight: 500 })}
      ${tx(ix + 46, y + 361, '    projection_test.go:84: expected 3 turn rows, got 2', { fill: theme.text, size: 11.5, font: MONO })}
      ${tx(ix + 46, y + 379, 'FAIL  github.com/chovy-ai/batonai/daemon/internal/...  1.412s', { fill: theme.textMuted, size: 11, font: MONO })}

      <!-- Rule note -->
      ${tx(ix + 18, y + 422, 'Exit 0 stays calm neutral (duration only); non-zero exit highlights red and expands stdout/stderr.', { fill: theme.textMuted, size: 11.5 })}
    </g>
  `;
}

// ============================================================================
// CARD 03 · OTHER TOOL CALLS (SEMANTIC ARGS, MCP & EXPLORE GROUPING)
// ============================================================================
function renderCard03SemanticTools(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;
  const railX = ix + 7;
  const searchChip = renderInlineCode(ix + 88, y + 112.5, 'ring-shadow-divider', theme);

  return `
    ${renderCardFrame('03_语义化工具调用与探索聚合', x, y, w, h, '03 · Semantic Tool Calls, MCP & Explore Batching', 'INPUT PARSER · MCP', theme)}

      ${tx(ix, y + 58, 'SEMANTIC SINGLE-LINE MAPPING (VERB + PRIMARY TARGET + METRIC)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${y + 68}" x2="${railX}" y2="${y + 468}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>

      <!-- 1. File Read -->
      ${ic(ix + 18, y + 74, 13, theme.textMuted, ICONS.fileText)}
      ${tx(ix + 36, y + 85, 'Read', { fill: theme.text, size: 12, weight: 500 })}
      ${tx(ix + 74, y + 85, 'packages/ui/src/tokens.css', { fill: theme.textSecondary, size: 12, font: MONO })}
      ${tx(ix + iw - 18, y + 85, 'L1–120', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 74.5, 12, theme.textMuted, ICONS.chevRight)}

      <!-- 2. Search / Grep -->
      ${ic(ix + 18, y + 101.5, 13, theme.textMuted, ICONS.search)}
      ${tx(ix + 36, y + 112.5, 'Search', { fill: theme.text, size: 12, weight: 500 })}
      ${searchChip.svg}
      ${tx(ix + 88 + searchChip.w + 8, y + 112.5, 'in packages/ui/src', { fill: theme.textMuted, size: 12, font: MONO })}
      ${tx(ix + iw - 18, y + 112.5, '14 matches', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 102, 12, theme.textMuted, ICONS.chevRight)}

      <!-- 3. Directory / Glob -->
      ${ic(ix + 18, y + 129, 13, theme.textMuted, ICONS.folder)}
      ${tx(ix + 36, y + 140, 'Glob', { fill: theme.text, size: 12, weight: 500 })}
      ${tx(ix + 72, y + 140, 'packages/ui/src/components/**/*.stories.tsx', { fill: theme.textMuted, size: 12, font: MONO })}
      ${tx(ix + iw - 18, y + 140, '26 files', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 129.5, 12, theme.textMuted, ICONS.chevRight)}

      <!-- 4. Web Fetch / Search -->
      ${ic(ix + 18, y + 156.5, 13, theme.textMuted, ICONS.link)}
      ${tx(ix + 36, y + 167.5, 'Fetch', { fill: theme.text, size: 12, weight: 500 })}
      ${tx(ix + 76, y + 167.5, 'connectrpc.com/docs/go/error-handling', { fill: theme.accent, size: 12, font: MONO })}
      ${tx(ix + iw - 18, y + 167.5, '280ms', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 157, 12, theme.textMuted, ICONS.chevRight)}

      <!-- 5. Consecutive Read/Search Batching ("Explored") -->
      <rect x="${ix + 12}" y="${y + 181}" width="${iw - 12}" height="26" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionSoftOp}"/>
      ${ic(ix + 18, y + 187.5, 13, theme.textSecondary, ICONS.layers)}
      ${tx(ix + 36, y + 198.5, 'Explored 6 files, 3 searches', { fill: theme.text, size: 12, weight: 500 })}
      ${tx(ix + 206, y + 198.5, '·  Auto-grouped consecutive read-only calls', { fill: theme.textMuted, size: 11.5 })}
      ${tx(ix + iw - 18, y + 198.5, '1.6s', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 188, 12, theme.textMuted, ICONS.chevRight)}

      ${hline(ix + 18, y + 220, ix + iw, theme)}

      <!-- 6. MCP Tool Call — Collapsed & Expanded Structured Input/Output -->
      ${tx(ix + 18, y + 239, 'MCP SERVER TOOL · EXPANDED STRUCTURED INPUT & RESULT', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      ${ic(ix + 18, y + 250, 13, theme.textMuted, ICONS.shapes)}
      <rect x="${ix + 36}" y="${y + 248.5}" width="46" height="16" rx="4" fill="${theme.mcpBg}"/>
      ${tx(ix + 59, y + 260, 'github', { fill: theme.mcpText, size: 10, font: MONO, weight: 600, anchor: 'middle' })}
      ${tx(ix + 88, y + 261, 'pull_request_read', { fill: theme.text, size: 12, font: MONO, weight: 500 })}
      ${tx(ix + 224, y + 261, '#82 · pixel-align main conversation GUI', { fill: theme.textMuted, size: 12 })}
      ${tx(ix + iw - 18, y + 261, '310ms', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${ic(ix + iw - 13, y + 250.5, 12, theme.textMuted, ICONS.chevDown)}

      <!-- Structured Input / Output Inspector Card -->
      ${ringRect(ix + 36, y + 271, iw - 36, 152, 8, theme.codeBg, theme, 'divider')}
      <rect x="${ix + 36.5}" y="${y + 271.5}" width="${iw - 37}" height="24" rx="7.5" fill="${theme.codeHeaderBg}"/>
      ${tx(ix + 46, y + 287, 'INPUT', { fill: theme.textFaint, size: 9.5, font: MONO, weight: 600 })}
      ${tx(ix + 88, y + 287, '{ "owner": "chovy-ai", "repo": "batonai", "pullNumber": 82 }', { fill: theme.textSecondary, size: 11, font: MONO })}
      ${ic(ix + iw - 20, y + 277.5, 11.5, theme.textMuted, ICONS.copy)}
      ${hline(ix + 36, y + 296, ix + iw, theme)}

      ${tx(ix + 46, y + 314, 'RESULT', { fill: theme.textFaint, size: 9.5, font: MONO, weight: 600 })}
      ${tx(ix + 46, y + 333, '"state": "MERGED",', { fill: theme.successText, size: 11.5, font: MONO })}
      ${tx(ix + 46, y + 351, '"title": "feat(ui): pixel-align main conversation GUI",', { fill: theme.text, size: 11.5, font: MONO })}
      ${tx(ix + 46, y + 369, '"changedFiles": 19,  "additions": 612,  "deletions": 194,', { fill: theme.textMuted, size: 11.5, font: MONO })}
      ${tx(ix + 46, y + 387, '"checks": "all_passed"', { fill: theme.textMuted, size: 11.5, font: MONO })}
      ${hline(ix + 36, y + 400, ix + iw, theme)}
      ${tx(ix + 46, y + 416, 'MCP server: github  ·  Completed in 310ms', { fill: theme.textFaint, size: 10.5, font: MONO })}

      <!-- Fallback note -->
      ${tx(ix + 18, y + 454, 'Unknown tools fall back to Wrench + tool name + first scalar argument preview.', { fill: theme.textMuted, size: 11.5 })}
    </g>
  `;
}

// ============================================================================
// CARD 04 · CODE MODIFICATIONS (FILE_CHANGE & INLINE UNIFIED DIFF)
// ============================================================================
function renderCard04CodeChanges(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;
  const railX = ix + 7;
  const diffX = ix + 36;
  const diffW = iw - 36;

  return `
    ${renderCardFrame('04_代码修改与内联Diff规范', x, y, w, h, '04 · Code Modifications & Inline Diff Preview', 'A/M/D/R · INLINE HUNK', theme)}

      ${tx(ix, y + 58, 'A · TIMELINE FILE ROWS (CLICK ROW = INLINE HUNK · ↗ ICON = RIGHT CHANGES PANEL)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      <line x1="${railX}" y1="${y + 68}" x2="${railX}" y2="${y + 468}" stroke="${theme.railLine}" stroke-opacity="${theme.railLineOp}" stroke-width="1"/>

      <!-- Row 1: Added file (collapsed) -->
      ${renderKindBadge(ix + 17, y + 73, 'A', 'A', theme)}
      ${tx(ix + 38, y + 84.5, 'packages/features/.../transcript/tool-summary.ts', { fill: theme.text, size: 12, font: MONO })}
      ${tx(ix + iw - 42, y + 84.5, '+64', { fill: theme.diffAddText, size: 11, font: MONO, weight: 600, anchor: 'end' })}
      ${ic(ix + iw - 34, y + 74.5, 12, theme.textMuted, ICONS.chevRight)}
      ${ic(ix + iw - 14, y + 74.5, 12, theme.textMuted, ICONS.arrowUpRight)}

      <!-- Row 2: Renamed / Moved file (collapsed) -->
      ${renderKindBadge(ix + 17, y + 99, 'R', 'R', theme)}
      ${tx(ix + 38, y + 110.5, 'tool-log-row.tsx → conversation-tool-entry.tsx', { fill: theme.text, size: 12, font: MONO })}
      ${tx(ix + iw - 68, y + 110.5, '+4', { fill: theme.diffAddText, size: 11, font: MONO, weight: 600, anchor: 'end' })}
      ${tx(ix + iw - 42, y + 110.5, '-4', { fill: theme.diffDelText, size: 11, font: MONO, weight: 600, anchor: 'end' })}
      ${ic(ix + iw - 34, y + 100.5, 12, theme.textMuted, ICONS.chevRight)}
      ${ic(ix + iw - 14, y + 100.5, 12, theme.textMuted, ICONS.arrowUpRight)}

      <!-- Row 3: Deleted file (collapsed) -->
      ${renderKindBadge(ix + 17, y + 125, 'D', 'D', theme)}
      ${tx(ix + 38, y + 136.5, 'packages/ui/src/components/legacy-tool-card.tsx', { fill: theme.textMuted, size: 12, font: MONO })}
      ${tx(ix + iw - 42, y + 136.5, '-82', { fill: theme.diffDelText, size: 11, font: MONO, weight: 600, anchor: 'end' })}
      ${ic(ix + iw - 34, y + 126.5, 12, theme.textMuted, ICONS.chevRight)}
      ${ic(ix + iw - 14, y + 126.5, 12, theme.textMuted, ICONS.arrowUpRight)}

      <!-- Row 4: Modified file — EXPANDED INLINE UNIFIED DIFF -->
      <rect x="${ix + 12}" y="${y + 150}" width="${iw - 12}" height="25" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${renderKindBadge(ix + 17, y + 155, 'M', 'M', theme)}
      ${tx(ix + 38, y + 166.5, 'conversation-tool-entry.tsx', { fill: theme.text, size: 12, font: MONO, weight: 500 })}
      ${tx(ix + iw - 68, y + 166.5, '+28', { fill: theme.diffAddText, size: 11, font: MONO, weight: 600, anchor: 'end' })}
      ${tx(ix + iw - 42, y + 166.5, '-9', { fill: theme.diffDelText, size: 11, font: MONO, weight: 600, anchor: 'end' })}
      ${ic(ix + iw - 34, y + 156.5, 12, theme.text, ICONS.chevDown)}
      ${ic(ix + iw - 14, y + 156.5, 12, theme.accent, ICONS.arrowUpRight)}

      <!-- Inline Diff Card -->
      ${ringRect(diffX, y + 181, diffW, 204, 8, theme.codeBg, theme, 'divider')}
      <rect x="${diffX + 0.5}" y="${y + 181.5}" width="${diffW - 1}" height="23" rx="7.5" fill="${theme.codeHeaderBg}"/>
      ${tx(diffX + 10, y + 196.5, '@@ -100,6 +100,8 @@ export const ConversationToolEntry', { fill: theme.textFaint, size: 10.5, font: MONO })}
      ${tx(diffX + diffW - 10, y + 196.5, '2 hunks', { fill: theme.textFaint, size: 10.5, font: MONO, anchor: 'end' })}
      ${hline(diffX, y + 205, diffX + diffW, theme)}

      <!-- Context line 100 -->
      ${tx(diffX + 26, y + 221, '100', { fill: theme.textFaint, size: 10.5, font: MONO, anchor: 'end' })}
      ${tx(diffX + 38, y + 221, '  const files = data.changes.map((edit) => {', { fill: theme.textMuted, size: 11.5, font: MONO })}

      <!-- Deleted lines 101-102 -->
      <rect x="${diffX + 1}" y="${y + 227}" width="${diffW - 2}" height="38" fill="${theme.diffDelBg}"/>
      ${tx(diffX + 26, y + 241, '101', { fill: theme.diffDelText, size: 10.5, font: MONO, anchor: 'end', opacity: '0.8' })}
      ${tx(diffX + 36, y + 241, '-   const stats = lookupCachedStats(loadedChanges, edit.path);', { fill: theme.diffDelText, size: 11.5, font: MONO })}
      ${tx(diffX + 26, y + 259, '102', { fill: theme.diffDelText, size: 10.5, font: MONO, anchor: 'end', opacity: '0.8' })}
      ${tx(diffX + 36, y + 259, '-   return { path: edit.path, stats };', { fill: theme.diffDelText, size: 11.5, font: MONO })}

      <!-- Added lines 101-103 -->
      <rect x="${diffX + 1}" y="${y + 265}" width="${diffW - 2}" height="56" fill="${theme.diffAddBg}"/>
      ${tx(diffX + 26, y + 279, '101', { fill: theme.diffAddText, size: 10.5, font: MONO, anchor: 'end', opacity: '0.8' })}
      ${tx(diffX + 36, y + 279, '+   const stats = countDiffLines(edit.diff)', { fill: theme.diffAddText, size: 11.5, font: MONO })}
      ${tx(diffX + 26, y + 297, '102', { fill: theme.diffAddText, size: 10.5, font: MONO, anchor: 'end', opacity: '0.8' })}
      ${tx(diffX + 36, y + 297, '+     ?? lookupCachedStats(loadedChanges, edit.path);', { fill: theme.diffAddText, size: 11.5, font: MONO })}
      ${tx(diffX + 26, y + 315, '103', { fill: theme.diffAddText, size: 10.5, font: MONO, anchor: 'end', opacity: '0.8' })}
      ${tx(diffX + 36, y + 315, '+   return { path: edit.path, kind: edit.kind, stats };', { fill: theme.diffAddText, size: 11.5, font: MONO })}

      <!-- Context line 104 -->
      ${tx(diffX + 26, y + 336, '104', { fill: theme.textFaint, size: 10.5, font: MONO, anchor: 'end' })}
      ${tx(diffX + 38, y + 336, '  });', { fill: theme.textMuted, size: 11.5, font: MONO })}

      <!-- Diff Card Footer (Expand remaining lines / Open in Inspector) -->
      ${hline(diffX, y + 356, diffX + diffW, theme)}
      ${tx(diffX + 12, y + 374, 'Show remaining 19 lines ▾', { fill: theme.textMuted, size: 11, weight: 500 })}
      ${tx(diffX + diffW - 12, y + 374, 'Open in Changes panel ↗', { fill: theme.accent, size: 11, weight: 500, anchor: 'end' })}

      <!-- Multi-file Batch Header Pattern -->
      ${tx(ix + 18, y + 408, 'B · MULTI-FILE PATCH GROUPING (>= 3 FILES IN ONE ITEM)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix + 18, y + 417, iw - 18, 30, 7, theme.sidebar, theme, 'divider')}
      ${ic(ix + 28, y + 426, 13, theme.accentText, ICONS.gitDiff)}
      ${tx(ix + 47, y + 436.5, 'Edited 4 files across packages/ui & features', { fill: theme.text, size: 12, weight: 500 })}
      ${tx(ix + iw - 30, y + 436.5, '+96  -21', { fill: theme.diffAddText, size: 11, font: MONO, weight: 600, anchor: 'end' })}
      ${ic(ix + iw - 20, y + 426, 12, theme.textMuted, ICONS.chevRight)}
    </g>
  `;
}

// ============================================================================
// CARD 05 · ASSISTANT REPLY STREAM, BG-CODE BLOCK & SELECTION TOOLBAR
// ============================================================================
function renderCard05ReplyAndCode(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;
  const c1 = renderInlineCode(ix + 196, y + 135, 'ring-shadow-divider', theme);

  return `
    ${renderCardFrame('05_Markdown富排版与代码块', x, y, w, h, '05 · Reply Prose, Code Block & Selection Bar', '14PX PROSE · BG-CODE', theme)}

      <!-- Floating Selection Toolbar (Copy | Quote) -->
      ${renderFloatingSurface(ix + 148, y + 49, 134, 28, 8, theme)}
      ${ic(ix + 158, y + 57.5, 11.5, theme.textMuted, ICONS.copy)}
      ${tx(ix + 174, y + 67, 'Copy', { fill: theme.text, size: 11.5, weight: 500 })}
      <line x1="${ix + 210}" y1="${y + 55}" x2="${ix + 210}" y2="${y + 71}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      <rect x="${ix + 214}" y="${y + 52}" width="64" height="22" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${ic(ix + 221, y + 57.5, 11.5, theme.text, ICONS.quote)}
      ${tx(ix + 237, y + 67, 'Quote', { fill: theme.text, size: 11.5, weight: 600 })}

      <!-- Markdown Section Heading + Selected Highlight + Inline Code & File:Line Link -->
      ${tx(ix, y + 96, 'Why frameless code blocks blended into prose', { fill: theme.text, size: 15, weight: 600 })}
      <rect x="${ix + 142}" y="${y + 105}" width="154" height="19" rx="3" fill="${theme.accent}" fill-opacity="0.14"/>
      ${tx(ix, y + 119, 'Reply code blocks use subtle surface contrast so multi-block answers stay scannable:', { fill: theme.text, size: 14 })}
      ${tx(ix, y + 135, '• Defined in shared tokens via', { fill: theme.textSecondary, size: 13.5 })}
      ${c1.svg}
      ${tx(ix + 196 + c1.w + 8, y + 135, 'at', { fill: theme.textSecondary, size: 13.5 })}
      ${tx(ix + 196 + c1.w + 26, y + 135, 'code-block.tsx:94', { fill: theme.accent, size: 12.5, font: MONO, weight: 500 })}

      <!-- Upgraded Reply CodeBlock (bg-code + 0.6px ring-shadow-divider + line highlight) -->
      ${ringRect(ix, y + 152, iw, 146, 8, theme.codeBg, theme, 'divider')}
      <rect x="${ix + 0.5}" y="${y + 152.5}" width="${iw - 1}" height="27" rx="7.5" fill="${theme.codeHeaderBg}"/>
      ${ic(ix + 11, y + 160, 12, theme.textMuted, ICONS.fileCode)}
      ${tx(ix + 28, y + 170, 'typescript  ·  packages/ui/src/components/code-block/code-block.tsx', { fill: theme.textMuted, size: 11, font: MONO })}
      ${ic(ix + iw - 22, y + 160, 12, theme.textMuted, ICONS.copy)}
      ${hline(ix, y + 180, ix + iw, theme)}

      ${tx(ix + 26, y + 199, '92', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${tx(ix + 40, y + 199, 'export function resolveCodeSurface(appearance: CodeAppearance) {', { fill: theme.textSecondary, size: 12.5, font: MONO })}
      <rect x="${ix + 1}" y="${y + 206}" width="${iw - 2}" height="21" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      <rect x="${ix + 1}" y="${y + 206}" width="2.5" height="21" fill="${theme.accent}"/>
      ${tx(ix + 26, y + 221, '93', { fill: theme.text, size: 11, font: MONO, weight: 600, anchor: 'end' })}
      ${tx(ix + 40, y + 221, "  return appearance === 'card' ? 'bg-code ring-shadow-divider' : '';", { fill: theme.text, size: 12.5, font: MONO })}
      ${tx(ix + 26, y + 243, '94', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${tx(ix + 40, y + 243, '}', { fill: theme.textSecondary, size: 12.5, font: MONO })}
      ${tx(ix + 26, y + 265, '95', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${tx(ix + 40, y + 265, '// Virtualizes rows automatically beyond 80 lines', { fill: theme.textFaint, size: 12, font: MONO })}
      ${tx(ix + 26, y + 286, '96', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${tx(ix + 40, y + 286, 'export const CODE_VIRTUAL_THRESHOLD = 80;', { fill: theme.textSecondary, size: 12.5, font: MONO })}

      <!-- Completed Turn Action Bar -->
      ${tx(ix, y + 322, 'Today 13:28', { fill: theme.textFaint, size: 11, font: MONO })}
      ${ic(ix + 82, y + 312.5, 12.5, theme.textMuted, ICONS.copy)}
      ${tx(ix + 99, y + 322, 'Copy', { fill: theme.textMuted, size: 11.5 })}
      ${ic(ix + 140, y + 312.5, 12.5, theme.textMuted, ICONS.gitFork)}
      ${tx(ix + 157, y + 322, 'Fork turn', { fill: theme.textMuted, size: 11.5 })}

      ${hline(ix, y + 338, ix + iw, theme)}

      <!-- Streaming & Interrupted / Failed Turn Footers -->
      ${tx(ix, y + 356, 'TURN LIFECYCLE FOOTERS (STREAMING · INTERRUPTED · FAILED)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      <circle cx="${ix + 6}" cy="${y + 374}" r="3.5" fill="${theme.accent}"/>
      ${tx(ix + 16, y + 378, 'Generating reply…', { fill: theme.textMuted, size: 12 })}

      ${ringRect(ix, y + 392, iw, 32, 8, theme.sidebar, theme, 'divider')}
      ${ic(ix + 11, y + 401.5, 13, theme.warnText, ICONS.alert)}
      ${tx(ix + 30, y + 412, 'Turn interrupted · Partial output preserved', { fill: theme.textSecondary, size: 12 })}
      <rect x="${ix + iw - 92}" y="${y + 397.5}" width="84" height="21" rx="5.5" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.6"/>
      ${ic(ix + iw - 84, y + 402.5, 11, theme.text, ICONS.refresh)}
      ${tx(ix + iw - 68, y + 412, 'Continue', { fill: theme.text, size: 11.5, weight: 500 })}
    </g>
  `;
}

// ============================================================================
// CARD 06 · SUBAGENTS (DELEGATION CARDS) & CONTEXT COMPACTION
// ============================================================================
function renderCard06Subagents(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  function subagentCard(
    cy,
    provider,
    dotColor,
    title,
    sub,
    statusLabel,
    statusColor,
    ringKind = 'divider',
  ) {
    const logo =
      provider === 'claude'
        ? claudeLogo(ix + 15, cy + 13, 14, theme.claude)
        : provider === 'codex'
          ? openaiLogo(ix + 15, cy + 13, 14, theme.openai)
          : renderAntigravityLogo(ix + 15, cy + 13, 14, theme.antigravity);
    return `
      ${ringRect(ix, cy, iw, 52, 9, theme.sidebar, theme, ringKind)}
      <rect x="${ix + 10}" y="${cy + 8}" width="24" height="24" rx="6" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.6"/>
      ${logo}
      <circle cx="${ix + 33}" cy="${cy + 31}" r="3.6" fill="${dotColor}" stroke="${theme.sidebar}" stroke-width="1.3"/>
      ${tx(ix + 44, cy + 22, title, { fill: theme.text, size: 12.5, weight: 600 })}
      ${tx(ix + 44, cy + 39, sub, { fill: theme.textMuted, size: 11.5 })}
      ${tx(ix + iw - 26, cy + 29.5, statusLabel, { fill: statusColor, size: 11, font: MONO, weight: 500, anchor: 'end' })}
      ${ic(ix + iw - 20, cy + 20, 12.5, theme.textMuted, ICONS.chevRight)}
    `;
  }

  return `
    ${renderCardFrame('06_子智能体委派与上下文压缩', x, y, w, h, '06 · Subagent Delegation Cards & System Notices', 'NEVER COLLAPSED · 4 STATES', theme)}

      ${tx(ix, y + 58, 'DELEGATION CARDS REMAIN VISIBLE EVEN WHEN TURN WORK IS COLLAPSED', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      ${subagentCard(
        y + 68,
        'claude',
        theme.accent,
        'Audit daemon store transaction boundaries',
        'Reading internal/modules/agentconversation/internal/data…',
        'Running · 34s',
        theme.accent,
      )}
      ${subagentCard(
        y + 128,
        'codex',
        theme.warnText,
        'Generate SQLite migration & error codes',
        'Needs your confirmation: Run make gen-codes',
        'Waiting for you',
        theme.warnText,
        'warn',
      )}
      ${subagentCard(
        y + 188,
        'antigravity',
        theme.successText,
        'Verify Storybook light/dark contrast',
        'Checked 14 transcript stories in headless Chromium',
        'Done · 1m 12s',
        theme.successText,
      )}
      ${subagentCard(
        y + 248,
        'claude',
        theme.dangerText,
        'Run full integration benchmark',
        'Child session stopped: provider rate limit exceeded',
        'Failed',
        theme.dangerText,
      )}

      ${hline(ix, y + 314, ix + iw, theme)}

      <!-- Context Compaction & Wake System Dividers -->
      ${tx(ix, y + 333, 'INLINE COMPACTION & WAKE / MODEL-SWITCH NOTICES', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      <!-- Compaction divider -->
      <line x1="${ix}" y1="${y + 356}" x2="${ix + 136}" y2="${y + 356}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${ic(ix + 148, y + 349.5, 12.5, theme.textMuted, ICONS.layers)}
      ${tx(ix + 166, y + 360, 'Compacted conversation context · 84k tokens freed', { fill: theme.textMuted, size: 11.5 })}
      <line x1="${ix + 462}" y1="${y + 356}" x2="${ix + iw}" y2="${y + 356}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <!-- Wake notice -->
      <line x1="${ix}" y1="${y + 388}" x2="${ix + 108}" y2="${y + 388}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${tx(ix + iw / 2 - 28, y + 392, 'Subtask "Verify Storybook contrast" completed', { fill: theme.textMuted, size: 11.5, anchor: 'middle' })}
      ${tx(ix + 408, y + 392, 'View ↗', { fill: theme.accent, size: 11.5, weight: 500 })}
      <line x1="${ix + 462}" y1="${y + 388}" x2="${ix + iw}" y2="${y + 388}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <!-- Model switch notice -->
      <line x1="${ix}" y1="${y + 418}" x2="${ix + 134}" y2="${y + 418}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${tx(ix + iw / 2, y + 422, 'Switched model to Claude Opus 4.7 · High effort', { fill: theme.textFaint, size: 11, anchor: 'middle' })}
      <line x1="${ix + 440}" y1="${y + 418}" x2="${ix + iw}" y2="${y + 418}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    </g>
  `;
}

// ============================================================================
// CARD 07 · INLINE APPROVALS & STRUCTURED QUESTIONS (PENDING + RESOLVED)
// ============================================================================
function renderCard07Interactions(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  return `
    ${renderCardFrame('07_授权审批与结构化追问', x, y, w, h, '07 · Inline Approvals & Structured Questions', 'ANCHORED CARD · HISTORY', theme)}

      <!-- 1. Pending Command Approval Card (Ring-shadow anchored, not naked floating text) -->
      ${tx(ix, y + 58, 'A · COMMAND / WRITE APPROVAL (PENDING ANCHOR + RESOLVED AUDIT TRACE)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      ${ringRect(ix, y + 67, iw, 82, 10, theme.sidebar, theme, 'warn')}
      ${ic(ix + 12, y + 79, 14, theme.warnText, ICONS.shieldWarn)}
      ${tx(ix + 32, y + 90.5, 'Allow command execution?', { fill: theme.text, size: 12.5, weight: 600 })}
      <rect x="${ix + 194}" y="${y + 77.5}" width="54" height="16" rx="4" fill="${theme.chipBg}"/>
      ${tx(ix + 221, y + 89, 'daemon', { fill: theme.textMuted, size: 10, font: MONO, anchor: 'middle' })}

      <!-- Action buttons: Session / Deny / Allow once -->
      ${tx(ix + iw - 166, y + 90.5, 'Allow session', { fill: theme.textMuted, size: 11.5, weight: 500, anchor: 'end' })}
      <rect x="${ix + iw - 156}" y="${y + 74.5}" width="54" height="24" rx="6" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.6"/>
      ${tx(ix + iw - 129, y + 90.5, 'Deny', { fill: theme.textSecondary, size: 11.5, weight: 500, anchor: 'middle' })}
      <rect x="${ix + iw - 94}" y="${y + 74.5}" width="82" height="24" rx="6" fill="${theme.actionFill}"/>
      ${tx(ix + iw - 53, y + 90.5, 'Allow once', { fill: theme.actionText, size: 11.5, weight: 600, anchor: 'middle' })}

      ${ringRect(ix + 12, y + 106, iw - 24, 32, 6, theme.codeBg, theme, 'divider')}
      ${tx(ix + 22, y + 126, '$ git push -u origin codex/conversation-render-design', { fill: theme.text, size: 12, font: MONO })}

      <!-- Resolved Approval Historical Trace (1-line compact) -->
      <rect x="${ix}" y="${y + 157}" width="${iw}" height="24" rx="6" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
      ${ic(ix + 10, y + 162.5, 13, theme.successText, ICONS.shieldCheck)}
      ${tx(ix + 28, y + 173, 'Approved once', { fill: theme.textSecondary, size: 11.5, weight: 500 })}
      ${tx(ix + 114, y + 173, '·  $ git push -u origin codex/conversation-render-design', { fill: theme.textMuted, size: 11.5, font: MONO })}
      ${tx(ix + iw - 10, y + 173, '13:29', { fill: theme.textFaint, size: 10.5, font: MONO, anchor: 'end' })}

      ${hline(ix, y + 192, ix + iw, theme)}

      <!-- 2. Structured Multi-Choice Question Card -->
      ${tx(ix, y + 210, 'B · STRUCTURED QUESTION CARD (NUMBERED KEYCAPS + CUSTOM NOTE)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      ${ringRect(ix, y + 219, iw, 218, 10, theme.sidebar, theme, 'control')}
      ${ic(ix + 14, y + 233, 14, theme.textSecondary, ICONS.question)}
      ${tx(ix + 34, y + 244.5, 'How should file edits display inside the assistant work stream?', { fill: theme.text, size: 12.5, weight: 600 })}
      <rect x="${ix + iw - 48}" y="${y + 231}" width="36" height="17" rx="8.5" fill="${theme.chipBg}"/>
      ${tx(ix + iw - 30, y + 243, '1 / 2', { fill: theme.textMuted, size: 10, font: MONO, weight: 600, anchor: 'middle' })}

      <!-- Option 1: Selected -->
      <rect x="${ix + 10}" y="${y + 258}" width="${iw - 20}" height="46" rx="7" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.7"/>
      <rect x="${ix + 20}" y="${y + 268}" width="18" height="18" rx="4.5" fill="${theme.actionFill}"/>
      ${tx(ix + 29, y + 281, '1', { fill: theme.actionText, size: 10.5, font: MONO, weight: 600, anchor: 'middle' })}
      ${tx(ix + 46, y + 279, 'Compact file row + click to expand inline hunk', { fill: theme.text, size: 12, weight: 600 })}
      ${tx(ix + 46, y + 295, 'Keeps 24px timeline rhythm; ↗ button opens full Changes diff panel', { fill: theme.textMuted, size: 11 })}
      <rect x="${ix + iw - 118}" y="${y + 268}" width="78" height="17" rx="4" fill="${theme.accentBg}"/>
      ${tx(ix + iw - 79, y + 280, 'Recommended', { fill: theme.accentText, size: 10, weight: 500, anchor: 'middle' })}
      ${ic(ix + iw - 31, y + 270.5, 13, theme.text, ICONS.check)}

      <!-- Option 2: Unselected -->
      <rect x="${ix + 20}" y="${y + 316}" width="18" height="18" rx="4.5" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.7"/>
      ${tx(ix + 29, y + 329, '2', { fill: theme.textMuted, size: 10.5, font: MONO, weight: 500, anchor: 'middle' })}
      ${tx(ix + 46, y + 327, 'Always-expanded mini diff card in stream', { fill: theme.text, size: 12, weight: 500 })}
      ${tx(ix + 46, y + 343, 'Shows first 6 changed lines immediately without clicking', { fill: theme.textMuted, size: 11 })}

      ${hline(ix + 12, y + 358, ix + iw - 12, theme)}

      <!-- Custom Free-Text Input + Skip / Confirm -->
      ${ringRect(ix + 12, y + 368, iw - 178, 28, 6, theme.canvas, theme, 'divider')}
      ${tx(ix + 22, y + 386, 'Add an optional note or custom answer…', { fill: theme.textFaint, size: 11.5 })}
      ${tx(ix + iw - 126, y + 386, 'Skip', { fill: theme.textMuted, size: 11.5, weight: 500, anchor: 'middle' })}
      <rect x="${ix + iw - 96}" y="${y + 368}" width="84" height="28" rx="6.5" fill="${theme.actionFill}"/>
      ${tx(ix + iw - 54, y + 386, 'Confirm ↵', { fill: theme.actionText, size: 11.5, weight: 600, anchor: 'middle' })}

      ${tx(ix + 14, y + 422, 'Press 1–9 to pick option  ·  ↵ to submit  ·  Survives daemon restart as detached node', { fill: theme.textFaint, size: 10.5 })}
    </g>
  `;
}

// ============================================================================
// CARD 08 · SENT USER ATTACHMENTS & 1:1 ENGINEERING TOKEN MATRIX
// ============================================================================
function renderCard08UserAndTokens(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  const specRows = [
    ['Conversation column', '740px max (720px inner) + 248px reserved rail', 'tokens.css'],
    ['Reply / User prose', '14px / 22.75px (1.625) · Inter · message prose', 'text-conversation'],
    ['Thought expanded', '13px / 20.8px · natural prose + inline code', 'text-label'],
    ['Timeline log row', '12px / 17px · min-h 24px · 13px icon · 1px rail', 'text-caption'],
    ['Code & Diff hunks', '12.5–13px / 18px · SF Mono · bg-code surface', 'text-code'],
    ['Surface strokes', '0.6px ring-shadow (box-shadow) · 0 hard borders', 'ring-shadow*'],
  ];

  return `
    ${renderCardFrame('08_用户气泡附件与工程字阶表', x, y, w, h, '08 · Sent User Media Bubbles & Token Spec Matrix', '68PX MEDIA · 1:1 TOKENS', theme)}

      ${tx(ix, y + 58, 'A · SENT USER MESSAGE WITH RICH MEDIA STRIP + DELIVERY STATES', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      <!-- Sent Media Row (Right-aligned above bubble: Pasted Card + Thumbnail + Video) -->
      <g id="已发送富媒体预览条_${theme.slug}">
        <!-- Pasted Text Card (156x58) -->
        ${ringRect(ix + iw - 318, y + 68, 154, 58, 9, theme.sidebar, theme, 'control')}
        ${tx(ix + iw - 308, y + 83, 'FAIL tool-entry.test.tsx', { fill: theme.textSecondary, size: 10, font: MONO })}
        ${tx(ix + iw - 308, y + 96, 'Expected subtitle "tokens.css"', { fill: theme.textMuted, size: 9.5, font: MONO })}
        <rect x="${ix + iw - 308}" y="${y + 105}" width="46" height="14" rx="3.5" fill="${theme.chipBg}"/>
        ${tx(ix + iw - 285, y + 115, 'PASTED', { fill: theme.textMuted, size: 8.5, font: MONO, weight: 600, anchor: 'middle' })}
        ${tx(ix + iw - 174, y + 115, '6.4k chars', { fill: theme.textFaint, size: 9.5, font: MONO, anchor: 'end' })}

        <!-- Image Thumbnail (58x58) -->
        ${ringRect(ix + iw - 156, y + 68, 72, 58, 9, theme.codeBg, theme, 'control')}
        <rect x="${ix + iw - 148}" y="${y + 77}" width="56" height="10" rx="2.5" fill="${theme.accent}" fill-opacity="0.25"/>
        <rect x="${ix + iw - 148}" y="${y + 91}" width="42" height="8" rx="2" fill="${theme.textMuted}" fill-opacity="0.22"/>
        <rect x="${ix + iw - 148}" y="${y + 103}" width="48" height="12" rx="2.5" fill="${theme.diffAddText}" fill-opacity="0.22"/>

        <!-- Video Clip Thumbnail (76x58) -->
        ${ringRect(ix + iw - 76, y + 68, 76, 58, 9, theme.codeHeaderBg, theme, 'control')}
        <circle cx="${ix + iw - 38}" cy="${y + 94}" r="11" fill="${theme.text}" fill-opacity="0.16"/>
        ${ic(ix + iw - 43, y + 89, 10, theme.text, ICONS.play)}
        <rect x="${ix + iw - 70}" y="${y + 108}" width="28" height="13" rx="3.5" fill="#0f1720" fill-opacity="0.65"/>
        ${tx(ix + iw - 56, y + 117.5, '0:14', { fill: '#ffffff', size: 8.5, font: MONO, anchor: 'middle' })}
      </g>

      <!-- Sent User Text Bubble + Delivery States -->
      <rect x="${ix + 128}" y="${y + 132}" width="${iw - 128}" height="38" rx="11" fill="${theme.bubbleBg}"/>
      ${tx(ix + 142, y + 155, 'Check the pasted failure log and 14s clip against', { fill: theme.text, size: 13 })}
      ${tx(ix + 440, y + 155, 'tokens.css', { fill: theme.accent, size: 12.5, font: MONO, weight: 500 })}

      <!-- Optimistic Sending & Disconnected Retry -->
      ${tx(ix + 128, y + 188, 'Optimistic:', { fill: theme.textFaint, size: 11 })}
      <rect x="${ix + 194}" y="${y + 175}" width="120" height="20" rx="6" fill="${theme.bubbleBg}" fill-opacity="0.7"/>
      ${tx(ix + 254, y + 188.5, 'Sending…', { fill: theme.textMuted, size: 11, anchor: 'middle' })}
      <rect x="${ix + 324}" y="${y + 175}" width="${iw - 324}" height="20" rx="6" fill="${theme.dangerBg}"/>
      ${tx(ix + 334, y + 188.5, 'Local service disconnected', { fill: theme.dangerText, size: 11 })}
      ${tx(ix + iw - 10, y + 188.5, 'Retry ↻', { fill: theme.text, size: 11, weight: 600, anchor: 'end' })}

      ${hline(ix, y + 207, ix + iw, theme)}

      <!-- 2. Engineering Token & Typography Spec Matrix -->
      ${tx(ix, y + 225, 'B · 1:1 ENGINEERING TYPOGRAPHY & SURFACE MATRIX (PACKAGES/UI/SRC/TOKENS.CSS)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      ${ringRect(ix, y + 234, iw, 204, 8, theme.sidebar, theme, 'divider')}
      ${specRows
        .map(([role, spec, token], idx) => {
          const ry = y + 234 + idx * 34;
          const sep = idx > 0 ? hline(ix, ry, ix + iw, theme) : '';
          return `
            ${sep}
            ${tx(ix + 12, ry + 21, role, { fill: theme.text, size: 11.5, weight: 600 })}
            ${tx(ix + 150, ry + 21, spec, { fill: theme.textMuted, size: 11 })}
            <rect x="${ix + iw - 118}" y="${ry + 8.5}" width="108" height="17" rx="4" fill="${theme.chipBg}"/>
            ${tx(ix + iw - 64, ry + 20.5, token, { fill: theme.textSecondary, size: 9.5, font: MONO, anchor: 'middle' })}
          `;
        })
        .join('')}
    </g>
  `;
}

// ============================================================================
// CARD 09 · T3-STYLE HEADER LINEAGE BREADCRUMB (WIDE / COLLAPSED ... / RENAME)
// ============================================================================
function renderCard09HeaderBreadcrumb(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;
  const isDark = theme.slug === 'dark';
  const tipBg = isDark ? '#272c3a' : '#18181b';

  function monogramBox(bx, by) {
    return `
      <rect x="${bx}" y="${by}" width="18" height="18" rx="4.5" fill="${isDark ? '#1e293b' : '#e0f2fe'}"/>
      ${tx(bx + 9, by + 12.2, 'NM', { fill: isDark ? '#93c5fd' : '#0369a1', size: 8.5, weight: 700, font: MONO, anchor: 'middle' })}
    `;
  }

  return `
    ${renderCardFrame('09_T3面包屑返回父会话交互', x, y, w, h, '09 · Header Lineage Breadcrumb (T3 ChatHeader)', 'PROJECT / PARENT / CHILD', theme)}

      <!-- State A: Wide Layout -->
      ${tx(ix, y + 58, 'A · WIDE VIEWPORT: CLICKABLE PARENT SEGMENT IN SINGLE 40PX HEADER', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 66, iw, 38, 8, theme.canvas, theme, 'divider')}
      ${monogramBox(ix + 10, y + 76)}
      ${tx(ix + 35, y + 89.5, 'new-multica', { fill: theme.textMuted, size: 12 })}
      ${tx(ix + 111, y + 89.5, '/', { fill: theme.textFaint, size: 12 })}
      <rect x="${ix + 120}" y="${y + 74}" width="186" height="22" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${tx(ix + 127, y + 89.5, 'Main conversation GUI align…', { fill: theme.text, size: 12, weight: 500 })}
      ${tx(ix + 314, y + 89.5, '/', { fill: theme.textFaint, size: 12 })}
      ${tx(ix + 324, y + 89.5, 'Refactor assistant timeline', { fill: theme.text, size: 12, weight: 600 })}
      ${ic(ix + iw - 42, y + 78, 14, theme.textMuted, ICONS.ellipsis)}
      ${ic(ix + iw - 20, y + 78, 14, theme.textMuted, ICONS.panelRight)}

      <!-- Tooltip for Wide Parent -->
      <polygon points="${ix + 206},${y + 108} ${ix + 214},${y + 108} ${ix + 210},${y + 104}" fill="${tipBg}"/>
      <rect x="${ix + 112}" y="${y + 108}" width="196" height="21" rx="5" fill="${tipBg}"/>
      ${tx(ix + 210, y + 122, 'Main conversation GUI alignment', { fill: '#f8fafc', size: 10, weight: 500, anchor: 'middle' })}

      <!-- State B: Narrow / Split Pane Layout (Collapsed ...) -->
      ${tx(ix, y + 149, 'B · NARROW / SPLIT PANE: AUTO-COLLAPSES PARENT TO CLICKABLE ...', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 157, 388, 38, 8, theme.canvas, theme, 'divider')}
      ${monogramBox(ix + 10, y + 167)}
      ${tx(ix + 35, y + 180.5, 'new-multica', { fill: theme.textMuted, size: 12 })}
      ${tx(ix + 111, y + 180.5, '/', { fill: theme.textFaint, size: 12 })}
      <rect x="${ix + 120}" y="${y + 165}" width="28" height="22" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${tx(ix + 134, y + 180.5, '...', { fill: theme.text, size: 12, font: MONO, weight: 600, anchor: 'middle' })}
      ${tx(ix + 156, y + 180.5, '/', { fill: theme.textFaint, size: 12 })}
      ${tx(ix + 166, y + 180.5, 'Refactor assistant timeline…', { fill: theme.text, size: 12, weight: 600 })}
      ${ic(ix + 388 - 40, y + 169, 14, theme.textMuted, ICONS.ellipsis)}
      ${ic(ix + 388 - 18, y + 169, 14, theme.textMuted, ICONS.panelRight)}

      <!-- Tooltip for Collapsed ... -->
      <polygon points="${ix + 130},${y + 199} ${ix + 138},${y + 199} ${ix + 134},${y + 195}" fill="${tipBg}"/>
      <rect x="${ix + 46}" y="${y + 199}" width="196" height="21" rx="5" fill="${tipBg}"/>
      ${tx(ix + 144, y + 213, 'Main conversation GUI alignment', { fill: '#f8fafc', size: 10, weight: 500, anchor: 'middle' })}

      <!-- Narrow measurement note on right -->
      ${tx(ix + 402, y + 172, 'ResizeObserver fit check', { fill: theme.textSecondary, size: 11, weight: 600 })}
      ${tx(ix + 402, y + 188, 'Measures unclipped parent;', { fill: theme.textMuted, size: 10.5 })}
      ${tx(ix + 402, y + 203, 'shrinks to ... before clipping', { fill: theme.textMuted, size: 10.5 })}
      ${tx(ix + 402, y + 218, 'active title, restores on widen.', { fill: theme.textMuted, size: 10.5 })}

      <!-- State C: Inline Rename -->
      ${tx(ix, y + 242, 'C · DOUBLE-CLICK INLINE RENAME (PARENT SEGMENT PRESERVED · NO OUTLINE)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 250, iw, 38, 8, theme.canvas, theme, 'divider')}
      ${monogramBox(ix + 10, y + 260)}
      ${tx(ix + 35, y + 273.5, 'new-multica', { fill: theme.textMuted, size: 12 })}
      ${tx(ix + 111, y + 273.5, '/', { fill: theme.textFaint, size: 12 })}
      ${tx(ix + 121, y + 273.5, 'Main conversation GUI…', { fill: theme.textMuted, size: 12 })}
      ${tx(ix + 266, y + 273.5, '/', { fill: theme.textFaint, size: 12 })}
      ${ringRect(ix + 276, y + 257, 240, 24, 5, theme.canvas, theme, 'accent')}
      ${tx(ix + 285, y + 273, 'Refactor assistant timeline', { fill: theme.text, size: 12, weight: 500 })}
      <line x1="${ix + 444}" y1="${y + 262}" x2="${ix + 444}" y2="${y + 276}" stroke="${theme.accent}" stroke-width="1.4"/>
      ${ic(ix + iw - 42, y + 262, 14, theme.textMuted, ICONS.ellipsis)}
      ${ic(ix + iw - 20, y + 262, 14, theme.textMuted, ICONS.panelRight)}

      ${hline(ix, y + 304, ix + iw, theme)}

      <!-- Footer Rules -->
      ${tx(ix, y + 322, 'LINEAGE HEADER BEHAVIOR', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${tx(ix, y + 344, '• Zero 2nd sticky bar:', { fill: theme.text, size: 11.5, weight: 600 })}
      ${tx(ix + 126, y + 344, 'Removes full-width bg-sidebar banner; canvas flows straight under header.', { fill: theme.textMuted, size: 11.5 })}
      ${tx(ix, y + 368, '• 1-click return:', { fill: theme.text, size: 11.5, weight: 600 })}
      ${tx(ix + 96, y + 368, 'Clicking parent title or collapsed ... navigates directly to source/parent.', { fill: theme.textMuted, size: 11.5 })}
      ${tx(ix, y + 392, '• Live refit:', { fill: theme.text, size: 11.5, weight: 600 })}
      ${tx(ix + 74, y + 392, 'Recomputes on pane resize, split toggle, font load, and title rename.', { fill: theme.textMuted, size: 11.5 })}
    </g>
  `;
}

// ============================================================================
// CARD 10 · T3-STYLE IN-STREAM ORIGIN PILL, HISTORY DIVIDER & SUBAGENT BAR
// ============================================================================
function renderCard10TimelineLineage(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;
  const isDark = theme.slug === 'dark';
  const tipBg = isDark ? '#272c3a' : '#18181b';

  return `
    ${renderCardFrame('10_T3流内来源胶囊与子智能体底栏', x, y, w, h, '10 · Stream Origin Pill, Earlier Turns & Subagent Bar', 'TIMELINE PILL · SUBAGENT BAR', theme)}

      ${tx(ix, y + 58, 'A · TOP-OF-STREAM LIST HEADER (TimelineHistoryControl + TimelineSystemDivider)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      <!-- 1. TimelineHistoryControl (Load earlier turns) -->
      <line x1="${ix}" y1="${y + 76}" x2="${ix + 216}" y2="${y + 76}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${tx(ix + iw / 2, y + 80, 'Load earlier turns', { fill: theme.textMuted, size: 11.5, weight: 500, anchor: 'middle' })}
      <line x1="${ix + 358}" y1="${y + 76}" x2="${ix + iw}" y2="${y + 76}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <!-- 2. Pill Variant 1: Forked from (Default interactive pill) -->
      <line x1="${ix}" y1="${y + 109}" x2="${ix + 115}" y2="${y + 109}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${ringRect(ix + 123, y + 97, 328, 24, 12, theme.canvas, theme, 'control')}
      ${ic(ix + 135, y + 103, 12, theme.textMuted, ICONS.gitFork)}
      ${tx(ix + 153, y + 113, 'Forked from', { fill: theme.textSecondary, size: 11.5, weight: 500 })}
      ${tx(ix + 227, y + 113, '·  Main conversation GUI alignment', { fill: theme.textMuted, size: 11.5, opacity: '0.8' })}
      <line x1="${ix + 459}" y1="${y + 109}" x2="${ix + iw}" y2="${y + 109}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <!-- 3. Pill Variant 2: Subagent of (Hovered pill + Tooltip) -->
      <line x1="${ix}" y1="${y + 145}" x2="${ix + 115}" y2="${y + 145}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${ringRect(ix + 123, y + 133, 328, 24, 12, theme.sidebar, theme, 'control')}
      ${ic(ix + 135, y + 139, 12, theme.text, ICONS.bot)}
      ${tx(ix + 153, y + 149, 'Subagent of', { fill: theme.text, size: 11.5, weight: 600 })}
      ${tx(ix + 228, y + 149, '·  Main conversation GUI alignment', { fill: theme.textSecondary, size: 11.5 })}
      <line x1="${ix + 459}" y1="${y + 145}" x2="${ix + iw}" y2="${y + 145}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      <polygon points="${ix + iw / 2 - 4},${y + 163} ${ix + iw / 2 + 4},${y + 163} ${ix + iw / 2},${y + 159}" fill="${tipBg}"/>
      <rect x="${ix + iw / 2 - 78}" y="${y + 163}" width="156" height="20" rx="5" fill="${tipBg}"/>
      ${tx(ix + iw / 2, y + 176.5, 'Open parent conversation', { fill: '#f8fafc', size: 10, weight: 500, anchor: 'middle' })}

      <!-- 4. Pill Variant 3: Side conversation (Context from) -->
      <line x1="${ix}" y1="${y + 206}" x2="${ix + 112}" y2="${y + 206}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${ringRect(ix + 120, y + 194, 334, 24, 12, theme.canvas, theme, 'control')}
      ${ic(ix + 132, y + 200, 12, theme.textMuted, ICONS.messageSquare)}
      ${tx(ix + 150, y + 210, 'Context from', { fill: theme.textSecondary, size: 11.5, weight: 500 })}
      ${tx(ix + 229, y + 210, '·  Main conversation GUI alignment', { fill: theme.textMuted, size: 11.5, opacity: '0.8' })}
      <line x1="${ix + 462}" y1="${y + 206}" x2="${ix + iw}" y2="${y + 206}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

      ${hline(ix, y + 232, ix + iw, theme)}

      <!-- Part B: ProviderSubagentBar -->
      ${tx(ix, y + 250, 'B · READ-ONLY SUBAGENT COMPOSER BAR (T3 ProviderSubagentBar · REPLACES EDITOR)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      <!-- Completed Subagent Bar -->
      ${ringRect(ix, y + 260, iw, 42, 12, theme.composerInner, theme, 'control')}
      ${claudeLogo(ix + 14, y + 274, 14, theme.claude)}
      ${tx(ix + 35, y + 285.5, 'Claude Sonnet 4.6', { fill: theme.text, size: 12, weight: 600 })}
      ${tx(ix + 148, y + 285.5, 'High', { fill: theme.textMuted, size: 12 })}
      ${tx(ix + 182, y + 285.5, '·  Completed · 19s', { fill: theme.textMuted, size: 12 })}
      ${tx(ix + iw - 116, y + 285.5, 'Runs on its own', { fill: theme.textMuted, size: 11.5, anchor: 'end' })}
      <rect x="${ix + iw - 106}" y="${y + 268}" width="96" height="26" rx="6.5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${ic(ix + iw - 97, y + 275, 12, theme.text, ICONS.arrowUpLeft)}
      ${tx(ix + iw - 80, y + 285.5, 'Open parent', { fill: theme.text, size: 11.5, weight: 500 })}

      <!-- Active Running Subagent Bar -->
      ${ringRect(ix, y + 312, iw, 42, 12, theme.composerInner, theme, 'control')}
      ${openaiLogo(ix + 14, y + 326, 14, theme.openai)}
      ${tx(ix + 35, y + 337.5, 'GPT-5.4 Codex', { fill: theme.text, size: 12, weight: 600 })}
      ${tx(ix + 130, y + 337.5, 'xHigh', { fill: theme.textMuted, size: 12 })}
      ${tx(ix + 170, y + 337.5, '·  Working · 14s', { fill: theme.accent, size: 12, weight: 500 })}
      ${tx(ix + iw - 116, y + 337.5, 'Runs on its own', { fill: theme.textMuted, size: 11.5, anchor: 'end' })}
      <rect x="${ix + iw - 106}" y="${y + 320}" width="96" height="26" rx="6.5" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
      ${ic(ix + iw - 97, y + 327, 12, theme.textSecondary, ICONS.arrowUpLeft)}
      ${tx(ix + iw - 80, y + 337.5, 'Open parent', { fill: theme.textSecondary, size: 11.5, weight: 500 })}

      ${tx(ix, y + 376, '• Entire centered pill is a button (no detached blue "Open source" link).', { fill: theme.textMuted, size: 11.5 })}
      ${tx(ix, y + 398, '• Delegated threads keep editable composer; native read-only subagents show Open parent bar.', { fill: theme.textMuted, size: 11.5 })}
    </g>
  `;
}

// ============================================================================
// ASSEMBLE THEME BOARD & SIDE-BY-SIDE LIGHT + DARK SVG
// ============================================================================
function buildThemeBoard(theme) {
  const boardW = 1280;
  const padX = 20;
  const innerW = boardW - padX * 2; // 1240
  const colGap = 20;
  const cardW = (innerW - colGap) / 2; // 610
  const themeLabel = theme.slug === 'light' ? 'LIGHT MODE' : 'DARK MODE';

  const secATitleY = 92;
  const heroY = 104;
  const heroH = 540;

  const secBTitleY = heroY + heroH + 30; // 674
  const row1Y = secBTitleY + 12; // 686
  const row1H = 448;

  const secCTitleY = row1Y + row1H + 30; // 1164
  const row2Y = secCTitleY + 12; // 1176
  const row2H = 476;

  const secDTitleY = row2Y + row2H + 30; // 1682
  const row3Y = secDTitleY + 12; // 1694
  const row3H = 438;

  const row4Y = row3Y + row3H + 20; // 2152
  const row4H = 452;

  const secETitleY = row4Y + row4H + 30; // 2634
  const row5Y = secETitleY + 12; // 2646
  const row5H = 420;

  const totalH = row5Y + row5H + 24; // 3090

  return {
    width: boardW,
    height: totalH,
    body: `
      <rect x="0" y="0" width="${boardW}" height="${totalH}" rx="16" fill="${theme.shell}"/>

      <g id="页头_${theme.slug}">
        ${tx(24, 34, 'BatonAI Conversation Stream & Assistant Rendering Spec v2', { fill: theme.text, size: 17.5, weight: 600 })}
        ${tx(24, 55, '1:1 Vector Spec · T3 Lineage Breadcrumb & Origin Pill · Thinking 3-State Prose · Mini-Terminal Bash · Semantic Tool Args · Inline Diff Hunks', { fill: theme.textMuted, size: 12 })}
        ${renderBadgePill(boardW - 24, 20, themeLabel, theme.canvas, theme.text, theme)}
      </g>

      <g id="分区A_整窗实景与双态对照_${theme.slug}">
        ${tx(padX, secATitleY, 'A · Full-Column Stream Context (T3 Header Breadcrumb + In-Stream Origin Pill + Completed & Live Turns)', { fill: theme.textMuted, size: 12, weight: 600 })}
        ${renderHeroShowcase(padX, heroY, innerW, heroH, theme)}
      </g>

      <g id="分区B_思考与命令执行_${theme.slug}">
        ${tx(padX, secBTitleY, 'B · Assistant Thinking (Reasoning 3 States) & Bash Command Execution (Mini-Terminal 4 States)', { fill: theme.textMuted, size: 12, weight: 600 })}
        ${renderCard01Thinking(padX, row1Y, cardW, row1H, theme)}
        ${renderCard02Bash(padX + cardW + colGap, row1Y, cardW, row1H, theme)}
      </g>

      <g id="分区C_语义化工具与代码Diff_${theme.slug}">
        ${tx(padX, secCTitleY, 'C · Semantic Tool Calls (Read / Search / Fetch / MCP / Batch Explore) & Inline File Diff Hunks', { fill: theme.textMuted, size: 12, weight: 600 })}
        ${renderCard03SemanticTools(padX, row2Y, cardW, row2H, theme)}
        ${renderCard04CodeChanges(padX + cardW + colGap, row2Y, cardW, row2H, theme)}
      </g>

      <g id="分区D_富文本回复与人机协同_${theme.slug}">
        ${tx(padX, secDTitleY, 'D · Reply Markdown & CodeBlock, Subagents, Anchored Approvals / Questions & Token Spec Matrix', { fill: theme.textMuted, size: 12, weight: 600 })}
        ${renderCard05ReplyAndCode(padX, row3Y, cardW, row3H, theme)}
        ${renderCard06Subagents(padX + cardW + colGap, row3Y, cardW, row3H, theme)}
        ${renderCard07Interactions(padX, row4Y, cardW, row4H, theme)}
        ${renderCard08UserAndTokens(padX + cardW + colGap, row4Y, cardW, row4H, theme)}
      </g>

      <g id="分区E_T3父会话返回与分支脉络_${theme.slug}">
        ${tx(padX, secETitleY, 'E · T3-Style Return-to-Parent & Lineage Navigation (Header Breadcrumb + TimelineSystemDivider Pill + ProviderSubagentBar)', { fill: theme.textMuted, size: 12, weight: 600 })}
        ${renderCard09HeaderBreadcrumb(padX, row5Y, cardW, row5H, theme)}
        ${renderCard10TimelineLineage(padX + cardW + colGap, row5Y, cardW, row5H, theme)}
      </g>
    `,
  };
}

function buildSideBySideSpec() {
  const light = buildThemeBoard(LIGHT);
  const dark = buildThemeBoard(DARK);
  const gap = 64;
  const totalW = light.width + gap + dark.width;
  const totalH = Math.max(light.height, dark.height);

  return {
    totalW,
    totalH,
    svg: `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">
  <title>BatonAI Conversation Stream &amp; Assistant Rendering Spec v2 (Light &amp; Dark 1:1 Vector)</title>
  <defs>
    ${buildDefs()}
  </defs>
  <g id="对话流与Assistant专项_v2_Light_Dark">
    <g id="对话流专项_亮色" transform="translate(0 0)">
      ${light.body}
    </g>
    <g id="对话流专项_暗色" transform="translate(${light.width + gap} 0)">
      ${dark.body}
    </g>
  </g>
</svg>
`,
  };
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const { totalW, totalH, svg } = buildSideBySideSpec();
const outPath = path.join(OUT_DIR, `batonai-conversation-stream-spec-v2-${totalW}x${totalH}.svg`);
fs.writeFileSync(outPath, svg, 'utf8');
process.stdout.write(
  `Written conversation stream spec SVG: ${outPath} (${Buffer.byteLength(svg)} bytes)\n`,
);
