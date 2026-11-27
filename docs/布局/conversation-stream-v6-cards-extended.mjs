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
} from './conversation-stream-v6-primitives.mjs';

// ============================================================================
// CARD 08 · INLINE APPROVALS (SINGLE, MULTI-LINE + PATHS, STACKED DOCK, DETACHED)
// ============================================================================
export function renderCard08Approvals(x, y, w, h, theme) {
  const ix = x + 20;
  const iw = w - 40;

  const s1CY = y + 98;
  const singleHead = renderFlowCY(
    ix + 14,
    s1CY,
    [
      { type: 'icon', icon: ICONS.shieldWarn, size: 16, color: theme.warnText },
      {
        type: 'text',
        gap: 8,
        text: 'Allow command execution?',
        size: 13.5,
        weight: 600,
        fill: theme.text,
      },
      {
        type: 'chip',
        gap: 8,
        text: 'daemon',
        size: 11.5,
        bg: theme.chipBg,
        fill: theme.textMuted,
        h: 21,
      },
    ],
    theme,
  );
  const singleActions = renderFlowRightCY(
    ix + iw - 14,
    s1CY,
    [
      { type: 'text', text: 'Allow session', size: 12, weight: 500, fill: theme.textMuted },
      {
        type: 'btn',
        gap: 10,
        text: 'Deny',
        size: 12,
        weight: 500,
        fill: theme.textSecondary,
        ringKind: 'control',
        bg: theme.canvas,
        h: 26,
        padX: 11,
      },
      {
        type: 'btn',
        gap: 8,
        text: 'Allow once',
        size: 12,
        weight: 600,
        fill: theme.actionText,
        solid: true,
        h: 26,
        padX: 12,
      },
    ],
    theme,
  );

  const s2CY = y + 218;
  const multiHead = renderFlowCY(
    ix + 14,
    s2CY,
    [
      { type: 'icon', icon: ICONS.shieldWarn, size: 16, color: theme.warnText },
      {
        type: 'text',
        gap: 8,
        text: 'Write outside workspace root (2 paths)',
        size: 13,
        weight: 600,
        fill: theme.text,
      },
    ],
    theme,
  );
  const multiActions = renderFlowRightCY(
    ix + iw - 14,
    s2CY,
    [
      {
        type: 'btn',
        text: 'Deny',
        size: 12,
        weight: 500,
        fill: theme.textSecondary,
        ringKind: 'control',
        bg: theme.canvas,
        h: 26,
        padX: 11,
      },
      {
        type: 'btn',
        gap: 8,
        text: 'Allow once',
        size: 12,
        weight: 600,
        fill: theme.actionText,
        solid: true,
        h: 26,
        padX: 12,
      },
    ],
    theme,
  );

  const pathsFlow = renderFlowCY(
    ix + 16,
    y + 312,
    [
      { type: 'text', text: 'Paths:', size: 12, weight: 600, fill: theme.textFaint },
      {
        type: 'text',
        gap: 7,
        text: '~/.config/batonai/config.toml  ·  scripts/default.toml',
        size: 12,
        mono: true,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const errFlow = renderFlowCY(
    ix + 16,
    y + 335,
    [
      { type: 'icon', icon: ICONS.alert, size: 14, color: theme.dangerText },
      {
        type: 'text',
        gap: 7,
        text: 'Failed to submit approval: daemon stream reconnecting — retry.',
        size: 12,
        fill: theme.dangerText,
      },
    ],
    theme,
  );

  // Stacked pending approvals dock
  const d1CY = y + 404;
  const d2CY = y + 444;
  const dock1Left = renderFlowCY(
    ix + 14,
    d1CY,
    [
      { type: 'icon', icon: ICONS.shieldWarn, size: 14, color: theme.warnText },
      {
        type: 'text',
        gap: 8,
        text: '1/2 · Run make gen-codes',
        size: 13,
        weight: 500,
        fill: theme.text,
      },
    ],
    theme,
  );
  const dock1Right = renderFlowRightCY(
    ix + iw - 14,
    d1CY,
    [
      {
        type: 'btn',
        text: 'Deny',
        size: 12,
        weight: 500,
        fill: theme.textSecondary,
        ringKind: 'control',
        bg: theme.canvas,
        h: 24,
        padX: 10,
      },
      {
        type: 'btn',
        gap: 8,
        text: 'Allow once',
        size: 12,
        weight: 600,
        fill: theme.actionText,
        solid: true,
        h: 24,
        padX: 11,
      },
    ],
    theme,
  );

  const dock2Left = renderFlowCY(
    ix + 14,
    d2CY,
    [
      { type: 'icon', icon: ICONS.shieldWarn, size: 14, color: theme.warnText },
      {
        type: 'text',
        gap: 8,
        text: '2/2 · Run go test ./internal/modules/...',
        size: 13,
        weight: 500,
        fill: theme.text,
      },
    ],
    theme,
  );
  const dock2Right = renderFlowRightCY(
    ix + iw - 14,
    d2CY,
    [
      {
        type: 'btn',
        text: 'Deny',
        size: 12,
        weight: 500,
        fill: theme.textSecondary,
        ringKind: 'control',
        bg: theme.canvas,
        h: 24,
        padX: 10,
      },
      {
        type: 'btn',
        gap: 8,
        text: 'Allow once',
        size: 12,
        weight: 600,
        fill: theme.actionText,
        solid: true,
        h: 24,
        padX: 11,
      },
    ],
    theme,
  );

  const detCY = y + 501;
  const detachedW = Math.round(measureText('Detached', 11.5, 600, true) + 16);
  // Borderless resting resolved audit trace (NO resting gray box!)
  const resCY = y + 554;
  const resolvedFlow = renderFlowCY(
    ix + 4,
    resCY,
    [
      { type: 'icon', icon: ICONS.shieldCheck, size: 14, color: theme.successText },
      {
        type: 'text',
        gap: 7,
        text: 'Approved once',
        size: 12.5,
        weight: 500,
        fill: theme.textSecondary,
      },
      { type: 'text', gap: 7, text: '·', size: 12.5, fill: theme.textFaint },
      {
        type: 'text',
        gap: 7,
        text: '$ git push -u origin codex/conversation-render-design',
        size: 12,
        mono: true,
        fill: theme.textMuted,
      },
    ],
    theme,
  );

  return `
    ${renderCardFrame('08_授权审批多形态与堆叠停靠区', x, y, w, h, '08 · Inline Approvals (Single · Multi-Line · Stacked · Detached)', 'DOCK · PATHS · AUDIT', theme)}

      ${tx(ix, y + 66, 'A · SINGLE-LINE COMMAND APPROVAL (SESSION / DENY / ALLOW ONCE)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      ${ringRect(ix, y + 76, iw, 88, 10, theme.sidebar, theme, 'warn')}
      ${singleHead.svg}
      ${singleActions.svg}
      ${ringRect(ix + 14, y + 120, iw - 28, 34, 6.5, theme.codeBg, theme, 'divider')}
      ${txCode(ix + 24, textY(y + 137, 13), '$ git push -u origin codex/conversation-render-design', { fill: theme.text, size: 13 })}

      ${tx(ix, y + 186, 'B · MULTI-LINE COMMAND + AFFECTED PATHS[] + ANSWERING ERROR', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      ${ringRect(ix, y + 196, iw, 156, 10, theme.sidebar, theme, 'warn')}
      ${multiHead.svg}
      ${multiActions.svg}
      ${ringRect(ix + 14, y + 240, iw - 28, 54, 6.5, theme.codeBg, theme, 'divider')}
      ${txCode(ix + 24, textY(y + 256, 12.5), 'mkdir -p ~/.config/batonai && \\', { fill: theme.text, size: 12.5 })}
      ${txCode(ix + 24, textY(y + 277, 12.5), '  cp ./scripts/default.toml ~/.config/batonai/config.toml', { fill: theme.text, size: 12.5 })}
      ${tx(ix + iw - 24, textY(y + 256, 11), '2 lines', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}
      ${pathsFlow.svg}
      ${errFlow.svg}

      ${tx(ix, y + 374, 'C · STACKED PENDING APPROVALS DOCK & DETACHED (SURVIVED RESTART)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      ${ringRect(ix, y + 384, iw, 80, 9, theme.canvas, theme, 'control')}
      ${dock1Left.svg}
      ${dock1Right.svg}
      ${hline(ix, y + 424, ix + iw, theme)}
      ${dock2Left.svg}
      ${dock2Right.svg}

      ${ringRect(ix, y + 474, iw, 54, 8.5, theme.sidebar, theme, 'divider')}
      ${ic(ix + 14, iconY(detCY, 16), 16, theme.textMuted, ICONS.shieldWarn)}
      ${tx(ix + 38, textY(detCY - 9, 13), 'Detached approval · Preserved inline after daemon restart', { fill: theme.textSecondary, size: 13, weight: 500 })}
      ${tx(ix + 38, textY(detCY + 10, 12), 'Original turn ended before reply; kept in stream for audit context.', { fill: theme.textMuted, size: 12 })}
      <rect x="${ix + iw - detachedW - 12}" y="${boxY(detCY, 22)}" width="${detachedW}" height="22" rx="5" fill="${theme.chipBg}"/>
      ${tx(ix + iw - detachedW / 2 - 12, textY(detCY, 11.5), 'Detached', { fill: theme.textMuted, size: 11.5, font: MONO, weight: 600, anchor: 'middle' })}

      ${resolvedFlow.svg}
      ${tx(ix + iw - 4, textY(resCY, 12), '13:29', { fill: theme.textFaint, size: 12, font: MONO, anchor: 'end' })}
    </g>
  `;
}

// ============================================================================
// CARD 09 · STRUCTURED QUESTIONS (SINGLE, MULTI-SELECT, SECRET, RESOLVED)
// ============================================================================
export function renderCard09Questions(x, y, w, h, theme) {
  const ix = x + 20;
  const iw = w - 40;

  const q1HdrCY = y + 92;
  const q1Head = renderFlowCY(
    ix + 14,
    q1HdrCY,
    [
      { type: 'icon', icon: ICONS.question, size: 16, color: theme.textSecondary },
      {
        type: 'text',
        gap: 8,
        text: 'How should file edits display in the assistant work stream?',
        size: 13,
        weight: 600,
        fill: theme.text,
      },
    ],
    theme,
  );

  const opt1CY = y + 135;
  const opt1Right = renderFlowRightCY(
    ix + iw - 22,
    opt1CY,
    [
      {
        type: 'chip',
        text: 'Recommended',
        size: 11.5,
        mono: false,
        weight: 500,
        bg: theme.accentBg,
        fill: theme.accentText,
        h: 22,
        padX: 8,
      },
      { type: 'icon', gap: 8, icon: ICONS.check, size: 14, color: theme.text },
    ],
    theme,
  );
  const opt2CY = y + 190;

  const q2HdrCY = y + 266;
  const q2Head = renderFlowCY(
    ix + 14,
    q2HdrCY,
    [
      { type: 'icon', icon: ICONS.listChecks, size: 16, color: theme.textSecondary },
      {
        type: 'text',
        gap: 8,
        text: 'Which checks should run before opening the PR?',
        size: 13,
        weight: 600,
        fill: theme.text,
      },
    ],
    theme,
  );
  const chk1CY = y + 298;
  const chk2CY = y + 336;
  const q2FootCY = y + 380;
  const q2Actions = renderFlowRightCY(
    ix + iw - 14,
    q2FootCY,
    [
      { type: 'text', text: 'Skip', size: 12.5, weight: 500, fill: theme.textMuted },
      {
        type: 'btn',
        gap: 14,
        text: 'Confirm ↵',
        size: 12.5,
        weight: 600,
        fill: theme.actionText,
        solid: true,
        h: 26,
        padX: 12,
      },
    ],
    theme,
  );

  const q3HdrCY = y + 448;
  const q3Head = renderFlowCY(
    ix + 14,
    q3HdrCY,
    [
      { type: 'icon', icon: ICONS.lock, size: 16, color: theme.textSecondary },
      {
        type: 'text',
        gap: 8,
        text: 'Enter staging API token to run integration verification',
        size: 13,
        weight: 600,
        fill: theme.text,
      },
    ],
    theme,
  );
  const q3InpCY = y + 486;
  const maskedToken = '••••••••••••••••••••••••';
  const secretCaretX = +(ix + 24 + measureText(maskedToken, 13, 400, true) + 3).toFixed(1);
  const q3Actions = renderFlowRightCY(
    ix + iw - 14,
    q3InpCY,
    [
      { type: 'text', text: 'Skip', size: 12.5, weight: 500, fill: theme.textMuted },
      {
        type: 'btn',
        gap: 14,
        text: 'Confirm ↵',
        size: 12.5,
        weight: 600,
        fill: theme.actionText,
        solid: true,
        h: 30,
        padX: 13,
      },
    ],
    theme,
  );

  // Borderless resting resolved question trace
  const resCY = y + 538;
  const resFlow = renderFlowCY(
    ix + 4,
    resCY,
    [
      { type: 'icon', icon: ICONS.check, size: 14, color: theme.successText },
      {
        type: 'text',
        gap: 7,
        text: 'Answered',
        size: 12.5,
        weight: 500,
        fill: theme.textSecondary,
      },
      { type: 'text', gap: 7, text: '·', size: 12.5, fill: theme.textFaint },
      {
        type: 'text',
        gap: 7,
        text: '"Compact file row + click to expand inline hunk"',
        size: 12.5,
        fill: theme.textMuted,
      },
    ],
    theme,
  );

  const multiBadgeW = Math.round(measureText('Multi-select', 11, 500, true) + 16);

  return `
    ${renderCardFrame('09_结构化追问多态与私密输入', x, y, w, h, '09 · Structured Questions (Single · Multi · Secret · Resolved)', '1–9 KEYS · SECRET', theme)}

      ${tx(ix, y + 64, 'A · SINGLE-SELECT QUESTION (1–9 KEYCAPS + RECOMMENDED OPTION)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      ${ringRect(ix, y + 73, iw, 146, 10, theme.sidebar, theme, 'control')}
      ${q1Head.svg}
      <rect x="${ix + iw - 58}" y="${boxY(q1HdrCY, 21)}" width="44" height="21" rx="10.5" fill="${theme.chipBg}"/>
      ${tx(ix + iw - 36, textY(q1HdrCY, 11), '1 / 2', { fill: theme.textMuted, size: 11, font: MONO, weight: 600, anchor: 'middle' })}

      <!-- Option 1 Selected (optically centered keycap + badge + check) -->
      ${ringRect(ix + 12, y + 110, iw - 24, 50, 7.5, theme.canvas, theme, 'control')}
      <rect x="${ix + 22}" y="${boxY(opt1CY, 22)}" width="22" height="22" rx="5" fill="${theme.actionFill}"/>
      ${tx(ix + 33, textY(opt1CY, 12), '1', { fill: theme.actionText, size: 12, font: MONO, weight: 600, anchor: 'middle' })}
      ${tx(ix + 54, textY(opt1CY - 9, 13), 'Compact file row + click to expand inline hunk', { fill: theme.text, size: 13, weight: 600 })}
      ${tx(ix + 54, textY(opt1CY + 10, 12), 'Keeps 28px timeline rhythm; ↗ opens Changes panel', { fill: theme.textMuted, size: 12 })}
      ${opt1Right.svg}

      <!-- Option 2 Unselected (optically centered keycap) -->
      ${ringRect(ix + 22, boxY(opt2CY, 22), 22, 22, 5, theme.canvas, theme, 'control')}
      ${tx(ix + 33, textY(opt2CY, 12), '2', { fill: theme.textMuted, size: 12, font: MONO, weight: 500, anchor: 'middle' })}
      ${tx(ix + 54, textY(opt2CY - 9, 13), 'Always-expanded mini diff card in stream', { fill: theme.text, size: 13, weight: 500 })}
      ${tx(ix + 54, textY(opt2CY + 10, 12), 'Shows first 6 changed lines immediately without clicking', { fill: theme.textMuted, size: 12 })}

      <!-- B · Multi-Select Question (Option 3 card container + dedicated footer strip) -->
      ${tx(ix, y + 237, 'B · MULTI-SELECT QUESTION (CHECKBOXES + COMBINED SUBMIT)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      ${ringRect(ix, y + 246, iw, 154, 10, theme.sidebar, theme, 'control')}
      ${q2Head.svg}
      <rect x="${ix + iw - multiBadgeW - 14}" y="${boxY(q2HdrCY, 21)}" width="${multiBadgeW}" height="21" rx="5" fill="${theme.chipBg}"/>
      ${tx(ix + iw - multiBadgeW / 2 - 14, textY(q2HdrCY, 11), 'Multi-select', { fill: theme.textMuted, size: 11, font: MONO, anchor: 'middle' })}

      ${ringRect(ix + 12, boxY(chk1CY, 30), (iw - 34) / 2, 30, 6.5, theme.canvas, theme, 'control')}
      <rect x="${ix + 22}" y="${boxY(chk1CY, 16)}" width="16" height="16" rx="4" fill="${theme.actionFill}"/>
      ${ic(ix + 24, iconY(chk1CY, 12), 12, theme.actionText, ICONS.check)}
      ${tx(ix + 46, textY(chk1CY, 13), 'pnpm lint & typecheck', { fill: theme.text, size: 13, weight: 500 })}

      ${ringRect(ix + 22 + (iw - 34) / 2, boxY(chk1CY, 30), (iw - 34) / 2, 30, 6.5, theme.canvas, theme, 'control')}
      <rect x="${ix + 32 + (iw - 34) / 2}" y="${boxY(chk1CY, 16)}" width="16" height="16" rx="4" fill="${theme.actionFill}"/>
      ${ic(ix + 34 + (iw - 34) / 2, iconY(chk1CY, 12), 12, theme.actionText, ICONS.check)}
      ${tx(ix + 56 + (iw - 34) / 2, textY(chk1CY, 13), 'pnpm test:boundaries', { fill: theme.text, size: 13, weight: 500 })}

      ${ringRect(ix + 12, boxY(chk2CY, 30), iw - 24, 30, 6.5, theme.canvas, theme, 'divider')}
      ${ringRect(ix + 22, boxY(chk2CY, 16), 16, 16, 4, theme.canvas, theme, 'control')}
      ${tx(ix + 46, textY(chk2CY, 13), 'Storybook Chromium visual snapshots', { fill: theme.textMuted, size: 13 })}

      ${hline(ix + 12, y + 360, ix + iw - 12, theme)}
      ${q2Actions.svg}

      <!-- C · Secret / Password Free-Text Input (Neutral elevated focus border + caret — ZERO blue focus ring!) -->
      ${tx(ix, y + 418, 'C · SECRET / PASSWORD QUESTION (SECRET: TRUE · NEUTRAL FOCUS · MASKED INPUT)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      ${ringRect(ix, y + 427, iw, 86, 10, theme.sidebar, theme, 'control')}
      ${q3Head.svg}
      ${ringRect(ix + 14, boxY(q3InpCY, 32), iw - 184, 32, 6.5, theme.canvas, theme, 'focusNeutral')}
      ${tx(ix + 24, textY(q3InpCY, 13), maskedToken, { fill: theme.text, size: 13, font: MONO })}
      <line x1="${secretCaretX}" y1="${q3InpCY - 8}" x2="${secretCaretX}" y2="${q3InpCY + 8}" stroke="${theme.text}" stroke-width="1.5"/>
      ${q3Actions.svg}

      <!-- D · Borderless Resolved Trace -->
      ${resFlow.svg}
      ${tx(ix + iw - 4, textY(resCY, 12), '13:30', { fill: theme.textFaint, size: 12, font: MONO, anchor: 'end' })}
    </g>
  `;
}

// ============================================================================
// CARD 10 · USER MEDIA, FILE/@PATH/@SESSION REFS, STEERED & OPTIMISTIC 3-STATE
// ============================================================================
export function renderCard10UserMediaAndDelivery(x, y, w, h, theme) {
  const ix = x + 20;
  const iw = w - 40;

  // Attachment row inside user bubble — tightly hugged to measured content width!
  const userBubbleLine1 = 'Compare the pasted failure log and 14s clip with the prior thread:';
  const attRowItems = [
    {
      type: 'chip',
      icon: ICONS.fileText,
      iconSize: 12,
      iconColor: theme.textMuted,
      text: 'schema-v3.sql',
      size: 11.5,
      bg: theme.canvas,
      fill: theme.textSecondary,
      stroke: theme.borderControl,
      strokeOp: theme.borderControlOp,
      h: 24,
      rx: 5.5,
      padX: 8,
    },
    { type: 'icon', gap: 10, icon: ICONS.fileText, size: 14, color: theme.accent },
    {
      type: 'text',
      gap: 5,
      text: 'packages/ui/src/tokens.css',
      size: 12,
      mono: true,
      fill: theme.accent,
    },
    {
      type: 'chip',
      gap: 10,
      text: '@Main GUI align',
      size: 11.5,
      mono: false,
      bg: theme.accentBg,
      fill: theme.accentText,
      h: 24,
      rx: 5.5,
      padX: 8,
    },
  ];
  const userBubbleW = Math.round(
    Math.max(measureText(userBubbleLine1, 14, 400, false), measureFlow(attRowItems)) + 32,
  );
  const userBubbleX = ix + iw - userBubbleW;
  const attRow = renderFlowCY(userBubbleX + 16, y + 209, attRowItems, theme);

  const steerCY = y + 300;
  const steerItems = [
    {
      type: 'chip',
      text: 'Steered',
      size: 11.5,
      bg: theme.accentBg,
      fill: theme.accentText,
      h: 21,
      padX: 7,
    },
    {
      type: 'text',
      gap: 9,
      text: 'Skip Storybook for now and run unit tests first.',
      size: 14,
      fill: theme.text,
    },
  ];
  const steerW = Math.round(measureFlow(steerItems) + 28);
  const steerX = ix + iw - steerW;
  const steerFlow = renderFlowCY(steerX + 14, steerCY, steerItems, theme);

  // Right-aligned optimistic footers — flush with bubble right edge, exact icon-text gaps!
  const opt1Foot = renderFlowRightCY(
    ix + iw,
    y + 414,
    [
      { type: 'icon', icon: ICONS.loader, size: 14, color: theme.accentText },
      { type: 'text', gap: 6, text: 'Sending…', size: 12, fill: theme.textMuted },
    ],
    theme,
  );
  const opt2Foot = renderFlowRightCY(
    ix + iw,
    y + 478,
    [
      { type: 'icon', icon: ICONS.warnTri, size: 14, color: theme.warnText },
      {
        type: 'text',
        gap: 6,
        text: 'Uncertain send · Request timed out',
        size: 12,
        fill: theme.warnText,
      },
      {
        type: 'text',
        gap: 14,
        text: 'Verify & continue send',
        size: 12,
        weight: 600,
        fill: theme.text,
      },
    ],
    theme,
  );
  const opt3Foot = renderFlowRightCY(
    ix + iw,
    y + 542,
    [
      { type: 'icon', icon: ICONS.alert, size: 14, color: theme.dangerText },
      {
        type: 'text',
        gap: 6,
        text: 'Local service disconnected',
        size: 12,
        fill: theme.dangerText,
      },
      { type: 'icon', gap: 14, icon: ICONS.rotateCcw, size: 14, color: theme.text },
      { type: 'text', gap: 5, text: 'Retry', size: 12, weight: 600, fill: theme.text },
    ],
    theme,
  );

  const opt1Text = 'Run go vet across daemon/internal/modules…';
  const opt2Text = 'Apply the migration and regenerate error codes.';
  const opt3Text = 'Re-run boundary tests on packages/ui.';
  const opt1W = Math.round(measureText(opt1Text, 14, 400, false) + 28);
  const opt2W = Math.round(measureText(opt2Text, 14, 400, false) + 28);
  const opt3W = Math.round(measureText(opt3Text, 14, 400, false) + 28);
  const opt1X = ix + iw - opt1W;
  const opt2X = ix + iw - opt2W;
  const opt3X = ix + iw - opt3W;
  const isDark = theme.slug === 'dark';

  return `
    ${renderCardFrame('10_用户消息富媒体引用与发送三态', x, y, w, h, '10 · User Media, File/@Path/@Session Refs & Delivery States', '72PX MEDIA · 3 STATES', theme)}

      ${tx(ix, y + 66, 'A · RICH MEDIA STRIP (PASTED + IMAGE + VIDEO) + FILE / @PATH / @SESSION REFS', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}

      <!-- Sent Media Row (72px rhythm) -->
      ${ringRect(ix + iw - 392, y + 78, 196, 72, 9.5, theme.attachmentBg, theme, 'control')}
      ${tx(ix + iw - 380, textY(y + 94, 11.5), 'FAIL tool-entry.test.tsx', { fill: theme.textSecondary, size: 11.5, font: MONO })}
      ${tx(ix + iw - 380, textY(y + 111, 11), 'Expected "tokens.css"…', { fill: theme.textMuted, size: 11, font: MONO })}
      <rect x="${ix + iw - 380}" y="${boxY(y + 132, 19)}" width="54" height="19" rx="4" fill="${theme.chipBg}"/>
      ${tx(ix + iw - 353, textY(y + 132, 11), 'PASTED', { fill: theme.textMuted, size: 11, font: MONO, weight: 600, anchor: 'middle' })}
      ${tx(ix + iw - 208, textY(y + 132, 11), '6.4k chars', { fill: theme.textFaint, size: 11, font: MONO, anchor: 'end' })}

      ${ringRect(ix + iw - 188, y + 78, 86, 72, 9.5, theme.codeBg, theme, 'control')}
      <rect x="${ix + iw - 178}" y="${y + 90}" width="66" height="11" rx="3" fill="${theme.accent}" fill-opacity="0.25"/>
      <rect x="${ix + iw - 178}" y="${y + 107}" width="50" height="9" rx="2.5" fill="${theme.textMuted}" fill-opacity="0.22"/>
      <rect x="${ix + iw - 178}" y="${y + 122}" width="58" height="14" rx="3" fill="${theme.diffAddText}" fill-opacity="0.22"/>

      ${ringRect(ix + iw - 94, y + 78, 94, 72, 9.5, isDark ? '#1a2232' : theme.codeHeaderBg, theme, 'control')}
      <circle cx="${ix + iw - 47}" cy="${y + 108}" r="12.5" fill="#0b0d11" fill-opacity="${isDark ? '0.62' : '0.16'}" stroke="#ffffff" stroke-opacity="${isDark ? '0.32' : '0'}" stroke-width="0.8"/>
      ${ic(ix + iw - 53, y + 102, 12, isDark ? '#ffffff' : theme.text, ICONS.play)}
      <rect x="${ix + iw - 86}" y="${y + 127}" width="38" height="17" rx="4" fill="#0b0d11" fill-opacity="0.78" stroke="#ffffff" stroke-opacity="${isDark ? '0.16' : '0'}" stroke-width="0.6"/>
      ${tx(ix + iw - 67, textY(y + 135.5, 11), '0:14', { fill: '#ffffff', size: 11, font: MONO, weight: 600, anchor: 'middle' })}

      <!-- User Bubble (14px user bubble prose — tightly hugged) -->
      <rect x="${userBubbleX}" y="${y + 158}" width="${userBubbleW}" height="72" rx="12" fill="${theme.bubbleBg}"/>
      ${tx(userBubbleX + 16, textY(y + 179, 14), userBubbleLine1, { fill: theme.text, size: 14 })}
      ${attRow.svg}

      ${hline(ix, y + 248, ix + iw, theme)}

      ${tx(ix, y + 268, 'B · MID-TURN STEERED USER MESSAGE (MESSAGE.STEERED === TRUE)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      <rect x="${steerX}" y="${y + 280}" width="${steerW}" height="40" rx="11" fill="${theme.bubbleBg}"/>
      ${steerFlow.svg}

      ${hline(ix, y + 336, ix + iw, theme)}

      ${tx(ix, y + 356, 'C · OPTIMISTIC DELIVERY STATES (SENDING · UNCERTAIN VERIFY · FAILED RETRY)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}

      <rect x="${opt1X}" y="${y + 366}" width="${opt1W}" height="36" rx="10" fill="${theme.bubbleBg}" fill-opacity="0.72"/>
      ${tx(opt1X + 14, textY(y + 384, 14), opt1Text, { fill: theme.text, size: 14, opacity: '0.75' })}
      ${opt1Foot.svg}

      <rect x="${opt2X}" y="${y + 430}" width="${opt2W}" height="36" rx="10" fill="${theme.bubbleBg}"/>
      ${tx(opt2X + 14, textY(y + 448, 14), opt2Text, { fill: theme.text, size: 14 })}
      ${opt2Foot.svg}

      <rect x="${opt3X}" y="${y + 494}" width="${opt3W}" height="36" rx="10" fill="${theme.bubbleBg}"/>
      ${tx(opt3X + 14, textY(y + 512, 14), opt3Text, { fill: theme.text, size: 14 })}
      ${opt3Foot.svg}
    </g>
  `;
}

// ============================================================================
// CARD 11 · STREAM-BOTTOM QUEUED MESSAGES (T3 INLINE) & BACKGROUND DOCK
// ============================================================================
export function renderCard11QueueAndDock(x, y, w, h, theme) {
  const ix = x + 20;
  const iw = w - 40;
  const isDark = theme.slug === 'dark';

  // Right-aligned dashed queued bubble column (aligned to user bubbles at stream bottom)
  const bubbleW = 434;
  const bubbleX = ix + iw - bubbleW;

  // Bubble 1: Normal / Hovered queued message at stream bottom
  const b1Y = y + 76;
  const b1H = 40;
  const b1CY = b1Y + b1H / 2;
  const b1ActCY = y + 130;
  const b1Actions = renderFlowRightCY(
    ix + iw,
    b1ActCY,
    [
      { type: 'icon', icon: ICONS.arrowUp, size: 12, color: theme.textMuted },
      { type: 'text', gap: 4, text: 'Send now', size: 12, fill: theme.textMuted },
      { type: 'icon', gap: 12, icon: ICONS.pencil, size: 13, color: theme.textMuted },
      { type: 'icon', gap: 10, icon: ICONS.x, size: 13, color: theme.textMuted },
      { type: 'icon', gap: 10, icon: ICONS.ellipsis, size: 13, color: theme.textMuted },
    ],
    theme,
  );

  // Bubble 2: In-place editing state (original node preserved + subtle accent highlight)
  const b2Y = y + 148;
  const b2H = 62;
  const b2FootCY = y + 225;
  const b2Footer = renderFlowRightCY(
    ix + iw,
    b2FootCY,
    [
      { type: 'text', text: '13:29', size: 12, mono: true, fill: theme.textFaint },
      {
        type: 'text',
        gap: 12,
        text: 'Editing in the composer',
        size: 12,
        weight: 500,
        fill: theme.text,
      },
      { type: 'text', gap: 12, text: 'Cancel', size: 12, weight: 500, fill: theme.text },
    ],
    theme,
  );

  // Compact secondary reorder & side menu strip
  const secMenuCY = y + 258;
  const secMenuItems = [
    { type: 'text', text: '↑ Move up', size: 12, fill: theme.textMuted },
    { type: 'vsep', gap: 10, h: 14 },
    { type: 'text', gap: 10, text: '↓ Move down', size: 12, fill: theme.text },
    { type: 'vsep', gap: 10, h: 14 },
    { type: 'icon', gap: 10, icon: ICONS.gitFork, size: 13, color: theme.accent },
    {
      type: 'text',
      gap: 6,
      text: 'Send to side',
      size: 12,
      weight: 500,
      fill: theme.text,
    },
  ];
  const secMenuW = Math.round(measureFlow(secMenuItems) + 24);
  const secMenuX = ix + Math.round(measureText('⋯ Reorder / side:', 11.5, 400, true) + 10);
  const secMenuFlow = renderFlowCY(secMenuX + 12, secMenuCY, secMenuItems, theme);

  // Section B: Composer edit-mode strip (in-place update) + Paused banner + Daemon wake node
  const editBarCY = y + 336;
  const editBarLeft = renderFlowCY(
    ix + 12,
    editBarCY,
    [
      {
        type: 'chip',
        text: 'Editing #2',
        size: 11,
        bg: theme.accentBg,
        fill: theme.accentText,
        h: 21,
        padX: 7,
      },
      {
        type: 'text',
        gap: 8,
        text: 'Re-send updates original slot in-place',
        size: 12,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const editBarRight = renderFlowRightCY(
    ix + iw - 10,
    editBarCY,
    [
      { type: 'text', text: 'Cancel', size: 12, fill: theme.textMuted },
      {
        type: 'btn',
        gap: 10,
        text: 'Save ↵',
        size: 12,
        weight: 600,
        fill: theme.actionText,
        solid: true,
        h: 25,
        rx: 12.5,
        padX: 11,
      },
    ],
    theme,
  );

  const pauseHdrCY = y + 384;
  const pauseHdrFlow = renderFlowCY(
    ix + 12,
    pauseHdrCY,
    [
      { type: 'icon', icon: ICONS.warnTri, size: 14, color: theme.warnText },
      { type: 'text', gap: 7, text: 'Queue paused', size: 12.5, weight: 600, fill: theme.warnText },
      { type: 'text', gap: 7, text: '·', size: 12.5, fill: theme.textFaint },
      {
        type: 'text',
        gap: 7,
        text: 'Paused after previous turn failed',
        size: 12,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const pauseResumeBtn = renderFlowRightCY(
    ix + iw - 10,
    pauseHdrCY,
    [
      {
        type: 'btn',
        text: 'Resume',
        size: 12,
        weight: 600,
        fill: theme.text,
        ringKind: 'control',
        bg: isDark ? theme.composerInner : theme.canvas,
        h: 24,
        rx: 6,
        padX: 10,
      },
    ],
    theme,
  );

  const wakeCY = y + 430;
  const wakeFlow = renderFlowCY(
    bubbleX + 12,
    wakeCY,
    [
      { type: 'icon', icon: ICONS.bot, size: 13, color: theme.textMuted },
      {
        type: 'text',
        gap: 7,
        text: 'Wake: Subtask "SQLite migration" finished',
        size: 12,
        fill: theme.textMuted,
      },
    ],
    theme,
  );
  const lockChipW = Math.round(measureText('Daemon · Lock', 11, 500, true) + 14);

  const dockCY = y + 522;
  const dockLeft = renderFlowCY(
    ix + 14,
    dockCY,
    [
      { type: 'icon', icon: ICONS.loader, size: 16, color: theme.accent },
      {
        type: 'text',
        gap: 8,
        text: 'Background subtasks running (2 active)',
        size: 13,
        weight: 500,
        fill: theme.text,
      },
    ],
    theme,
  );
  const dockBtn = renderFlowRightCY(
    ix + iw - 14,
    dockCY,
    [
      {
        type: 'btn',
        icon: ICONS.square,
        iconSize: 12,
        iconColor: theme.textMuted,
        text: 'Stop subtasks',
        size: 12.5,
        weight: 500,
        fill: theme.textSecondary,
        ringKind: 'control',
        bg: theme.canvas,
        h: 28,
        padX: 11,
      },
    ],
    theme,
  );

  return `
    ${renderCardFrame('11_对话流底部排队消息与后台子任务', x, y, w, h, '11 · Stream-Bottom Queued Messages & Background Dock', 'T3 INLINE · EDIT IN-PLACE', theme)}

      ${tx(ix, y + 64, 'A · STREAM-BOTTOM QUEUED BUBBLES (IN-PLACE EDIT · DRAG / ⋯ REORDER & SEND TO SIDE)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}

      <!-- Callout 1: Reorder + Side in ⋯ -->
      <rect x="${ix}" y="${y + 78}" width="16" height="16" rx="8" fill="${theme.chipBg}"/>
      ${tx(ix + 8, textY(y + 86, 10.5), '1', { fill: theme.textSecondary, size: 10.5, font: MONO, weight: 600, anchor: 'middle' })}
      ${tx(ix + 22, textY(y + 86, 11.5), 'Stream bottom · Actions', { fill: theme.textSecondary, size: 11.5, weight: 600 })}
      ${tx(ix + 22, textY(y + 103, 11), 'Drag grip or ⋯ to reorder', { fill: theme.textMuted, size: 11 })}
      ${tx(ix + 22, textY(y + 119, 11), '⋯ opens Send to side & ↑↓', { fill: theme.textMuted, size: 11 })}
      <line x1="${ix + 174}" y1="${b1CY}" x2="${bubbleX - 24}" y2="${b1CY}" stroke="${theme.borderControl}" stroke-opacity="${isDark ? '0.32' : '0.28'}" stroke-width="1" stroke-dasharray="2.5 2"/>

      <!-- Bubble 1: Normal / Hover Dashed User Bubble -->
      ${ic(bubbleX - 18, iconY(b1CY, 14), 14, theme.textMuted, ICONS.grip, 0.72)}
      <rect x="${bubbleX}" y="${b1Y}" width="${bubbleW}" height="${b1H}" rx="12" fill="${theme.bubbleBg}" fill-opacity="${isDark ? '0.62' : '0.52'}" stroke="${theme.borderControl}" stroke-opacity="${isDark ? '0.28' : '0.26'}" stroke-width="1" stroke-dasharray="4.5 3.5"/>
      ${tx(bubbleX + 14, textY(b1CY, 13.5), 'Optimize usage panel: move Compact to top-right & stack meters', { fill: theme.text, size: 13.5 })}
      ${b1Actions.svg}

      <!-- Callout 2: In-Place Edit Keeps Original Node + Accent Dashed Highlight -->
      <rect x="${ix}" y="${y + 150}" width="16" height="16" rx="8" fill="${theme.accentBg}"/>
      ${tx(ix + 8, textY(y + 158, 10.5), '2', { fill: theme.accentText, size: 10.5, font: MONO, weight: 600, anchor: 'middle' })}
      ${tx(ix + 22, textY(y + 158, 11.5), 'In-place edit highlight', { fill: theme.accentText, size: 11.5, weight: 600 })}
      ${tx(ix + 22, textY(y + 175, 11), 'Keeps original node in slot', { fill: theme.textMuted, size: 11 })}
      ${tx(ix + 22, textY(y + 191, 11), 'Re-send updates in-place', { fill: theme.textMuted, size: 11 })}
      ${tx(ix + 22, textY(y + 207, 11), 'Cancel / Esc restores draft', { fill: theme.textMuted, size: 11 })}
      <line x1="${ix + 178}" y1="${b2Y + 31}" x2="${bubbleX - 8}" y2="${b2Y + 31}" stroke="${theme.accent}" stroke-opacity="0.65" stroke-width="1.1" stroke-dasharray="2.5 2"/>
      <circle cx="${bubbleX - 6}" cy="${b2Y + 31}" r="2.5" fill="${theme.accent}"/>

      <!-- Bubble 2: Re-Editing Original Node (Subtle Accent Wash + Blue Dashed Ring) -->
      <rect x="${bubbleX}" y="${b2Y}" width="${bubbleW}" height="${b2H}" rx="12" fill="${theme.accentBg}" fill-opacity="${isDark ? '0.38' : '0.42'}" stroke="${theme.accent}" stroke-opacity="${isDark ? '0.84' : '0.72'}" stroke-width="1.2" stroke-dasharray="4.5 3.5"/>
      <!-- Attached image mini thumb inside queued bubble -->
      ${ringRect(bubbleX + 14, b2Y + 9, 22, 22, 5, theme.canvas, theme, 'divider')}
      <rect x="${bubbleX + 18}" y="${b2Y + 13}" width="14" height="4" rx="1" fill="${theme.accent}" fill-opacity="0.35"/>
      <rect x="${bubbleX + 18}" y="${b2Y + 19}" width="10" height="3" rx="1" fill="${theme.textMuted}" fill-opacity="0.3"/>
      <rect x="${bubbleX + 18}" y="${b2Y + 24}" width="13" height="3" rx="1" fill="${theme.diffAddText}" fill-opacity="0.3"/>
      ${tx(bubbleX + 14, textY(b2Y + 47, 13.5), 'Keep tool calls muted gray instead of bold black in stream', { fill: theme.text, size: 13.5 })}
      ${b2Footer.svg}

      <!-- Secondary ⋯ reorder & side menu strip -->
      ${tx(ix, textY(secMenuCY, 11.5), '⋯ Reorder / side:', { fill: theme.textFaint, size: 11.5, font: MONO })}
      ${renderFloatingSurface(secMenuX, boxY(secMenuCY, 30), secMenuW, 30, 7.5, theme)}
      ${secMenuFlow.svg}
      ${tx(ix + iw, textY(secMenuCY, 11.5), 'Or drag left grip directly', { fill: theme.textFaint, size: 11.5, anchor: 'end' })}

      ${hline(ix, y + 284, ix + iw, theme)}

      <!-- B · Composer Edit-Mode Strip + Paused Banner + Read-Only Wake Node -->
      ${tx(ix, y + 304, 'B · COMPOSER EDIT BAR (IN-PLACE SAVE) · PAUSED BANNER · DAEMON WAKE NODE', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      ${ringRect(ix, y + 316, iw, 40, 9, theme.composerInner, theme, 'control')}
      ${editBarLeft.svg}
      ${editBarRight.svg}

      ${ringRect(ix, y + 366, iw, 36, 8, theme.warnBg, theme, 'warn')}
      ${pauseHdrFlow.svg}
      ${pauseResumeBtn.svg}

      ${tx(ix, textY(wakeCY, 11.5), 'Read-only wake node:', { fill: theme.textFaint, size: 11.5 })}
      <rect x="${bubbleX}" y="${boxY(wakeCY, 34)}" width="${bubbleW}" height="34" rx="10" fill="${theme.sidebar}" stroke="${theme.borderControl}" stroke-opacity="${isDark ? '0.24' : '0.22'}" stroke-width="1" stroke-dasharray="4 3"/>
      ${wakeFlow.svg}
      <rect x="${ix + iw - lockChipW - 10}" y="${boxY(wakeCY, 20)}" width="${lockChipW}" height="20" rx="4.5" fill="${theme.chipBg}"/>
      ${tx(ix + iw - lockChipW / 2 - 10, textY(wakeCY, 10.5), 'Daemon · Lock', { fill: theme.textMuted, size: 10.5, font: MONO, anchor: 'middle' })}

      ${hline(ix, y + 464, ix + iw, theme)}

      <!-- C · Background Delegation Status Bar -->
      ${tx(ix, y + 484, 'C · BACKGROUND DELEGATION DOCK (IDLE OR RUNNING PARENT WITH LIVE SUBTASKS)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      ${ringRect(ix, boxY(dockCY, 48), iw, 48, 9.5, theme.sidebar, theme, 'divider')}
      ${dockLeft.svg}
      ${dockBtn.svg}
    </g>
  `;
}

// ============================================================================
// CARD 12 · STREAM BANNERS, LOADING SKELETON, EMPTY & NOT-FOUND STATES
// ============================================================================
export function renderCard12BannersAndStates(x, y, w, h, theme) {
  const ix = x + 20;
  const iw = w - 40;
  const halfW = (iw - 16) / 2;

  const b1CY = y + 96;
  const b2CY = y + 144;
  const b3CY = y + 200;
  const b3L1 = y + 190;
  const b3Btn = renderFlowRightCY(
    ix + iw - 14,
    b3CY,
    [
      {
        type: 'btn',
        text: 'Retry',
        size: 12.5,
        weight: 600,
        fill: theme.text,
        ringKind: 'control',
        bg: theme.canvas,
        h: 28,
        padX: 14,
      },
    ],
    theme,
  );

  const notFoundBtnCY = y + 512;
  const notFoundBtnW = Math.round(measureText('Back to conversation list', 12, 600, false) + 24);

  return `
    ${renderCardFrame('12_页面横幅骨架屏与空状态', x, y, w, h, '12 · Stream Banners, Skeleton, Empty & Not-Found States', 'BANNER · SKELETON · EMPTY', theme)}

      ${tx(ix, y + 66, 'A · STREAM STATUS BANNERS (ARCHIVED · CATCHING_UP · SYNC ERROR)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}

      ${ringRect(ix, boxY(b1CY, 38), iw, 38, 7.5, theme.sidebar, theme, 'divider')}
      ${ic(ix + 14, iconY(b1CY, 16), 16, theme.textMuted, ICONS.archive)}
      ${tx(ix + 38, textY(b1CY, 13), 'This conversation is archived', { fill: theme.textSecondary, size: 13, weight: 500 })}
      ${tx(ix + iw - 14, textY(b1CY, 12), 'Read-only · Composer disabled', { fill: theme.textFaint, size: 12, font: MONO, anchor: 'end' })}

      ${ringRect(ix, boxY(b2CY, 38), iw, 38, 7.5, theme.infoBg, theme, 'info')}
      ${ic(ix + 14, iconY(b2CY, 16), 16, theme.accentText, ICONS.loader)}
      ${tx(ix + 38, textY(b2CY, 13), 'Syncing conversation…', { fill: theme.accentText, size: 13, weight: 500 })}
      ${tx(ix + iw - 14, textY(b2CY, 12), 'Replaying missed seq', { fill: theme.textMuted, size: 12, font: MONO, anchor: 'end' })}

      ${ringRect(ix, boxY(b3CY, 54), iw, 54, 7.5, theme.dangerBg, theme, 'danger')}
      ${ic(ix + 14, iconY(b3L1, 16), 16, theme.dangerText, ICONS.alert)}
      ${tx(ix + 38, textY(b3L1, 13), 'Unable to sync conversation', { fill: theme.dangerText, size: 13, weight: 600 })}
      ${tx(ix + 38, textY(y + 211, 12), 'WebSocket replay gap exceeded buffer. Retry to reload snapshot.', { fill: theme.textSecondary, size: 12 })}
      ${b3Btn.svg}

      ${hline(ix, y + 246, ix + iw, theme)}

      ${tx(ix, y + 266, 'B · INITIAL LOAD SKELETON (SYNC.STATUS === "LOADING")', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      ${ringRect(ix, y + 278, iw, 104, 9.5, theme.canvas, theme, 'divider')}
      <rect x="${ix + iw - 260}" y="${y + 292}" width="244" height="20" rx="6.5" fill="${theme.skeletonBg}"/>
      <rect x="${ix + 16}" y="${y + 324}" width="350" height="13" rx="4.5" fill="${theme.skeletonBg}"/>
      <rect x="${ix + 16}" y="${y + 344}" width="460" height="13" rx="4.5" fill="${theme.skeletonBg}" fill-opacity="0.86"/>
      <rect x="${ix + 16}" y="${y + 364}" width="200" height="9" rx="4" fill="${theme.skeletonBg}" fill-opacity="0.7"/>

      ${hline(ix, y + 400, ix + iw, theme)}

      ${tx(ix, y + 420, 'C · EMPTY STREAM & CONVERSATION NOT FOUND', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}

      ${ringRect(ix, y + 432, halfW, 116, 9.5, theme.sidebar, theme, 'divider')}
      ${ic(ix + halfW / 2 - 10, y + 454, 20, theme.textFaint, ICONS.messageSquare)}
      ${tx(ix + halfW / 2, textY(y + 492, 13.5), 'No messages yet', { fill: theme.textSecondary, size: 13.5, weight: 500, anchor: 'middle' })}
      ${tx(ix + halfW / 2, textY(y + 514, 12), 'Send a prompt below to start.', { fill: theme.textMuted, size: 12, anchor: 'middle' })}

      ${ringRect(ix + halfW + 16, y + 432, halfW, 116, 9.5, theme.sidebar, theme, 'divider')}
      ${tx(ix + halfW + 16 + halfW / 2, textY(y + 460, 13.5), 'Conversation not found', { fill: theme.text, size: 13.5, weight: 600, anchor: 'middle' })}
      ${tx(ix + halfW + 16 + halfW / 2, textY(y + 480, 12), 'It may have been deleted.', { fill: theme.textMuted, size: 12, anchor: 'middle' })}
      <rect x="${ix + halfW + 16 + halfW / 2 - notFoundBtnW / 2}" y="${boxY(notFoundBtnCY, 28)}" width="${notFoundBtnW}" height="28" rx="6.5" fill="${theme.actionFill}"/>
      ${tx(ix + halfW + 16 + halfW / 2, textY(notFoundBtnCY, 12), 'Back to conversation list', { fill: theme.actionText, size: 12, weight: 600, anchor: 'middle' })}
    </g>
  `;
}

// ============================================================================
// CARD 13 · T3 HEADER BREADCRUMB, OVERFLOW MENU & TURN DIRECTORY MODAL
// ============================================================================
export function renderCard13BreadcrumbAndDirectory(x, y, w, h, theme) {
  const ix = x + 20;
  const iw = w - 40;

  // Wide breadcrumb (parent segment explicitly hovered with subtle bg-hover!)
  const wCY = y + 98;
  const pW = measureText('new-multica', 13, 400, false);
  const sW = measureText('/', 13, 400, false);
  const slash1X = ix + 38 + pW + 7;
  const parentPillX = slash1X + sW + 7;
  const parentText = 'Main conversation GUI align…';
  const parentPillW = Math.round(measureText(parentText, 13, 500, false) + 16);
  const slash2X = parentPillX + parentPillW + 7;
  const activeTitleX = slash2X + sW + 7;

  // Narrow breadcrumb
  const nCY = y + 150;
  const narrowW = 410;
  const ellipW = 32;
  const nSlash2X = parentPillX + ellipW + 7;
  const nActiveX = nSlash2X + sW + 7;

  // Inline rename
  const rCY = y + 256;
  const renParentText = 'Main conversation GUI…';
  const renParentW = measureText(renParentText, 13, 400, false);
  const renSlash2X = parentPillX + renParentW + 7;
  const renInputX = renSlash2X + sW + 7;
  const renText = 'Refactor assistant timeline';
  const caretX = renInputX + 10 + measureText(renText, 13, 500, false) + 2;

  // Overflow menu rows with uniform 33px pitch (bottom-aligned with Turn Directory at y + 588)
  const menuW = 240;
  const menuRows = [
    { cy: y + 375, icon: ICONS.list, label: 'Turn directory', active: true },
    { cy: y + 408, icon: ICONS.gitFork, label: 'Fork conversation' },
    { cy: y + 441, icon: ICONS.layers, label: 'Compact context', shortcut: '/compact' },
    { cy: y + 474, icon: ICONS.pencil, label: 'Rename conversation' },
  ];
  const archiveCY = y + 522;

  // Turn directory rows with uniform 38px pitch (bottom-aligned with Overflow Menu at y + 588)
  const dirX = ix + menuW + 16;
  const dirW = iw - menuW - 16;
  const dirRows = [
    { cy: y + 434, label: 'Audit scroll anchoring in turn panel', ordinal: 'Turn 12' },
    {
      cy: y + 472,
      label: 'Wire tool input previews & unit tests',
      ordinal: 'Turn 13',
      active: true,
    },
    { cy: y + 510, label: 'Verify light/dark diff contrast tokens', ordinal: 'Turn 14' },
  ];

  const dirSearchCY = y + 348;
  const dirEarlierCY = y + 391;
  const dirEarlierFlow = renderFlowCY(
    dirX + 14,
    dirEarlierCY,
    [
      { type: 'icon', icon: ICONS.refresh, size: 14, color: theme.accent },
      {
        type: 'text',
        gap: 7,
        text: 'View earlier turns (1–11)',
        size: 12.5,
        weight: 500,
        fill: theme.accentText,
      },
    ],
    theme,
  );

  return `
    ${renderCardFrame('13_T3面包屑菜单与回合目录', x, y, w, h, '13 · Header Breadcrumb, Overflow Menu & Turn Directory', 'BREADCRUMB · ⋯ MENU · DIALOG', theme)}

      ${tx(ix, y + 66, 'A · WIDE BREADCRUMB (HOVERED PARENT) & NARROW COLLAPSED ...', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      ${ringRect(ix, boxY(wCY, 42), iw, 42, 8.5, theme.canvas, theme, 'divider')}
      ${renderMonogram(ix + 10, wCY, 'NM', theme)}
      ${tx(ix + 38, textY(wCY, 13), 'new-multica', { fill: theme.textMuted, size: 13 })}
      ${tx(slash1X, textY(wCY, 13), '/', { fill: theme.textFaint, size: 13 })}
      <rect x="${parentPillX}" y="${boxY(wCY, 26)}" width="${parentPillW}" height="26" rx="5.5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${tx(parentPillX + 8, textY(wCY, 13), parentText, { fill: theme.text, size: 13, weight: 500 })}
      ${tx(slash2X, textY(wCY, 13), '/', { fill: theme.textFaint, size: 13 })}
      ${tx(activeTitleX, textY(wCY, 13), 'Refactor timeline', { fill: theme.text, size: 13, weight: 600 })}
      ${ic(ix + iw - 48, iconY(wCY, 16), 16, theme.textMuted, ICONS.ellipsis)}
      ${ic(ix + iw - 24, iconY(wCY, 16), 16, theme.textMuted, ICONS.panelRight)}

      <!-- Narrow collapsed ... -->
      ${ringRect(ix, boxY(nCY, 42), narrowW, 42, 8.5, theme.canvas, theme, 'divider')}
      ${renderMonogram(ix + 10, nCY, 'NM', theme)}
      ${tx(ix + 38, textY(nCY, 13), 'new-multica', { fill: theme.textMuted, size: 13 })}
      ${tx(slash1X, textY(nCY, 13), '/', { fill: theme.textFaint, size: 13 })}
      <rect x="${parentPillX}" y="${boxY(nCY, 26)}" width="${ellipW}" height="26" rx="5.5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${tx(parentPillX + ellipW / 2, textY(nCY, 13), '...', { fill: theme.text, size: 13, font: MONO, weight: 600, anchor: 'middle' })}
      ${tx(nSlash2X, textY(nCY, 13), '/', { fill: theme.textFaint, size: 13 })}
      ${tx(nActiveX, textY(nCY, 13), 'Refactor assistant…', { fill: theme.text, size: 13, weight: 600 })}
      ${ic(ix + narrowW - 46, iconY(nCY, 16), 16, theme.textMuted, ICONS.ellipsis)}
      ${ic(ix + narrowW - 22, iconY(nCY, 16), 16, theme.textMuted, ICONS.panelRight)}
      ${renderTooltip(parentPillX + ellipW / 2, y + 172, 'Main conversation GUI alignment', theme)}

      ${tx(ix + narrowW + 16, textY(y + 139, 12), 'Shrinks parent to ... first', { fill: theme.textSecondary, size: 12, weight: 600 })}
      ${tx(ix + narrowW + 16, textY(y + 158, 12), 'before clipping active title;', { fill: theme.textMuted, size: 12 })}
      ${tx(ix + narrowW + 16, textY(y + 177, 12), 'clicking returns to parent.', { fill: theme.textMuted, size: 12 })}

      <!-- B · Inline Rename -->
      ${tx(ix, y + 225, 'B · INLINE RENAME (SUBTLE SURFACE · ZERO FOCUS OUTLINE)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      ${ringRect(ix, boxY(rCY, 42), iw, 42, 8.5, theme.canvas, theme, 'divider')}
      ${renderMonogram(ix + 10, rCY, 'NM', theme)}
      ${tx(ix + 38, textY(rCY, 13), 'new-multica', { fill: theme.textMuted, size: 13 })}
      ${tx(slash1X, textY(rCY, 13), '/', { fill: theme.textFaint, size: 13 })}
      ${tx(parentPillX, textY(rCY, 13), renParentText, { fill: theme.textMuted, size: 13 })}
      ${tx(renSlash2X, textY(rCY, 13), '/', { fill: theme.textFaint, size: 13 })}
      <rect x="${renInputX}" y="${boxY(rCY, 28)}" width="232" height="28" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${tx(renInputX + 10, textY(rCY, 13), renText, { fill: theme.text, size: 13, weight: 500 })}
      <line x1="${caretX}" y1="${rCY - 8}" x2="${caretX}" y2="${rCY + 8}" stroke="${theme.text}" stroke-width="1.5"/>
      ${ic(ix + iw - 48, iconY(rCY, 16), 16, theme.textMuted, ICONS.ellipsis)}
      ${ic(ix + iw - 24, iconY(rCY, 16), 16, theme.textMuted, ICONS.panelRight)}

      ${hline(ix, y + 294, ix + iw, theme)}

      <!-- C · Header Overflow Menu + Turn Directory Modal -->
      ${tx(ix, y + 314, 'C · HEADER ⋯ MENU (CONVERSATIONHEADERMENU) & TURN DIRECTORY MODAL', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}

      <!-- Left: Overflow Dropdown Menu (240x262, bottom-aligned with Turn Directory) -->
      ${renderFloatingSurface(ix, y + 326, menuW, 262, 9.5, theme)}
      ${tx(ix + 14, textY(y + 346, 11), 'CURRENT THREAD', { fill: theme.textFaint, size: 11, font: MONO, weight: 600 })}
      ${menuRows
        .map((r) => {
          const activeBg = r.active
            ? `<rect x="${ix + 6}" y="${boxY(r.cy, 30)}" width="${menuW - 12}" height="30" rx="5.5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
            : '';
          const sc = r.shortcut
            ? tx(ix + menuW - 14, textY(r.cy, 11.5), r.shortcut, {
                fill: theme.textFaint,
                size: 11.5,
                font: MONO,
                anchor: 'end',
              })
            : '';
          return `
            ${activeBg}
            ${ic(ix + 14, iconY(r.cy, 14), 14, r.active ? theme.text : theme.textMuted, r.icon)}
            ${tx(ix + 36, textY(r.cy, 13), r.label, { fill: r.active ? theme.text : theme.textSecondary, size: 13, weight: r.active ? 500 : 400 })}
            ${sc}
          `;
        })
        .join('')}
      ${hline(ix + 8, y + 498, ix + menuW - 8, theme)}
      ${ic(ix + 14, iconY(archiveCY, 14), 14, theme.textMuted, ICONS.archive)}
      ${tx(ix + 36, textY(archiveCY, 13), 'Archive conversation', { fill: theme.textSecondary, size: 13 })}
      ${tx(ix + 14, textY(y + 560, 11.5), 'Archived threads show Restore', { fill: theme.textFaint, size: 11.5 })}

      <!-- Right: Turn Directory CommandDialog (exact 262px height parity with Overflow Menu) -->
      ${renderFloatingSurface(dirX, y + 326, dirW, 262, 10, theme)}
      ${ic(dirX + 14, iconY(dirSearchCY, 14), 14, theme.textMuted, ICONS.search)}
      ${tx(dirX + 36, textY(dirSearchCY, 13), 'Search turns in conversation…', { fill: theme.textFaint, size: 13 })}
      ${hline(dirX, y + 370, dirX + dirW, theme)}

      ${dirEarlierFlow.svg}
      ${hline(dirX + 12, y + 410, dirX + dirW - 12, theme)}

      ${dirRows
        .map((r) => {
          const activeBg = r.active
            ? `<rect x="${dirX + 8}" y="${boxY(r.cy, 34)}" width="${dirW - 16}" height="34" rx="6.5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
            : '';
          return `
            ${activeBg}
            ${tx(dirX + 16, textY(r.cy, 12.5), r.label, { fill: r.active ? theme.text : theme.textSecondary, size: 12.5, weight: r.active ? 600 : 400 })}
            ${tx(dirX + dirW - 14, textY(r.cy, 11.5), r.ordinal, { fill: r.active ? theme.textMuted : theme.textFaint, size: 11.5, font: MONO, anchor: 'end' })}
          `;
        })
        .join('')}

      ${hline(dirX, y + 544, dirX + dirW, theme)}
      ${tx(dirX + 14, textY(y + 566, 11.5), '↑↓ Navigate  ·  ↵ Jump to window  ·  Esc Close', { fill: theme.textFaint, size: 11.5, font: MONO })}
    </g>
  `;
}

// ============================================================================
// CARD 14 · ORIGIN DIVIDERS (RESTING VS HOVER), HISTORY WINDOW, SUBAGENT BAR & SIDE
// ============================================================================
export function renderCard14LineageHistoryAndSide(x, y, w, h, theme) {
  const ix = x + 20;
  const iw = w - 40;

  // History Window Bar — single histCY
  const histCY = y + 248;
  const histBtns = renderFlowRightCY(
    ix + iw - 12,
    histCY,
    [
      {
        type: 'btn',
        text: 'Load earlier',
        size: 12,
        weight: 500,
        fill: theme.textSecondary,
        ringKind: 'control',
        bg: theme.canvas,
        h: 26,
        rx: 13,
        padX: 11,
      },
      {
        type: 'btn',
        gap: 7,
        text: 'Load later',
        size: 12,
        weight: 500,
        fill: theme.textSecondary,
        ringKind: 'control',
        bg: theme.canvas,
        h: 26,
        rx: 13,
        padX: 11,
      },
      {
        type: 'btn',
        gap: 7,
        text: 'Back to latest',
        size: 12,
        weight: 600,
        fill: theme.actionText,
        solid: true,
        h: 26,
        rx: 13,
        padX: 12,
      },
    ],
    theme,
  );

  // Read-Only Subagent Bars — single shared barCY for crisp centerline alignment!
  const sb1CY = y + 336;
  const sb1Left = renderFlowCY(
    ix + 40,
    sb1CY,
    [
      { type: 'text', text: 'Claude Sonnet 4.6', size: 13, weight: 600, fill: theme.text },
      { type: 'text', gap: 8, text: 'High', size: 12, fill: theme.textMuted },
      { type: 'text', gap: 7, text: '·', size: 12, fill: theme.textFaint },
      { type: 'text', gap: 7, text: 'Completed · 19s', size: 12, fill: theme.textMuted },
    ],
    theme,
  );
  const sb1Btn = renderFlowRightCY(
    ix + iw - 12,
    sb1CY,
    [
      {
        type: 'btn',
        icon: ICONS.arrowUpLeft,
        iconSize: 14,
        iconColor: theme.textSecondary,
        text: 'Open parent',
        size: 12.5,
        weight: 500,
        fill: theme.text,
        ringKind: 'control',
        bg: theme.canvas,
        h: 28,
        rx: 6.5,
        padX: 10,
      },
    ],
    theme,
  );

  const sb2CY = y + 390;
  const sb2Left = renderFlowCY(
    ix + 40,
    sb2CY,
    [
      { type: 'text', text: 'GPT-5.4 Codex', size: 13, weight: 600, fill: theme.text },
      { type: 'text', gap: 8, text: 'xHigh', size: 12, fill: theme.textMuted },
      { type: 'text', gap: 7, text: '·', size: 12, fill: theme.textFaint },
      { type: 'text', gap: 7, text: 'Working · 14s', size: 12, weight: 500, fill: theme.accent },
    ],
    theme,
  );
  const sb2Btn = renderFlowRightCY(
    ix + iw - 12,
    sb2CY,
    [
      {
        type: 'btn',
        icon: ICONS.arrowUpLeft,
        iconSize: 14,
        iconColor: theme.textSecondary,
        text: 'Open parent',
        size: 12.5,
        weight: 500,
        fill: theme.text,
        ringKind: 'control',
        bg: theme.canvas,
        h: 28,
        rx: 6.5,
        padX: 10,
      },
    ],
    theme,
  );

  // Side Conversation header — single sideHdrCY
  const sideHdrCY = y + 477;
  const sideHdrFlow = renderFlowCY(
    ix + 14,
    sideHdrCY,
    [
      { type: 'icon', icon: ICONS.arrowLeft, size: 14, color: theme.textMuted },
      {
        type: 'text',
        gap: 8,
        text: 'Side · Discuss ring-shadow fallback',
        size: 13,
        weight: 600,
        fill: theme.text,
      },
    ],
    theme,
  );

  const sideUserMsg = 'Should dark mode match #0e1117?';
  const sideBubbleW = Math.round(measureText(sideUserMsg, 13.5, 400, false) + 28);
  const sideBubbleX = ix + iw - 14 - sideBubbleW;

  return `
    ${renderCardFrame('14_流内来源胶囊历史窗口与旁支流', x, y, w, h, '14 · Origin Dividers, History Window, Subagent Bar & Side', 'RESTING · HOVER · SIDE', theme)}

      <!-- A · In-Stream Origin Dividers (Resting = NO bg/border; Hovered = subtle pill!) -->
      ${tx(ix, y + 66, 'A · IN-STREAM ORIGIN DIVIDERS (NO BG/BORDER AT REST · PILL ON HOVER)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      ${renderCenteredOriginDivider(ix, y + 92, iw, ICONS.gitFork, theme.textMuted, 'Forked from', 'Main conversation GUI alignment', theme, false)}
      ${renderCenteredOriginDivider(ix, y + 130, iw, ICONS.bot, theme.text, 'Subagent of', 'Main conversation GUI alignment', theme, true)}
      ${renderCenteredOriginDivider(ix, y + 168, iw, ICONS.messageSquare, theme.textMuted, 'Context from', 'Main conversation GUI alignment', theme, false)}

      ${hline(ix, y + 198, ix + iw, theme)}

      <!-- B · Detached History Window Bar -->
      ${tx(ix, y + 218, 'B · DETACHED HISTORY WINDOW BAR (EARLIER / LATER / BACK TO LATEST)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      ${ringRect(ix, boxY(histCY, 40), iw, 40, 8.5, theme.sidebar, theme, 'divider')}
      ${tx(ix + 14, textY(histCY, 12.5), 'Viewing turns 12–24', { fill: theme.textMuted, size: 12.5, font: MONO })}
      ${histBtns.svg}

      ${hline(ix, y + 284, ix + iw, theme)}

      <!-- C · Read-Only Subagent Bar (perfect horizontal centerline alignment!) -->
      ${tx(ix, y + 304, 'C · READ-ONLY SUBAGENT BAR (REPLACES COMPOSER FOR NATIVE SUBAGENTS)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}

      ${ringRect(ix, boxY(sb1CY, 44), iw, 44, 10, theme.composerInner, theme, 'control')}
      ${claudeLogo(ix + 14, iconY(sb1CY, 16), 16, theme.claude)}
      ${sb1Left.svg}
      ${sb1Btn.svg}

      ${ringRect(ix, boxY(sb2CY, 44), iw, 44, 10, theme.composerInner, theme, 'control')}
      ${openaiLogo(ix + 14, iconY(sb2CY, 16), 16, theme.openai)}
      ${sb2Left.svg}
      ${sb2Btn.svg}

      ${hline(ix, y + 428, ix + iw, theme)}

      <!-- D · Side Conversation Panel (13.5px user bubble, 14px reply prose, 14px bottom pad) -->
      ${tx(ix, y + 446, 'D · SIDE CONVERSATION PANEL (BACK HEADER + QUOTED EXCERPT + MINI STREAM)', { fill: theme.textFaint, size: 11, weight: 600, font: MONO })}
      ${ringRect(ix, y + 458, iw, 150, 9.5, theme.sidebar, theme, 'divider')}
      ${sideHdrFlow.svg}
      ${tx(ix + iw - 14, textY(sideHdrCY, 11.5), 'Side tab', { fill: theme.textFaint, size: 11.5, font: MONO, anchor: 'end' })}
      ${hline(ix, y + 496, ix + iw, theme)}

      <line x1="${ix + 14}" y1="${y + 506}" x2="${ix + 14}" y2="${y + 526}" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="2" stroke-linecap="round"/>
      ${tx(ix + 25, textY(y + 516, 12.5), '"Reply code blocks use subtle surface contrast so answers stay scannable"', { fill: theme.textMuted, size: 12.5 })}

      <rect x="${sideBubbleX}" y="${y + 534}" width="${sideBubbleW}" height="32" rx="8.5" fill="${theme.bubbleBg}"/>
      ${tx(sideBubbleX + 14, textY(y + 550, 13.5), sideUserMsg, { fill: theme.text, size: 13.5 })}
      ${tx(ix + 14, textY(y + 585, 14), 'Yes — matches --baton-surface-code in tokens.css.', { fill: theme.textSecondary, size: 14 })}
    </g>
  `;
}
