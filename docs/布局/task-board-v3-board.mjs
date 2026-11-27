import {
  batonBtn,
  claudeIcon,
  estTextW,
  icon,
  MONO,
  openaiIcon,
  panelSurface,
  pill,
  priorityGlyph,
  renderAgentStreamTimeline,
  renderBoardCard,
  renderCommentComposer,
  renderMentionComment,
  renderProgressRing,
  SANS,
  statusDotIcon,
  tx,
} from './task-board-v3-shared.mjs';

function buildKanbanColumns(scopedProject, showBatchBar, peekId) {
  const columns = [
    {
      key: 'backlog',
      title: 'Backlog',
      count: 2,
      cards: [
        {
          key: 'BAT-148',
          projectKey: 'desktop',
          priority: 'low',
          title: 'Add keyboard shortcut',
          title2: 'cheatsheet modal',
          project: scopedProject ? null : 'Desktop',
          projectTone: 2,
          labels: [{ name: 'UI', color: '#8b5cf6' }],
          assigneeKind: 'none',
          due: 'Dec 4',
        },
        {
          key: 'BAT-149',
          projectKey: 'docs',
          priority: 'none',
          title: 'Export weekly task',
          title2: 'digest metrics',
          project: scopedProject ? null : 'Docs',
          projectTone: 4,
          labels: [{ name: 'Spec', color: '#0ea5e9' }],
          assigneeKind: 'user',
        },
      ],
    },
    {
      key: 'todo',
      title: 'Todo',
      count: 3,
      cards: [
        {
          key: 'BAT-145',
          projectKey: 'core',
          priority: 'high',
          title: 'Sync Kanban primitives',
          title2: 'into @batonai/ui',
          project: scopedProject ? null : 'Core',
          projectTone: 0,
          labels: [{ name: 'UI', color: '#8b5cf6' }],
          assigneeKind: 'codex',
          due: 'Nov 29',
        },
        {
          key: 'BAT-146',
          projectKey: 'core',
          priority: 'medium',
          title: 'Expose reusable turn',
          title2: 'transcript component',
          project: scopedProject ? null : 'Core',
          projectTone: 0,
          labels: [{ name: 'Web', color: '#3b82f6' }],
          assigneeKind: 'none',
          subProgress: '1/3',
        },
        {
          key: 'BAT-147',
          projectKey: 'desktop',
          priority: 'low',
          title: 'Persist board filter presets',
          project: scopedProject ? null : 'Desktop',
          projectTone: 2,
          labels: [],
          assigneeKind: 'user',
        },
      ],
    },
    {
      key: 'in_progress',
      title: 'In Progress',
      count: 2,
      cards: [
        {
          key: 'BAT-142',
          projectKey: 'core',
          priority: 'urgent',
          selected: showBatchBar,
          peeked: peekId === 'BAT-142',
          agentState: 'running',
          agentTimer: '1m 24s',
          title: 'Consolidate project module',
          title2: 'into issue daemon service',
          project: scopedProject ? null : 'Core',
          projectTone: 0,
          labels: [
            { name: 'Go', color: '#10b981' },
            { name: 'Daemon', color: '#f59e0b' },
          ],
          assigneeKind: 'claude',
          due: 'Nov 28',
          subProgress: '2/3',
        },
        {
          key: 'BAT-143',
          projectKey: 'core',
          priority: 'high',
          agentState: 'running',
          agentTimer: '42s',
          title: 'Wire comment rerun',
          title2: 'with live event catch-up',
          project: scopedProject ? null : 'Core',
          projectTone: 0,
          labels: [{ name: 'Daemon', color: '#f59e0b' }],
          assigneeKind: 'codex',
          due: 'Nov 28',
        },
      ],
    },
    {
      key: 'in_review',
      title: 'In Review',
      count: 2,
      cards: [
        {
          key: 'BAT-140',
          projectKey: 'core',
          priority: 'medium',
          selected: showBatchBar,
          title: 'Auto git worktree isolation',
          project: scopedProject ? null : 'Core',
          projectTone: 0,
          labels: [{ name: 'Git', color: '#ec4899' }],
          assigneeKind: 'claude',
          subProgress: '3/3',
        },
        {
          key: 'BAT-141',
          projectKey: 'core',
          priority: 'low',
          title: 'Fallback to in-place on',
          title2: 'non-Git local folders',
          project: scopedProject ? null : 'Core',
          projectTone: 0,
          labels: [{ name: 'Daemon', color: '#f59e0b' }],
          assigneeKind: 'user',
        },
      ],
    },
    {
      key: 'done',
      title: 'Done',
      count: 5,
      cards: [
        {
          key: 'BAT-138',
          projectKey: 'desktop',
          priority: 'medium',
          title: 'Unified WorkPanel tree',
          title2: 'keyboard navigation',
          project: scopedProject ? null : 'Desktop',
          projectTone: 2,
          labels: [{ name: 'UI', color: '#8b5cf6' }],
          assigneeKind: 'claude',
          subProgress: '4/4',
        },
      ],
    },
  ];

  if (!scopedProject) {
    return columns;
  }

  return columns.map((col) => {
    const filteredCards = col.cards.filter((c) => c.projectKey === 'core');
    return {
      ...col,
      count: col.key === 'done' ? 12 : filteredCards.length,
      cards: filteredCards,
    };
  });
}

function renderWorkingAgentsChip(x, y, theme) {
  const w = 56;
  const h = 26;
  const cy = y + h / 2;
  const av1Cx = x + 15;
  const av2Cx = x + 27;

  return {
    w,
    svg: `<g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${theme.accentBg}"/>
      <circle cx="${av1Cx}" cy="${cy}" r="9" fill="${theme.canvas}"/>
      <circle cx="${av1Cx}" cy="${cy}" r="8" fill="${theme.surfaceMuted}"/>
      ${claudeIcon(av1Cx - 6, cy - 6, 12, theme.claude)}
      <circle cx="${av2Cx}" cy="${cy}" r="9" fill="${theme.canvas}"/>
      <circle cx="${av2Cx}" cy="${cy}" r="8" fill="${theme.surfaceMuted}"/>
      ${openaiIcon(av2Cx - 6, cy - 6, 12, theme.openai)}
      ${tx(x + 46, cy + 4.1, '2', { size: 12, weight: 500, fill: theme.accent, font: MONO, anchor: 'middle' })}
    </g>`,
  };
}

function renderHeaderLeft(mx, my, theme, opts) {
  const { title, scopedProject, activeFilterCount = 0 } = opts;
  const label = scopedProject ?? title;
  const labelW = estTextW(label, 14.5, SANS, 500);
  const textX = scopedProject ? mx + 44 : mx + 40;
  const chevX = textX + labelW + 5;
  const filterX = chevX + 12 + 12;

  const leading = scopedProject
    ? `<rect x="${mx + 16}" y="${my + 12}" width="20" height="20" rx="5" fill="${theme.badgeTones[0].fill}"/>
       ${tx(mx + 26, my + 25.5, 'BA', { size: 10, weight: 700, fill: theme.badgeTones[0].text, anchor: 'middle' })}`
    : icon(mx + 16, my + 14, 16, theme.textMuted, 'listTodo', 1.85);

  const filterSvg =
    activeFilterCount > 0
      ? `<rect x="${filterX}" y="${my + 8}" width="42" height="28" rx="6" fill="${theme.accentBg}"/>
         ${icon(filterX + 6, my + 14, 16, theme.accent, 'listFilter', 1.85)}
         ${tx(filterX + 31, my + 26.2, String(activeFilterCount), { size: 11.5, weight: 600, fill: theme.accent, font: MONO, anchor: 'middle' })}`
      : icon(filterX + 6, my + 14, 16, theme.textMuted, 'listFilter', 1.8);

  return `
    ${leading}
    ${tx(textX, my + 27.1, label, { size: 14.5, weight: 500, fill: theme.text })}
    ${icon(chevX, my + 16, 12, theme.textMuted, 'chevDown', 1.85)}
    ${filterSvg}`;
}

function renderHeaderRight(mx, my, mw, theme, opts) {
  const { scopedProject, showWorkingChip } = opts;
  const parts = [];
  let cursorRight = mx + mw - 16;

  if (scopedProject) {
    const panelX = cursorRight - 28;
    const dividerX = mx + mw - 52;
    parts.push(
      `<rect x="${panelX}" y="${my + 8}" width="28" height="28" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`,
      icon(panelX + 6, my + 14, 16, theme.text, 'sidebarRight', 1.8),
      `<line x1="${dividerX}" y1="${my + 14}" x2="${dividerX}" y2="${my + 30}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderControlOp}"/>`,
    );
    cursorRight = dividerX - 8;
  }

  const newIssueX = cursorRight - 28;
  parts.push(icon(newIssueX + 6, my + 14, 16, theme.textMuted, 'squarePen', 1.8));
  cursorRight = newIssueX - 4;

  const displayX = cursorRight - 28;
  parts.push(icon(displayX + 6, my + 14, 16, theme.textMuted, 'columns3', 1.8));
  cursorRight = displayX - 4;

  if (showWorkingChip) {
    const chip = renderWorkingAgentsChip(cursorRight - 56, my + 9, theme);
    parts.push(chip.svg);
  }

  return parts.join('\n    ');
}

function renderIssueViewHeader(mx, my, mw, theme, opts) {
  return `<g>
    <rect x="${mx}" y="${my}" width="${mw}" height="44" fill="${theme.canvas}"/>
    ${renderHeaderLeft(mx, my, theme, opts)}
    ${renderHeaderRight(mx, my, mw, theme, opts)}
    <line x1="${mx}" y1="${my + 44}" x2="${mx + mw}" y2="${my + 44}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
  </g>`;
}

function renderBoardColumn(cx, cy, colW, ch, col, theme) {
  let cardY = cy + 40;
  const cardsSvg = col.cards
    .map((c) => {
      const res = renderBoardCard(cx + 8, cardY, colW - 16, c, theme);
      cardY += res.h + 10;
      return res.svg;
    })
    .join('\n');

  const countX = cx + 31 + estTextW(col.title, 13.5, SANS, 600) + 8;

  return `<g>
    <rect x="${cx}" y="${cy}" width="${colW}" height="${ch}" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.75"/>
    ${statusDotIcon(cx + 12, cy + 13, col.key, theme, 14)}
    ${tx(cx + 31, cy + 24.5, col.title, { size: 13.5, weight: 600, fill: theme.text })}
    ${tx(countX, cy + 24.5, String(col.count), { size: 12, fill: theme.textMuted, font: MONO })}
    ${icon(cx + colW - 44, cy + 13, 14, theme.textMuted, 'ellipsis', 1.85)}
    ${icon(cx + colW - 24, cy + 13, 14, theme.textMuted, 'plus', 1.85)}
    ${cardsSvg}
  </g>`;
}

function renderBatchBar(mx, my, mw, mh, theme) {
  const btnSpecs = [
    { lbl: 'Clear', variant: 'outline' },
    { lbl: 'Status', variant: 'outline', trailingIcon: 'chevDown' },
    { lbl: 'Priority', variant: 'outline', trailingIcon: 'chevDown' },
    { lbl: 'Assignee', variant: 'outline', trailingIcon: 'chevDown' },
    { lbl: 'Delete', variant: 'destructive' },
  ];
  const measured = btnSpecs.map((spec) => ({
    ...spec,
    w: batonBtn(0, 0, spec.lbl, theme, {
      variant: spec.variant,
      size: 'sm',
      px: 10,
      trailingIcon: spec.trailingIcon,
    }).w,
  }));
  const btnsTotalW = measured.reduce((acc, b) => acc + b.w, 0) + (measured.length - 1) * 7;
  const summaryW = estTextW('2 selected', 13, SANS, 500);
  const summaryGap = 16;
  const bw = 16 + summaryW + summaryGap + btnsTotalW + 16;
  const bh = 48;
  const bx = mx + Math.round((mw - bw) / 2);
  const by = my + mh - bh - 16;
  let curBx = bx + 16 + summaryW + summaryGap;
  const btnsSvg = measured
    .map((b) => {
      const res = batonBtn(curBx, by + 9, b.lbl, theme, {
        variant: b.variant,
        size: 'sm',
        px: 10,
        trailingIcon: b.trailingIcon,
      });
      curBx += res.w + 7;
      return res.svg;
    })
    .join('\n      ');
  return `<g>
    ${panelSurface(bx, by, bw, bh, 10, theme, 'md')}
    ${tx(bx + 16, by + 28.5, '2 selected', { size: 13, weight: 500, fill: theme.textMuted })}
    ${btnsSvg}
  </g>`;
}

export function renderKanbanMain(mx, my, mw, mh, theme, opts = {}) {
  const {
    title = 'All issues',
    scopedProject = null,
    showBatchBar = true,
    peekId = null,
    maxCols = 4,
    colStart = 0,
    showWorkingChip = !peekId,
    activeFilterCount = 0,
  } = opts;

  const headerH = 44;
  const boardY = my + headerH;
  const cy = boardY + 12;
  const ch = mh - headerH - 24;

  const headerSvg = renderIssueViewHeader(mx, my, mw, theme, {
    title,
    scopedProject,
    showWorkingChip,
    activeFilterCount,
  });

  const allCols = buildKanbanColumns(scopedProject, showBatchBar, peekId);
  const columnsData = allCols.slice(colStart, colStart + maxCols);
  const colGap = 12;
  const colW = Math.floor((mw - 32 - colGap * (maxCols - 1)) / maxCols);

  const colsSvg = columnsData
    .map((col, idx) => {
      const cx = mx + 16 + idx * (colW + colGap);
      return renderBoardColumn(cx, cy, colW, ch, col, theme);
    })
    .join('\n');

  const batchBarSvg = showBatchBar ? renderBatchBar(mx, my, mw, mh, theme) : '';
  return `${headerSvg}${colsSvg}${batchBarSvg}`;
}

function renderPeekHeader(px, py, pw, theme) {
  const projW = estTextW('Core Engine', 12, SANS, 400);
  const projX = px + 112;
  const chevX = projX + projW + 4;
  const keyX = chevX + 15;

  const rightEdge = px + pw - 12;
  const closeX = rightEdge - 14;
  const maxX = closeX - 24;
  const moreX = maxX - 24;
  const pinX = moreX - 24;
  const dividerX = pinX - 14;

  const workLabel = 'Working';
  const workW = 8 + 12 + 5 + estTextW(workLabel, 11.5, SANS, 500) + 8;
  const workX = dividerX - 10 - workW;

  return `<g>
    ${icon(px + 14, py + 15, 14, theme.textMuted, 'chevUp', 1.85)}
    ${icon(px + 34, py + 15, 14, theme.textMuted, 'chevDown', 1.85)}
    ${tx(px + 56, py + 26.2, '1 / 2', { size: 12, fill: theme.textMuted, font: MONO })}
    <line x1="${px + 102}" y1="${py + 15}" x2="${px + 102}" y2="${py + 29}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderControlOp}"/>
    ${tx(projX, py + 26.2, 'Core Engine', { size: 12, fill: theme.textMuted })}
    ${icon(chevX, py + 16, 12, theme.textFaint, 'chevRight', 1.85)}
    ${tx(keyX, py + 26.2, 'BAT-142', { size: 12.5, weight: 600, fill: theme.text, font: MONO })}

    <rect x="${workX}" y="${py + 10}" width="${workW}" height="24" rx="6" fill="${theme.accentBg}" stroke="${theme.accent}" stroke-opacity="0.3" stroke-width="0.8"/>
    ${claudeIcon(workX + 8, py + 16, 12, theme.claude)}
    ${tx(workX + 25, py + 25.9, workLabel, { size: 11.5, weight: 500, fill: theme.accent })}

    <line x1="${dividerX}" y1="${py + 16}" x2="${dividerX}" y2="${py + 28}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderControlOp}"/>
    <rect x="${pinX - 5}" y="${py + 10}" width="24" height="24" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${icon(pinX, py + 15, 14, theme.text, 'pin', 1.85)}
    ${icon(moreX, py + 15, 14, theme.textMuted, 'ellipsis', 1.85)}
    ${icon(maxX, py + 15, 14, theme.textMuted, 'maximize', 1.85)}
    ${icon(closeX, py + 15, 14, theme.textMuted, 'x', 1.85)}
    <line x1="${px}" y1="${py + 44}" x2="${px + pw}" y2="${py + 44}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
  </g>`;
}

function renderPeekPropertyPills(x, y, theme) {
  const row1 = [];
  let cx = x;

  const statusPill = pill(cx, y, 'In Progress', {
    h: 24,
    px: 8,
    rx: 7,
    bg: theme.warningBg,
    textColor: theme.warningText,
    dotColor: '#f59e0b',
    size: 12,
  });
  row1.push(statusPill.svg);
  cx += statusPill.w + 6;

  const urgentW = 7 + 14 + 5 + estTextW('Urgent', 12, SANS, 500) + 8;
  row1.push(`<g>
    <rect x="${cx}" y="${y}" width="${urgentW}" height="24" rx="7" fill="${theme.dangerBg}"/>
    ${priorityGlyph(cx + 7, y + 5, 'urgent', theme)}
    ${tx(cx + 26, y + 16.1, 'Urgent', { size: 12, weight: 500, fill: theme.dangerText })}
  </g>`);
  cx += urgentW + 6;

  const claudeW = 7 + 14 + 5 + estTextW('Claude Code', 12, SANS, 500) + 8;
  row1.push(`<g>
    <rect x="${cx}" y="${y}" width="${claudeW}" height="24" rx="7" fill="${theme.surfaceMuted}" stroke="${theme.borderControl}" stroke-opacity="0.1" stroke-width="0.8"/>
    ${claudeIcon(cx + 7, y + 5, 14, theme.claude)}
    ${tx(cx + 26, y + 16.1, 'Claude Code', { size: 12, weight: 500, fill: theme.text })}
  </g>`);
  cx += claudeW + 6;

  const tone = theme.badgeTones[0];
  const projW = 6 + 16 + 5 + estTextW('Core Engine', 12, SANS, 500) + 8;
  row1.push(`<g>
    <rect x="${cx}" y="${y}" width="${projW}" height="24" rx="7" fill="${theme.surfaceMuted}" stroke="${theme.borderControl}" stroke-opacity="0.1" stroke-width="0.8"/>
    <rect x="${cx + 6}" y="${y + 4}" width="16" height="16" rx="4" fill="${tone.fill}"/>
    ${tx(cx + 14, y + 15.5, 'BA', { size: 10, weight: 700, fill: tone.text, anchor: 'middle' })}
    ${tx(cx + 27, y + 16.1, 'Core Engine', { size: 12, weight: 500, fill: theme.text })}
  </g>`);

  const row2Y = y + 30;
  const goPill = pill(x, row2Y, 'Go', {
    h: 24,
    px: 8,
    rx: 7,
    bg: theme.surfaceMuted,
    textColor: theme.textSecondary,
    borderColor: theme.borderControl,
    borderOp: '0.1',
    dotColor: '#10b981',
    size: 12,
  });
  const daemonPill = pill(x + goPill.w + 6, row2Y, 'Daemon', {
    h: 24,
    px: 8,
    rx: 7,
    bg: theme.surfaceMuted,
    textColor: theme.textSecondary,
    borderColor: theme.borderControl,
    borderOp: '0.1',
    dotColor: '#f59e0b',
    size: 12,
  });

  return `${row1.join('\n    ')}\n    ${goPill.svg}\n    ${daemonPill.svg}`;
}

function renderPeekSubIssuesStrip(x, y, w, theme) {
  const titleW = estTextW('Sub-issues', 12.5, SANS, 500);
  const ringCx = x + 28 + titleW + 14;
  return `<g>
    <rect x="${x}" y="${y}" width="${w}" height="30" rx="7" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.75"/>
    ${icon(x + 10, y + 9, 12, theme.textMuted, 'chevRight', 1.85)}
    ${tx(x + 28, y + 19.3, 'Sub-issues', { size: 12.5, weight: 500, fill: theme.text })}
    ${renderProgressRing(ringCx, y + 15, '2/3', theme)}
    ${tx(ringCx + 11, y + 19.1, '2/3', { size: 11.5, weight: 500, fill: theme.textMuted, font: MONO })}
    ${icon(x + w - 23, y + 8.5, 13, theme.textMuted, 'plus', 1.85)}
  </g>`;
}

function renderPeekActivity(ix, actHdrY, iw, theme) {
  const collapsedLabel = '4 activities';
  const collapsedW = estTextW(collapsedLabel, 11.5, SANS, 400);

  const commentY = actHdrY + 11;
  const mentionComment = renderMentionComment(ix, commentY, iw, theme, {
    line1: 'Keep the 208xxx error codes unchanged so',
    line2: 'desktop callers stay compatible after the module merge.',
    showHoverActions: true,
    reaction: null,
  });

  const replyY = commentY + mentionComment.h + 24;
  const runLabelX = ix + 20 + estTextW('Claude Code', 13, SANS, 600) + 8;
  const delW = estTextW('-14', 12, MONO, 500);
  const timelineY = replyY + 11;
  const timelineBottom = timelineY + 166;
  const proseY = timelineBottom + 23;
  const genY = proseY + 24;

  return `<g>
    ${tx(ix, actHdrY, 'Activity', { size: 13.5, weight: 600, fill: theme.text })}
    ${icon(ix + iw - collapsedW - 15, actHdrY - 10, 12, theme.textMuted, 'chevRight', 1.8)}
    ${tx(ix + iw, actHdrY, collapsedLabel, { size: 11.5, fill: theme.textMuted, anchor: 'end' })}
    ${mentionComment.svg}

    ${claudeIcon(ix, replyY - 11.5, 14, theme.claude)}
    ${tx(ix + 20, replyY, 'Claude Code', { size: 13, weight: 600, fill: theme.text })}
    ${tx(runLabelX, replyY, '· Run #3', { size: 12, fill: theme.textMuted, font: MONO })}
    ${tx(ix + iw - delW - 8, replyY, '+64', { size: 12, weight: 500, fill: theme.diffAdd, font: MONO, anchor: 'end' })}
    ${tx(ix + iw, replyY, '-14', { size: 12, weight: 500, fill: theme.diffDel, font: MONO, anchor: 'end' })}

    ${renderAgentStreamTimeline(ix, timelineY, iw, theme, {
      thoughtText: 'Checking SQLite migration & race tests…',
      thoughtTime: '8s',
      readPath: 'daemon/internal/modules/issue/module.go',
      editPath: 'daemon/internal/modules/issue/module.go',
      editAdd: '+64',
      editDel: '-14',
      bashCmd: 'go test -race ./modules/issue',
      bashTimer: '1m 24s',
      outLine1: 'ok   .../daemon/internal/modules/issue  0.42s',
      outLine2: '> verifying task_board_test & stream catch-up…',
    })}

    ${tx(ix, proseY, 'Merged project tables and Connect service into modules/issue.', { size: 13.5, fill: theme.text })}
    ${icon(ix, genY - 11, 14, theme.accent, 'loader', 2)}
    ${tx(ix + 20, genY, 'Generating reply…', { size: 12.5, fill: theme.textMuted })}
  </g>`;
}

export function renderPeekOverlay(mx, my, mw, mh, theme) {
  const pw = 520;
  const px = mx + mw - pw - 10;
  const py = my + 54;
  const ph = mh - 64;
  const ix = px + 22;
  const iw = pw - 44;

  const utilY = py + 218;
  const subY = py + 248;
  const divY = py + 290;
  const actHdrY = py + 312;
  const compH = 84;
  const compY = py + ph - compH - 16;

  return `<g>
    ${panelSurface(px, py, pw, ph, 12, theme, 'lg')}
    ${renderPeekHeader(px, py, pw, theme)}

    ${tx(ix, py + 72, 'Consolidate project module into issue', { size: 18.5, weight: 600, fill: theme.text })}
    ${tx(ix, py + 95, 'daemon service', { size: 18.5, weight: 600, fill: theme.text })}

    ${renderPeekPropertyPills(ix, py + 109, theme)}

    ${tx(ix, py + 186, 'Merge daemon/internal/modules/project into modules/issue while', { size: 13.5, fill: theme.textSecondary })}
    ${tx(ix, py + 206, 'keeping 208xxx status codes, project.proto RPCs, and WS topic.', { size: 13.5, fill: theme.textSecondary })}

    <rect x="${ix}" y="${utilY}" width="42" height="20" rx="10" fill="${theme.accentBg}" stroke="${theme.accent}" stroke-opacity="0.3" stroke-width="0.75"/>
    ${tx(ix + 21, utilY + 13.8, '👍 2', { size: 11.5, weight: 500, fill: theme.accent, anchor: 'middle' })}
    ${icon(ix + 52, utilY + 3.5, 13, theme.textMuted, 'smilePlus', 1.75)}
    ${icon(ix + 75, utilY + 3.5, 13, theme.textMuted, 'paperclip', 1.75)}

    ${renderPeekSubIssuesStrip(ix, subY, iw, theme)}

    <line x1="${ix}" y1="${divY}" x2="${ix + iw}" y2="${divY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${renderPeekActivity(ix, actHdrY, iw, theme)}

    ${renderCommentComposer(ix, compY, iw, compH, 'Leave a comment or @mention…', theme, {
      triggerChip: { label: 'Add to current run' },
    })}
  </g>`;
}

function renderProjectPropertiesSection(sideX, propY, theme) {
  const propLabelW = estTextW('Properties', 12.5, SANS, 600);
  const statusPill = pill(sideX + 92, propY + 27, 'Active', {
    h: 23,
    px: 8,
    bg: theme.successBg,
    textColor: theme.successText,
    dotColor: theme.successText,
    size: 11.5,
  });

  return `<g>
    ${tx(sideX + 16, propY + 12, 'Properties', { size: 12.5, weight: 600, fill: theme.textMuted })}
    ${icon(sideX + 16 + propLabelW + 5, propY + 2, 12, theme.textMuted, 'chevDown', 1.85)}

    ${tx(sideX + 16, propY + 42, 'Status', { size: 12, fill: theme.textMuted })}
    ${statusPill.svg}

    ${tx(sideX + 16, propY + 72, 'Priority', { size: 12, fill: theme.textMuted })}
    ${priorityGlyph(sideX + 92, propY + 60, 'high', theme)}
    ${tx(sideX + 114, propY + 72, 'High', { size: 13, weight: 500, fill: theme.text })}

    ${tx(sideX + 16, propY + 102, 'Lead', { size: 12, fill: theme.textMuted })}
    <circle cx="${sideX + 100}" cy="${propY + 97.5}" r="8" fill="${theme.badgeTones[1].fill}"/>
    ${tx(sideX + 100, propY + 101.2, 'C', { size: 11, weight: 600, fill: theme.badgeTones[1].text, anchor: 'middle' })}
    ${tx(sideX + 114, propY + 102, 'Chovy', { size: 13, weight: 500, fill: theme.text })}

    ${tx(sideX + 16, propY + 132, 'Target', { size: 12, fill: theme.textMuted })}
    ${tx(sideX + 92, propY + 132, 'Nov 20 → Dec 15', { size: 12, fill: theme.textSecondary, font: MONO })}
  </g>`;
}

function renderProjectDirectoriesSection(sideX, dirY, drawerW, theme) {
  const isDark = theme.slug === 'dark';
  const dirLabelW = estTextW('Local Directories', 12.5, SANS, 600);
  const card1Y = dirY + 24;
  const card2Y = card1Y + 122;
  const ctaY = card2Y + 114;

  const gitTagX = sideX + 47 + estTextW('main-repo', 13, SANS, 600) + 8;
  const gitTag = pill(gitTagX, card1Y + 6, 'Git · HEAD', {
    h: 21,
    px: 7,
    bg: theme.successBg,
    textColor: theme.successText,
    size: 11,
  });

  const nonGitTagX = sideX + 47 + estTextW('docs-notes', 13, SANS, 600) + 8;
  const nonGitTag = pill(nonGitTagX, card2Y + 6, 'Non-Git', {
    h: 21,
    px: 7,
    bg: theme.surfaceMuted,
    textColor: theme.textMuted,
    size: 11,
  });

  const segW = drawerW - 52;
  const segHalfW = Math.floor((drawerW - 56) / 2);
  const ctaLabel = 'Add project folder…';
  const ctaContentW = 15 + 7 + estTextW(ctaLabel, 13, SANS, 500);
  const ctaStartX = sideX + 16 + Math.round((drawerW - 32 - ctaContentW) / 2);

  return `<g>
    ${tx(sideX + 16, dirY + 12, 'Local Directories', { size: 12.5, weight: 600, fill: theme.textMuted })}
    ${icon(sideX + 16 + dirLabelW + 5, dirY + 2, 12, theme.textMuted, 'chevDown', 1.85)}
    ${tx(sideX + drawerW - 16, dirY + 12, '2 bound', { size: 12, fill: theme.textMuted, font: MONO, anchor: 'end' })}

    <rect x="${sideX + 16}" y="${card1Y}" width="${drawerW - 32}" height="110" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.8"/>
    ${icon(sideX + 26, card1Y + 10, 15, theme.textSecondary, 'gitBranch', 1.85)}
    ${tx(sideX + 47, card1Y + 21.5, 'main-repo', { size: 13, weight: 600, fill: theme.text })}
    ${gitTag.svg}
    ${icon(sideX + drawerW - 38, card1Y + 10, 14, theme.textMuted, 'trash', 1.75)}
    ${tx(sideX + 26, card1Y + 46, '~/Desktop/new-multica', { size: 12.5, fill: theme.textMuted, font: MONO })}
    <rect x="${sideX + 26}" y="${card1Y + 64}" width="${segW}" height="32" rx="6" fill="${isDark ? '#0f1117' : theme.surfaceMuted}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.75"/>
    <rect x="${sideX + 28}" y="${card1Y + 66}" width="${segHalfW}" height="28" rx="5" fill="${isDark ? '#232937' : theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="${isDark ? '0.18' : theme.borderControlOp}" stroke-width="0.85"/>
    ${tx(sideX + 28 + segHalfW / 2, card1Y + 84.2, 'Git Worktree', { size: 12, weight: 600, fill: theme.text, anchor: 'middle' })}
    ${tx(sideX + 28 + segHalfW + segHalfW / 2, card1Y + 84.2, 'In-place', { size: 12, fill: theme.textMuted, anchor: 'middle' })}

    <rect x="${sideX + 16}" y="${card2Y}" width="${drawerW - 32}" height="100" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.8"/>
    ${icon(sideX + 26, card2Y + 10, 15, theme.textMuted, 'folder', 1.8)}
    ${tx(sideX + 47, card2Y + 21.5, 'docs-notes', { size: 13, weight: 600, fill: theme.text })}
    ${nonGitTag.svg}
    ${icon(sideX + drawerW - 38, card2Y + 10, 14, theme.textMuted, 'trash', 1.75)}
    ${tx(sideX + 26, card2Y + 46, '~/Documents/baton-specs', { size: 12.5, fill: theme.textMuted, font: MONO })}
    ${pill(sideX + 26, card2Y + 62, 'In-place only (auto-detected)', { h: 23, px: 8, bg: theme.surfaceMuted, textColor: theme.textSecondary, size: 11.5 }).svg}

    <rect x="${sideX + 16}" y="${ctaY}" width="${drawerW - 32}" height="34" rx="6" fill="${theme.input}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.85"/>
    ${icon(ctaStartX, ctaY + 9.5, 15, theme.text, 'folderPlus', 1.9)}
    ${tx(ctaStartX + 22, ctaY + 21.2, ctaLabel, { size: 13, weight: 500, fill: theme.text })}
  </g>`;
}

export function renderProjectScopedMain(mx, my, mw, mh, theme) {
  const drawerW = 300;
  const boardW = mw - drawerW;
  const sideX = mx + boardW;
  const py0 = my + 44;

  const leftBoard = renderKanbanMain(mx, my, boardW, mh, theme, {
    scopedProject: 'Core Engine',
    showBatchBar: false,
    maxCols: 3,
    colStart: 1,
    showWorkingChip: true,
  });

  const drawer = `<g>
    <line x1="${sideX}" y1="${my}" x2="${sideX}" y2="${my + mh}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    <rect x="${sideX + 0.5}" y="${my}" width="${drawerW - 0.5}" height="${mh}" fill="${theme.sidebar}"/>
    ${tx(sideX + 16, my + 27, 'Project Settings', { size: 14, weight: 600, fill: theme.text })}
    ${icon(sideX + drawerW - 31, my + 14.5, 15, theme.textMuted, 'x', 1.75)}
    <line x1="${sideX}" y1="${py0}" x2="${sideX + drawerW}" y2="${py0}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>

    <rect x="${sideX + 16}" y="${py0 + 18}" width="32" height="32" rx="7" fill="${theme.badgeTones[0].fill}"/>
    ${tx(sideX + 32, py0 + 38.2, 'BA', { size: 12, weight: 700, fill: theme.badgeTones[0].text, anchor: 'middle' })}
    ${tx(sideX + 58, py0 + 32, 'Core Engine', { size: 15, weight: 600, fill: theme.text })}
    ${tx(sideX + 58, py0 + 49, '12 / 18 done · 2 running', { size: 12, fill: theme.textMuted, font: MONO })}

    <rect x="${sideX + 16}" y="${py0 + 62}" width="${drawerW - 32}" height="6" rx="3" fill="${theme.progressTrack}"/>
    <rect x="${sideX + 16}" y="${py0 + 62}" width="${Math.round((drawerW - 32) * 0.67)}" height="6" rx="3" fill="${theme.actionFill}"/>
    ${tx(sideX + 16, py0 + 88, 'Daemon backend, SQLite store & isolated', { size: 12.5, fill: theme.textSecondary })}
    ${tx(sideX + 16, py0 + 106, 'Git worktree execution.', { size: 12.5, fill: theme.textSecondary })}

    ${renderProjectPropertiesSection(sideX, py0 + 130, theme)}
    ${renderProjectDirectoriesSection(sideX, py0 + 296, drawerW, theme)}
  </g>`;

  return `${leftBoard}${drawer}`;
}
