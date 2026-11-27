import {
  claudeLogo,
  hline,
  ICONS,
  ic,
  MONO,
  measureText,
  openaiLogo,
  renderCardFrame,
  renderCenteredDividerPill,
  renderFloatingSurface,
  renderFlow,
  renderMonogram,
  renderTooltip,
  ringRect,
  tx,
  txCode,
} from './conversation-stream-v3-primitives.mjs';

// ============================================================================
// CARD 08 · INLINE APPROVALS (SINGLE, MULTI-LINE + PATHS, STACKED DOCK, DETACHED)
// ============================================================================
export function renderCard08Approvals(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  const singleHead = renderFlow(
    ix + 32,
    y + 88,
    [
      { type: 'text', text: 'Allow command execution?', size: 12.5, weight: 600, fill: theme.text },
      {
        type: 'chip',
        gap: 8,
        text: 'daemon',
        size: 9.5,
        bg: theme.chipBg,
        fill: theme.textMuted,
        textSize: 12.5,
      },
    ],
    theme,
  );
  const resolvedFlow = renderFlow(
    ix + 28,
    y + 484.5,
    [
      { type: 'text', text: 'Approved once', size: 11.5, weight: 500, fill: theme.textSecondary },
      { type: 'text', gap: 7, text: '·', size: 11.5, fill: theme.textFaint },
      {
        type: 'text',
        gap: 7,
        text: '$ git push -u origin codex/conversation-render-design',
        size: 11,
        mono: true,
        fill: theme.textMuted,
      },
    ],
    theme,
  );

  return `
    ${renderCardFrame('08_授权审批多形态与堆叠停靠区', x, y, w, h, '08 · Inline Approvals (Single · Multi-Line · Stacked · Detached)', 'DOCK · PATHS · AUDIT', theme)}

      <!-- A · Single-Line Command Approval -->
      ${tx(ix, y + 58, 'A · SINGLE-LINE COMMAND APPROVAL (SESSION / DENY / ALLOW ONCE)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 66, iw, 78, 10, theme.sidebar, theme, 'warn')}
      ${ic(ix + 12, y + 77, 14, theme.warnText, ICONS.shieldWarn)}
      ${singleHead.svg}
      ${tx(ix + iw - 166, y + 88, 'Allow session', { fill: theme.textMuted, size: 11, weight: 500, anchor: 'end' })}
      ${ringRect(ix + iw - 156, y + 72.5, 54, 23, 6, theme.canvas, theme, 'control')}
      ${tx(ix + iw - 129, y + 88, 'Deny', { fill: theme.textSecondary, size: 11, weight: 500, anchor: 'middle' })}
      <rect x="${ix + iw - 94}" y="${y + 72.5}" width="82" height="23" rx="6" fill="${theme.actionFill}"/>
      ${tx(ix + iw - 53, y + 88, 'Allow once', { fill: theme.actionText, size: 11, weight: 600, anchor: 'middle' })}

      ${ringRect(ix + 12, y + 103, iw - 24, 30, 6, theme.codeBg, theme, 'divider')}
      ${txCode(ix + 22, y + 122, '$ git push -u origin codex/conversation-render-design', { fill: theme.text, size: 11.5 })}

      <!-- B · Multi-Line Command + Affected paths[] + Submit Error Alert -->
      ${tx(ix, y + 163, 'B · MULTI-LINE COMMAND + AFFECTED PATHS[] + ANSWERING ERROR', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 171, iw, 138, 10, theme.sidebar, theme, 'warn')}
      ${ic(ix + 12, y + 183, 14, theme.warnText, ICONS.shieldWarn)}
      ${tx(ix + 32, y + 194, 'Write outside workspace root (2 paths)', { fill: theme.text, size: 12, weight: 600 })}
      ${ringRect(ix + iw - 150, y + 179, 54, 22, 6, theme.canvas, theme, 'control')}
      ${tx(ix + iw - 123, y + 194, 'Deny', { fill: theme.textSecondary, size: 11, weight: 500, anchor: 'middle' })}
      <rect x="${ix + iw - 88}" y="${y + 179}" width="76" height="22" rx="6" fill="${theme.actionFill}"/>
      ${tx(ix + iw - 50, y + 194, 'Allow once', { fill: theme.actionText, size: 11, weight: 600, anchor: 'middle' })}

      ${ringRect(ix + 12, y + 209, iw - 24, 48, 6, theme.codeBg, theme, 'divider')}
      ${txCode(ix + 20, y + 224, 'mkdir -p ~/.config/batonai && \\', { fill: theme.text, size: 11 })}
      ${txCode(ix + 20, y + 240, '  cp ./scripts/default.toml ~/.config/batonai/config.toml', { fill: theme.text, size: 11 })}
      ${tx(ix + iw - 20, y + 224, '2 lines', { fill: theme.textFaint, size: 9.5, font: MONO, anchor: 'end' })}

      ${tx(ix + 14, y + 275, 'Paths:', { fill: theme.textFaint, size: 10.5, weight: 600 })}
      ${tx(ix + 54, y + 275, '~/.config/batonai/config.toml   ·   scripts/default.toml', { fill: theme.textMuted, size: 10.5, font: MONO })}
      ${ic(ix + 14, y + 286, 12, theme.dangerText, ICONS.alert)}
      ${tx(ix + 30, y + 296, 'Failed to submit approval: daemon stream reconnecting — retry.', { fill: theme.dangerText, size: 11 })}

      <!-- C · Stacked Pending Approvals Dock (ConversationDock pendingApprovalsRegion) -->
      ${tx(ix, y + 328, 'C · STACKED PENDING APPROVALS DOCK & DETACHED (SURVIVED RESTART)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 336, iw, 68, 9, theme.canvas, theme, 'control')}
      ${ic(ix + 12, y + 347, 12.5, theme.warnText, ICONS.shieldWarn)}
      ${tx(ix + 30, y + 357, '1/2 · Run make gen-codes', { fill: theme.text, size: 11.5, weight: 500 })}
      ${tx(ix + iw - 12, y + 357, 'Allow once   Deny', { fill: theme.textSecondary, size: 11, weight: 600, anchor: 'end' })}
      ${hline(ix, y + 370, ix + iw, theme)}
      ${ic(ix + 12, y + 381, 12.5, theme.warnText, ICONS.shieldWarn)}
      ${tx(ix + 30, y + 391, '2/2 · Run go test ./internal/modules/...', { fill: theme.text, size: 11.5, weight: 500 })}
      ${tx(ix + iw - 12, y + 391, 'Allow once   Deny', { fill: theme.textSecondary, size: 11, weight: 600, anchor: 'end' })}

      <!-- Detached Interaction + Resolved Historical Trace -->
      ${ringRect(ix, y + 414, iw, 44, 8, theme.sidebar, theme, 'divider')}
      ${ic(ix + 12, y + 429, 13, theme.textMuted, ICONS.shieldWarn)}
      ${tx(ix + 30, y + 433, 'Detached approval · Preserved inline after daemon restart', { fill: theme.textSecondary, size: 11.5, weight: 500 })}
      ${tx(ix + 30, y + 449, 'Original turn ended before reply; kept in stream for audit context.', { fill: theme.textMuted, size: 10.5 })}
      <rect x="${ix + iw - 74}" y="${y + 427}" width="62" height="17" rx="4.5" fill="${theme.chipBg}"/>
      ${tx(ix + iw - 43, y + 438.5, 'Detached', { fill: theme.textMuted, size: 9.5, font: MONO, weight: 600, anchor: 'middle' })}

      <rect x="${ix}" y="${y + 468}" width="${iw}" height="24" rx="6" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
      ${ic(ix + 10, y + 473.5, 13, theme.successText, ICONS.shieldCheck)}
      ${resolvedFlow.svg}
      ${tx(ix + iw - 10, y + 484.5, '13:29', { fill: theme.textFaint, size: 10.5, font: MONO, anchor: 'end' })}
    </g>
  `;
}

// ============================================================================
// CARD 09 · STRUCTURED QUESTIONS (SINGLE, MULTI-SELECT, SECRET INPUT, RESOLVED)
// ============================================================================
export function renderCard09Questions(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  return `
    ${renderCardFrame('09_结构化追问多态与私密输入', x, y, w, h, '09 · Structured Questions (Single · Multi · Secret · Resolved)', '1–9 KEYS · SECRET', theme)}

      <!-- A · Single-Select with Numbered Keycaps -->
      ${tx(ix, y + 58, 'A · SINGLE-SELECT QUESTION (1–9 KEYCAPS + RECOMMENDED + INLINE NOTE)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 66, iw, 136, 10, theme.sidebar, theme, 'control')}
      ${ic(ix + 12, y + 78, 13.5, theme.textSecondary, ICONS.question)}
      ${tx(ix + 31, y + 89, 'How should file edits display in the assistant work stream?', { fill: theme.text, size: 12, weight: 600 })}
      <rect x="${ix + iw - 46}" y="${y + 76}" width="34" height="17" rx="8.5" fill="${theme.chipBg}"/>
      ${tx(ix + iw - 29, y + 87.5, '1 / 2', { fill: theme.textMuted, size: 9.5, font: MONO, weight: 600, anchor: 'middle' })}

      <!-- Option 1 Selected -->
      ${ringRect(ix + 10, y + 101, iw - 20, 44, 7, theme.canvas, theme, 'control')}
      <rect x="${ix + 20}" y="${y + 110}" width="18" height="18" rx="4.5" fill="${theme.actionFill}"/>
      ${tx(ix + 29, y + 122.5, '1', { fill: theme.actionText, size: 10.5, font: MONO, weight: 600, anchor: 'middle' })}
      ${tx(ix + 46, y + 120, 'Compact file row + click to expand inline hunk', { fill: theme.text, size: 12, weight: 600 })}
      ${tx(ix + 46, y + 135, 'Keeps 24px timeline rhythm; ↗ opens Changes panel', { fill: theme.textMuted, size: 10.5 })}
      <rect x="${ix + iw - 118}" y="${y + 110}" width="78" height="17" rx="4" fill="${theme.accentBg}"/>
      ${tx(ix + iw - 79, y + 121.5, 'Recommended', { fill: theme.accentText, size: 10, weight: 500, anchor: 'middle' })}
      ${ic(ix + iw - 31, y + 112.5, 13, theme.text, ICONS.check)}

      <!-- Option 2 Unselected -->
      ${ringRect(ix + 20, y + 157, 18, 18, 4.5, theme.canvas, theme, 'control')}
      ${tx(ix + 29, y + 169.5, '2', { fill: theme.textMuted, size: 10.5, font: MONO, weight: 500, anchor: 'middle' })}
      ${tx(ix + 46, y + 167, 'Always-expanded mini diff card in stream', { fill: theme.text, size: 12, weight: 500 })}
      ${tx(ix + 46, y + 182, 'Shows first 6 changed lines immediately without clicking', { fill: theme.textMuted, size: 10.5 })}

      <!-- B · Multi-Select Question (multiSelect: true) -->
      ${tx(ix, y + 220, 'B · MULTI-SELECT QUESTION (CHECKBOXES + COMBINED SUBMIT)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 228, iw, 96, 10, theme.sidebar, theme, 'control')}
      ${ic(ix + 12, y + 239, 13.5, theme.textSecondary, ICONS.listChecks)}
      ${tx(ix + 31, y + 250, 'Which checks should run before opening the PR?', { fill: theme.text, size: 12, weight: 600 })}
      <rect x="${ix + iw - 84}" y="${y + 237}" width="72" height="17" rx="4.5" fill="${theme.chipBg}"/>
      ${tx(ix + iw - 48, y + 248.5, 'Multi-select', { fill: theme.textMuted, size: 9.5, font: MONO, anchor: 'middle' })}

      <!-- Checked row 1 -->
      ${ringRect(ix + 10, y + 261, (iw - 28) / 2, 26, 6, theme.canvas, theme, 'control')}
      <rect x="${ix + 18}" y="${y + 267}" width="14" height="14" rx="3.5" fill="${theme.actionFill}"/>
      ${ic(ix + 20, y + 269, 10, theme.actionText, ICONS.check)}
      ${tx(ix + 39, y + 278, 'pnpm lint & typecheck', { fill: theme.text, size: 11.5, weight: 500 })}

      <!-- Checked row 2 -->
      ${ringRect(ix + 18 + (iw - 28) / 2, y + 261, (iw - 28) / 2, 26, 6, theme.canvas, theme, 'control')}
      <rect x="${ix + 26 + (iw - 28) / 2}" y="${y + 267}" width="14" height="14" rx="3.5" fill="${theme.actionFill}"/>
      ${ic(ix + 28 + (iw - 28) / 2, y + 269, 10, theme.actionText, ICONS.check)}
      ${tx(ix + 47 + (iw - 28) / 2, y + 278, 'pnpm test:boundaries', { fill: theme.text, size: 11.5, weight: 500 })}

      <!-- Unchecked row 3 + Confirm -->
      ${ringRect(ix + 18, y + 297, 14, 14, 3.5, theme.canvas, theme, 'control')}
      ${tx(ix + 39, y + 308, 'Storybook Chromium visual snapshots', { fill: theme.textMuted, size: 11.5 })}
      ${tx(ix + iw - 102, y + 308, 'Skip', { fill: theme.textMuted, size: 11, weight: 500, anchor: 'end' })}
      <rect x="${ix + iw - 92}" y="${y + 293}" width="80" height="23" rx="6" fill="${theme.actionFill}"/>
      ${tx(ix + iw - 52, y + 308, 'Confirm ↵', { fill: theme.actionText, size: 11, weight: 600, anchor: 'middle' })}

      <!-- C · Secret / Password Free-Text Input (question.secret === true) -->
      ${tx(ix, y + 344, 'C · SECRET / PASSWORD QUESTION (SECRET: TRUE · MASKED INPUT + INLINE ACTIONS)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 352, iw, 74, 10, theme.sidebar, theme, 'control')}
      ${ic(ix + 12, y + 364, 13.5, theme.textSecondary, ICONS.lock)}
      ${tx(ix + 31, y + 374.5, 'Enter staging API token to run integration verification', { fill: theme.text, size: 12, weight: 600 })}
      ${ringRect(ix + 12, y + 387, iw - 166, 28, 6, theme.canvas, theme, 'accent')}
      ${tx(ix + 22, y + 405, '••••••••••••••••••••••••', { fill: theme.text, size: 12, font: MONO })}
      ${tx(ix + iw - 118, y + 405, 'Skip', { fill: theme.textMuted, size: 11.5, weight: 500, anchor: 'middle' })}
      <rect x="${ix + iw - 92}" y="${y + 387}" width="80" height="28" rx="6.5" fill="${theme.actionFill}"/>
      ${tx(ix + iw - 52, y + 405, 'Confirm ↵', { fill: theme.actionText, size: 11.5, weight: 600, anchor: 'middle' })}

      <!-- D · Resolved / Answered Compact Trace -->
      <rect x="${ix}" y="${y + 438}" width="${iw}" height="24" rx="6" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
      ${ic(ix + 10, y + 444, 12.5, theme.successText, ICONS.check)}
      ${tx(ix + 28, y + 454, 'Answered · "Compact file row + click to expand inline hunk"', { fill: theme.textSecondary, size: 11.5 })}
      ${tx(ix + iw - 10, y + 454, '13:30', { fill: theme.textFaint, size: 10.5, font: MONO, anchor: 'end' })}
    </g>
  `;
}

// ============================================================================
// CARD 10 · SENT USER MESSAGES (MEDIA, FILE CHIPS, @PATH/@SESSION, STEERED, OPTIMISTIC 3-STATE)
// ============================================================================
export function renderCard10UserMediaAndDelivery(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  const attRow = renderFlow(
    ix + 96,
    y + 180,
    [
      {
        type: 'chip',
        text: 'schema-v3.sql',
        size: 10,
        bg: theme.canvas,
        fill: theme.textSecondary,
        stroke: theme.borderControl,
        strokeOp: theme.borderControlOp,
        h: 20,
        rx: 5,
        textSize: 11,
      },
      { type: 'icon', gap: 10, icon: ICONS.fileText, size: 12, color: theme.accent, textSize: 11 },
      {
        type: 'text',
        gap: 4,
        text: 'packages/ui/src/tokens.css',
        size: 11,
        mono: true,
        fill: theme.accent,
      },
      {
        type: 'chip',
        gap: 10,
        text: '@Main GUI align',
        size: 10,
        mono: false,
        bg: theme.accentBg,
        fill: theme.accentText,
        h: 20,
        rx: 5,
        textSize: 11,
      },
    ],
    theme,
  );

  return `
    ${renderCardFrame('10_用户消息富媒体引用与发送三态', x, y, w, h, '10 · User Media, File/@Path/@Session Refs & Delivery States', '68PX MEDIA · 3 STATES', theme)}

      ${tx(ix, y + 58, 'A · RICH MEDIA STRIP (PASTED + IMAGE + VIDEO) + FILE / @PATH / @SESSION REFS', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      <!-- Sent Media Row (Right-aligned 68px attachment cards per tokens.css) -->
      ${ringRect(ix + iw - 344, y + 67, 166, 62, 9, theme.attachmentBg, theme, 'control')}
      ${tx(ix + iw - 334, y + 83, 'FAIL tool-entry.test.tsx', { fill: theme.textSecondary, size: 10, font: MONO })}
      ${tx(ix + iw - 334, y + 97, 'Expected "tokens.css"…', { fill: theme.textMuted, size: 9.5, font: MONO })}
      <rect x="${ix + iw - 334}" y="${y + 107}" width="46" height="14" rx="3.5" fill="${theme.chipBg}"/>
      ${tx(ix + iw - 311, y + 117, 'PASTED', { fill: theme.textMuted, size: 8.5, font: MONO, weight: 600, anchor: 'middle' })}
      ${tx(ix + iw - 188, y + 117, '6.4k chars', { fill: theme.textFaint, size: 9.5, font: MONO, anchor: 'end' })}

      ${ringRect(ix + iw - 170, y + 67, 76, 62, 9, theme.codeBg, theme, 'control')}
      <rect x="${ix + iw - 161}" y="${y + 77}" width="58" height="10" rx="2.5" fill="${theme.accent}" fill-opacity="0.25"/>
      <rect x="${ix + iw - 161}" y="${y + 92}" width="44" height="8" rx="2" fill="${theme.textMuted}" fill-opacity="0.22"/>
      <rect x="${ix + iw - 161}" y="${y + 105}" width="50" height="12" rx="2.5" fill="${theme.diffAddText}" fill-opacity="0.22"/>

      ${ringRect(ix + iw - 86, y + 67, 86, 62, 9, theme.codeHeaderBg, theme, 'control')}
      <circle cx="${ix + iw - 43}" cy="${y + 95}" r="11" fill="${theme.text}" fill-opacity="0.16"/>
      ${ic(ix + iw - 48, y + 90, 10, theme.text, ICONS.play)}
      <rect x="${ix + iw - 80}" y="${y + 111}" width="28" height="13" rx="3.5" fill="#0f1720" fill-opacity="0.68"/>
      ${tx(ix + iw - 66, y + 120.5, '0:14', { fill: '#ffffff', size: 8.5, font: MONO, anchor: 'middle' })}

      <!-- User Bubble with text + File Chip + @Path Link + @Session Reference -->
      <rect x="${ix + 82}" y="${y + 136}" width="${iw - 82}" height="62" rx="11" fill="${theme.bubbleBg}"/>
      ${tx(ix + 96, y + 157, 'Compare the pasted failure log and 14s clip with the prior thread:', { fill: theme.text, size: 13 })}
      ${attRow.svg}

      ${hline(ix, y + 214, ix + iw, theme)}

      <!-- B · Mid-Turn Steered User Message -->
      ${tx(ix, y + 232, 'B · MID-TURN STEERED USER MESSAGE (MESSAGE.STEERED === TRUE)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      <rect x="${ix + 124}" y="${y + 241}" width="${iw - 124}" height="36" rx="10" fill="${theme.bubbleBg}"/>
      <rect x="${ix + 136}" y="${y + 251}" width="52" height="16" rx="4" fill="${theme.accentBg}"/>
      ${tx(ix + 162, y + 262.5, 'Steered', { fill: theme.accentText, size: 9.5, font: MONO, weight: 600, anchor: 'middle' })}
      ${tx(ix + 196, y + 263, 'Skip Storybook for now and run unit tests first.', { fill: theme.text, size: 12.5 })}

      ${hline(ix, y + 292, ix + iw, theme)}

      <!-- C · All 3 Optimistic Pending Message States (sending / uncertain / failed) -->
      ${tx(ix, y + 310, 'C · OPTIMISTIC DELIVERY STATES (SENDING · UNCERTAIN VERIFY · FAILED RETRY)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      <!-- 1. Sending (opacity 0.75) -->
      <rect x="${ix + 178}" y="${y + 320}" width="${iw - 178}" height="30" rx="9" fill="${theme.bubbleBg}" fill-opacity="0.72"/>
      ${tx(ix + 190, y + 339.5, 'Run go vet across daemon/internal/modules…', { fill: theme.text, size: 12, opacity: '0.75' })}
      ${ic(ix + iw - 74, y + 354, 11.5, theme.accentText, ICONS.loader)}
      ${tx(ix + iw, y + 363.5, 'Sending…', { fill: theme.textMuted, size: 10.5, anchor: 'end' })}

      <!-- 2. Uncertain Send (Verify & continue send — conversation-pending-messages.tsx:54-69) -->
      <rect x="${ix + 178}" y="${y + 374}" width="${iw - 178}" height="28" rx="9" fill="${theme.bubbleBg}"/>
      ${tx(ix + 190, y + 392.5, 'Apply the migration and regenerate error codes.', { fill: theme.text, size: 12 })}
      ${tx(ix + iw - 142, y + 414.5, 'Uncertain send · Request timed out', { fill: theme.warnText, size: 10.5, anchor: 'end' })}
      ${tx(ix + iw, y + 414.5, 'Verify & continue send', { fill: theme.text, size: 10.5, weight: 600, anchor: 'end' })}

      <!-- 3. Failed Send (Local service disconnected + Retry) -->
      <rect x="${ix + 178}" y="${y + 426}" width="${iw - 178}" height="28" rx="9" fill="${theme.bubbleBg}"/>
      ${tx(ix + 190, y + 444.5, 'Re-run boundary tests on packages/ui.', { fill: theme.text, size: 12 })}
      ${ic(ix + 292, y + 458.5, 11.5, theme.dangerText, ICONS.alert)}
      ${tx(ix + 308, y + 468, 'Local service disconnected', { fill: theme.dangerText, size: 10.5 })}
      ${ic(ix + iw - 46, y + 458.5, 11, theme.text, ICONS.rotateCcw)}
      ${tx(ix + iw, y + 468, 'Retry', { fill: theme.text, size: 10.5, weight: 600, anchor: 'end' })}
    </g>
  `;
}

// ============================================================================
// CARD 11 · MESSAGE QUEUE TRAY (ACTIVE, SWITCHING, PAUSED, ERROR) & BACKGROUND DOCK
// ============================================================================
export function renderCard11QueueAndDock(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  return `
    ${renderCardFrame('11_消息队列与后台子任务停靠区', x, y, w, h, '11 · Message Queue Tray & Background Delegation Dock', 'QUEUE · PAUSE · STOP', theme)}

      <!-- A · Active Queued Messages Tray + Hover Actions + Secondary Menu -->
      ${tx(ix, y + 58, 'A · ACTIVE QUEUE TRAY (DRAG REORDER · SEND NOW · EDIT · TRANSFER TO SIDE)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 67, iw, 120, 10, theme.composerTray, theme, 'divider')}
      ${ic(ix + 12, y + 78, 12, theme.textMuted, ICONS.chevDown)}
      ${tx(ix + 29, y + 88, 'Queued messages', { fill: theme.text, size: 12, weight: 600 })}
      <rect x="${ix + 142}" y="${y + 76}" width="18" height="16" rx="8" fill="${theme.chipBg}"/>
      ${tx(ix + 151, y + 87.5, '2', { fill: theme.textMuted, size: 10, font: MONO, weight: 600, anchor: 'middle' })}
      ${tx(ix + iw - 14, y + 88, 'Pause', { fill: theme.textMuted, size: 11.5, weight: 500, anchor: 'end' })}
      ${hline(ix, y + 99, ix + iw, theme)}

      <!-- Queue Row 1 (Hovered with full action strip) -->
      <rect x="${ix + 6}" y="${y + 105}" width="${iw - 12}" height="32" rx="6" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
      ${ic(ix + 12, y + 114.5, 13, theme.textMuted, ICONS.grip)}
      ${tx(ix + 30, y + 125, 'Add unit tests for ConversationQueueItem reorder', { fill: theme.text, size: 12 })}
      ${ringRect(ix + iw - 178, y + 109.5, 78, 22, 11, theme.canvas, theme, 'control')}
      ${ic(ix + iw - 171, y + 115, 11, theme.text, ICONS.arrowUp)}
      ${tx(ix + iw - 157, y + 124, 'Send now', { fill: theme.text, size: 10.5, weight: 500 })}
      ${tx(ix + iw - 74, y + 124, 'Edit', { fill: theme.textMuted, size: 11, anchor: 'end' })}
      ${ic(ix + iw - 54, y + 115, 12, theme.textMuted, ICONS.x)}
      ${ic(ix + iw - 28, y + 115, 12, theme.textMuted, ICONS.ellipsis)}

      <!-- Queue Row 2 (Priority Switching State — 100% unobstructed!) -->
      ${ic(ix + 12, y + 148.5, 13, theme.textFaint, ICONS.grip)}
      ${tx(ix + 30, y + 159, 'Update design.md with new ring-shadow tokens', { fill: theme.textMuted, size: 12 })}
      ${ringRect(ix + iw - 116, y + 144, 104, 22, 11, theme.accentBg, theme, 'accent')}
      ${ic(ix + iw - 108, y + 149.5, 11, theme.accentText, ICONS.loader)}
      ${tx(ix + iw - 93, y + 158.5, 'Switching…', { fill: theme.accentText, size: 10.5, weight: 500 })}

      <!-- Floating Queue ... Secondary Menu (positioned cleanly beside/below without covering Row 2 badge) -->
      ${tx(ix, y + 206, 'Secondary ⋯ menu:', { fill: theme.textFaint, size: 10.5, font: MONO })}
      ${renderFloatingSurface(ix + 126, y + 194, 344, 28, 7, theme)}
      ${tx(ix + 138, y + 212, 'Move up', { fill: theme.textMuted, size: 11.5 })}
      <line x1="${ix + 196}" y1="${y + 200}" x2="${ix + 196}" y2="${y + 216}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${tx(ix + 206, y + 212, 'Move down', { fill: theme.text, size: 11.5 })}
      <line x1="${ix + 280}" y1="${y + 200}" x2="${ix + 280}" y2="${y + 216}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${ic(ix + 290, y + 202, 12, theme.accent, ICONS.gitFork)}
      ${tx(ix + 307, y + 212, 'Transfer to side & send', { fill: theme.text, size: 11.5, weight: 500 })}

      <!-- B · Paused Queue Warning Tray + Queue Error + Non-Editable Delegation Wake Item -->
      ${tx(ix, y + 248, 'B · PAUSED QUEUE (AUTO-PAUSED ON ERROR/RESTART) + WAKE ITEM + ERROR ALERT', { fill: theme.textFaint, size: 9.5, weight: 600, font: MONO })}
      ${ringRect(ix, y + 257, iw, 30, 7, theme.dangerBg, theme, 'danger')}
      ${ic(ix + 10, y + 265.5, 12.5, theme.dangerText, ICONS.alert)}
      ${tx(ix + 28, y + 276, 'Queue revision mismatch — refreshed latest order.', { fill: theme.dangerText, size: 11.5 })}

      ${ringRect(ix, y + 295, iw, 94, 10, theme.warnBg, theme, 'warn')}
      ${ic(ix + 12, y + 306, 12, theme.warnText, ICONS.chevDown)}
      ${tx(ix + 29, y + 316, 'Queue paused', { fill: theme.warnText, size: 12, weight: 600 })}
      ${tx(ix + 124, y + 316, '·  Paused after previous turn failed', { fill: theme.textMuted, size: 11 })}
      ${tx(ix + iw - 14, y + 316, 'Resume', { fill: theme.accent, size: 11.5, weight: 600, anchor: 'end' })}
      ${hline(ix, y + 328, ix + iw, theme)}
      ${ic(ix + 14, y + 341, 12.5, theme.textMuted, ICONS.bot)}
      ${tx(ix + 32, y + 351.5, 'Wake: Subtask "Generate SQLite migration" finished', { fill: theme.textSecondary, size: 11.5 })}
      <rect x="${ix + iw - 102}" y="${y + 339.5}" width="90" height="16" rx="4" fill="${theme.chipBg}"/>
      ${tx(ix + iw - 57, y + 350.5, 'Daemon · Lock', { fill: theme.textMuted, size: 9.5, font: MONO, anchor: 'middle' })}
      ${tx(ix + 14, y + 377, 'Wake items from finished subtasks cannot be edited; Resume dispatches in order.', { fill: theme.textMuted, size: 10.5 })}

      ${hline(ix, y + 408, ix + iw, theme)}

      <!-- C · Background Delegation Status Bar (ConversationDelegationStatus above composer) -->
      ${tx(ix, y + 428, 'C · BACKGROUND DELEGATION DOCK (IDLE OR RUNNING PARENT WITH LIVE SUBTASKS)', { fill: theme.textFaint, size: 9.5, weight: 600, font: MONO })}
      ${ringRect(ix, y + 438, iw, 42, 9, theme.sidebar, theme, 'divider')}
      ${ic(ix + 14, y + 452.5, 13, theme.accent, ICONS.loader)}
      ${tx(ix + 34, y + 463, 'Background subtasks running (2 active)', { fill: theme.text, size: 12, weight: 500 })}
      ${ringRect(ix + iw - 122, y + 447, 110, 24, 6, theme.canvas, theme, 'control')}
      ${ic(ix + iw - 112, y + 453.5, 11, theme.textMuted, ICONS.square)}
      ${tx(ix + iw - 96, y + 463, 'Stop subtasks', { fill: theme.textSecondary, size: 11.5, weight: 500 })}
    </g>
  `;
}

// ============================================================================
// CARD 12 · STREAM BANNERS, LOADING SKELETON, EMPTY & NOT-FOUND STATES
// ============================================================================
export function renderCard12BannersAndStates(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;
  const halfW = (iw - 14) / 2;

  return `
    ${renderCardFrame('12_页面横幅骨架屏与空状态', x, y, w, h, '12 · Stream Banners, Skeleton, Empty & Not-Found States', 'BANNER · SKELETON · EMPTY', theme)}

      <!-- A · Full-Width Top Banners (conversation-detail.tsx:118-135) -->
      ${tx(ix, y + 58, 'A · STREAM STATUS BANNERS (ARCHIVED · CATCHING_UP · SYNC ERROR)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      <!-- 1. Archived Neutral Banner -->
      ${ringRect(ix, y + 67, iw, 34, 7, theme.sidebar, theme, 'divider')}
      ${ic(ix + 12, y + 77.5, 13, theme.textMuted, ICONS.inbox)}
      ${tx(ix + 32, y + 88, 'This conversation is archived', { fill: theme.textSecondary, size: 12, weight: 500 })}
      ${tx(ix + iw - 12, y + 88, 'Read-only · Composer disabled', { fill: theme.textFaint, size: 10.5, font: MONO, anchor: 'end' })}

      <!-- 2. Catching-up Info Banner -->
      ${ringRect(ix, y + 109, iw, 34, 7, theme.infoBg, theme, 'accent')}
      ${ic(ix + 12, y + 119.5, 13, theme.accentText, ICONS.loader)}
      ${tx(ix + 32, y + 130, 'Syncing conversation…', { fill: theme.accentText, size: 12, weight: 500 })}
      ${tx(ix + iw - 12, y + 130, 'Replaying missed seq', { fill: theme.textMuted, size: 10.5, font: MONO, anchor: 'end' })}

      <!-- 3. Sync Error Destructive Banner -->
      ${ringRect(ix, y + 151, iw, 46, 7, theme.dangerBg, theme, 'danger')}
      ${ic(ix + 12, y + 162, 13.5, theme.dangerText, ICONS.alert)}
      ${tx(ix + 32, y + 170, 'Unable to sync conversation', { fill: theme.dangerText, size: 12, weight: 600 })}
      ${tx(ix + 32, y + 186, 'WebSocket replay gap exceeded buffer. Retry to reload snapshot.', { fill: theme.textSecondary, size: 11 })}
      ${ringRect(ix + iw - 66, y + 162, 54, 24, 6, theme.canvas, theme, 'control')}
      ${tx(ix + iw - 39, y + 178, 'Retry', { fill: theme.text, size: 11.5, weight: 600, anchor: 'middle' })}

      ${hline(ix, y + 213, ix + iw, theme)}

      <!-- B · Initial Loading Skeleton (sync.status === 'loading') -->
      ${tx(ix, y + 231, 'B · INITIAL LOAD SKELETON (SYNC.STATUS === "LOADING")', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 240, iw, 88, 9, theme.canvas, theme, 'divider')}
      <!-- Right-aligned user bubble skeleton -->
      <rect x="${ix + iw - 236}" y="${y + 252}" width="222" height="18" rx="6" fill="${theme.skeletonBg}"/>
      <!-- Assistant response skeleton lines -->
      <rect x="${ix + 14}" y="${y + 280}" width="320" height="12" rx="4" fill="${theme.skeletonBg}"/>
      <rect x="${ix + 14}" y="${y + 298}" width="420" height="12" rx="4" fill="${theme.skeletonBg}" fill-opacity="0.72"/>
      <rect x="${ix + 14}" y="${y + 314}" width="180" height="8" rx="4" fill="${theme.skeletonBg}" fill-opacity="0.5"/>

      ${hline(ix, y + 344, ix + iw, theme)}

      <!-- C · Empty Stream & Conversation Not Found (side-by-side) -->
      ${tx(ix, y + 362, 'C · EMPTY STREAM & CONVERSATION NOT FOUND', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      <!-- Left: Empty stream -->
      ${ringRect(ix, y + 372, halfW, 92, 9, theme.sidebar, theme, 'divider')}
      ${ic(ix + halfW / 2 - 9, y + 394, 18, theme.textFaint, ICONS.messageSquare)}
      ${tx(ix + halfW / 2, y + 428, 'No messages yet', { fill: theme.textSecondary, size: 12.5, weight: 500, anchor: 'middle' })}
      ${tx(ix + halfW / 2, y + 445, 'Send a prompt below to start.', { fill: theme.textMuted, size: 11, anchor: 'middle' })}

      <!-- Right: Not found -->
      ${ringRect(ix + halfW + 14, y + 372, halfW, 92, 9, theme.sidebar, theme, 'divider')}
      ${tx(ix + halfW + 14 + halfW / 2, y + 404, 'Conversation not found', { fill: theme.text, size: 12.5, weight: 600, anchor: 'middle' })}
      ${tx(ix + halfW + 14 + halfW / 2, y + 420, 'It may have been deleted.', { fill: theme.textMuted, size: 11, anchor: 'middle' })}
      <rect x="${ix + halfW + 14 + halfW / 2 - 74}" y="${y + 431}" width="148" height="24" rx="6" fill="${theme.actionFill}"/>
      ${tx(ix + halfW + 14 + halfW / 2, y + 447, 'Back to conversation list', { fill: theme.actionText, size: 11, weight: 600, anchor: 'middle' })}
    </g>
  `;
}

// ============================================================================
// CARD 13 · T3 HEADER BREADCRUMB, OVERFLOW MENU & TURN DIRECTORY COMMAND DIALOG
// ============================================================================
export function renderCard13BreadcrumbAndDirectory(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  // Measured wide header segments
  const pW = measureText('new-multica', 12, 400, false);
  const sW = measureText('/', 12, 400, false);
  const wideParentX = ix + 35 + pW + 7 + sW + 7;
  const wideParentText = 'Main conversation GUI align…';
  const wideParentW = Math.round(measureText(wideParentText, 12, 500, false) + 14);
  const wideActiveX = wideParentX + wideParentW + 7 + sW + 7;

  // Measured rename header segments
  const renParentText = 'Main conversation GUI…';
  const renParentW = measureText(renParentText, 12, 400, false);
  const renInputX = ix + 35 + pW + 7 + sW + 7 + renParentW + 7 + sW + 7;

  return `
    ${renderCardFrame('13_T3面包屑菜单与回合目录', x, y, w, h, '13 · Header Breadcrumb, Overflow Menu & Turn Directory', 'BREADCRUMB · ⋯ MENU · DIALOG', theme)}

      <!-- A · Wide Breadcrumb -->
      ${tx(ix, y + 58, 'A · WIDE BREADCRUMB & NARROW COLLAPSED ... (RESIZEOBSERVER FIT CHECK)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 66, iw, 36, 8, theme.canvas, theme, 'divider')}
      ${renderMonogram(ix + 10, y + 75, 'NM', theme)}
      ${tx(ix + 35, y + 88, 'new-multica', { fill: theme.textMuted, size: 12 })}
      ${tx(ix + 35 + pW + 7, y + 88, '/', { fill: theme.textFaint, size: 12 })}
      <rect x="${wideParentX}" y="${y + 73}" width="${wideParentW}" height="22" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${tx(wideParentX + 7, y + 88, wideParentText, { fill: theme.text, size: 12, weight: 500 })}
      ${tx(wideParentX + wideParentW + 7, y + 88, '/', { fill: theme.textFaint, size: 12 })}
      ${tx(wideActiveX, y + 88, 'Refactor timeline', { fill: theme.text, size: 12, weight: 600 })}
      ${ic(ix + iw - 42, y + 77, 14, theme.textMuted, ICONS.ellipsis)}
      ${ic(ix + iw - 20, y + 77, 14, theme.textMuted, ICONS.panelRight)}

      <!-- Narrow collapsed ... -->
      ${ringRect(ix, y + 112, 366, 36, 8, theme.canvas, theme, 'divider')}
      ${renderMonogram(ix + 10, y + 121, 'NM', theme)}
      ${tx(ix + 35, y + 134, 'new-multica', { fill: theme.textMuted, size: 12 })}
      ${tx(ix + 35 + pW + 7, y + 134, '/', { fill: theme.textFaint, size: 12 })}
      <rect x="${wideParentX}" y="${y + 119}" width="28" height="22" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${tx(wideParentX + 14, y + 134, '...', { fill: theme.text, size: 12, font: MONO, weight: 600, anchor: 'middle' })}
      ${tx(wideParentX + 35, y + 134, '/', { fill: theme.textFaint, size: 12 })}
      ${tx(wideParentX + 46, y + 134, 'Refactor assistant…', { fill: theme.text, size: 12, weight: 600 })}
      ${ic(ix + 366 - 40, y + 123, 14, theme.textMuted, ICONS.ellipsis)}
      ${ic(ix + 366 - 18, y + 123, 14, theme.textMuted, ICONS.panelRight)}
      ${renderTooltip(wideParentX + 14, y + 150, 'Main conversation GUI alignment', theme)}

      ${tx(ix + 380, y + 126, 'Shrinks parent to ... first', { fill: theme.textSecondary, size: 11, weight: 600 })}
      ${tx(ix + 380, y + 142, 'before clipping active title;', { fill: theme.textMuted, size: 10.5 })}
      ${tx(ix + 380, y + 156, 'clicking returns to parent.', { fill: theme.textMuted, size: 10.5 })}

      <!-- B · Inline Rename (FIXED ring-shadow-accent blue ring, NO outline!) -->
      ${tx(ix, y + 190, 'B · INLINE RENAME (RING-SHADOW-ACCENT · ZERO FOCUS OUTLINE)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 198, iw, 36, 8, theme.canvas, theme, 'divider')}
      ${renderMonogram(ix + 10, y + 207, 'NM', theme)}
      ${tx(ix + 35, y + 220, 'new-multica', { fill: theme.textMuted, size: 12 })}
      ${tx(ix + 35 + pW + 7, y + 220, '/', { fill: theme.textFaint, size: 12 })}
      ${tx(wideParentX, y + 220, renParentText, { fill: theme.textMuted, size: 12 })}
      ${tx(wideParentX + renParentW + 7, y + 220, '/', { fill: theme.textFaint, size: 12 })}
      ${ringRect(renInputX, y + 204, 210, 24, 5, theme.canvas, theme, 'accent')}
      ${tx(renInputX + 8, y + 220, 'Refactor assistant timeline', { fill: theme.text, size: 12, weight: 500 })}
      <line x1="${renInputX + 8 + measureText('Refactor assistant timeline', 12, 500, false) + 2}" y1="${y + 209}" x2="${renInputX + 8 + measureText('Refactor assistant timeline', 12, 500, false) + 2}" y2="${y + 223}" stroke="${theme.accent}" stroke-width="1.4"/>
      ${ic(ix + iw - 42, y + 209, 14, theme.textMuted, ICONS.ellipsis)}
      ${ic(ix + iw - 20, y + 209, 14, theme.textMuted, ICONS.panelRight)}

      ${hline(ix, y + 248, ix + iw, theme)}

      <!-- C · Header Overflow Menu (left) + Turn Directory CommandDialog (right) -->
      ${tx(ix, y + 266, 'C · HEADER ⋯ MENU (CONVERSATIONHEADERMENU) & TURN DIRECTORY MODAL', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      <!-- Left: Overflow Dropdown Menu (212px) -->
      ${renderFloatingSurface(ix, y + 276, 212, 198, 9, theme)}
      ${tx(ix + 12, y + 295, 'CURRENT THREAD', { fill: theme.textFaint, size: 9.5, font: MONO, weight: 600 })}
      <rect x="${ix + 6}" y="${y + 303}" width="200" height="26" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${ic(ix + 14, y + 310, 12.5, theme.text, ICONS.list)}
      ${tx(ix + 33, y + 320, 'Turn directory', { fill: theme.text, size: 12, weight: 500 })}

      ${ic(ix + 14, y + 338, 12.5, theme.textMuted, ICONS.gitFork)}
      ${tx(ix + 33, y + 348, 'Fork conversation', { fill: theme.textSecondary, size: 12 })}

      ${ic(ix + 14, y + 366, 12.5, theme.textMuted, ICONS.layers)}
      ${tx(ix + 33, y + 376, 'Compact context', { fill: theme.textSecondary, size: 12 })}
      ${tx(ix + 198, y + 376, '/compact', { fill: theme.textFaint, size: 10, font: MONO, anchor: 'end' })}

      ${ic(ix + 14, y + 394, 12.5, theme.textMuted, ICONS.pencil)}
      ${tx(ix + 33, y + 404, 'Rename conversation', { fill: theme.textSecondary, size: 12 })}

      ${hline(ix + 8, y + 420, ix + 204, theme)}
      ${ic(ix + 14, y + 432, 12.5, theme.textMuted, ICONS.inbox)}
      ${tx(ix + 33, y + 442, 'Archive conversation', { fill: theme.textSecondary, size: 12 })}
      ${tx(ix + 12, y + 464, 'Archived threads show Restore ↺', { fill: theme.textFaint, size: 10 })}

      <!-- Right: Turn Directory CommandDialog (348px) -->
      ${renderFloatingSurface(ix + 226, y + 276, iw - 226, 232, 10, theme)}
      ${ic(ix + 238, y + 290, 13, theme.textMuted, ICONS.search)}
      ${tx(ix + 258, y + 300.5, 'Search turns in conversation…', { fill: theme.textFaint, size: 12 })}
      ${hline(ix + 226, y + 314, ix + iw, theme)}

      <!-- View earlier turns action row -->
      ${ic(ix + 238, y + 324, 12, theme.accent, ICONS.refresh)}
      ${tx(ix + 256, y + 334, 'View earlier turns (1–11)', { fill: theme.accentText, size: 11.5, weight: 500 })}
      ${hline(ix + 236, y + 345, ix + iw - 10, theme)}

      <!-- Turn entry 12 -->
      ${tx(ix + 238, y + 364, 'Audit scroll anchoring in turn panel', { fill: theme.textSecondary, size: 11.5 })}
      ${tx(ix + iw - 12, y + 364, 'Turn 12', { fill: theme.textFaint, size: 10, font: MONO, anchor: 'end' })}

      <!-- Turn entry 13 (selected) -->
      <rect x="${ix + 232}" y="${y + 374}" width="${iw - 238}" height="32" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${tx(ix + 240, y + 394, 'Wire tool input previews & unit tests', { fill: theme.text, size: 11.5, weight: 600 })}
      ${tx(ix + iw - 14, y + 394, 'Turn 13', { fill: theme.textMuted, size: 10, font: MONO, anchor: 'end' })}

      <!-- Turn entry 14 -->
      ${tx(ix + 238, y + 426, 'Verify light/dark diff contrast tokens', { fill: theme.textSecondary, size: 11.5 })}
      ${tx(ix + iw - 12, y + 426, 'Turn 14', { fill: theme.textFaint, size: 10, font: MONO, anchor: 'end' })}

      <!-- Footer keyboard hints -->
      ${hline(ix + 226, y + 478, ix + iw, theme)}
      ${tx(ix + 238, y + 497, '↑↓ Navigate   ·   ↵ Jump to turn window   ·   Esc Close', { fill: theme.textFaint, size: 10, font: MONO })}
    </g>
  `;
}

// ============================================================================
// CARD 14 · STREAM ORIGIN PILLS, HISTORY WINDOW, SUBAGENT BAR & SIDE CONVERSATION
// ============================================================================
export function renderCard14LineageHistoryAndSide(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  // Measured subagent bars
  const subBar1 = renderFlow(
    ix + 36,
    y + 291,
    [
      { type: 'text', text: 'Claude Sonnet 4.6', size: 12, weight: 600, fill: theme.text },
      { type: 'text', gap: 7, text: 'High', size: 11.5, fill: theme.textMuted },
      { type: 'text', gap: 7, text: '·', size: 11.5, fill: theme.textFaint },
      { type: 'text', gap: 7, text: 'Completed · 19s', size: 11.5, fill: theme.textMuted },
    ],
    theme,
  );
  const subBar2 = renderFlow(
    ix + 36,
    y + 339,
    [
      { type: 'text', text: 'GPT-5.4 Codex', size: 12, weight: 600, fill: theme.text },
      { type: 'text', gap: 7, text: 'xHigh', size: 11.5, fill: theme.textMuted },
      { type: 'text', gap: 7, text: '·', size: 11.5, fill: theme.textFaint },
      { type: 'text', gap: 7, text: 'Working · 14s', size: 11.5, weight: 500, fill: theme.accent },
    ],
    theme,
  );

  return `
    ${renderCardFrame('14_流内来源胶囊历史窗口与旁支流', x, y, w, h, '14 · Origin Pills, History Window, Subagent Bar & Side Stream', 'PILL · WINDOW · SIDE', theme)}

      <!-- A · Stream Origin Pills (exact centered measurement!) -->
      ${tx(ix, y + 58, 'A · IN-STREAM ORIGIN PILLS (FORKED · SUBAGENT · SIDE CONTEXT)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${renderCenteredDividerPill(ix, y + 79, iw, ICONS.gitFork, theme.textMuted, 'Forked from', 'Main conversation GUI alignment', theme, false)}
      ${renderCenteredDividerPill(ix, y + 113, iw, ICONS.bot, theme.text, 'Subagent of', 'Main conversation GUI alignment', theme, true)}
      ${renderCenteredDividerPill(ix, y + 147, iw, ICONS.messageSquare, theme.textMuted, 'Context from', 'Main conversation GUI alignment', theme, false)}

      ${hline(ix, y + 174, ix + iw, theme)}

      <!-- B · Detached History Window Bar (ConversationHistoryToolbar when viewing older window) -->
      ${tx(ix, y + 192, 'B · DETACHED HISTORY WINDOW BAR (EARLIER / LATER / BACK TO LATEST)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 201, iw, 34, 8, theme.sidebar, theme, 'divider')}
      ${tx(ix + 12, y + 222, 'Viewing turns 12–24', { fill: theme.textMuted, size: 11.5, font: MONO })}
      ${ringRect(ix + iw - 284, y + 207, 82, 22, 11, theme.canvas, theme, 'control')}
      ${tx(ix + iw - 243, y + 221.5, 'Load earlier', { fill: theme.textSecondary, size: 10.5, weight: 500, anchor: 'middle' })}
      ${ringRect(ix + iw - 196, y + 207, 74, 22, 11, theme.canvas, theme, 'control')}
      ${tx(ix + iw - 159, y + 221.5, 'Load later', { fill: theme.textSecondary, size: 10.5, weight: 500, anchor: 'middle' })}
      <rect x="${ix + iw - 116}" y="${y + 207}" width="106" height="22" rx="11" fill="${theme.actionFill}"/>
      ${tx(ix + iw - 63, y + 221.5, 'Back to latest', { fill: theme.actionText, size: 10.5, weight: 600, anchor: 'middle' })}

      ${hline(ix, y + 249, ix + iw, theme)}

      <!-- C · Read-Only Subagent Bottom Bar (T3 ProviderSubagentBar) -->
      ${tx(ix, y + 266, 'C · READ-ONLY SUBAGENT BAR (REPLACES COMPOSER FOR NATIVE SUBAGENTS)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      ${ringRect(ix, y + 274, iw, 38, 10, theme.composerInner, theme, 'control')}
      ${claudeLogo(ix + 14, y + 286, 14, theme.claude)}
      ${subBar1.svg}
      <rect x="${ix + iw - 104}" y="${y + 280.5}" width="94" height="25" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${ic(ix + iw - 96, y + 287, 12, theme.text, ICONS.arrowUpLeft)}
      ${tx(ix + iw - 79, y + 297, 'Open parent', { fill: theme.text, size: 11.5, weight: 500 })}

      ${ringRect(ix, y + 320, iw, 38, 10, theme.composerInner, theme, 'control')}
      ${openaiLogo(ix + 14, y + 332, 14, theme.openai)}
      ${subBar2.svg}
      <rect x="${ix + iw - 104}" y="${y + 326.5}" width="94" height="25" rx="6" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
      ${ic(ix + iw - 96, y + 333, 12, theme.textSecondary, ICONS.arrowUpLeft)}
      ${tx(ix + iw - 79, y + 343, 'Open parent', { fill: theme.textSecondary, size: 11.5, weight: 500 })}

      ${hline(ix, y + 372, ix + iw, theme)}

      <!-- D · Embedded Side Conversation Preview (side-conversation.tsx) -->
      ${tx(ix, y + 390, 'D · SIDE CONVERSATION PANEL (BACK HEADER + QUOTED EXCERPT + MINI STREAM)', { fill: theme.textFaint, size: 9.5, weight: 600, font: MONO })}
      ${ringRect(ix, y + 399, iw, 128, 9, theme.sidebar, theme, 'divider')}
      ${ic(ix + 12, y + 410, 13, theme.textMuted, ICONS.arrowLeft)}
      ${tx(ix + 31, y + 420.5, 'Side · Discuss ring-shadow fallback', { fill: theme.text, size: 12, weight: 600 })}
      ${tx(ix + iw - 12, y + 420.5, 'Side tab', { fill: theme.textFaint, size: 10, font: MONO, anchor: 'end' })}
      ${hline(ix, y + 431, ix + iw, theme)}

      <!-- Leading summary.side.quote excerpt -->
      <line x1="${ix + 14}" y1="${y + 441}" x2="${ix + 14}" y2="${y + 463}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="2" stroke-linecap="round"/>
      ${tx(ix + 24, y + 456, '"Reply code blocks use subtle surface contrast so answers stay scannable"', { fill: theme.textMuted, size: 11 })}

      <!-- Mini user bubble + reply (generous 14px bottom padding) -->
      <rect x="${ix + iw - 230}" y="${y + 472}" width="218" height="26" rx="8" fill="${theme.bubbleBg}"/>
      ${tx(ix + iw - 220, y + 489, 'Should dark mode match #0e1117?', { fill: theme.text, size: 11.5 })}
      ${tx(ix + 14, y + 512, 'Yes — matches --baton-surface-code in tokens.css.', { fill: theme.textSecondary, size: 11.5 })}
    </g>
  `;
}
