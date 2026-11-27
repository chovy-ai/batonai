import {
  batonBtn,
  claudeIcon,
  estTextW,
  icon,
  MONO,
  panelSurface,
  pill,
  priorityGlyph,
  renderAgentStreamTimeline,
  renderCommentComposer,
  renderMentionComment,
  renderProgressRing,
  SANS,
  SHEET_H,
  SHEET_W,
  SHEET_X,
  SHEET_Y,
  statusDotIcon,
  tx,
} from './task-board-v3-shared.mjs';

function renderDetailHeader(mx, my, sideX, theme) {
  const badgeTone = theme.badgeTones[0];
  const projLabel = 'Core Engine';
  const projW = Math.round(estTextW(projLabel, 13, SANS, 400) * 0.96);
  const chevX = mx + 44 + projW + 5;

  const rightEdge = sideX - 14;
  const toggleX = rightEdge - 28;
  const moreX = toggleX - 4 - 28;
  const pinX = moreX - 4 - 28;
  const divX = pinX - 6;

  const chipLabel = 'Claude Code is working';
  const chipTextW = estTextW(chipLabel, 12, SANS, 500);
  const chipW = 9 + 13 + 6 + chipTextW + 10;
  const chipX = divX - 8 - chipW;
  const chipY = my + 9;

  return `<g>
    <!-- Left Breadcrumb (single direct container) -->
    <rect x="${mx + 20}" y="${my + 13}" width="18" height="18" rx="4.5" fill="${badgeTone.fill}"/>
    ${tx(mx + 29, my + 25.5, 'BA', { size: 10, weight: 700, fill: badgeTone.text, anchor: 'middle' })}
    ${tx(mx + 44, my + 26.5, projLabel, { size: 13, fill: theme.textMuted })}
    ${icon(chevX, my + 16, 12, theme.textFaint, 'chevRight', 1.85)}
    ${tx(chevX + 16, my + 26.5, 'BAT-142', { size: 13, weight: 500, fill: theme.text, font: MONO })}

    <!-- Right Actions Cluster: IssueAgentHeaderChip | divider | Pin | More | Sidebar Toggle -->
    <rect x="${chipX}" y="${chipY}" width="${chipW}" height="26" rx="6" fill="${theme.accentBg}" stroke="${theme.accent}" stroke-opacity="0.32" stroke-width="0.8"/>
    ${claudeIcon(chipX + 9, chipY + 6.5, 13, theme.claude)}
    ${tx(chipX + 28, chipY + 17.1, chipLabel, { size: 12, weight: 500, fill: theme.accent })}

    <line x1="${divX}" y1="${my + 14}" x2="${divX}" y2="${my + 30}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderControlOp}" stroke-width="1"/>

    ${icon(pinX + 6.5, my + 14.5, 15, theme.text, 'pin', 1.9)}
    ${icon(moreX + 6.5, my + 14.5, 15, theme.textMuted, 'ellipsis', 1.8)}
    <rect x="${toggleX}" y="${my + 8}" width="28" height="28" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${icon(toggleX + 6, my + 14, 16, theme.text, 'sidebarRight', 1.75)}

    <!-- Bottom hairline ONLY across 810px Issue Main -->
    <line x1="${mx}" y1="${my + 44}" x2="${sideX}" y2="${my + 44}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
  </g>`;
}

function renderThreadMinimap(sideX, my, theme) {
  const railRightX = sideX - 16;
  const ticks = [
    { dy: 120, w: 12, active: false },
    { dy: 134, w: 6, active: false },
    { dy: 146, w: 6, active: false },
    { dy: 174, w: 12, active: true },
    { dy: 188, w: 6, active: true },
    { dy: 200, w: 6, active: true },
    { dy: 212, w: 6, active: true },
    { dy: 244, w: 12, active: true },
    { dy: 258, w: 6, active: true },
    { dy: 278, w: 12, active: true },
    { dy: 292, w: 6, active: true },
    { dy: 304, w: 6, active: true },
    { dy: 332, w: 12, active: true },
    { dy: 346, w: 6, active: true },
    { dy: 360, w: 6, active: true },
    { dy: 392, w: 12, active: false },
    { dy: 406, w: 6, active: false },
    { dy: 438, w: 12, active: false },
    { dy: 452, w: 6, active: false },
    { dy: 484, w: 12, active: false },
    { dy: 498, w: 6, active: false },
    { dy: 518, w: 12, active: false },
  ];

  const ticksSvg = ticks
    .map(
      (t) =>
        `<rect x="${railRightX - t.w}" y="${my + t.dy}" width="${t.w}" height="2" rx="1" fill="${theme.textMuted}" fill-opacity="${t.active ? '0.65' : '0.25'}"/>`,
    )
    .join('\n    ');

  return `<g>
    ${ticksSvg}
  </g>`;
}

function renderSubIssuesSection(cx, y, cw, theme) {
  const titleW = estTextW('Sub-issues', 13.5, SANS, 600);
  const progX = cx + 19 + titleW + 10;
  const progY = y + 3;
  const cardY = y + 30;
  const r1Y = cardY;
  const r2Y = cardY + 34;
  const r3Y = cardY + 68;
  const checkBorderOp = theme.slug === 'dark' ? '0.28' : '0.22';

  return `<g>
    <!-- Header Row -->
    ${icon(cx, y + 6.5, 13, theme.textMuted, 'chevDown', 1.85)}
    ${tx(cx + 19, y + 17.8, 'Sub-issues', { size: 13.5, weight: 600, fill: theme.text })}
    <rect x="${progX}" y="${progY}" width="50" height="20" rx="10" fill="${theme.surfaceMuted}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.75"/>
    ${renderProgressRing(progX + 12, progY + 10, '2/3', theme)}
    ${tx(progX + 23, progY + 14, '2/3', { size: 11.5, weight: 500, fill: theme.textMuted, font: MONO })}
    ${icon(cx + cw - 50, y + 6, 14, theme.textMuted, 'sliders', 1.8)}
    ${icon(cx + cw - 20, y + 6, 14, theme.textMuted, 'plus', 1.9)}

    <!-- Sub-issues Card (3 rows × 34px = 102px) -->
    <rect x="${cx}" y="${cardY}" width="${cw}" height="102" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.75"/>

    <!-- Row 1: Done -->
    ${priorityGlyph(cx + 14, r1Y + 10, 'medium', theme)}
    ${statusDotIcon(cx + 36, r1Y + 10, 'done', theme, 14)}
    ${tx(cx + 58, r1Y + 21.2, 'BAT-142.1', { size: 12, fill: theme.textMuted, font: MONO })}
    ${tx(cx + 134, r1Y + 21.5, 'Merge project & project_resource tables into issue sqlc queries', { size: 13, fill: theme.textMuted })}
    <line x1="${cx + 12}" y1="${r2Y}" x2="${cx + cw - 12}" y2="${r2Y}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>

    <!-- Row 2: Hover Priority <-> Checkbox Swap (zero horizontal shift) -->
    <rect x="${cx + 1}" y="${r2Y}" width="${cw - 2}" height="34" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
    <rect x="${cx + 13}" y="${r2Y + 9}" width="16" height="16" rx="4" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="${checkBorderOp}" stroke-width="1.15"/>
    ${statusDotIcon(cx + 36, r2Y + 10, 'in_progress', theme, 14)}
    ${tx(cx + 58, r2Y + 21.2, 'BAT-142.2', { size: 12, fill: theme.textMuted, font: MONO })}
    ${tx(cx + 134, r2Y + 21.5, 'Update Wire providers & remove standalone modules/project', { size: 13, weight: 500, fill: theme.text })}
    ${claudeIcon(cx + cw - 26, r2Y + 10, 14, theme.claude)}
    <line x1="${cx + 12}" y1="${r3Y}" x2="${cx + cw - 12}" y2="${r3Y}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>

    <!-- Row 3: Todo -->
    ${priorityGlyph(cx + 14, r3Y + 10, 'low', theme)}
    ${statusDotIcon(cx + 36, r3Y + 10, 'todo', theme, 14)}
    ${tx(cx + 58, r3Y + 21.2, 'BAT-142.3', { size: 12, fill: theme.textMuted, font: MONO })}
    ${tx(cx + 134, r3Y + 21.5, 'Verify make check & task_board_test integration suite', { size: 13, fill: theme.textSecondary })}
  </g>`;
}

function renderActivitySection(cx, divY, cw, theme) {
  const headY = divY + 22;
  const collapseY = divY + 34;
  const commentY = divY + 58;

  const mentionComment = renderMentionComment(cx, commentY, cw, theme, {
    author: 'Chovy',
    time: '2m ago',
    mention: '@Claude Code',
    line1: 'Keep the 208xxx error codes unchanged so desktop callers stay backwards compatible.',
    showHoverActions: true,
    reaction: '👍 1',
  });

  const replyHeadY = commentY + mentionComment.h + 24;
  const streamY = replyHeadY + 14;
  const summaryY = streamY + 190;
  const authorW = estTextW('Claude Code', 13, SANS, 600);
  const delW = estTextW('-14', 12, MONO, 500);

  return `<g>
    <line x1="${cx}" y1="${divY}" x2="${cx + cw}" y2="${divY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>

    <!-- Activity Header + Subscribed Mini Avatars -->
    ${tx(cx, headY, 'Activity', { size: 14.5, weight: 600, fill: theme.text })}
    ${tx(cx + cw - 38, headY, 'Subscribed', { size: 12, fill: theme.textMuted, anchor: 'end' })}
    <circle cx="${cx + cw - 23}" cy="${headY - 4}" r="9" fill="${theme.badgeTones[1].fill}" stroke="${theme.canvas}" stroke-width="1.5"/>
    ${tx(cx + cw - 23, headY - 0.2, 'C', { size: 11, weight: 600, fill: theme.badgeTones[1].text, anchor: 'middle' })}
    <circle cx="${cx + cw - 9}" cy="${headY - 4}" r="9" fill="${theme.surfaceMuted}" stroke="${theme.canvas}" stroke-width="1.5"/>
    ${claudeIcon(cx + cw - 15, headY - 10, 12, theme.claude)}

    <!-- Auto-Collapsed Older ActivityBlock -->
    ${icon(cx, collapseY + 2, 12, theme.textMuted, 'chevRight', 1.85)}
    ${tx(cx + 17, collapseY + 12, '4 activities', { size: 12, fill: theme.textMuted })}

    <!-- Human @Claude Code Comment Card -->
    ${mentionComment.svg}

    <!-- Borderless Reused Agent Conversation Reply Stream -->
    ${claudeIcon(cx, replyHeadY - 12, 15, theme.claude)}
    ${tx(cx + 21, replyHeadY, 'Claude Code', { size: 13, weight: 600, fill: theme.text })}
    ${tx(cx + 21 + authorW + 7, replyHeadY, '· Run #3', { size: 12, fill: theme.textMuted })}
    ${tx(cx + cw - delW - 8, replyHeadY, '+64', { size: 12, weight: 500, fill: theme.diffAdd, font: MONO, anchor: 'end' })}
    ${tx(cx + cw, replyHeadY, '-14', { size: 12, weight: 500, fill: theme.diffDel, font: MONO, anchor: 'end' })}

    ${renderAgentStreamTimeline(cx, streamY, cw, theme, {
      thoughtText: 'Checking SQLite migration & race tests…',
      thoughtTime: '8s',
      readPath: 'daemon/internal/modules/issue/module.go',
      editPath: 'daemon/internal/modules/issue/module.go',
      editAdd: '+64',
      editDel: '-14',
      bashCmd: 'make check && go test -race ./daemon/internal/modules/issue/...',
      bashTimer: '1m 24s',
      outLine1: 'ok   .../daemon/internal/modules/issue  0.42s',
      outLine2: '> verifying task_board_test & stream catch-up…',
    })}

    ${tx(cx, summaryY, 'Project CRUD & local probing now live under modules/issue/internal/biz/project.', { size: 13.5, fill: theme.text })}
  </g>`;
}

function renderSideSectionHeader(x, y, title, theme, opts = {}) {
  const { countText, liveCount, rightMeta, rightX } = opts;
  const titleW = estTextW(title, 12.5, SANS, 600);
  const chevX = x + titleW + 4;
  let badgeSvg = '';

  if (countText) {
    const bx = chevX + 18;
    const bw = Math.max(20, estTextW(countText, 11, MONO, 500) + 12);
    badgeSvg = `
      <rect x="${bx}" y="${y - 12.5}" width="${bw}" height="18" rx="9" fill="${theme.surfaceMuted}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.75"/>
      ${tx(bx + bw / 2, y + 0.3, countText, { size: 11, weight: 500, fill: theme.textMuted, font: MONO, anchor: 'middle' })}`;
  } else if (liveCount) {
    const dotX = chevX + 20;
    badgeSvg = `
      <circle cx="${dotX}" cy="${y - 3.5}" r="3" fill="${theme.accent}"/>
      ${tx(dotX + 8, y + 0.3, liveCount, { size: 11.5, weight: 600, fill: theme.accent, font: MONO })}`;
  }

  const rightSvg =
    rightMeta && rightX
      ? tx(rightX, y + 0.2, rightMeta, {
          size: 11.5,
          fill: theme.textMuted,
          font: MONO,
          anchor: 'end',
        })
      : '';

  return `<g>
    ${tx(x, y, title, { size: 12.5, weight: 600, fill: theme.textMuted })}
    ${icon(chevX, y - 9.5, 12, theme.textFaint, 'chevDown', 1.85)}
    ${badgeSvg}
    ${rightSvg}
  </g>`;
}

function renderSideProperties(sideX, my, theme) {
  const labelX = sideX + 20;
  const valX = sideX + 98;
  const tone = theme.badgeTones[0];
  const projPillW = 6 + 16 + 6 + estTextW('Core Engine', 12, SANS, 500) + 9;

  const lbl1 = pill(valX, my + 165, 'Go', {
    h: 23,
    px: 7,
    rx: 5,
    bg: theme.canvas,
    textColor: theme.textSecondary,
    borderColor: theme.borderControl,
    borderOp: '0.1',
    dotColor: '#10b981',
    trailingIcon: 'x',
    trailingIconSize: 12,
    trailingIconColor: theme.textMuted,
    size: 11.5,
  });
  const lbl2 = pill(valX + lbl1.w + 6, my + 165, 'Daemon', {
    h: 23,
    px: 7,
    rx: 5,
    bg: theme.canvas,
    textColor: theme.textSecondary,
    borderColor: theme.borderControl,
    borderOp: '0.1',
    dotColor: '#f59e0b',
    trailingIcon: 'x',
    trailingIconSize: 12,
    trailingIconColor: theme.textMuted,
    size: 11.5,
  });

  return `<g>
    ${renderSideSectionHeader(labelX, my + 30, 'Properties', theme)}

    <!-- Status (row 0: my + 42..72) -->
    ${tx(labelX, my + 61, 'Status', { size: 12.5, fill: theme.textMuted })}
    ${pill(valX, my + 45, 'In Progress', { h: 24, px: 9, rx: 6, bg: theme.warningBg, textColor: theme.warningText, dotColor: '#f59e0b', size: 12 }).svg}

    <!-- Priority (row 1: my + 72..102) -->
    ${tx(labelX, my + 91, 'Priority', { size: 12.5, fill: theme.textMuted })}
    ${priorityGlyph(valX, my + 80, 'urgent', theme)}
    ${tx(valX + 20, my + 91, 'Urgent', { size: 13, weight: 500, fill: theme.text })}

    <!-- Assignee (row 2: my + 102..132) -->
    ${tx(labelX, my + 121, 'Assignee', { size: 12.5, fill: theme.textMuted })}
    ${claudeIcon(valX, my + 110, 14, theme.claude)}
    ${tx(valX + 20, my + 121, 'Claude Code', { size: 13, weight: 500, fill: theme.text })}

    <!-- Project (row 3: my + 132..162) -->
    ${tx(labelX, my + 151, 'Project', { size: 12.5, fill: theme.textMuted })}
    <rect x="${valX}" y="${my + 135}" width="${projPillW}" height="24" rx="6" fill="${tone.fill}"/>
    <rect x="${valX + 5}" y="${my + 139}" width="16" height="16" rx="4" fill="${tone.text}" fill-opacity="0.14"/>
    ${tx(valX + 13, my + 150.5, 'BA', { size: 10, weight: 700, fill: tone.text, anchor: 'middle' })}
    ${tx(valX + 27, my + 151, 'Core Engine', { size: 12, weight: 500, fill: tone.text })}

    <!-- Labels (row 4: my + 162..192) -->
    ${tx(labelX, my + 181, 'Labels', { size: 12.5, fill: theme.textMuted })}
    ${lbl1.svg}
    ${lbl2.svg}

    <!-- Due date (row 5: my + 192..222) -->
    ${tx(labelX, my + 211, 'Due date', { size: 12.5, fill: theme.textMuted })}
    ${tx(valX, my + 211, 'Nov 28, 2026', { size: 12.5, fill: theme.textSecondary, font: MONO })}

    <!-- Progressive Disclosure Trigger -->
    ${icon(labelX, my + 229, 12, theme.textMuted, 'plus', 1.85)}
    ${tx(labelX + 17, my + 239, 'Add property', { size: 12, fill: theme.textMuted })}
  </g>`;
}

function renderSideWorktree(sideX, my, sideW, theme) {
  const cardX = sideX + 18;
  const cardW = sideW - 36;
  const cardY = my + 284;
  const btnY = cardY + 88;

  const b1 = batonBtn(sideX + 28, btnY, 'Open in Editor', theme, {
    variant: 'outline',
    size: 'xs',
    px: 10,
  });
  const b2 = batonBtn(sideX + 28 + b1.w + 6, btnY, 'Copy', theme, {
    variant: 'outline',
    size: 'xs',
    px: 10,
  });
  const b3 = batonBtn(sideX + 28 + b1.w + 6 + b2.w + 6, btnY, 'Clean', theme, {
    variant: 'destructive',
    size: 'xs',
    px: 10,
  });

  return `<g>
    ${renderSideSectionHeader(sideX + 20, my + 272, 'Git Worktree', theme)}
    <rect x="${cardX}" y="${cardY}" width="${cardW}" height="128" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.8"/>
    ${icon(sideX + 28, cardY + 12, 14, theme.textSecondary, 'gitBranch', 1.85)}
    ${tx(sideX + 48, cardY + 23, 'baton/issue-142', { size: 12.5, weight: 600, fill: theme.text, font: MONO })}
    ${pill(sideX + 28, cardY + 34, 'Active · 3 dirty files', { h: 21, px: 8, bg: theme.warningBg, textColor: theme.warningText, size: 11.5, font: MONO }).svg}
    ${tx(sideX + 28, cardY + 72, '~/.batonai/worktrees/iss-142', { size: 11.5, fill: theme.textMuted, font: MONO })}
    ${b1.svg}
    ${b2.svg}
    ${b3.svg}
  </g>`;
}

function renderSidePullRequests(sideX, my, sideW, theme) {
  const cardX = sideX + 18;
  const cardW = sideW - 36;
  const cardY = my + 456;

  const checkOpts = {
    h: 19,
    px: 7,
    rx: 9.5,
    bg: theme.successBg,
    textColor: theme.successText,
    size: 11,
    weight: 500,
  };
  const checkMeasure = pill(0, 0, 'Checks passed', checkOpts);
  const checkPill = pill(
    cardX + cardW - 10 - checkMeasure.w,
    cardY + 33,
    'Checks passed',
    checkOpts,
  );

  return `<g>
    ${renderSideSectionHeader(sideX + 20, my + 444, 'Pull requests', theme, { countText: '1' })}
    <rect x="${cardX}" y="${cardY}" width="${cardW}" height="62" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.8"/>
    ${icon(sideX + 28, cardY + 12, 14, theme.successText, 'gitPr', 1.85)}
    ${tx(sideX + 48, cardY + 23, 'Consolidate project module…', { size: 12.5, weight: 500, fill: theme.text })}
    ${tx(sideX + 48, cardY + 46, '#64', { size: 11.5, fill: theme.textMuted, font: MONO })}
    ${tx(sideX + 76, cardY + 46, '+64', { size: 11.5, weight: 500, fill: theme.diffAdd, font: MONO })}
    ${tx(sideX + 106, cardY + 46, '-14', { size: 11.5, weight: 500, fill: theme.diffDel, font: MONO })}
    ${checkPill.svg}
  </g>`;
}

function renderRunCostBars(x, y, w, theme) {
  const h = 34;
  const barHeights = [
    10, 14, 12, 18, 9, 15, 22, 16, 11, 20, 25, 17, 13, 19, 24, 15, 21, 14, 18, 28,
  ];
  const greenIndices = new Set([3, 6, 10, 14, 16]);
  const step = (w - 6) / (barHeights.length - 1);

  const barsSvg = barHeights
    .map((bh, idx) => {
      const bx = x + idx * step;
      const by = y + h - bh;
      const isActive = idx === barHeights.length - 1;
      let fill = theme.textMuted;
      let op = '0.26';
      if (isActive) {
        fill = theme.accent;
        op = '1';
      } else if (greenIndices.has(idx)) {
        fill = theme.successText;
        op = '0.52';
      }
      return `<rect x="${bx.toFixed(1)}" y="${by}" width="6" height="${bh}" rx="2" fill="${fill}" fill-opacity="${op}"/>`;
    })
    .join('\n    ');

  return `<g>
    ${barsSvg}
    <line x1="${x - 2}" y1="${y + h + 1}" x2="${x + w + 2}" y2="${y + h + 1}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
  </g>`;
}

function renderSideExecutionLog(sideX, my, sideW, theme) {
  const cardX = sideX + 18;
  const cardW = sideW - 36;
  const activeY = my + 560;
  const totalsY = activeY + 52;
  const sparkY = totalsY + 44;
  const pastY = sparkY + 46;

  return `<g>
    ${renderSideSectionHeader(sideX + 20, my + 548, 'Execution log', theme, {
      liveCount: '1',
      rightMeta: '3 runs · $0.42',
      rightX: sideX + sideW - 18,
    })}

    <!-- Active Run Row (h = 44) -->
    <rect x="${cardX}" y="${activeY}" width="${cardW}" height="44" rx="8" fill="${theme.canvas}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.85"/>
    ${claudeIcon(sideX + 28, activeY + 10, 14, theme.claude)}
    ${tx(sideX + 48, activeY + 20.5, 'Comment trigger', { size: 12.5, weight: 500, fill: theme.text })}
    ${tx(cardX + cardW - 10, activeY + 20.5, '1m 24s', { size: 11.5, weight: 500, fill: theme.accent, font: MONO, anchor: 'end' })}
    ${tx(sideX + 48, activeY + 35.5, 'Run #3 · Claude Sonnet 4.6', { size: 11.5, fill: theme.textMuted })}

    <!-- 3-Col RunTotals -->
    ${tx(sideX + 20, totalsY + 12, 'Spent', { size: 11, fill: theme.textMuted })}
    ${tx(sideX + 20, totalsY + 29, '$0.42', { size: 12, weight: 600, fill: theme.text, font: MONO })}
    ${tx(sideX + 116, totalsY + 12, 'Tokens', { size: 11, fill: theme.textMuted })}
    ${tx(sideX + 116, totalsY + 29, '48k', { size: 12, weight: 600, fill: theme.text, font: MONO })}
    ${tx(sideX + 212, totalsY + 12, 'Time', { size: 11, fill: theme.textMuted })}
    ${tx(sideX + 212, totalsY + 29, '4m 36s', { size: 12, weight: 600, fill: theme.text, font: MONO })}

    <!-- Mini RunCostBars Sparkline (20 bars × 6px, h = 34) -->
    ${renderRunCostBars(sideX + 20, sparkY, cardW - 4, theme)}

    <!-- Latest Past Run Row (h = 44) -->
    <rect x="${cardX}" y="${pastY}" width="${cardW}" height="44" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="0.75"/>
    ${icon(sideX + 28, pastY + 10, 14, theme.successText, 'checkCircle', 1.9)}
    ${tx(sideX + 48, pastY + 20.5, 'Assign trigger', { size: 12.5, weight: 500, fill: theme.textSecondary })}
    ${tx(cardX + cardW - 10, pastY + 20.5, '$0.18', { size: 11.5, fill: theme.textMuted, font: MONO, anchor: 'end' })}
    ${tx(sideX + 48, pastY + 35.5, 'Run #2 · Succeeded · 3m 12s', { size: 11.5, fill: theme.textMuted })}
  </g>`;
}

function renderIssueDetailSide(sideX, my, sideW, mh, theme) {
  return `<g>
    <line x1="${sideX}" y1="${my}" x2="${sideX}" y2="${my + mh}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    <rect x="${sideX + 0.5}" y="${my}" width="${sideW - 0.5}" height="${mh}" fill="${theme.sidebar}"/>
    ${renderSideProperties(sideX, my, theme)}
    ${renderSideWorktree(sideX, my, sideW, theme)}
    ${renderSidePullRequests(sideX, my, sideW, theme)}
    ${renderSideExecutionLog(sideX, my, sideW, theme)}
  </g>`;
}

export function renderIssueDetailMain(mx, my, mw, mh, theme) {
  const sideW = 320;
  const mainW = mw - sideW; // 810
  const sideX = mx + mainW;
  const padX = 36;
  const cx = mx + padX;
  const cw = 720;
  const compY = my + mh - 98;

  const leftBodySvg = `
    <!-- Right-edge ThreadMinimap Tick Rail -->
    ${renderThreadMinimap(sideX, my, theme)}

    <!-- Frameless Editable Title & Markdown Description -->
    ${tx(cx, my + 74, 'Consolidate project module into issue daemon service', { size: 21, weight: 700, fill: theme.text })}
    ${tx(cx, my + 98, 'Embed daemon/internal/modules/project inside modules/issue as a sub-domain while', { size: 14, fill: theme.textSecondary })}
    ${tx(cx, my + 118, 'preserving 208xxx status codes, project.proto RPCs, and the projects WebSocket topic.', { size: 14, fill: theme.textSecondary })}

    <!-- Compact Utility Strip: [👍 2] + SmilePlus + Paperclip -->
    <rect x="${cx}" y="${my + 132}" width="44" height="22" rx="11" fill="${theme.accentBg}" stroke="${theme.accent}" stroke-opacity="0.3" stroke-width="0.75"/>
    ${tx(cx + 22, my + 146.8, '👍 2', { size: 11.5, weight: 500, fill: theme.accent, anchor: 'middle' })}
    ${icon(cx + 55, my + 136, 14, theme.textMuted, 'smilePlus', 1.8)}
    ${icon(cx + 83, my + 136, 14, theme.textMuted, 'paperclip', 1.8)}

    <!-- Sub-issues Section -->
    ${renderSubIssuesSection(cx, my + 168, cw, theme)}

    <!-- Activity & Comments + Borderless Reused Agent Conversation Reply Stream -->
    ${renderActivitySection(cx, my + 314, cw, theme)}

    <!-- Sticky Bottom Single-Layer Comment Composer with CommentTriggerChips -->
    ${renderCommentComposer(cx, compY, cw, 82, 'Leave a comment or @mention an agent…', theme, {
      triggerChip: { label: 'Add to current run' },
    })}`;

  return `${renderDetailHeader(mx, my, sideX, theme)}${leftBodySvg}${renderIssueDetailSide(sideX, my, sideW, mh, theme)}`;
}

function renderModalHeader(x, y, w, modeLabel, theme) {
  const badgeTone = theme.badgeTones[0];
  const projLabel = 'Core Engine';
  const projW = Math.round(estTextW(projLabel, 12.5, SANS, 400) * 0.94);
  const chevX = x + 44 + projW + 5;
  return `
    <rect x="${x + 20}" y="${y + 13}" width="18" height="18" rx="4.5" fill="${badgeTone.fill}"/>
    ${tx(x + 29, y + 25.5, 'BA', { size: 10, weight: 700, fill: badgeTone.text, anchor: 'middle' })}
    ${tx(x + 44, y + 26.2, projLabel, { size: 12.5, fill: theme.textMuted })}
    ${icon(chevX, y + 16, 12, theme.textFaint, 'chevRight', 1.85)}
    ${tx(chevX + 16, y + 26.2, modeLabel, { size: 12.5, weight: 600, fill: theme.text })}
    <rect x="${x + w - 74}" y="${y + 8}" width="28" height="28" rx="6" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
    ${icon(x + w - 67.5, y + 14.5, 15, theme.textMuted, 'maximize', 1.8)}
    ${icon(x + w - 35.5, y + 14.5, 15, theme.textMuted, 'x', 1.85)}`;
}

function renderModalPropertyPill(x, y, spec, theme) {
  const h = 28;
  const pillFill = theme.slug === 'dark' ? theme.composerInner : theme.input;
  if (spec.iconOnly) {
    return {
      w: h,
      svg: `<rect x="${x}" y="${y}" width="${h}" height="${h}" rx="7" fill="${pillFill}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.85"/>
        ${icon(x + 7, y + 7, 14, theme.textMuted, spec.iconOnly, 1.8)}`,
    };
  }
  const px = 9;
  const leadW = spec.leadKind ? 16 : 0;
  const leadGap = spec.leadKind ? 6 : 0;
  const clearW = spec.clearable ? 18 : 0;
  const textW = estTextW(spec.label, 12.5, SANS, 500);
  const w = Math.round(px + leadW + leadGap + textW + clearW + px);
  let leadSvg = '';
  if (spec.leadKind === 'status') {
    leadSvg = statusDotIcon(x + px, y + 7, spec.statusKey, theme, 14);
  } else if (spec.leadKind === 'priority') {
    leadSvg = priorityGlyph(x + px, y + 7, spec.priority, theme);
  } else if (spec.leadKind === 'claude') {
    leadSvg = claudeIcon(x + px, y + 7, 14, theme.claude);
  } else if (spec.leadKind === 'tag') {
    leadSvg = icon(x + px, y + 7, 14, theme.textMuted, 'tag', 1.8);
  } else if (spec.leadKind === 'project') {
    const tone = theme.badgeTones[0];
    leadSvg = `<rect x="${x + px}" y="${y + 6}" width="16" height="16" rx="4" fill="${tone.fill}"/>
      ${tx(x + px + 8, y + 17.5, 'BA', { size: 10, weight: 700, fill: tone.text, anchor: 'middle' })}`;
  }
  const clearSvg = spec.clearable
    ? icon(x + w - px - 12, y + 8, 12, theme.textMuted, 'x', 1.85)
    : '';
  return {
    w,
    svg: `<g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${pillFill}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.85"/>
      ${leadSvg}
      ${tx(x + px + leadW + leadGap, y + 18.2, spec.label, { size: 12.5, weight: 500, fill: theme.text })}
      ${clearSvg}
    </g>`,
  };
}

function renderModalFooter(x, y, w, theme, opts) {
  const { submitLabel, switchLabel, switchAccent } = opts;
  const isDark = theme.slug === 'dark';
  const ctaFill = theme.text;
  const ctaText = isDark ? '#0b0d11' : '#ffffff';
  const keyBg = isDark ? '#0b0d11' : '#ffffff';

  const ctaLabelW = Math.round(estTextW(submitLabel, 13, SANS, 500) * 0.93);
  const ctaW = Math.round(12 + ctaLabelW + 8 + 18 + 4 + 18 + 10);
  const ctaX = x + w - 20 - ctaW;
  const ctaY = y + 12;

  const anotherLabel = 'Create another';
  const anotherW = 30 + 7 + Math.round(estTextW(anotherLabel, 12.5, SANS, 400) * 0.94);
  const anotherX = ctaX - 16 - anotherW;
  const trackFill = isDark ? '#2c3444' : '#dce1e8';

  const switchLabelW = Math.round(estTextW(switchLabel, 12.5, SANS, 500) * 0.94);
  const switchW = Math.round(10 + 14 + 6 + switchLabelW + 10);
  const switchX = anotherX - 14 - switchW;
  const switchFill = switchAccent ? theme.accentBg : theme.surfaceMuted;
  const switchColor = switchAccent ? theme.accent : theme.textSecondary;
  const switchBorder = switchAccent ? theme.accent : theme.borderControl;
  const switchBorderOp = switchAccent ? '0.28' : theme.borderControlOp;

  const key1X = ctaX + 12 + ctaLabelW + 8;
  const key2X = key1X + 22;

  return `<g>
    <line x1="${x}" y1="${y}" x2="${x + w}" y2="${y}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    <!-- Left: Attach file -->
    <rect x="${x + 20}" y="${y + 14}" width="28" height="28" rx="7" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
    ${icon(x + 26.5, y + 20.5, 15, theme.textMuted, 'paperclip', 1.8)}

    <!-- Switch Manual <-> Agent (calm BatonAI style, no rainbow BorderBeam) -->
    <rect x="${switchX}" y="${y + 14}" width="${switchW}" height="28" rx="7" fill="${switchFill}" stroke="${switchBorder}" stroke-opacity="${switchBorderOp}" stroke-width="0.8"/>
    ${icon(switchX + 10, y + 21, 14, switchColor, 'arrowLeftRight', 1.8)}
    ${tx(switchX + 30, y + 32.2, switchLabel, { size: 12.5, weight: 500, fill: switchColor })}

    <!-- Create another switch -->
    <rect x="${anotherX}" y="${y + 19.5}" width="30" height="17" rx="8.5" fill="${trackFill}"/>
    <circle cx="${anotherX + 8.5}" cy="${y + 28}" r="6.5" fill="#ffffff"/>
    ${tx(anotherX + 37, y + 32.2, anotherLabel, { size: 12.5, fill: theme.textMuted })}

    <!-- Primary Submit CTA + keycaps -->
    <rect x="${ctaX}" y="${ctaY}" width="${ctaW}" height="32" rx="7" fill="${ctaFill}"/>
    ${tx(ctaX + 12, ctaY + 20.5, submitLabel, { size: 13, weight: 500, fill: ctaText })}
    <rect x="${key1X}" y="${ctaY + 7}" width="18" height="18" rx="4" fill="${keyBg}" fill-opacity="0.16"/>
    ${tx(key1X + 9, ctaY + 19.8, '⌘', { size: 11, weight: 600, fill: ctaText, font: MONO, anchor: 'middle' })}
    <rect x="${key2X}" y="${ctaY + 7}" width="18" height="18" rx="4" fill="${keyBg}" fill-opacity="0.16"/>
    ${tx(key2X + 9, ctaY + 19.5, '↵', { size: 11, weight: 600, fill: ctaText, font: MONO, anchor: 'middle' })}
  </g>`;
}

function renderManualCreateModal(x, y, theme) {
  const w = 672;
  const h = 364;
  const titleText = 'Add isolated worktree cleanup on issue archive';
  // Chromium-calibrated width (394.1px at 18px 600 Inter) -> exact 3px caret clearance
  const titleEnd = x + 20 + 394.1;

  const pills = [
    { leadKind: 'status', statusKey: 'todo', label: 'Todo' },
    { leadKind: 'priority', priority: 'urgent', label: 'Urgent' },
    { leadKind: 'claude', label: 'Claude Code' },
    { leadKind: 'tag', label: 'Go, Daemon' },
    { leadKind: 'project', label: 'Core Engine', clearable: true },
    { iconOnly: 'ellipsis' },
  ];
  let px = x + 20;
  const pillsSvg = pills
    .map((spec) => {
      const res = renderModalPropertyPill(px, y + 256, spec, theme);
      px += res.w + 7;
      return res.svg;
    })
    .join('\n    ');

  return `<g>
    ${panelSurface(x, y, w, h, 14, theme, 'lg')}
    ${renderModalHeader(x, y, w, 'Create manually', theme)}

    <!-- Frameless Title (18px semibold, zero border, zero focus outline) -->
    ${tx(x + 20, y + 76, titleText, { size: 18, weight: 600, fill: theme.text })}
    <rect x="${(titleEnd + 3).toFixed(1)}" y="${y + 59}" width="1.6" height="21" rx="0.8" fill="${theme.text}"/>

    <!-- Frameless Description Editor (14px prose) -->
    ${tx(x + 20, y + 112, 'Clean up local git worktrees under ~/.batonai/worktrees when an issue moves', { size: 14, fill: theme.textSecondary })}
    ${tx(x + 20, y + 135, 'to Done or Cancelled, preserving dirty branches with a confirmation prompt.', { size: 14, fill: theme.textSecondary })}
    ${tx(x + 20, y + 170, 'Drag files or paste screenshots anywhere · supports Markdown & @mentions', { size: 12, fill: theme.textMuted })}

    <!-- Passive Pre-trigger Hint (CreateRunHint, 0fr -> 1fr reveal) -->
    ${claudeIcon(x + 20, y + 219, 14, theme.claude)}
    ${tx(x + 41, y + 230.2, 'Claude Code will start working right after creation.', { size: 12.5, fill: theme.textMuted })}

    <!-- Compact BatonAI Property Pill Toolbar (rx=7, pre-filled Status from column +) -->
    ${pillsSvg}

    ${renderModalFooter(x, y + h - 56, w, theme, {
      submitLabel: 'Create Issue',
      switchLabel: 'Switch to Agent',
      switchAccent: true,
    })}
  </g>`;
}

function renderAgentCreateModal(x, y, theme) {
  const w = 576;
  const h = 316;
  const line2 = 'when an issue is archived, and confirm before removing dirty branches.';
  // Chromium-calibrated width (459.7px at 14px 400 Inter) -> exact 3px caret clearance
  const line2End = x + 20 + 459.7;
  const actorFill = theme.slug === 'dark' ? theme.composerInner : theme.surfaceMuted;

  const pills = [
    { leadKind: 'project', label: 'Core Engine', clearable: true },
    { leadKind: 'priority', priority: 'urgent', label: 'Urgent' },
    { iconOnly: 'ellipsis' },
  ];
  let px = x + 20;
  const pillsSvg = pills
    .map((spec) => {
      const res = renderModalPropertyPill(px, y + 208, spec, theme);
      px += res.w + 7;
      return res.svg;
    })
    .join('\n    ');

  return `<g>
    ${panelSurface(x, y, w, h, 14, theme, 'lg')}
    ${renderModalHeader(x, y, w, 'Create with agent', theme)}

    <!-- Actor Picker Row (Created by [Claude Code v]) -->
    ${tx(x + 20, y + 70, 'Created by', { size: 12.5, fill: theme.textMuted })}
    <rect x="${x + 92}" y="${y + 52}" width="132" height="26" rx="6.5" fill="${actorFill}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="0.8"/>
    ${claudeIcon(x + 100, y + 58, 14, theme.claude)}
    ${tx(x + 120, y + 69.2, 'Claude Code', { size: 12.5, weight: 500, fill: theme.text })}
    ${icon(x + 204, y + 59, 12, theme.textMuted, 'chevDown', 1.85)}

    <!-- Frameless Natural-Language Prompt Editor (zero border, zero focus outline) -->
    ${tx(x + 20, y + 110, 'Ask Claude Code to clean up worktrees under ~/.batonai/worktrees', { size: 14, fill: theme.text })}
    ${tx(x + 20, y + 133, line2, { size: 14, fill: theme.text })}
    <rect x="${(line2End + 3).toFixed(1)}" y="${y + 118}" width="1.6" height="18" rx="0.8" fill="${theme.text}"/>
    ${tx(x + 20, y + 168, 'One-line prompt or paste screenshots — agent structures & files the issue.', { size: 12, fill: theme.textMuted })}

    <!-- Compact Property Pills (Project + Priority + Overflow) -->
    ${pillsSvg}

    ${renderModalFooter(x, y + h - 56, w, theme, {
      submitLabel: 'Create',
      switchLabel: 'Switch to Manual',
      switchAccent: false,
    })}
  </g>`;
}

export function renderCreateIssueOverlay(theme) {
  const sheetCenterX = SHEET_X + Math.round(SHEET_W / 2); // 741
  const scrimFill = theme.slug === 'dark' ? '#05070a' : '#0f1720';
  const scrimOp = theme.slug === 'dark' ? '0.52' : '0.16';

  const manualX = sheetCenterX - 336; // 405
  const manualY = 102;
  const agentX = sheetCenterX - 288; // 453
  const agentY = 516;

  const badgeText =
    'In-place mode switch · same DialogContent · 220ms morph · shared draft preserved';
  const badgeW = Math.round(14 + 14 + 7 + estTextW(badgeText, 12, SANS, 500) + 14);
  const badgeX = sheetCenterX - Math.round(badgeW / 2);
  const badgeY = 477;

  return `<g>
    <rect x="${SHEET_X}" y="${SHEET_Y}" width="${SHEET_W}" height="${SHEET_H}" fill="${scrimFill}" fill-opacity="${scrimOp}"/>
    ${renderManualCreateModal(manualX, manualY, theme)}
    ${panelSurface(badgeX, badgeY, badgeW, 28, 14, theme, 'md')}
    ${icon(badgeX + 14, badgeY + 7, 14, theme.accent, 'arrowLeftRight', 1.85)}
    ${tx(badgeX + 35, badgeY + 18.2, badgeText, { size: 12, weight: 500, fill: theme.textSecondary })}
    ${renderAgentCreateModal(agentX, agentY, theme)}
  </g>`;
}

export function renderSpecRow(x, y, w, h, theme) {
  const colW = Math.floor((w - 24) / 2);
  const rx = x + colW + 24;
  const pillW = 148;
  const kbdStrokeOp = theme.slug === 'dark' ? '0.16' : theme.borderControlOp;

  const navRows = [
    {
      keys: 'Single Header',
      desc: 'One 44px IssueViewHeader: View ⌄ + ListFilter | AgentsWorking + Display + New issue',
    },
    {
      keys: 'Space / Shift+Click',
      desc: 'Hover card + Space (or Shift+Click) toggles 520px Floating Peek below header',
    },
    {
      keys: 'J / K / H / L',
      desc: 'Step prev/next card & across columns in Peek cleanly with zero panel flicker',
    },
    {
      keys: '⌘ / Ctrl + Click',
      desc: 'Opens Full-Page /tasks/:id in a new Desktop tab',
    },
    {
      keys: 'Full page',
      iconName: 'maximize',
      desc: 'Promote 520px Floating Peek directly to Full-Page /tasks/:id',
    },
    {
      keys: 'C / Column +',
      desc: 'Opens centered CreateIssueDialog pre-filled with status/project (no inline quick-add)',
    },
    {
      keys: 'Column ... / +',
      desc: 'Column header keeps only ... (Hide column) & + (Create modal); zero collapse icon',
    },
    {
      keys: '27" (2560×1440)',
      desc: 'Shows 5+ columns + docked Peek side-by-side without scaling fonts',
    },
  ];

  const leftRowsSvg = navRows
    .map(({ keys, iconName, desc }, i) => {
      const ry = y + 72 + i * 32;
      const pillCx = x + 18 + pillW / 2;
      let pillContent = tx(pillCx, ry + 0.2, keys, {
        size: 11,
        weight: 600,
        fill: theme.text,
        font: MONO,
        anchor: 'middle',
      });
      if (iconName) {
        const labelW = estTextW(keys, 11, MONO, 600);
        const totalW = 12 + 6 + labelW;
        const startX = pillCx - totalW / 2;
        pillContent = `${icon(startX, ry - 10, 12, theme.text, iconName, 2)}
          ${tx(startX + 18, ry + 0.2, keys, { size: 11, weight: 600, fill: theme.text, font: MONO })}`;
      }
      return `
        <rect x="${x + 18}" y="${ry - 15}" width="${pillW}" height="22" rx="4.5" fill="${theme.kbdFill}" stroke="${theme.borderControl}" stroke-opacity="${kbdStrokeOp}" stroke-width="0.85"/>
        ${pillContent}
        ${tx(x + 18 + pillW + 12, ry + 0.4, desc, { size: 12, fill: theme.textSecondary })}`;
    })
    .join('\n');

  const detailRules = [
    [
      'Pure Left–Right',
      '810px Issue Main (own 44px header) | 320px full-height Inspector (no top full-bar)',
    ],
    [
      'Agent Header Chip',
      'Header-resident "Claude Code is working" chip + hairline divider (hover for stop)',
    ],
    ['Sub-issues Swap', '16×16 Priority ⇄ Checkbox hover swap (zero shift) + ProgressRing 2/3'],
    [
      '@Agent Replies',
      '@mention comment + CommentTriggerChips ("Add to current run") + borderless stream',
    ],
    [
      'Activity & Minimap',
      'Auto-folded › N activities, hover comment actions, right-edge ThreadMinimap rail',
    ],
    [
      'Right Inspector',
      'Subgrid Properties + "+ Add property", Git Worktree, PR checks, Execution sparkline',
    ],
    ['Create Modal', 'Manual (672px) ↔ Agent (576px) 220ms morph · CreateRunHint · DraftDot'],
    [
      '1-Layer & Zero Outline',
      'Unified comment composer + frameless editors · zero focus outline · ≥11/12px floors',
    ],
  ];

  const rightRowsSvg = detailRules
    .map(([label, desc], i) => {
      const ry = y + 72 + i * 32;
      return `
        <rect x="${rx + 18}" y="${ry - 15}" width="${pillW}" height="22" rx="4.5" fill="${theme.kbdFill}" stroke="${theme.borderControl}" stroke-opacity="${kbdStrokeOp}" stroke-width="0.85"/>
        ${tx(rx + 18 + pillW / 2, ry + 0.2, label, { size: 11, weight: 600, fill: theme.text, anchor: 'middle' })}
        ${tx(rx + 18 + pillW + 12, ry + 0.4, desc, { size: 12, fill: theme.textSecondary })}`;
    })
    .join('\n');

  return `<g>
    <!-- Card A: Multica Navigation, Peek & Create Matrix -->
    <rect x="${x}" y="${y}" width="${colW}" height="${h}" rx="10" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${tx(x + 18, y + 30, 'A. Multica Navigation, Peek & Create Matrix', { size: 15, weight: 600, fill: theme.text })}
    <line x1="${x + 18}" y1="${y + 46}" x2="${x + colW - 18}" y2="${y + 46}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${leftRowsSvg}

    <!-- Card B: Multica Detail & BatonAI Architecture Spec -->
    <rect x="${rx}" y="${y}" width="${colW}" height="${h}" rx="10" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${tx(rx + 18, y + 30, 'B. Multica Detail & BatonAI Architecture Spec', { size: 15, weight: 600, fill: theme.text })}
    <line x1="${rx + 18}" y1="${y + 46}" x2="${rx + colW - 18}" y2="${y + 46}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}"/>
    ${rightRowsSvg}
  </g>`;
}
