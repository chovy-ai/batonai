import { batonIcon } from './baton-icons-svg.mjs';

function renderBrandInBox(x, y, size, color, provider, helpers) {
  if (provider === 'claude') {
    return helpers.claudeBrandIcon(x, y, size);
  }
  if (provider === 'openai') {
    return helpers.openaiBrandIcon(x, y, size, color);
  }
  if (provider === 'antigravity') {
    return helpers.antigravityBrandIcon(x, y, size, color);
  }
  return '';
}

function renderCard01ForkEntries(x, y, w, h, theme, helpers) {
  const { text, icon, MONO, renderPanelSurface } = helpers;
  const isDark = theme.slug === 'dark';
  const accentSoft = isDark ? 'rgba(99,144,255,0.14)' : 'rgba(37,99,235,0.09)';
  const accentText = isDark ? '#7aa8ff' : '#1d4ed8';
  const warnBg = isDark ? 'rgba(239,68,68,0.14)' : 'rgba(220,38,38,0.08)';
  const warnText = isDark ? '#fca5a5' : '#b91c1c';

  const aX = x + 16;
  const aY = y + 52;
  const aW = w - 32;
  const aH = 128;

  const menuCardX = x + 16;
  const menuCardY = aY + aH + 14;
  const menuCardW = 304;
  const menuCardH = h - (menuCardY - y) - 16;

  const ruleCardX = menuCardX + menuCardW + 12;
  const ruleCardY = menuCardY;
  const ruleCardW = x + w - 16 - ruleCardX;
  const ruleCardH = menuCardH;

  const menuX = menuCardX + 104;
  const menuY = menuCardY + 48;
  const menuW = 186;
  const menuH = 136;

  const menuRows = [
    { label: 'Turn directory', iconName: 'List', active: false },
    { label: 'Fork conversation', iconName: 'GitFork', active: true },
    { label: 'Compact context', iconName: 'Layers', active: false },
    { label: 'Rename conversation', iconName: 'Pencil', active: false },
    { sep: true },
    { label: 'Archive conversation', iconName: 'Inbox', active: false },
  ];

  let curY = menuY + 6;
  const menuRowsSvg = menuRows
    .map((row) => {
      if (row.sep) {
        const ly = curY + 3;
        curY += 7;
        return `<line x1="${menuX + 6}" y1="${ly}" x2="${menuX + menuW - 6}" y2="${ly}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>`;
      }
      const ry = curY;
      curY += 24;
      const bg = row.active
        ? `<rect x="${menuX + 5}" y="${ry}" width="${menuW - 10}" height="22" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      const fg = row.active ? theme.text : theme.textMuted;
      return `${bg}
        ${icon(menuX + 13, ry + 4.5, 13, fg, batonIcon(row.iconName))}
        ${text(menuX + 33, ry + 14.5, row.label, { fill: theme.text, size: 11, weight: row.active ? 500 : 400 })}`;
    })
    .join('\n');

  const rules = [
    ['Eligibility', 'Completed turns only (turn.status = completed)'],
    ['Whole thread', 'Header menu available when idle with ≥ 1 turn'],
    ['Local snapshot', 'Copies turns, messages & events in local tx'],
    ['Source safe', 'Deleting source thread leaves fork intact'],
    ['Adapter diff', 'Codex: thread/fork · Claude: lazy fork on 1st send'],
  ];

  const rulesSvg = rules
    .map(([k, v], idx) => {
      const ry = ruleCardY + 38 + idx * 33;
      return `<g>
        ${text(ruleCardX + 12, ry, k, { fill: theme.text, size: 10, weight: 600 })}
        ${text(ruleCardX + 12, ry + 13, v, { fill: theme.textMuted, size: 9.5 })}
      </g>`;
    })
    .join('\n');

  return `<g id="v25_分叉01_入口与状态_${theme.slug}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(x + 16, y + 25, '01 · Fork Entry Points (Turn Action Bar & Header Menu)', { fill: theme.text, size: 12.5, weight: 600 })}
    <line x1="${x}" y1="${y + 38}" x2="${x + w}" y2="${y + 38}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    <!-- Entry A: Turn-level fork -->
    <rect x="${aX}" y="${aY}" width="${aW}" height="${aH}" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(aX + 12, aY + 18, 'ENTRY A · TURN ACTION BAR (ConversationMessageActions + ConversationForkAction)', { fill: theme.textMuted, size: 9, weight: 600, font: MONO })}
    ${text(aX + 12, aY + 38, 'Updated the token validator to reject expired session tickets. All 18 tests pass.', { fill: theme.text, size: 11.5 })}

    <!-- Action row -->
    <g transform="translate(${aX + 12} ${aY + 68})">
      <rect x="0" y="0" width="22" height="22" rx="6" fill="none"/>
      ${icon(4, 4, 14, theme.textMuted, batonIcon('Copy'))}
      <rect x="26" y="0" width="22" height="22" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${icon(30, 4, 14, theme.text, batonIcon('GitFork'))}
      ${text(56, 14.5, '14:32', { fill: theme.textMuted, size: 10, font: MONO })}

      <!-- Tooltip above GitFork with pointer caret locked to GitFork center -->
      <rect x="0" y="-23" width="104" height="19" rx="5" fill="${isDark ? '#272c3a' : '#18181b'}"/>
      <polygon points="33,-4 41,-4 37,0" fill="${isDark ? '#272c3a' : '#18181b'}"/>
      ${text(52, -10.5, 'Fork from this turn', { fill: '#f8fafc', size: 9.5, weight: 500, anchor: 'middle' })}
    </g>

    <!-- Fork button states strip -->
    <g transform="translate(${aX + 12} ${aY + 98})">
      <rect x="0" y="0" width="104" height="20" rx="6" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${icon(7, 4, 12, theme.textMuted, batonIcon('GitFork'))}
      ${text(24, 13.5, 'Idle · Ready', { fill: theme.textMuted, size: 9.5 })}

      <rect x="112" y="0" width="128" height="20" rx="6" fill="${accentSoft}"/>
      ${icon(119, 4, 12, accentText, batonIcon('LoaderCircle'))}
      ${text(136, 13.5, 'Busy · Forking…', { fill: accentText, size: 9.5, weight: 500 })}

      <rect x="248" y="0" width="324" height="20" rx="6" fill="${warnBg}"/>
      ${icon(255, 4, 12, warnText, batonIcon('CircleAlert'))}
      ${text(272, 13.5, 'Error (role="alert"): Fork timed out — retry from turn', { fill: warnText, size: 9.5, weight: 500 })}
    </g>

    <!-- Entry B: Header menu -->
    <rect x="${menuCardX}" y="${menuCardY}" width="${menuCardW}" height="${menuCardH}" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(menuCardX + 12, menuCardY + 18, 'ENTRY B · HEADER MENU (WHOLE THREAD)', { fill: theme.textMuted, size: 9, weight: 600, font: MONO })}
    <rect x="${menuCardX + 10}" y="${menuCardY + 26}" width="${menuCardW - 20}" height="28" rx="7" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(menuCardX + 20, menuCardY + 43.5, 'new-multica / Auth refactor', { fill: theme.text, size: 10.5, weight: 500 })}
    <rect x="${menuCardX + menuCardW - 58}" y="${menuCardY + 29}" width="22" height="22" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${icon(menuCardX + menuCardW - 54, menuCardY + 33, 14, theme.text, batonIcon('Ellipsis'))}
    ${icon(menuCardX + menuCardW - 30, menuCardY + 33, 14, theme.textMuted, batonIcon('PanelRightOpen'))}

    ${renderPanelSurface(menuX, menuY, menuW, menuH, 9, theme, 'md')}
    ${menuRowsSvg}

    <!-- Fork rules card -->
    <rect x="${ruleCardX}" y="${ruleCardY}" width="${ruleCardW}" height="${ruleCardH}" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(ruleCardX + 12, ruleCardY + 18, 'FORK LIFECYCLE CONTRACT', { fill: theme.textMuted, size: 9, weight: 600, font: MONO })}
    ${rulesSvg}
  </g>`;
}

function renderCard02ForkedProvenance(x, y, w, h, theme, helpers) {
  const { text, icon, MONO } = helpers;
  const isDark = theme.slug === 'dark';
  const linkColor = isDark ? '#7aa8ff' : '#2563eb';
  const chipBg = isDark ? '#1c2230' : '#f4f4f5';
  const bubbleBg = isDark ? '#1a1f2a' : '#f3f4f6';
  const badgeBg = isDark ? 'rgba(99,144,255,0.14)' : 'rgba(37,99,235,0.08)';

  const paneX = x + 16;
  const paneY = y + 52;
  const paneW = w - 32;
  const paneH = h - 68;

  const ctxY = paneY + 36;
  const delY = ctxY + 34;
  const bodyY = delY + 42;

  return `<g id="v25_分叉02_来源上下文与分支流_${theme.slug}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(x + 16, y + 25, '02 · Forked Conversation Provenance & Context Bar', { fill: theme.text, size: 12.5, weight: 600 })}
    <line x1="${x}" y1="${y + 38}" x2="${x + w}" y2="${y + 38}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    <rect x="${paneX}" y="${paneY}" width="${paneW}" height="${paneH}" rx="10" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>

    <!-- ConversationDetailHeader -->
    <rect x="${paneX}" y="${paneY}" width="${paneW}" height="36" rx="10" fill="${theme.canvas}"/>
    <line x1="${paneX}" y1="${ctxY}" x2="${paneX + paneW}" y2="${ctxY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${paneX + 12}" y="${paneY + 9}" width="18" height="18" rx="4.5" fill="${isDark ? '#1f2937' : '#e0f2fe'}"/>
    ${text(paneX + 21, paneY + 21.2, 'NM', { fill: isDark ? '#93c5fd' : '#0369a1', size: 8.5, weight: 700, font: MONO, anchor: 'middle' })}
    ${text(paneX + 38, paneY + 22, 'new-multica', { fill: theme.textMuted, size: 11.5 })}
    ${text(paneX + 111, paneY + 22, '/', { fill: theme.textMuted, size: 11.5, opacity: '0.5' })}
    ${text(paneX + 121, paneY + 22, 'Auth middleware refactor (try OAuth2 PKCE)', { fill: theme.text, size: 11.5, weight: 500 })}
    ${icon(paneX + paneW - 50, paneY + 11, 14, theme.textMuted, batonIcon('Ellipsis'))}
    ${icon(paneX + paneW - 26, paneY + 11, 14, theme.textMuted, batonIcon('PanelRightOpen'))}

    <!-- ConversationHistoryToolbar: Fork provenance bar -->
    <rect x="${paneX + 1}" y="${ctxY}" width="${paneW - 2}" height="32" fill="${theme.sidebar}"/>
    <line x1="${paneX}" y1="${ctxY + 32}" x2="${paneX + paneW}" y2="${ctxY + 32}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${icon(paneX + 12, ctxY + 10, 12, theme.textMuted, batonIcon('GitFork'))}
    ${text(paneX + 29, ctxY + 19.5, 'Forked from an existing turn', { fill: theme.textMuted, size: 10.5 })}
    ${text(paneX + 186, ctxY + 19.5, 'Open source', { fill: linkColor, size: 10.5, weight: 500 })}
    <rect x="${paneX + paneW - 102}" y="${ctxY + 6}" width="90" height="20" rx="5" fill="${chipBg}"/>
    ${text(paneX + paneW - 57, ctxY + 19, 'Load earlier', { fill: theme.textMuted, size: 10, weight: 500, anchor: 'middle' })}

    <!-- Variant B: Delegation provenance strip -->
    <rect x="${paneX + 10}" y="${delY + 4}" width="${paneW - 20}" height="28" rx="6" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1" stroke-dasharray="3 2"/>
    ${icon(paneX + 20, delY + 12, 12, theme.textMuted, batonIcon('GitFork'))}
    ${text(paneX + 37, delY + 21.5, 'Delegated from: Refactor auth middleware', { fill: theme.textMuted, size: 10 })}
    ${text(paneX + 252, delY + 21.5, 'Open parent', { fill: linkColor, size: 10, weight: 500 })}
    <rect x="${paneX + paneW - 114}" y="${delY + 8}" width="94" height="20" rx="5" fill="${chipBg}"/>
    ${text(paneX + paneW - 67, delY + 21, 'Back to latest', { fill: theme.textMuted, size: 9.5, weight: 500, anchor: 'middle' })}

    <!-- Copied history preview -->
    <rect x="${paneX + 24}" y="${bodyY}" width="${paneW - 48}" height="44" rx="8" fill="${theme.sidebar}" fill-opacity="0.7" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(paneX + 36, bodyY + 17, 'Turn 1 – Turn 3 (copied snapshot from source conversation)', { fill: theme.textMuted, size: 10, weight: 500 })}
    ${text(paneX + 36, bodyY + 33, 'Preserved locally with renumbered seq 1..42 · independent of source edits or deletion', { fill: theme.textMuted, size: 9.5, opacity: '0.82' })}

    <!-- Branch divider -->
    <line x1="${paneX + 24}" y1="${bodyY + 62}" x2="${paneX + 200}" y2="${bodyY + 62}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${paneX + 208}" y="${bodyY + 52}" width="184" height="20" rx="10" fill="${badgeBg}"/>
    ${icon(paneX + 218, bodyY + 56, 12, linkColor, batonIcon('GitFork'))}
    ${text(paneX + 235, bodyY + 65.5, 'Forked at Turn 3 · New branch', { fill: linkColor, size: 10, weight: 500 })}
    <line x1="${paneX + 400}" y1="${bodyY + 62}" x2="${paneX + paneW - 24}" y2="${bodyY + 62}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    <!-- New diverged turn -->
    <rect x="${paneX + 198}" y="${bodyY + 84}" width="${paneW - 222}" height="32" rx="10" fill="${bubbleBg}"/>
    ${text(paneX + 212, bodyY + 104, 'Instead of HMAC cookies, switch this branch to OAuth2 PKCE.', { fill: theme.text, size: 11 })}

    ${text(paneX + 24, bodyY + 136, 'Sure — keeping the shared session store from Turn 3, I will replace the cookie', { fill: theme.text, size: 11 })}
    ${text(paneX + 24, bodyY + 153, 'handshake with PKCE verifier storage without touching your original thread.', { fill: theme.text, size: 11 })}

    <!-- Footer indicator -->
    <g transform="translate(${paneX + 24} ${bodyY + 168})">
      ${icon(0, 0, 12, theme.textMuted, batonIcon('Copy'))}
      ${icon(20, 0, 12, theme.textMuted, batonIcon('GitFork'))}
      ${text(40, 10, '14:36 · Same provider (Claude Code), independent native session ID', { fill: theme.textMuted, size: 9.5, font: MONO })}
    </g>
  </g>`;
}

function renderCard03MidConversationModelSwitch(x, y, w, h, theme, helpers) {
  const { text, icon, MONO, renderPanelSurface, renderComposerTrayRect, renderComposerCardRect } =
    helpers;
  const isDark = theme.slug === 'dark';
  const accentBg = isDark ? 'rgba(99,144,255,0.14)' : 'rgba(37,99,235,0.08)';
  const accentText = isDark ? '#7aa8ff' : '#1d4ed8';
  const warnText = isDark ? '#fca5a5' : '#b91c1c';
  const pillBg = isDark ? '#252b39' : '#f4f4f5';

  const popX = x + 46;
  const popY = y + 66;
  const popW = 540;
  const popH = 236;
  const railW = 42;
  const midX = popX + railW;
  const midW = 318;
  const rightX = midX + midW;
  const rightW = popW - railW - midW;
  const footerY = popY + popH - 36;

  const claudeModels = [
    { label: 'Default model', sub: 'Sonnet 4.6', shortcut: '⌘1', active: false },
    { label: 'Claude Opus 4.6', sub: '', shortcut: '⌘2', active: true },
    { label: 'Claude Sonnet 4.6', sub: '', shortcut: '⌘3', active: false },
    { label: 'Claude Haiku 4.5', sub: '', shortcut: '⌘4', active: false },
  ];

  const modelsSvg = claudeModels
    .map((m, idx) => {
      const ry = popY + 42 + idx * 31;
      const bg = m.active
        ? `<rect x="${midX + 6}" y="${ry}" width="${midW - 12}" height="28" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `${bg}
        ${renderBrandInBox(midX + 14, ry + 6.5, 15, theme.text, 'claude', helpers)}
        ${text(midX + 36, ry + 17.5, m.label, { fill: theme.text, size: 11.5, weight: m.active ? 600 : 400 })}
        ${m.sub ? text(midX + 126, ry + 17.5, m.sub, { fill: theme.textMuted, size: 10 }) : ''}
        ${m.active ? icon(midX + midW - 52, ry + 8, 12, theme.text, batonIcon('Check')) : ''}
        ${text(midX + midW - 14, ry + 17.5, m.shortcut, { fill: theme.textMuted, size: 9.5, font: MONO, anchor: 'end' })}`;
    })
    .join('\n');

  const efforts = [
    { label: 'Low', active: false },
    { label: 'Medium', active: false },
    { label: 'High (default)', active: false },
    { label: 'Extra High', active: true },
    { label: 'Max', active: false },
  ];

  const effortsSvg = efforts
    .map((e, idx) => {
      const ey = popY + 30 + idx * 21;
      const bg = e.active
        ? `<rect x="${rightX + 8}" y="${ey - 3}" width="${rightW - 16}" height="20" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `${bg}
        ${text(rightX + 14, ey + 10.5, e.label, { fill: e.active ? theme.text : theme.textMuted, size: 10.5, weight: e.active ? 600 : 400 })}
        ${e.active ? icon(rightX + rightW - 26, ey + 1, 12, theme.text, batonIcon('Check')) : ''}`;
    })
    .join('\n');

  const compY = popY + popH + 10;
  const edgeY = compY + 46;

  return `<g id="v25_改模型03_会话内切模型_${theme.slug}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(x + 16, y + 25, '03 · Switching Model Mid-Conversation (Active Session · Provider Locked)', { fill: theme.text, size: 12.5, weight: 600 })}
    <line x1="${x}" y1="${y + 38}" x2="${x + w}" y2="${y + 38}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(x + 16, y + 55, 'Active sessions lock the left rail to the owning provider (targets = [provider]); model, effort & tier remain switchable.', { fill: theme.textMuted, size: 10 })}

    <!-- Model Popover -->
    ${renderPanelSurface(popX, popY, popW, popH, 10, theme, 'lg')}

    <!-- Locked Single-Provider Left Rail -->
    <line x1="${midX}" y1="${popY}" x2="${midX}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${popX + 7}" y="${popY + 8}" width="28" height="28" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${renderBrandInBox(popX + 13, popY + 14, 16, theme.text, 'claude', helpers)}
    <rect x="${popX + 10}" y="${popY + 44}" width="22" height="22" rx="6" fill="none" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1" stroke-dasharray="2 2"/>
    ${icon(popX + 15, popY + 49, 12, theme.textMuted, batonIcon('Lock'))}

    <!-- Middle Search + Models -->
    <line x1="${midX}" y1="${popY + 34}" x2="${rightX}" y2="${popY + 34}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${icon(midX + 12, popY + 11, 13, theme.textMuted, batonIcon('Search'))}
    ${text(midX + 31, popY + 21, 'Search models...', { fill: theme.textMuted, size: 11 })}
    ${modelsSvg}
    ${text(midX + 16, footerY - 12, 'Show more models', { fill: theme.textMuted, size: 10, weight: 500 })}

    <!-- Right Tuning Column -->
    <line x1="${rightX}" y1="${popY}" x2="${rightX}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(rightX + 14, popY + 19, 'Reasoning', { fill: theme.textMuted, size: 10, weight: 600 })}
    ${effortsSvg}
    <line x1="${rightX + 10}" y1="${popY + 140}" x2="${popX + popW - 10}" y2="${popY + 140}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(rightX + 14, popY + 155, 'Context window', { fill: theme.textMuted, size: 10, weight: 600 })}
    <rect x="${rightX + 8}" y="${popY + 161}" width="${rightW - 16}" height="19" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${text(rightX + 14, popY + 174, 'Standard · 200K', { fill: theme.text, size: 10, weight: 600 })}
    ${text(rightX + 14, popY + 192, 'Extended · 1M', { fill: theme.textMuted, size: 10 })}

    <!-- Footer: Service Tier + Running-Disabled Permission -->
    <line x1="${popX}" y1="${footerY}" x2="${popX + popW}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${popX + 10}" y="${footerY + 7}" width="108" height="22" rx="6" fill="${theme.secondary}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${popX + 12}" y="${footerY + 9}" width="54" height="18" rx="4.5" fill="#ffffff" fill-opacity="${isDark ? '0.11' : '1'}"/>
    ${text(popX + 39, footerY + 21, 'Default', { fill: theme.text, size: 10, weight: 500, anchor: 'middle' })}
    ${text(popX + 91, footerY + 21, 'Fast', { fill: theme.textMuted, size: 10, anchor: 'middle' })}

    <g opacity="0.52">
      <rect x="${popX + popW - 156}" y="${footerY + 7}" width="146" height="22" rx="6" fill="${pillBg}"/>
      ${icon(popX + popW - 148, footerY + 12, 12, theme.textMuted, batonIcon('Bot'))}
      ${text(popX + popW - 131, footerY + 21, 'Auto-edit (running)', { fill: theme.textMuted, size: 10 })}
    </g>

    <!-- Composer Trigger Strip showing newly switched model -->
    ${renderComposerTrayRect(popX - 4, compY - 4, popW + 8, 42, 13, theme)}
    ${renderComposerCardRect(popX, compY, popW, 34, 10, theme)}
    ${icon(popX + 12, compY + 10, 14, theme.textMuted, batonIcon('Plus'))}
    <rect x="${popX + 34}" y="${compY + 5}" width="212" height="24" rx="7" fill="${accentBg}"/>
    ${renderBrandInBox(popX + 42, compY + 10, 14, theme.text, 'claude', helpers)}
    ${text(popX + 62, compY + 20.5, 'Claude Opus 4.6', { fill: theme.text, size: 11, weight: 600 })}
    ${text(popX + 168, compY + 20.5, 'Extra High', { fill: accentText, size: 10.5 })}
    ${text(popX + 258, compY + 20.5, 'Applies to next turn without resetting thread', { fill: theme.textMuted, size: 10 })}

    <!-- Edge States Row -->
    <rect x="${x + 16}" y="${edgeY}" width="294" height="72" rx="9" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(x + 28, edgeY + 18, 'EDGE A · NO ADJUSTABLE EFFORT (Haiku / ACP)', { fill: theme.textMuted, size: 9, weight: 600, font: MONO })}
    <rect x="${x + 28}" y="${edgeY + 28}" width="270" height="32" rx="6" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(x + 38, edgeY + 48, 'No adjustable reasoning effort', { fill: theme.textMuted, size: 10.5 })}

    <rect x="${x + 322}" y="${edgeY}" width="${w - 338}" height="72" rx="9" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(x + 334, edgeY + 18, 'EDGE B · CATALOG FETCH ERROR (ComposerFeedback)', { fill: theme.textMuted, size: 9, weight: 600, font: MONO })}
    <rect x="${x + 334}" y="${edgeY + 28}" width="${w - 362}" height="32" rx="6" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${icon(x + 344, edgeY + 38, 12, warnText, batonIcon('CircleAlert'))}
    ${text(x + 361, edgeY + 48, 'Failed to load models', { fill: warnText, size: 10 })}
    <rect x="${x + w - 134}" y="${edgeY + 34}" width="98" height="20" rx="5" fill="${pillBg}"/>
    ${text(x + w - 85, edgeY + 47, 'Retry loading', { fill: theme.text, size: 9.5, weight: 500, anchor: 'middle' })}
  </g>`;
}

function renderCard04ProviderSwitchAndStates(x, y, w, h, theme, helpers) {
  const { text, icon, MONO, renderPanelSurface } = helpers;
  const isDark = theme.slug === 'dark';
  const warnBg = isDark ? 'rgba(245,158,11,0.14)' : 'rgba(245,158,11,0.10)';
  const warnBorder = isDark ? 'rgba(245,158,11,0.34)' : 'rgba(217,119,6,0.30)';
  const warnText = isDark ? '#fcd34d' : '#b45309';
  const pillBg = isDark ? '#252b39' : '#f4f4f5';

  const popX = x + 46;
  const popY = y + 66;
  const popW = 540;
  const popH = 216;
  const railW = 42;
  const midX = popX + railW;
  const midW = 318;
  const rightX = midX + midW;
  const rightW = popW - railW - midW;
  const footerY = popY + popH - 36;

  const codexModels = [
    { label: 'Default model', sub: 'GPT-5.4', shortcut: '⌘1', active: false },
    { label: 'GPT-5.4', sub: '', shortcut: '⌘2', active: true },
    { label: 'GPT-5.3-Codex', sub: '', shortcut: '⌘3', active: false },
    { label: 'o4-mini', sub: '', shortcut: '⌘4', active: false },
  ];

  const codexSvg = codexModels
    .map((m, idx) => {
      const ry = popY + 42 + idx * 32;
      const bg = m.active
        ? `<rect x="${midX + 6}" y="${ry}" width="${midW - 12}" height="28" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `${bg}
        ${renderBrandInBox(midX + 14, ry + 6.5, 15, theme.text, 'openai', helpers)}
        ${text(midX + 36, ry + 17.5, m.label, { fill: theme.text, size: 11.5, weight: m.active ? 600 : 400 })}
        ${m.sub ? text(midX + 126, ry + 17.5, m.sub, { fill: theme.textMuted, size: 10 }) : ''}
        ${m.active ? icon(midX + midW - 52, ry + 8, 12, theme.text, batonIcon('Check')) : ''}
        ${text(midX + midW - 14, ry + 17.5, m.shortcut, { fill: theme.textMuted, size: 9.5, font: MONO, anchor: 'end' })}`;
    })
    .join('\n');

  const codexEfforts = [
    { label: 'Minimal', active: false },
    { label: 'Low', active: false },
    { label: 'Medium', active: false },
    { label: 'High (default)', active: true },
    { label: 'Extra High', active: false },
  ];

  const codexEffortsSvg = codexEfforts
    .map((e, idx) => {
      const ey = popY + 32 + idx * 24;
      const bg = e.active
        ? `<rect x="${rightX + 8}" y="${ey - 3}" width="${rightW - 16}" height="21" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `${bg}
        ${text(rightX + 14, ey + 11, e.label, { fill: e.active ? theme.text : theme.textMuted, size: 10.5, weight: e.active ? 600 : 400 })}
        ${e.active ? icon(rightX + rightW - 26, ey + 1.5, 12, theme.text, batonIcon('Check')) : ''}`;
    })
    .join('\n');

  const bottomY = popY + popH + 16;
  const bottomH = h - (bottomY - y) - 16;
  const leftW = 294;
  const rightCardX = x + 16 + leftW + 12;
  const rightCardW = x + w - 16 - rightCardX;

  return `<g id="v25_Provider04_多Provider切换与降级_${theme.slug}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(x + 16, y + 25, '04 · Multi-Provider Switcher (New Draft) & Unavailable States', { fill: theme.text, size: 12.5, weight: 600 })}
    <line x1="${x}" y1="${y + 38}" x2="${x + w}" y2="${y + 38}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(x + 16, y + 55, 'In new drafts (isDraft = true), the left rail lists installed providers (Claude · Codex · Antigravity) with per-provider tiers.', { fill: theme.textMuted, size: 10 })}

    <!-- Codex Selected Popover -->
    ${renderPanelSurface(popX, popY, popW, popH, 10, theme, 'lg')}

    <!-- 3-Provider Left Rail (Codex active) -->
    <line x1="${midX}" y1="${popY}" x2="${midX}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <g opacity="0.65">${renderBrandInBox(popX + 13, popY + 14, 16, theme.textMuted, 'claude', helpers)}</g>
    <rect x="${popX + 7}" y="${popY + 42}" width="28" height="28" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${renderBrandInBox(popX + 13, popY + 48, 16, theme.text, 'openai', helpers)}
    <g opacity="0.65">${renderBrandInBox(popX + 13, popY + 82, 16, theme.textMuted, 'antigravity', helpers)}</g>

    <!-- Middle Search + Codex Models -->
    <line x1="${midX}" y1="${popY + 34}" x2="${rightX}" y2="${popY + 34}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${icon(midX + 12, popY + 11, 13, theme.textMuted, batonIcon('Search'))}
    ${text(midX + 31, popY + 21, 'Search models...', { fill: theme.textMuted, size: 11 })}
    ${codexSvg}

    <!-- Right Tuning Column (Codex efforts only) -->
    <line x1="${rightX}" y1="${popY}" x2="${rightX}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(rightX + 14, popY + 19, 'Reasoning', { fill: theme.textMuted, size: 10, weight: 600 })}
    ${codexEffortsSvg}

    <!-- Footer: Codex Service Tiers (Default / Flex / Priority) + Permission -->
    <line x1="${popX}" y1="${footerY}" x2="${popX + popW}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${popX + 10}" y="${footerY + 7}" width="162" height="22" rx="6" fill="${theme.secondary}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${popX + 12}" y="${footerY + 9}" width="52" height="18" rx="4.5" fill="#ffffff" fill-opacity="${isDark ? '0.11' : '1'}"/>
    ${text(popX + 38, footerY + 21, 'Default', { fill: theme.text, size: 10, weight: 500, anchor: 'middle' })}
    ${text(popX + 86, footerY + 21, 'Flex', { fill: theme.textMuted, size: 10, anchor: 'middle' })}
    ${text(popX + 138, footerY + 21, 'Priority', { fill: theme.textMuted, size: 10, anchor: 'middle' })}

    <rect x="${popX + popW - 102}" y="${footerY + 7}" width="92" height="22" rx="6" fill="${pillBg}"/>
    ${icon(popX + popW - 94, footerY + 12, 12, theme.text, batonIcon('ShieldCheck'))}
    ${text(popX + popW - 77, footerY + 21, 'Default', { fill: theme.text, size: 10, weight: 500 })}
    ${icon(popX + popW - 26, footerY + 12, 12, theme.textMuted, batonIcon('ChevronDown'))}

    <!-- Bottom Left: Antigravity ACP Provider & Filter Badge -->
    <rect x="${x + 16}" y="${bottomY}" width="${leftW}" height="${bottomH}" rx="9" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(x + 28, bottomY + 18, 'ANTIGRAVITY ACP PROVIDER + SIDEBAR FILTER', { fill: theme.textMuted, size: 9, weight: 600, font: MONO })}
    <rect x="${x + 28}" y="${bottomY + 28}" width="${leftW - 24}" height="46" rx="7" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${x + 36}" y="${bottomY + 37}" width="26" height="26" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${renderBrandInBox(x + 41, bottomY + 42, 16, theme.text, 'antigravity', helpers)}
    ${text(x + 70, bottomY + 48, 'Antigravity · Gemini 3.1 Pro', { fill: theme.text, size: 11, weight: 600 })}
    ${text(x + 70, bottomY + 63, 'ACP provider · sidebar badge + filter chip', { fill: theme.textMuted, size: 9.5 })}

    <!-- Filter chips preview -->
    <g transform="translate(${x + 28} ${bottomY + 84})">
      <rect x="0" y="0" width="38" height="22" rx="6" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${text(19, 14.5, 'All', { fill: theme.textMuted, size: 9.5, anchor: 'middle' })}
      <rect x="44" y="0" width="54" height="22" rx="6" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${text(71, 14.5, 'Claude', { fill: theme.textMuted, size: 9.5, anchor: 'middle' })}
      <rect x="104" y="0" width="50" height="22" rx="6" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${text(129, 14.5, 'Codex', { fill: theme.textMuted, size: 9.5, anchor: 'middle' })}
      <rect x="160" y="0" width="110" height="22" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      ${renderBrandInBox(168, 4.5, 13, theme.text, 'antigravity', helpers)}
      ${text(186, 14.5, 'Antigravity', { fill: theme.text, size: 9.5, weight: 600 })}
    </g>

    <!-- Bottom Right: Provider Probe Error & Blocked Send -->
    <rect x="${rightCardX}" y="${bottomY}" width="${rightCardW}" height="${bottomH}" rx="9" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(rightCardX + 12, bottomY + 18, 'PROVIDER PROBE ERROR & UNAVAILABLE GUARD', { fill: theme.textMuted, size: 9, weight: 600, font: MONO })}
    <rect x="${rightCardX + 12}" y="${bottomY + 28}" width="${rightCardW - 24}" height="40" rx="7" fill="${warnBg}" stroke="${warnBorder}" stroke-width="1"/>
    ${icon(rightCardX + 22, bottomY + 41, 14, warnText, batonIcon('CircleAlert'))}
    ${text(rightCardX + 42, bottomY + 45, 'Failed to load agents', { fill: theme.text, size: 10.5, weight: 600 })}
    ${text(rightCardX + 42, bottomY + 58, 'CLI missing or not signed in', { fill: theme.textMuted, size: 9.5 })}
    <rect x="${rightCardX + rightCardW - 66}" y="${bottomY + 37}" width="44" height="22" rx="5" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(rightCardX + rightCardW - 44, bottomY + 51.5, 'Retry', { fill: theme.text, size: 9.5, weight: 500, anchor: 'middle' })}

    <rect x="${rightCardX + 12}" y="${bottomY + 76}" width="${rightCardW - 24}" height="32" rx="7" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(rightCardX + 22, bottomY + 95.5, 'Select an available agent to send', { fill: theme.textMuted, size: 10 })}
    <g opacity="0.4">
      <circle cx="${rightCardX + rightCardW - 28}" cy="${bottomY + 92}" r="10" fill="${theme.text}"/>
      ${icon(rightCardX + rightCardW - 34, bottomY + 86, 12, theme.canvas, batonIcon('ArrowUp', { weight: 'bold' }))}
    </g>
  </g>`;
}

export function buildForkModelProviderV25Board(theme, helpers) {
  const { text } = helpers;
  const totalW = 1280;
  const bannerH = 38;
  const gap = 16;
  const colW = (totalW - gap) / 2;

  const row1Y = bannerH + 14;
  const row1H = 404;

  const row2Y = row1Y + row1H + 16;
  const row2H = 456;

  const height = row2Y + row2H;

  const themeName = theme.slug === 'dark' ? 'Dark' : 'Light';
  const body = `
    <rect x="0" y="0" width="${totalW}" height="${bannerH}" rx="10" fill="${theme.sidebar}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(16, 24, `v25 · Fork Flow, Model Switching & Provider Scenarios · ${themeName}`, { fill: theme.text, size: 13, weight: 600 })}

    ${renderCard01ForkEntries(0, row1Y, colW, row1H, theme, helpers)}
    ${renderCard02ForkedProvenance(colW + gap, row1Y, colW, row1H, theme, helpers)}
    ${renderCard03MidConversationModelSwitch(0, row2Y, colW, row2H, theme, helpers)}
    ${renderCard04ProviderSwitchAndStates(colW + gap, row2Y, colW, row2H, theme, helpers)}
  `;

  return { height, body };
}
