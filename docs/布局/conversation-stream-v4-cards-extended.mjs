import {
  boxY,
  claudeLogo,
  hline,
  ICONS,
  ic,
  iconY,
  MONO,
  measureFlow,
  measureText,
  openaiLogo,
  renderCardFrame,
  renderCenteredOriginDivider,
  renderFloatingSurface,
  renderFlowCY,
  renderFlowRightCY,
  renderMonogram,
  renderTooltip,
  ringRect,
  textY,
  tx,
  txCode,
} from './conversation-stream-v4-primitives.mjs';

// ============================================================================
// CARD 08 · INLINE APPROVALS (SINGLE, MULTI-LINE + PATHS, STACKED DOCK, DETACHED)
// ============================================================================
export function renderCard08Approvals(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  const s1CY = y + 84;
  const singleHead = renderFlowCY(
    ix + 12,
    s1CY,
    [
      { type: 'icon', icon: ICONS.shieldWarn, size: 14, color: theme.warnText },
      {
        type: 'text',
        gap: 7,
        text: 'Allow command execution?',
        size: 12.5,
        weight: 600,
        fill: theme.text,
      },
      {
        type: 'chip',
        gap: 7,
        text: 'daemon',
        size: 9.5,
        bg: theme.chipBg,
        fill: theme.textMuted,
        h: 17,
      },
    ],
    theme,
  );
  const singleActions = renderFlowRightCY(
    ix + iw - 12,
    s1CY,
    [
      { type: 'text', text: 'Allow session', size: 11, weight: 500, fill: theme.textMuted },
      {
        type: 'btn',
        gap: 10,
        text: 'Deny',
        size: 11,
        weight: 500,
        fill: theme.textSecondary,
        ringKind: 'control',
        bg: theme.canvas,
        h: 23,
        padX: 11,
      },
      {
        type: 'btn',
        gap: 7,
        text: 'Allow once',
        size: 11,
        weight: 600,
        fill: theme.actionText,
        solid: true,
        h: 23,
        padX: 11,
      },
    ],
    theme,
  );

  const s2CY = y + 190;
  const multiHead = renderFlowCY(
    ix + 12,
    s2CY,
    [
      { type: 'icon', icon: ICONS.shieldWarn, size: 14, color: theme.warnText },
      {
        type: 'text',
        gap: 7,
        text: 'Write outside workspace root (2 paths)',
        size: 12,
        weight: 600,
        fill: theme.text,
      },
    ],
    theme,
  );
  const multiActions = renderFlowRightCY(
    ix + iw - 12,
    s2CY,
    [
      {
        type: 'btn',
        text: 'Deny',
        size: 11,
        weight: 500,
        fill: theme.textSecondary,
        ringKind: 'control',
        bg: theme.canvas,
        h: 23,
        padX: 11,
      },
      {
        type: 'btn',
        gap: 7,
        text: 'Allow once',
        size: 11,
        weight: 600,
        fill: theme.actionText,
        solid: true,
        h: 23,
        padX: 11,
      },
    ],
    theme,
  );

  const pathsFlow = renderFlowCY(
    ix + 14,
    y + 272,
    [
      { type: 'text', text: 'Paths:', size: 10.5, weight: 600, fill: theme.textFaint },
      {
        type: 'text',
        gap: 6,
        text: '~/.config/batonai/config.toml  ·  scripts/default.toml',
        size: 10.5,
        mono: true,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const errFlow = renderFlowCY(
    ix + 14,
    y + 292,
    [
      { type: 'icon', icon: ICONS.alert, size: 12, color: theme.dangerText },
      {
        type: 'text',
        gap: 6,
        text: 'Failed to submit approval: daemon stream reconnecting — retry.',
        size: 11,
        fill: theme.dangerText,
      },
    ],
    theme,
  );

  // Stacked pending approvals dock — distinct hierarchy & crisp 14px gap between Allow once & Deny
  const d1CY = y + 353;
  const d2CY = y + 387;
  const dock1Left = renderFlowCY(
    ix + 12,
    d1CY,
    [
      { type: 'icon', icon: ICONS.shieldWarn, size: 12.5, color: theme.warnText },
      {
        type: 'text',
        gap: 7,
        text: '1/2 · Run make gen-codes',
        size: 11.5,
        weight: 500,
        fill: theme.text,
      },
    ],
    theme,
  );
  const dock1Right = renderFlowRightCY(
    ix + iw - 12,
    d1CY,
    [
      { type: 'text', text: 'Allow once', size: 11, weight: 600, fill: theme.text },
      { type: 'text', gap: 14, text: 'Deny', size: 11, weight: 500, fill: theme.textMuted },
    ],
    theme,
  );

  const dock2Left = renderFlowCY(
    ix + 12,
    d2CY,
    [
      { type: 'icon', icon: ICONS.shieldWarn, size: 12.5, color: theme.warnText },
      {
        type: 'text',
        gap: 7,
        text: '2/2 · Run go test ./internal/modules/...',
        size: 11.5,
        weight: 500,
        fill: theme.text,
      },
    ],
    theme,
  );
  const dock2Right = renderFlowRightCY(
    ix + iw - 12,
    d2CY,
    [
      { type: 'text', text: 'Allow once', size: 11, weight: 600, fill: theme.text },
      { type: 'text', gap: 14, text: 'Deny', size: 11, weight: 500, fill: theme.textMuted },
    ],
    theme,
  );

  const detCY = y + 437;
  // Borderless resting resolved audit trace (NO resting gray box!)
  const resCY = y + 482;
  const resolvedFlow = renderFlowCY(
    ix + 4,
    resCY,
    [
      { type: 'icon', icon: ICONS.shieldCheck, size: 13, color: theme.successText },
      {
        type: 'text',
        gap: 6,
        text: 'Approved once',
        size: 11.5,
        weight: 500,
        fill: theme.textSecondary,
      },
      { type: 'text', gap: 6, text: '·', size: 11.5, fill: theme.textFaint },
      {
        type: 'text',
        gap: 6,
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

      ${tx(ix, y + 58, 'A · SINGLE-LINE COMMAND APPROVAL (SESSION / DENY / ALLOW ONCE)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 66, iw, 78, 10, theme.sidebar, theme, 'warn')}
      ${singleHead.svg}
      ${singleActions.svg}
      ${ringRect(ix + 12, y + 103, iw - 24, 30, 6, theme.codeBg, theme, 'divider')}
      ${txCode(ix + 22, textY(y + 118, 11.5), '$ git push -u origin codex/conversation-render-design', { fill: theme.text, size: 11.5 })}

      ${tx(ix, y + 163, 'B · MULTI-LINE COMMAND + AFFECTED PATHS[] + ANSWERING ERROR', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 171, iw, 138, 10, theme.sidebar, theme, 'warn')}
      ${multiHead.svg}
      ${multiActions.svg}
      ${ringRect(ix + 12, y + 209, iw - 24, 48, 6, theme.codeBg, theme, 'divider')}
      ${txCode(ix + 20, textY(y + 223, 11), 'mkdir -p ~/.config/batonai && \\', { fill: theme.text, size: 11 })}
      ${txCode(ix + 20, textY(y + 240, 11), '  cp ./scripts/default.toml ~/.config/batonai/config.toml', { fill: theme.text, size: 11 })}
      ${tx(ix + iw - 20, textY(y + 223, 9.5), '2 lines', { fill: theme.textFaint, size: 9.5, font: MONO, anchor: 'end' })}
      ${pathsFlow.svg}
      ${errFlow.svg}

      ${tx(ix, y + 328, 'C · STACKED PENDING APPROVALS DOCK & DETACHED (SURVIVED RESTART)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 336, iw, 68, 9, theme.canvas, theme, 'control')}
      ${dock1Left.svg}
      ${dock1Right.svg}
      ${hline(ix, y + 370, ix + iw, theme)}
      ${dock2Left.svg}
      ${dock2Right.svg}

      ${ringRect(ix, y + 414, iw, 46, 8, theme.sidebar, theme, 'divider')}
      ${ic(ix + 12, iconY(detCY, 13.5), 13.5, theme.textMuted, ICONS.shieldWarn)}
      ${tx(ix + 32, textY(detCY - 7, 11.5), 'Detached approval · Preserved inline after daemon restart', { fill: theme.textSecondary, size: 11.5, weight: 500 })}
      ${tx(ix + 32, textY(detCY + 8, 10.5), 'Original turn ended before reply; kept in stream for audit context.', { fill: theme.textMuted, size: 10.5 })}
      <rect x="${ix + iw - 74}" y="${boxY(detCY, 18)}" width="62" height="18" rx="4.5" fill="${theme.chipBg}"/>
      ${tx(ix + iw - 43, textY(detCY, 9.5), 'Detached', { fill: theme.textMuted, size: 9.5, font: MONO, weight: 600, anchor: 'middle' })}

      ${resolvedFlow.svg}
      ${tx(ix + iw - 4, textY(resCY, 10.5), '13:29', { fill: theme.textFaint, size: 10.5, font: MONO, anchor: 'end' })}
    </g>
  `;
}

// ============================================================================
// CARD 09 · STRUCTURED QUESTIONS (SINGLE, MULTI-SELECT, SECRET, RESOLVED)
// ============================================================================
export function renderCard09Questions(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  const q1HdrCY = y + 84;
  const q1Head = renderFlowCY(
    ix + 12,
    q1HdrCY,
    [
      { type: 'icon', icon: ICONS.question, size: 13.5, color: theme.textSecondary },
      {
        type: 'text',
        gap: 7,
        text: 'How should file edits display in the assistant work stream?',
        size: 12,
        weight: 600,
        fill: theme.text,
      },
    ],
    theme,
  );

  const opt1CY = y + 123;
  const opt1Right = renderFlowRightCY(
    ix + iw - 20,
    opt1CY,
    [
      {
        type: 'chip',
        text: 'Recommended',
        size: 10,
        mono: false,
        weight: 500,
        bg: theme.accentBg,
        fill: theme.accentText,
        h: 18,
        padX: 7,
      },
      { type: 'icon', gap: 8, icon: ICONS.check, size: 13, color: theme.text },
    ],
    theme,
  );
  const opt2CY = y + 172;

  const q2HdrCY = y + 245;
  const q2Head = renderFlowCY(
    ix + 12,
    q2HdrCY,
    [
      { type: 'icon', icon: ICONS.listChecks, size: 13.5, color: theme.textSecondary },
      {
        type: 'text',
        gap: 7,
        text: 'Which checks should run before opening the PR?',
        size: 12,
        weight: 600,
        fill: theme.text,
      },
    ],
    theme,
  );
  const chk1CY = y + 274;
  const chk2CY = y + 305;
  const q2Actions = renderFlowRightCY(
    ix + iw - 12,
    chk2CY,
    [
      { type: 'text', text: 'Skip', size: 11.5, weight: 500, fill: theme.textMuted },
      {
        type: 'btn',
        gap: 12,
        text: 'Confirm ↵',
        size: 11,
        weight: 600,
        fill: theme.actionText,
        solid: true,
        h: 24,
        padX: 11,
      },
    ],
    theme,
  );

  const q3HdrCY = y + 370;
  const q3Head = renderFlowCY(
    ix + 12,
    q3HdrCY,
    [
      { type: 'icon', icon: ICONS.lock, size: 13.5, color: theme.textSecondary },
      {
        type: 'text',
        gap: 7,
        text: 'Enter staging API token to run integration verification',
        size: 12,
        weight: 600,
        fill: theme.text,
      },
    ],
    theme,
  );
  const q3InpCY = y + 402;
  const q3Actions = renderFlowRightCY(
    ix + iw - 12,
    q3InpCY,
    [
      { type: 'text', text: 'Skip', size: 11.5, weight: 500, fill: theme.textMuted },
      {
        type: 'btn',
        gap: 12,
        text: 'Confirm ↵',
        size: 11.5,
        weight: 600,
        fill: theme.actionText,
        solid: true,
        h: 28,
        padX: 12,
      },
    ],
    theme,
  );

  // Borderless resting resolved question trace
  const resCY = y + 452;
  const resFlow = renderFlowCY(
    ix + 4,
    resCY,
    [
      { type: 'icon', icon: ICONS.check, size: 12.5, color: theme.successText },
      {
        type: 'text',
        gap: 6,
        text: 'Answered',
        size: 11.5,
        weight: 500,
        fill: theme.textSecondary,
      },
      { type: 'text', gap: 6, text: '·', size: 11.5, fill: theme.textFaint },
      {
        type: 'text',
        gap: 6,
        text: '"Compact file row + click to expand inline hunk"',
        size: 11.5,
        fill: theme.textMuted,
      },
    ],
    theme,
  );

  return `
    ${renderCardFrame('09_结构化追问多态与私密输入', x, y, w, h, '09 · Structured Questions (Single · Multi · Secret · Resolved)', '1–9 KEYS · SECRET', theme)}

      ${tx(ix, y + 58, 'A · SINGLE-SELECT QUESTION (1–9 KEYCAPS + RECOMMENDED + INLINE NOTE)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 66, iw, 136, 10, theme.sidebar, theme, 'control')}
      ${q1Head.svg}
      <rect x="${ix + iw - 46}" y="${boxY(q1HdrCY, 17)}" width="34" height="17" rx="8.5" fill="${theme.chipBg}"/>
      ${tx(ix + iw - 29, textY(q1HdrCY, 9.5), '1 / 2', { fill: theme.textMuted, size: 9.5, font: MONO, weight: 600, anchor: 'middle' })}

      <!-- Option 1 Selected (optically centered keycap + badge + check) -->
      ${ringRect(ix + 10, y + 101, iw - 20, 44, 7, theme.canvas, theme, 'control')}
      <rect x="${ix + 20}" y="${boxY(opt1CY, 18)}" width="18" height="18" rx="4.5" fill="${theme.actionFill}"/>
      ${tx(ix + 29, textY(opt1CY, 10.5), '1', { fill: theme.actionText, size: 10.5, font: MONO, weight: 600, anchor: 'middle' })}
      ${tx(ix + 46, textY(opt1CY - 7, 12), 'Compact file row + click to expand inline hunk', { fill: theme.text, size: 12, weight: 600 })}
      ${tx(ix + 46, textY(opt1CY + 8, 10.5), 'Keeps 24px timeline rhythm; ↗ opens Changes panel', { fill: theme.textMuted, size: 10.5 })}
      ${opt1Right.svg}

      <!-- Option 2 Unselected (optically centered keycap) -->
      ${ringRect(ix + 20, boxY(opt2CY, 18), 18, 18, 4.5, theme.canvas, theme, 'control')}
      ${tx(ix + 29, textY(opt2CY, 10.5), '2', { fill: theme.textMuted, size: 10.5, font: MONO, weight: 500, anchor: 'middle' })}
      ${tx(ix + 46, textY(opt2CY - 7, 12), 'Always-expanded mini diff card in stream', { fill: theme.text, size: 12, weight: 500 })}
      ${tx(ix + 46, textY(opt2CY + 8, 10.5), 'Shows first 6 changed lines immediately without clicking', { fill: theme.textMuted, size: 10.5 })}

      <!-- B · Multi-Select Question -->
      ${tx(ix, y + 220, 'B · MULTI-SELECT QUESTION (CHECKBOXES + COMBINED SUBMIT)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 228, iw, 96, 10, theme.sidebar, theme, 'control')}
      ${q2Head.svg}
      <rect x="${ix + iw - 84}" y="${boxY(q2HdrCY, 17)}" width="72" height="17" rx="4.5" fill="${theme.chipBg}"/>
      ${tx(ix + iw - 48, textY(q2HdrCY, 9.5), 'Multi-select', { fill: theme.textMuted, size: 9.5, font: MONO, anchor: 'middle' })}

      ${ringRect(ix + 10, boxY(chk1CY, 26), (iw - 28) / 2, 26, 6, theme.canvas, theme, 'control')}
      <rect x="${ix + 18}" y="${boxY(chk1CY, 14)}" width="14" height="14" rx="3.5" fill="${theme.actionFill}"/>
      ${ic(ix + 20, iconY(chk1CY, 10), 10, theme.actionText, ICONS.check)}
      ${tx(ix + 39, textY(chk1CY, 11.5), 'pnpm lint & typecheck', { fill: theme.text, size: 11.5, weight: 500 })}

      ${ringRect(ix + 18 + (iw - 28) / 2, boxY(chk1CY, 26), (iw - 28) / 2, 26, 6, theme.canvas, theme, 'control')}
      <rect x="${ix + 26 + (iw - 28) / 2}" y="${boxY(chk1CY, 14)}" width="14" height="14" rx="3.5" fill="${theme.actionFill}"/>
      ${ic(ix + 28 + (iw - 28) / 2, iconY(chk1CY, 10), 10, theme.actionText, ICONS.check)}
      ${tx(ix + 47 + (iw - 28) / 2, textY(chk1CY, 11.5), 'pnpm test:boundaries', { fill: theme.text, size: 11.5, weight: 500 })}

      ${ringRect(ix + 18, boxY(chk2CY, 14), 14, 14, 3.5, theme.canvas, theme, 'control')}
      ${tx(ix + 39, textY(chk2CY, 11.5), 'Storybook Chromium visual snapshots', { fill: theme.textMuted, size: 11.5 })}
      ${q2Actions.svg}

      <!-- C · Secret / Password Free-Text Input -->
      ${tx(ix, y + 344, 'C · SECRET / PASSWORD QUESTION (SECRET: TRUE · MASKED INPUT + INLINE ACTIONS)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 352, iw, 74, 10, theme.sidebar, theme, 'control')}
      ${q3Head.svg}
      ${ringRect(ix + 12, boxY(q3InpCY, 28), iw - 156, 28, 6, theme.canvas, theme, 'accent')}
      ${tx(ix + 22, textY(q3InpCY, 12), '••••••••••••••••••••••••', { fill: theme.text, size: 12, font: MONO })}
      ${q3Actions.svg}

      <!-- D · Borderless Resolved Trace -->
      ${resFlow.svg}
      ${tx(ix + iw - 4, textY(resCY, 10.5), '13:30', { fill: theme.textFaint, size: 10.5, font: MONO, anchor: 'end' })}
    </g>
  `;
}

// ============================================================================
// CARD 10 · USER MEDIA, FILE/@PATH/@SESSION REFS, STEERED & OPTIMISTIC 3-STATE
// ============================================================================
export function renderCard10UserMediaAndDelivery(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  // Attachment row inside user bubble — includes FileText icon inside file chip!
  const attRow = renderFlowCY(
    ix + 96,
    y + 179,
    [
      {
        type: 'chip',
        icon: ICONS.fileText,
        iconSize: 11,
        iconColor: theme.textMuted,
        text: 'schema-v3.sql',
        size: 10,
        bg: theme.canvas,
        fill: theme.textSecondary,
        stroke: theme.borderControl,
        strokeOp: theme.borderControlOp,
        h: 21,
        rx: 5,
        padX: 7,
      },
      { type: 'icon', gap: 10, icon: ICONS.fileText, size: 12, color: theme.accent },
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
        h: 21,
        rx: 5,
        padX: 7,
      },
    ],
    theme,
  );

  const steerCY = y + 259;
  const steerFlow = renderFlowCY(
    ix + 136,
    steerCY,
    [
      {
        type: 'chip',
        text: 'Steered',
        size: 9.5,
        bg: theme.accentBg,
        fill: theme.accentText,
        h: 17,
        padX: 6,
      },
      {
        type: 'text',
        gap: 8,
        text: 'Skip Storybook for now and run unit tests first.',
        size: 12.5,
        fill: theme.text,
      },
    ],
    theme,
  );

  // Right-aligned optimistic footers — flush with bubble right edge, exact 5px icon-text gaps!
  const opt1Foot = renderFlowRightCY(
    ix + iw,
    y + 360,
    [
      { type: 'icon', icon: ICONS.loader, size: 11.5, color: theme.accentText },
      { type: 'text', gap: 5, text: 'Sending…', size: 10.5, fill: theme.textMuted },
    ],
    theme,
  );
  const opt2Foot = renderFlowRightCY(
    ix + iw,
    y + 412,
    [
      {
        type: 'text',
        text: 'Uncertain send · Request timed out',
        size: 10.5,
        fill: theme.warnText,
      },
      {
        type: 'text',
        gap: 12,
        text: 'Verify & continue send',
        size: 10.5,
        weight: 600,
        fill: theme.text,
      },
    ],
    theme,
  );
  const opt3Foot = renderFlowRightCY(
    ix + iw,
    y + 464,
    [
      { type: 'icon', icon: ICONS.alert, size: 11.5, color: theme.dangerText },
      {
        type: 'text',
        gap: 5,
        text: 'Local service disconnected',
        size: 10.5,
        fill: theme.dangerText,
      },
      { type: 'icon', gap: 12, icon: ICONS.rotateCcw, size: 11, color: theme.text },
      { type: 'text', gap: 4, text: 'Retry', size: 10.5, weight: 600, fill: theme.text },
    ],
    theme,
  );

  return `
    ${renderCardFrame('10_用户消息富媒体引用与发送三态', x, y, w, h, '10 · User Media, File/@Path/@Session Refs & Delivery States', '68PX MEDIA · 3 STATES', theme)}

      ${tx(ix, y + 58, 'A · RICH MEDIA STRIP (PASTED + IMAGE + VIDEO) + FILE / @PATH / @SESSION REFS', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      <!-- Sent Media Row (68px token rhythm) -->
      ${ringRect(ix + iw - 344, y + 67, 166, 62, 9, theme.attachmentBg, theme, 'control')}
      ${tx(ix + iw - 334, textY(y + 80, 10), 'FAIL tool-entry.test.tsx', { fill: theme.textSecondary, size: 10, font: MONO })}
      ${tx(ix + iw - 334, textY(y + 94, 9.5), 'Expected "tokens.css"…', { fill: theme.textMuted, size: 9.5, font: MONO })}
      <rect x="${ix + iw - 334}" y="${boxY(y + 114, 15)}" width="46" height="15" rx="3.5" fill="${theme.chipBg}"/>
      ${tx(ix + iw - 311, textY(y + 114, 8.5), 'PASTED', { fill: theme.textMuted, size: 8.5, font: MONO, weight: 600, anchor: 'middle' })}
      ${tx(ix + iw - 188, textY(y + 114, 9.5), '6.4k chars', { fill: theme.textFaint, size: 9.5, font: MONO, anchor: 'end' })}

      ${ringRect(ix + iw - 170, y + 67, 76, 62, 9, theme.codeBg, theme, 'control')}
      <rect x="${ix + iw - 161}" y="${y + 77}" width="58" height="10" rx="2.5" fill="${theme.accent}" fill-opacity="0.25"/>
      <rect x="${ix + iw - 161}" y="${y + 92}" width="44" height="8" rx="2" fill="${theme.textMuted}" fill-opacity="0.22"/>
      <rect x="${ix + iw - 161}" y="${y + 105}" width="50" height="12" rx="2.5" fill="${theme.diffAddText}" fill-opacity="0.22"/>

      ${ringRect(ix + iw - 86, y + 67, 86, 62, 9, theme.codeHeaderBg, theme, 'control')}
      <circle cx="${ix + iw - 43}" cy="${y + 94}" r="11" fill="${theme.text}" fill-opacity="0.16"/>
      ${ic(ix + iw - 48, y + 89, 10, theme.text, ICONS.play)}
      <rect x="${ix + iw - 80}" y="${y + 110}" width="28" height="13" rx="3.5" fill="#0f1720" fill-opacity="0.68"/>
      ${tx(ix + iw - 66, textY(y + 116.5, 8.5), '0:14', { fill: '#ffffff', size: 8.5, font: MONO, anchor: 'middle' })}

      <!-- User Bubble -->
      <rect x="${ix + 82}" y="${y + 136}" width="${iw - 82}" height="62" rx="11" fill="${theme.bubbleBg}"/>
      ${tx(ix + 96, textY(y + 153, 13), 'Compare the pasted failure log and 14s clip with the prior thread:', { fill: theme.text, size: 13 })}
      ${attRow.svg}

      ${hline(ix, y + 214, ix + iw, theme)}

      ${tx(ix, y + 232, 'B · MID-TURN STEERED USER MESSAGE (MESSAGE.STEERED === TRUE)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      <rect x="${ix + 124}" y="${y + 241}" width="${iw - 124}" height="36" rx="10" fill="${theme.bubbleBg}"/>
      ${steerFlow.svg}

      ${hline(ix, y + 292, ix + iw, theme)}

      ${tx(ix, y + 310, 'C · OPTIMISTIC DELIVERY STATES (SENDING · UNCERTAIN VERIFY · FAILED RETRY)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      <rect x="${ix + 178}" y="${y + 320}" width="${iw - 178}" height="28" rx="9" fill="${theme.bubbleBg}" fill-opacity="0.72"/>
      ${tx(ix + 190, textY(y + 334, 12), 'Run go vet across daemon/internal/modules…', { fill: theme.text, size: 12, opacity: '0.75' })}
      ${opt1Foot.svg}

      <rect x="${ix + 178}" y="${y + 372}" width="${iw - 178}" height="28" rx="9" fill="${theme.bubbleBg}"/>
      ${tx(ix + 190, textY(y + 386, 12), 'Apply the migration and regenerate error codes.', { fill: theme.text, size: 12 })}
      ${opt2Foot.svg}

      <rect x="${ix + 178}" y="${y + 424}" width="${iw - 178}" height="28" rx="9" fill="${theme.bubbleBg}"/>
      ${tx(ix + 190, textY(y + 438, 12), 'Re-run boundary tests on packages/ui.', { fill: theme.text, size: 12 })}
      ${opt3Foot.svg}
    </g>
  `;
}

// ============================================================================
// CARD 11 · MESSAGE QUEUE TRAY & BACKGROUND DELEGATION DOCK
// ============================================================================
export function renderCard11QueueAndDock(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  const qHdrCY = y + 83;
  const qHdrFlow = renderFlowCY(
    ix + 12,
    qHdrCY,
    [
      { type: 'icon', icon: ICONS.chevDown, size: 12, color: theme.textMuted },
      { type: 'text', gap: 6, text: 'Queued messages', size: 12, weight: 600, fill: theme.text },
      {
        type: 'chip',
        gap: 7,
        text: '2',
        size: 10,
        bg: theme.chipBg,
        fill: theme.textMuted,
        h: 16,
        rx: 8,
        padX: 6,
      },
    ],
    theme,
  );

  const qRow1CY = y + 121;
  const qRow1Actions = renderFlowRightCY(
    ix + iw - 12,
    qRow1CY,
    [
      {
        type: 'btn',
        icon: ICONS.arrowUp,
        iconSize: 11,
        iconColor: theme.text,
        text: 'Send now',
        size: 10.5,
        weight: 500,
        fill: theme.text,
        ringKind: 'control',
        bg: theme.canvas,
        h: 22,
        rx: 11,
        padX: 9,
      },
      { type: 'text', gap: 10, text: 'Edit', size: 11, fill: theme.textMuted },
      { type: 'icon', gap: 10, icon: ICONS.x, size: 12, color: theme.textMuted },
      { type: 'icon', gap: 10, icon: ICONS.ellipsis, size: 12, color: theme.textMuted },
    ],
    theme,
  );

  const qRow2CY = y + 157;
  const qRow2Right = renderFlowRightCY(
    ix + iw - 12,
    qRow2CY,
    [
      {
        type: 'btn',
        icon: ICONS.loader,
        iconSize: 11,
        iconColor: theme.accentText,
        text: 'Switching…',
        size: 10.5,
        weight: 500,
        fill: theme.accentText,
        ringKind: 'accent',
        bg: theme.accentBg,
        h: 22,
        rx: 11,
        padX: 10,
      },
    ],
    theme,
  );

  // Tightly measured floating secondary menu strip (zero trailing whitespace!)
  const secMenuCY = y + 208;
  const secMenuItems = [
    { type: 'text', text: 'Move up', size: 11.5, fill: theme.textMuted },
    { type: 'vsep', gap: 10, h: 14 },
    { type: 'text', gap: 10, text: 'Move down', size: 11.5, fill: theme.text },
    { type: 'vsep', gap: 10, h: 14 },
    { type: 'icon', gap: 10, icon: ICONS.gitFork, size: 12, color: theme.accent },
    {
      type: 'text',
      gap: 6,
      text: 'Transfer to side & send',
      size: 11.5,
      weight: 500,
      fill: theme.text,
    },
  ];
  const secMenuW = Math.round(measureFlow(secMenuItems) + 24);
  const secMenuX = ix + Math.round(measureText('Secondary ⋯ menu:', 10.5, 400, true) + 12);
  const secMenuFlow = renderFlowCY(secMenuX + 12, secMenuCY, secMenuItems, theme);

  // Paused queue header via renderFlowCY
  const pauseErrCY = y + 272;
  const pauseHdrCY = y + 311;
  const pauseHdrFlow = renderFlowCY(
    ix + 12,
    pauseHdrCY,
    [
      { type: 'icon', icon: ICONS.chevDown, size: 12, color: theme.warnText },
      { type: 'text', gap: 6, text: 'Queue paused', size: 12, weight: 600, fill: theme.warnText },
      { type: 'text', gap: 7, text: '·', size: 11.5, fill: theme.textFaint },
      {
        type: 'text',
        gap: 7,
        text: 'Paused after previous turn failed',
        size: 11,
        fill: theme.textMuted,
      },
    ],
    theme,
  );

  const wakeCY = y + 347;
  const wakeFlow = renderFlowCY(
    ix + 14,
    wakeCY,
    [
      { type: 'icon', icon: ICONS.bot, size: 12.5, color: theme.textMuted },
      {
        type: 'text',
        gap: 6,
        text: 'Wake: Subtask "Generate SQLite migration" finished',
        size: 11.5,
        fill: theme.textSecondary,
      },
    ],
    theme,
  );

  const dockCY = y + 459;
  const dockLeft = renderFlowCY(
    ix + 14,
    dockCY,
    [
      { type: 'icon', icon: ICONS.loader, size: 13, color: theme.accent },
      {
        type: 'text',
        gap: 7,
        text: 'Background subtasks running (2 active)',
        size: 12,
        weight: 500,
        fill: theme.text,
      },
    ],
    theme,
  );
  const dockBtn = renderFlowRightCY(
    ix + iw - 12,
    dockCY,
    [
      {
        type: 'btn',
        icon: ICONS.square,
        iconSize: 11,
        iconColor: theme.textMuted,
        text: 'Stop subtasks',
        size: 11.5,
        weight: 500,
        fill: theme.textSecondary,
        ringKind: 'control',
        bg: theme.canvas,
        h: 24,
        padX: 10,
      },
    ],
    theme,
  );

  return `
    ${renderCardFrame('11_消息队列与后台子任务停靠区', x, y, w, h, '11 · Message Queue Tray & Background Delegation Dock', 'QUEUE · PAUSE · STOP', theme)}

      ${tx(ix, y + 58, 'A · ACTIVE QUEUE TRAY (DRAG REORDER · SEND NOW · EDIT · TRANSFER TO SIDE)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 67, iw, 114, 10, theme.composerTray, theme, 'divider')}
      ${qHdrFlow.svg}
      ${tx(ix + iw - 14, textY(qHdrCY, 11.5), 'Pause', { fill: theme.textMuted, size: 11.5, weight: 500, anchor: 'end' })}
      ${hline(ix, y + 99, ix + iw, theme)}

      <!-- Row 1 (Explicit Hovered state with action strip) -->
      <rect x="${ix + 6}" y="${boxY(qRow1CY, 32)}" width="${iw - 12}" height="32" rx="6" fill="${theme.hover}" fill-opacity="${theme.hoverOp}"/>
      ${ic(ix + 12, iconY(qRow1CY, 13), 13, theme.textMuted, ICONS.grip)}
      ${tx(ix + 30, textY(qRow1CY, 12), 'Add unit tests for ConversationQueueItem reorder', { fill: theme.text, size: 12 })}
      ${qRow1Actions.svg}

      <!-- Row 2 (Priority Switching State) -->
      ${ic(ix + 12, iconY(qRow2CY, 13), 13, theme.textFaint, ICONS.grip)}
      ${tx(ix + 30, textY(qRow2CY, 12), 'Update design.md with new ring-shadow tokens', { fill: theme.textMuted, size: 12 })}
      ${qRow2Right.svg}

      <!-- Secondary ... menu strip (tightly hugged to content width) -->
      ${tx(ix, textY(secMenuCY, 10.5), 'Secondary ⋯ menu:', { fill: theme.textFaint, size: 10.5, font: MONO })}
      ${renderFloatingSurface(secMenuX, boxY(secMenuCY, 28), secMenuW, 28, 7, theme)}
      ${secMenuFlow.svg}

      <!-- B · Paused Queue Warning + Wake Item + Error Alert -->
      ${tx(ix, y + 248, 'B · PAUSED QUEUE (AUTO-PAUSED ON ERROR/RESTART) + WAKE ITEM + ERROR ALERT', { fill: theme.textFaint, size: 9.5, weight: 600, font: MONO })}
      ${ringRect(ix, boxY(pauseErrCY, 30), iw, 30, 7, theme.dangerBg, theme, 'danger')}
      ${ic(ix + 10, iconY(pauseErrCY, 12.5), 12.5, theme.dangerText, ICONS.alert)}
      ${tx(ix + 28, textY(pauseErrCY, 11.5), 'Queue revision mismatch — refreshed latest order.', { fill: theme.dangerText, size: 11.5 })}

      ${ringRect(ix, y + 295, iw, 96, 10, theme.warnBg, theme, 'warn')}
      ${pauseHdrFlow.svg}
      ${tx(ix + iw - 14, textY(pauseHdrCY, 11.5), 'Resume', { fill: theme.accent, size: 11.5, weight: 600, anchor: 'end' })}
      ${hline(ix, y + 328, ix + iw, theme)}
      ${wakeFlow.svg}
      <rect x="${ix + iw - 102}" y="${boxY(wakeCY, 17)}" width="90" height="17" rx="4" fill="${theme.chipBg}"/>
      ${tx(ix + iw - 57, textY(wakeCY, 9.5), 'Daemon · Lock', { fill: theme.textMuted, size: 9.5, font: MONO, anchor: 'middle' })}
      ${tx(ix + 14, textY(y + 374, 10.5), 'Wake items from finished subtasks cannot be edited; Resume dispatches in order.', { fill: theme.textMuted, size: 10.5 })}

      ${hline(ix, y + 408, ix + iw, theme)}

      <!-- C · Background Delegation Status Bar -->
      ${tx(ix, y + 428, 'C · BACKGROUND DELEGATION DOCK (IDLE OR RUNNING PARENT WITH LIVE SUBTASKS)', { fill: theme.textFaint, size: 9.5, weight: 600, font: MONO })}
      ${ringRect(ix, boxY(dockCY, 42), iw, 42, 9, theme.sidebar, theme, 'divider')}
      ${dockLeft.svg}
      ${dockBtn.svg}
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

  const b1CY = y + 84;
  const b2CY = y + 126;
  const b3CY = y + 174;
  const b3L1 = y + 166;
  const b3Btn = renderFlowRightCY(
    ix + iw - 12,
    b3CY,
    [
      {
        type: 'btn',
        text: 'Retry',
        size: 11.5,
        weight: 600,
        fill: theme.text,
        ringKind: 'control',
        bg: theme.canvas,
        h: 24,
        padX: 12,
      },
    ],
    theme,
  );

  const notFoundBtnCY = y + 449;
  const notFoundBtnW = Math.round(measureText('Back to conversation list', 11, 600, false) + 22);

  return `
    ${renderCardFrame('12_页面横幅骨架屏与空状态', x, y, w, h, '12 · Stream Banners, Skeleton, Empty & Not-Found States', 'BANNER · SKELETON · EMPTY', theme)}

      ${tx(ix, y + 58, 'A · STREAM STATUS BANNERS (ARCHIVED · CATCHING_UP · SYNC ERROR)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      ${ringRect(ix, boxY(b1CY, 34), iw, 34, 7, theme.sidebar, theme, 'divider')}
      ${ic(ix + 12, iconY(b1CY, 13), 13, theme.textMuted, ICONS.inbox)}
      ${tx(ix + 32, textY(b1CY, 12), 'This conversation is archived', { fill: theme.textSecondary, size: 12, weight: 500 })}
      ${tx(ix + iw - 12, textY(b1CY, 10.5), 'Read-only · Composer disabled', { fill: theme.textFaint, size: 10.5, font: MONO, anchor: 'end' })}

      ${ringRect(ix, boxY(b2CY, 34), iw, 34, 7, theme.infoBg, theme, 'accent')}
      ${ic(ix + 12, iconY(b2CY, 13), 13, theme.accentText, ICONS.loader)}
      ${tx(ix + 32, textY(b2CY, 12), 'Syncing conversation…', { fill: theme.accentText, size: 12, weight: 500 })}
      ${tx(ix + iw - 12, textY(b2CY, 10.5), 'Replaying missed seq', { fill: theme.textMuted, size: 10.5, font: MONO, anchor: 'end' })}

      ${ringRect(ix, boxY(b3CY, 46), iw, 46, 7, theme.dangerBg, theme, 'danger')}
      ${ic(ix + 12, iconY(b3L1, 13.5), 13.5, theme.dangerText, ICONS.alert)}
      ${tx(ix + 32, textY(b3L1, 12), 'Unable to sync conversation', { fill: theme.dangerText, size: 12, weight: 600 })}
      ${tx(ix + 32, textY(y + 183, 11), 'WebSocket replay gap exceeded buffer. Retry to reload snapshot.', { fill: theme.textSecondary, size: 11 })}
      ${b3Btn.svg}

      ${hline(ix, y + 214, ix + iw, theme)}

      ${tx(ix, y + 233, 'B · INITIAL LOAD SKELETON (SYNC.STATUS === "LOADING")', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, y + 243, iw, 96, 9, theme.canvas, theme, 'divider')}
      <rect x="${ix + iw - 236}" y="${y + 256}" width="222" height="18" rx="6" fill="${theme.skeletonBg}"/>
      <rect x="${ix + 14}" y="${y + 286}" width="320" height="12" rx="4" fill="${theme.skeletonBg}"/>
      <rect x="${ix + 14}" y="${y + 304}" width="420" height="12" rx="4" fill="${theme.skeletonBg}" fill-opacity="0.72"/>
      <rect x="${ix + 14}" y="${y + 322}" width="180" height="8" rx="4" fill="${theme.skeletonBg}" fill-opacity="0.5"/>

      ${hline(ix, y + 356, ix + iw, theme)}

      ${tx(ix, y + 375, 'C · EMPTY STREAM & CONVERSATION NOT FOUND', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      ${ringRect(ix, y + 385, halfW, 102, 9, theme.sidebar, theme, 'divider')}
      ${ic(ix + halfW / 2 - 9, y + 408, 18, theme.textFaint, ICONS.messageSquare)}
      ${tx(ix + halfW / 2, textY(y + 440, 12.5), 'No messages yet', { fill: theme.textSecondary, size: 12.5, weight: 500, anchor: 'middle' })}
      ${tx(ix + halfW / 2, textY(y + 458, 11), 'Send a prompt below to start.', { fill: theme.textMuted, size: 11, anchor: 'middle' })}

      ${ringRect(ix + halfW + 14, y + 385, halfW, 102, 9, theme.sidebar, theme, 'divider')}
      ${tx(ix + halfW + 14 + halfW / 2, textY(y + 412, 12.5), 'Conversation not found', { fill: theme.text, size: 12.5, weight: 600, anchor: 'middle' })}
      ${tx(ix + halfW + 14 + halfW / 2, textY(y + 429, 11), 'It may have been deleted.', { fill: theme.textMuted, size: 11, anchor: 'middle' })}
      <rect x="${ix + halfW + 14 + halfW / 2 - notFoundBtnW / 2}" y="${boxY(notFoundBtnCY, 25)}" width="${notFoundBtnW}" height="25" rx="6" fill="${theme.actionFill}"/>
      ${tx(ix + halfW + 14 + halfW / 2, textY(notFoundBtnCY, 11), 'Back to conversation list', { fill: theme.actionText, size: 11, weight: 600, anchor: 'middle' })}
    </g>
  `;
}

// ============================================================================
// CARD 13 · T3 HEADER BREADCRUMB, OVERFLOW MENU & TURN DIRECTORY MODAL
// ============================================================================
export function renderCard13BreadcrumbAndDirectory(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  // Wide breadcrumb (parent segment explicitly hovered with subtle bg-hover!)
  const wCY = y + 84;
  const pW = measureText('new-multica', 12, 400, false);
  const sW = measureText('/', 12, 400, false);
  const slash1X = ix + 35 + pW + 7;
  const parentPillX = slash1X + sW + 7;
  const parentText = 'Main conversation GUI align…';
  const parentPillW = Math.round(measureText(parentText, 12, 500, false) + 14);
  const slash2X = parentPillX + parentPillW + 7;
  const activeTitleX = slash2X + sW + 7;

  // Narrow breadcrumb
  const nCY = y + 130;
  const ellipW = 28;
  const nSlash2X = parentPillX + ellipW + 7;
  const nActiveX = nSlash2X + sW + 7;

  // Inline rename
  const rCY = y + 216;
  const renParentText = 'Main conversation GUI…';
  const renParentW = measureText(renParentText, 12, 400, false);
  const renSlash2X = parentPillX + renParentW + 7;
  const renInputX = renSlash2X + sW + 7;
  const renText = 'Refactor assistant timeline';
  const caretX = renInputX + 8 + measureText(renText, 12, 500, false) + 2;

  // Overflow menu rows with uniform 28px pitch
  const menuRows = [
    { cy: y + 318, icon: ICONS.list, label: 'Turn directory', active: true },
    { cy: y + 346, icon: ICONS.gitFork, label: 'Fork conversation' },
    { cy: y + 374, icon: ICONS.layers, label: 'Compact context', shortcut: '/compact' },
    { cy: y + 402, icon: ICONS.pencil, label: 'Rename conversation' },
  ];
  const archiveCY = y + 440;

  // Turn directory rows with uniform 32px pitch
  const dirRows = [
    { cy: y + 362, label: 'Audit scroll anchoring in turn panel', ordinal: 'Turn 12' },
    {
      cy: y + 394,
      label: 'Wire tool input previews & unit tests',
      ordinal: 'Turn 13',
      active: true,
    },
    { cy: y + 426, label: 'Verify light/dark diff contrast tokens', ordinal: 'Turn 14' },
  ];

  const dirSearchCY = y + 296;
  const dirEarlierCY = y + 331;
  const dirEarlierFlow = renderFlowCY(
    ix + 238,
    dirEarlierCY,
    [
      { type: 'icon', icon: ICONS.refresh, size: 12, color: theme.accent },
      {
        type: 'text',
        gap: 6,
        text: 'View earlier turns (1–11)',
        size: 11.5,
        weight: 500,
        fill: theme.accentText,
      },
    ],
    theme,
  );

  return `
    ${renderCardFrame('13_T3面包屑菜单与回合目录', x, y, w, h, '13 · Header Breadcrumb, Overflow Menu & Turn Directory', 'BREADCRUMB · ⋯ MENU · DIALOG', theme)}

      ${tx(ix, y + 58, 'A · WIDE BREADCRUMB (HOVERED PARENT) & NARROW COLLAPSED ...', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, boxY(wCY, 36), iw, 36, 8, theme.canvas, theme, 'divider')}
      ${renderMonogram(ix + 10, wCY, 'NM', theme)}
      ${tx(ix + 35, textY(wCY, 12), 'new-multica', { fill: theme.textMuted, size: 12 })}
      ${tx(slash1X, textY(wCY, 12), '/', { fill: theme.textFaint, size: 12 })}
      <rect x="${parentPillX}" y="${boxY(wCY, 22)}" width="${parentPillW}" height="22" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${tx(parentPillX + 7, textY(wCY, 12), parentText, { fill: theme.text, size: 12, weight: 500 })}
      ${tx(slash2X, textY(wCY, 12), '/', { fill: theme.textFaint, size: 12 })}
      ${tx(activeTitleX, textY(wCY, 12), 'Refactor timeline', { fill: theme.text, size: 12, weight: 600 })}
      ${ic(ix + iw - 42, iconY(wCY, 14), 14, theme.textMuted, ICONS.ellipsis)}
      ${ic(ix + iw - 20, iconY(wCY, 14), 14, theme.textMuted, ICONS.panelRight)}

      <!-- Narrow collapsed ... -->
      ${ringRect(ix, boxY(nCY, 36), 366, 36, 8, theme.canvas, theme, 'divider')}
      ${renderMonogram(ix + 10, nCY, 'NM', theme)}
      ${tx(ix + 35, textY(nCY, 12), 'new-multica', { fill: theme.textMuted, size: 12 })}
      ${tx(slash1X, textY(nCY, 12), '/', { fill: theme.textFaint, size: 12 })}
      <rect x="${parentPillX}" y="${boxY(nCY, 22)}" width="${ellipW}" height="22" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${tx(parentPillX + ellipW / 2, textY(nCY, 12), '...', { fill: theme.text, size: 12, font: MONO, weight: 600, anchor: 'middle' })}
      ${tx(nSlash2X, textY(nCY, 12), '/', { fill: theme.textFaint, size: 12 })}
      ${tx(nActiveX, textY(nCY, 12), 'Refactor assistant…', { fill: theme.text, size: 12, weight: 600 })}
      ${ic(ix + 366 - 40, iconY(nCY, 14), 14, theme.textMuted, ICONS.ellipsis)}
      ${ic(ix + 366 - 18, iconY(nCY, 14), 14, theme.textMuted, ICONS.panelRight)}
      ${renderTooltip(parentPillX + ellipW / 2, y + 150, 'Main conversation GUI alignment', theme)}

      ${tx(ix + 380, textY(y + 121, 11), 'Shrinks parent to ... first', { fill: theme.textSecondary, size: 11, weight: 600 })}
      ${tx(ix + 380, textY(y + 137, 10.5), 'before clipping active title;', { fill: theme.textMuted, size: 10.5 })}
      ${tx(ix + 380, textY(y + 152, 10.5), 'clicking returns to parent.', { fill: theme.textMuted, size: 10.5 })}

      <!-- B · Inline Rename -->
      ${tx(ix, y + 190, 'B · INLINE RENAME (RING-SHADOW-ACCENT · ZERO FOCUS OUTLINE)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, boxY(rCY, 36), iw, 36, 8, theme.canvas, theme, 'divider')}
      ${renderMonogram(ix + 10, rCY, 'NM', theme)}
      ${tx(ix + 35, textY(rCY, 12), 'new-multica', { fill: theme.textMuted, size: 12 })}
      ${tx(slash1X, textY(rCY, 12), '/', { fill: theme.textFaint, size: 12 })}
      ${tx(parentPillX, textY(rCY, 12), renParentText, { fill: theme.textMuted, size: 12 })}
      ${tx(renSlash2X, textY(rCY, 12), '/', { fill: theme.textFaint, size: 12 })}
      ${ringRect(renInputX, boxY(rCY, 24), 210, 24, 5, theme.canvas, theme, 'accent')}
      ${tx(renInputX + 8, textY(rCY, 12), renText, { fill: theme.text, size: 12, weight: 500 })}
      <line x1="${caretX}" y1="${rCY - 7}" x2="${caretX}" y2="${rCY + 7}" stroke="${theme.accent}" stroke-width="1.4"/>
      ${ic(ix + iw - 42, iconY(rCY, 14), 14, theme.textMuted, ICONS.ellipsis)}
      ${ic(ix + iw - 20, iconY(rCY, 14), 14, theme.textMuted, ICONS.panelRight)}

      ${hline(ix, y + 248, ix + iw, theme)}

      <!-- C · Header Overflow Menu + Turn Directory Modal -->
      ${tx(ix, y + 266, 'C · HEADER ⋯ MENU (CONVERSATIONHEADERMENU) & TURN DIRECTORY MODAL', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      <!-- Left: Overflow Dropdown Menu (212x212 with uniform 28px row pitch) -->
      ${renderFloatingSurface(ix, y + 276, 212, 214, 9, theme)}
      ${tx(ix + 14, textY(y + 294, 9.5), 'CURRENT THREAD', { fill: theme.textFaint, size: 9.5, font: MONO, weight: 600 })}
      ${menuRows
        .map((r) => {
          const activeBg = r.active
            ? `<rect x="${ix + 6}" y="${boxY(r.cy, 26)}" width="200" height="26" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
            : '';
          const sc = r.shortcut
            ? tx(ix + 198, textY(r.cy, 10), r.shortcut, {
                fill: theme.textFaint,
                size: 10,
                font: MONO,
                anchor: 'end',
              })
            : '';
          return `
            ${activeBg}
            ${ic(ix + 14, iconY(r.cy, 12.5), 12.5, r.active ? theme.text : theme.textMuted, r.icon)}
            ${tx(ix + 33, textY(r.cy, 12), r.label, { fill: r.active ? theme.text : theme.textSecondary, size: 12, weight: r.active ? 500 : 400 })}
            ${sc}
          `;
        })
        .join('')}
      ${hline(ix + 8, y + 421, ix + 204, theme)}
      ${ic(ix + 14, iconY(archiveCY, 12.5), 12.5, theme.textMuted, ICONS.inbox)}
      ${tx(ix + 33, textY(archiveCY, 12), 'Archive conversation', { fill: theme.textSecondary, size: 12 })}
      ${tx(ix + 14, textY(y + 471, 10), 'Archived threads show Restore', { fill: theme.textFaint, size: 10 })}

      <!-- Right: Turn Directory CommandDialog -->
      ${renderFloatingSurface(ix + 226, y + 276, iw - 226, 244, 10, theme)}
      ${ic(ix + 238, iconY(dirSearchCY, 13), 13, theme.textMuted, ICONS.search)}
      ${tx(ix + 258, textY(dirSearchCY, 12), 'Search turns in conversation…', { fill: theme.textFaint, size: 12 })}
      ${hline(ix + 226, y + 314, ix + iw, theme)}

      ${dirEarlierFlow.svg}
      ${hline(ix + 236, y + 345, ix + iw - 10, theme)}

      ${dirRows
        .map((r) => {
          const activeBg = r.active
            ? `<rect x="${ix + 232}" y="${boxY(r.cy, 30)}" width="${iw - 238}" height="30" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
            : '';
          return `
            ${activeBg}
            ${tx(ix + 240, textY(r.cy, 11.5), r.label, { fill: r.active ? theme.text : theme.textSecondary, size: 11.5, weight: r.active ? 600 : 400 })}
            ${tx(ix + iw - 14, textY(r.cy, 10), r.ordinal, { fill: r.active ? theme.textMuted : theme.textFaint, size: 10, font: MONO, anchor: 'end' })}
          `;
        })
        .join('')}

      ${hline(ix + 226, y + 488, ix + iw, theme)}
      ${tx(ix + 238, textY(y + 504, 10), '↑↓ Navigate   ·   ↵ Jump to window   ·   Esc Close', { fill: theme.textFaint, size: 10, font: MONO })}
    </g>
  `;
}

// ============================================================================
// CARD 14 · ORIGIN DIVIDERS (RESTING VS HOVER), HISTORY WINDOW, SUBAGENT BAR & SIDE
// ============================================================================
export function renderCard14LineageHistoryAndSide(x, y, w, h, theme) {
  const ix = x + 18;
  const iw = w - 36;

  // History Window Bar — single histCY
  const histCY = y + 218;
  const histBtns = renderFlowRightCY(
    ix + iw - 10,
    histCY,
    [
      {
        type: 'btn',
        text: 'Load earlier',
        size: 10.5,
        weight: 500,
        fill: theme.textSecondary,
        ringKind: 'control',
        bg: theme.canvas,
        h: 22,
        rx: 11,
        padX: 10,
      },
      {
        type: 'btn',
        gap: 6,
        text: 'Load later',
        size: 10.5,
        weight: 500,
        fill: theme.textSecondary,
        ringKind: 'control',
        bg: theme.canvas,
        h: 22,
        rx: 11,
        padX: 10,
      },
      {
        type: 'btn',
        gap: 6,
        text: 'Back to latest',
        size: 10.5,
        weight: 600,
        fill: theme.actionText,
        solid: true,
        h: 22,
        rx: 11,
        padX: 11,
      },
    ],
    theme,
  );

  // Read-Only Subagent Bars — FIXED 6px vertical misalignment! Everything derived from ONE shared barCY!
  const sb1CY = y + 293;
  const sb1Left = renderFlowCY(
    ix + 35,
    sb1CY,
    [
      { type: 'text', text: 'Claude Sonnet 4.6', size: 12, weight: 600, fill: theme.text },
      { type: 'text', gap: 7, text: 'High', size: 11.5, fill: theme.textMuted },
      { type: 'text', gap: 6, text: '·', size: 11.5, fill: theme.textFaint },
      { type: 'text', gap: 6, text: 'Completed · 19s', size: 11.5, fill: theme.textMuted },
    ],
    theme,
  );
  const sb1Btn = renderFlowRightCY(
    ix + iw - 10,
    sb1CY,
    [
      {
        type: 'btn',
        icon: ICONS.arrowUpLeft,
        iconSize: 12,
        iconColor: theme.text,
        text: 'Open parent',
        size: 11.5,
        weight: 500,
        fill: theme.text,
        bg: theme.selection,
        bgOp: theme.selectionOp,
        h: 25,
        rx: 6,
        padX: 9,
      },
    ],
    theme,
  );

  const sb2CY = y + 339;
  const sb2Left = renderFlowCY(
    ix + 35,
    sb2CY,
    [
      { type: 'text', text: 'GPT-5.4 Codex', size: 12, weight: 600, fill: theme.text },
      { type: 'text', gap: 7, text: 'xHigh', size: 11.5, fill: theme.textMuted },
      { type: 'text', gap: 6, text: '·', size: 11.5, fill: theme.textFaint },
      { type: 'text', gap: 6, text: 'Working · 14s', size: 11.5, weight: 500, fill: theme.accent },
    ],
    theme,
  );
  const sb2Btn = renderFlowRightCY(
    ix + iw - 10,
    sb2CY,
    [
      {
        type: 'btn',
        icon: ICONS.arrowUpLeft,
        iconSize: 12,
        iconColor: theme.textSecondary,
        text: 'Open parent',
        size: 11.5,
        weight: 500,
        fill: theme.textSecondary,
        h: 25,
        rx: 6,
        padX: 9,
      },
    ],
    theme,
  );

  // Side Conversation header — single sideHdrCY
  const sideHdrCY = y + 416;
  const sideHdrFlow = renderFlowCY(
    ix + 12,
    sideHdrCY,
    [
      { type: 'icon', icon: ICONS.arrowLeft, size: 13, color: theme.textMuted },
      {
        type: 'text',
        gap: 7,
        text: 'Side · Discuss ring-shadow fallback',
        size: 12,
        weight: 600,
        fill: theme.text,
      },
    ],
    theme,
  );

  return `
    ${renderCardFrame('14_流内来源胶囊历史窗口与旁支流', x, y, w, h, '14 · Origin Dividers, History Window, Subagent Bar & Side', 'RESTING · HOVER · SIDE', theme)}

      <!-- A · In-Stream Origin Dividers (Resting = NO bg/border; Hovered = subtle pill!) -->
      ${tx(ix, y + 58, 'A · IN-STREAM ORIGIN DIVIDERS (NO BG/BORDER AT REST · PILL ON HOVER)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${renderCenteredOriginDivider(ix, y + 79, iw, ICONS.gitFork, theme.textMuted, 'Forked from', 'Main conversation GUI alignment', theme, false)}
      ${renderCenteredOriginDivider(ix, y + 113, iw, ICONS.bot, theme.text, 'Subagent of', 'Main conversation GUI alignment', theme, true)}
      ${renderCenteredOriginDivider(ix, y + 147, iw, ICONS.messageSquare, theme.textMuted, 'Context from', 'Main conversation GUI alignment', theme, false)}

      ${hline(ix, y + 174, ix + iw, theme)}

      <!-- B · Detached History Window Bar -->
      ${tx(ix, y + 192, 'B · DETACHED HISTORY WINDOW BAR (EARLIER / LATER / BACK TO LATEST)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}
      ${ringRect(ix, boxY(histCY, 34), iw, 34, 8, theme.sidebar, theme, 'divider')}
      ${tx(ix + 12, textY(histCY, 11.5), 'Viewing turns 12–24', { fill: theme.textMuted, size: 11.5, font: MONO })}
      ${histBtns.svg}

      ${hline(ix, y + 249, ix + iw, theme)}

      <!-- C · Read-Only Subagent Bar (perfect horizontal centerline alignment!) -->
      ${tx(ix, y + 266, 'C · READ-ONLY SUBAGENT BAR (REPLACES COMPOSER FOR NATIVE SUBAGENTS)', { fill: theme.textFaint, size: 10, weight: 600, font: MONO })}

      ${ringRect(ix, boxY(sb1CY, 38), iw, 38, 10, theme.composerInner, theme, 'control')}
      ${claudeLogo(ix + 14, iconY(sb1CY, 14), 14, theme.claude)}
      ${sb1Left.svg}
      ${sb1Btn.svg}

      ${ringRect(ix, boxY(sb2CY, 38), iw, 38, 10, theme.composerInner, theme, 'control')}
      ${openaiLogo(ix + 14, iconY(sb2CY, 14), 14, theme.openai)}
      ${sb2Left.svg}
      ${sb2Btn.svg}

      ${hline(ix, y + 372, ix + iw, theme)}

      <!-- D · Side Conversation Panel -->
      ${tx(ix, y + 390, 'D · SIDE CONVERSATION PANEL (BACK HEADER + QUOTED EXCERPT + MINI STREAM)', { fill: theme.textFaint, size: 9.5, weight: 600, font: MONO })}
      ${ringRect(ix, y + 399, iw, 128, 9, theme.sidebar, theme, 'divider')}
      ${sideHdrFlow.svg}
      ${tx(ix + iw - 12, textY(sideHdrCY, 10), 'Side tab', { fill: theme.textFaint, size: 10, font: MONO, anchor: 'end' })}
      ${hline(ix, y + 432, ix + iw, theme)}

      <line x1="${ix + 14}" y1="${y + 443}" x2="${ix + 14}" y2="${y + 463}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="2" stroke-linecap="round"/>
      ${tx(ix + 24, textY(y + 453, 11), '"Reply code blocks use subtle surface contrast so answers stay scannable"', { fill: theme.textMuted, size: 11 })}

      <rect x="${ix + iw - 230}" y="${y + 472}" width="218" height="26" rx="8" fill="${theme.bubbleBg}"/>
      ${tx(ix + iw - 219, textY(y + 485, 11.5), 'Should dark mode match #0e1117?', { fill: theme.text, size: 11.5 })}
      ${tx(ix + 14, textY(y + 511, 11.5), 'Yes — matches --baton-surface-code in tokens.css.', { fill: theme.textSecondary, size: 11.5 })}
    </g>
  `;
}
