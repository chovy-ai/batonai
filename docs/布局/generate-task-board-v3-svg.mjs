import fs from 'node:fs';
import path from 'node:path';
import {
  renderKanbanMain,
  renderPeekOverlay,
  renderProjectScopedMain,
} from './task-board-v3-board.mjs';
import {
  renderCreateIssueOverlay,
  renderIssueDetailMain,
  renderSpecRow,
} from './task-board-v3-detail.mjs';
import {
  CANVAS_PAD,
  CANVAS_W,
  DARK,
  DARK_X,
  estTextW,
  LIGHT,
  LIGHT_X,
  pill,
  ROW_PITCH,
  ROW_START_Y,
  renderShell,
  renderWorkPanel,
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
  WIN_W,
} from './task-board-v3-shared.mjs';

const OUT_FILE = path.join(SCRIPT_DIR, `batonai-task-board-v3-${CANVAS_W}x${TOTAL_H}.svg`);

function buildRow(rowIndex, label, subtitle, renderBodyFn) {
  const rowY = ROW_START_Y + rowIndex * ROW_PITCH;
  const y = rowY + 36;

  const lightRes = renderBodyFn(LIGHT, `clip-r${rowIndex}-light`);
  const darkRes = renderBodyFn(DARK, `clip-r${rowIndex}-dark`);
  const labelW = estTextW(label, 15, SANS, 700);

  return {
    clipDefs: `${lightRes.clipDef}\n${darkRes.clipDef}`,
    svg: `<g>
      ${tx(LIGHT_X, rowY + 16, label, { size: 15, weight: 700, fill: '#111418' })}
      ${tx(LIGHT_X + labelW + 22, rowY + 16, subtitle, { size: 13, fill: '#646e7c' })}
      ${tx(DARK_X, rowY + 16, `${label} · Dark`, { size: 15, weight: 700, fill: '#111418' })}
      <g transform="translate(${LIGHT_X} ${y})">${lightRes.svg}</g>
      <g transform="translate(${DARK_X} ${y})">${darkRes.svg}</g>
    </g>`,
  };
}

function renderWithWorkPanel(theme, clipId, opts) {
  const wp = renderWorkPanel(SHEET_X, SHEET_Y, SHEET_H, theme, opts.workPanel);
  const mx = SHEET_X + wp.width;
  const mw = SHEET_W - wp.width; // 1130
  const mainSvg = opts.renderMain(mx, SHEET_Y, mw, SHEET_H, theme);
  return renderShell(theme, {
    activeRail: 'tasks',
    tabs: opts.tabs,
    clipId,
    bodySvg: `${wp.svg}${mainSvg}`,
  });
}

function generate() {
  const rows = [
    buildRow(
      0,
      '01 · Global Kanban + 256px WorkPanel (Multica Single-Row Header)',
      '44px IssueViewHeader (View ⌄ + ListFilter | AgentsWorking + Columns3 + SquarePen) · column … + · SelectionBar',
      (theme, clipId) =>
        renderWithWorkPanel(theme, clipId, {
          tabs: [
            { title: 'All issues', icon: 'tasks', active: true },
            { title: 'BatonAI Chat', icon: 'chat', active: false },
          ],
          workPanel: {
            activeView: 'all_issues',
            activeProject: null,
            activeIssueInTree: null,
            coreExpanded: true,
            hoverProject: 'desktop',
          },
          renderMain: (mx, my, mw, mh, t) =>
            renderKanbanMain(mx, my, mw, mh, t, {
              title: 'All issues',
              showBatchBar: true,
              showWorkingChip: true,
              maxCols: 4,
              colStart: 0,
            }),
        }),
    ),
    buildRow(
      1,
      '02 · Floating Peek Preview (520px · Below Header)',
      'Space / Shift+Click · ring-2 active card · 24px PropertyPills · @Agent borderless stream · CommentTriggerChips',
      (theme, clipId) =>
        renderWithWorkPanel(theme, clipId, {
          tabs: [
            { title: 'All issues', icon: 'tasks', active: true },
            { title: 'BatonAI Chat', icon: 'chat', active: false },
          ],
          workPanel: {
            activeView: 'all_issues',
            activeProject: null,
            activeIssueInTree: null,
            coreExpanded: true,
            hoverProject: null,
          },
          renderMain: (mx, my, mw, mh, t) =>
            `${renderKanbanMain(mx, my, mw, mh, t, {
              title: 'All issues',
              showBatchBar: false,
              showWorkingChip: false,
              peekId: 'BAT-142',
              maxCols: 4,
              colStart: 1,
            })}${renderPeekOverlay(mx, my, mw, mh, t)}`,
        }),
    ),
    buildRow(
      2,
      '03 · Full-Page Issue Detail (/tasks/:id · Pure Left–Right)',
      '810px Issue Main (AgentHeaderChip · Priority⇄Check · ActivityBlock · Minimap · TriggerChips) | 320px Inspector',
      (theme, clipId) =>
        renderWithWorkPanel(theme, clipId, {
          tabs: [
            { title: 'All issues', icon: 'tasks', active: false },
            { title: 'BAT-142 · Consol…', icon: 'tasks', active: true },
          ],
          workPanel: {
            activeView: null,
            activeProject: null,
            activeIssueInTree: 'BAT-142',
            coreExpanded: true,
            hoverProject: null,
          },
          renderMain: (mx, my, mw, mh, t) => renderIssueDetailMain(mx, my, mw, mh, t),
        }),
    ),
    buildRow(
      3,
      '04 · Project Scoped Board + 300px Project Inspector',
      'Single-row Core Engine ⌄ header + | PanelRight · 3-col scoped board (6 open) · Properties & Local Directories',
      (theme, clipId) =>
        renderWithWorkPanel(theme, clipId, {
          tabs: [
            { title: 'Core Engine', icon: 'tasks', active: true },
            { title: 'BAT-142 · Consol…', icon: 'tasks', active: false },
          ],
          workPanel: {
            activeView: null,
            activeProject: 'core',
            activeIssueInTree: null,
            coreExpanded: true,
            hoverProject: null,
          },
          renderMain: (mx, my, mw, mh, t) => renderProjectScopedMain(mx, my, mw, mh, t),
        }),
    ),
    buildRow(
      4,
      '05 · Create Issue Modal (Manual ↔ Agent · Multica-Aligned)',
      'Triggered by C / WorkPanel SquarePen / Column + (zero inline quick-add) · 672px Manual ↔ 576px Agent · DraftDot',
      (theme, clipId) =>
        renderWithWorkPanel(theme, clipId, {
          tabs: [
            { title: 'All issues', icon: 'tasks', active: true },
            { title: 'BatonAI Chat', icon: 'chat', active: false },
          ],
          workPanel: {
            activeView: 'all_issues',
            activeProject: null,
            activeIssueInTree: null,
            coreExpanded: true,
            hoverProject: null,
            hasDraft: true,
          },
          renderMain: (mx, my, mw, mh, t) =>
            `${renderKanbanMain(mx, my, mw, mh, t, {
              title: 'All issues',
              showBatchBar: false,
              showWorkingChip: true,
              maxCols: 4,
              colStart: 0,
            })}${renderCreateIssueOverlay(t)}`,
        }),
    ),
  ];

  const badgeSpec = {
    h: 32,
    px: 14,
    bg: '#edf7fe',
    textColor: '#0369a1',
    size: 12.5,
    weight: 600,
  };
  const badgeMeasure = pill(0, 0, 'v3 · Mac 14" (1440×900) · Multica-Aligned', badgeSpec);
  const badgeX = CANVAS_W - CANVAS_PAD - 22 - badgeMeasure.w;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${CANVAS_W}" height="${TOTAL_H}" viewBox="0 0 ${CANVAS_W} ${TOTAL_H}">
  <title>BatonAI Task Board v3 — Mac 14" Scale (1440×900), Multica Single-Row Header, Peek, Issue Detail &amp; Create Modal (Light &amp; Dark)</title>
  <defs>
    <filter id="shadow-md-light" x="-20%" y="-20%" width="140%" height="160%">
      <feGaussianBlur stdDeviation="10"/>
    </filter>
    <filter id="shadow-lg-light" x="-20%" y="-20%" width="140%" height="160%">
      <feGaussianBlur stdDeviation="18"/>
    </filter>
    <filter id="shadow-md-dark" x="-20%" y="-20%" width="140%" height="160%">
      <feGaussianBlur stdDeviation="12"/>
    </filter>
    <filter id="shadow-lg-dark" x="-20%" y="-20%" width="140%" height="160%">
      <feGaussianBlur stdDeviation="20"/>
    </filter>
    ${rows.map((r) => r.clipDefs).join('\n    ')}
  </defs>

  <!-- Artboard Backdrop -->
  <rect x="0" y="0" width="${CANVAS_W}" height="${TOTAL_H}" fill="#e6eaef"/>

  <!-- Top Board Title Banner -->
  <rect x="24" y="20" width="${CANVAS_W - 48}" height="86" rx="12" fill="#ffffff" stroke="#0f1720" stroke-opacity="0.08" stroke-width="1"/>
  ${tx(48, 54, 'BatonAI Task Board v3 · Mac 14" Scale (1440×900) · Multica-Aligned Header, Peek, Issue Detail & Create Modal', { size: 21, weight: 700, fill: '#111418' })}
  ${tx(48, 82, 'Left: Light Mode (1440×900)   ·   Right: Dark Mode (1440×900)   ·   Single-row IssueViewHeader · Pure Left–Right Detail · Borderless @Agent Stream', { size: 13.5, fill: '#646e7c' })}
  ${pill(badgeX, 47, 'v3 · Mac 14" (1440×900) · Multica-Aligned', badgeSpec).svg}

  ${rows.map((r) => r.svg).join('\n\n  ')}

  <!-- Row 6: Interaction & Architecture Spec Cards (Light left / Dark right) -->
  ${renderSpecRow(LIGHT_X, SPEC_Y, WIN_W, SPEC_H, LIGHT)}
  ${renderSpecRow(DARK_X, SPEC_Y, WIN_W, SPEC_H, DARK)}
</svg>
`;

  fs.writeFileSync(OUT_FILE, svg, 'utf8');
  process.stdout.write(
    `Generated ${OUT_FILE} (${(svg.length / 1024).toFixed(1)} KB, ${CANVAS_W}x${TOTAL_H})\n`,
  );
}

generate();
