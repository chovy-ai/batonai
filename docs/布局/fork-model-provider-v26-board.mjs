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
  const accentSoft = theme.badgeTones[0].fill;
  const accentText = theme.badgeTones[0].text;
  const warnBg = isDark ? 'rgba(239,68,68,0.14)' : 'rgba(220,38,38,0.08)';
  const warnText = isDark ? '#fca5a5' : '#b91c1c';

  const aX = x + 18;
  const aY = y + 58;
  const aW = w - 36;
  const aH = 160;

  const menuCardX = x + 18;
  const menuCardY = aY + aH + 16;
  const menuCardW = 324;
  const menuCardH = h - (menuCardY - y) - 18;

  const ruleCardX = menuCardX + menuCardW + 14;
  const ruleCardY = menuCardY;
  const ruleCardW = x + w - 18 - ruleCardX;
  const ruleCardH = menuCardH;

  const menuX = menuCardX + 94;
  const menuY = menuCardY + 66;
  const menuW = 216;
  const menuH = 170;

  const menuRows = [
    { label: 'Fork conversation', iconName: 'GitFork', active: true },
    { label: 'Compact context', iconName: 'Layers', active: false },
    { label: 'Turn directory', iconName: 'List', active: false },
    { label: 'Rename conversation', iconName: 'Pencil', active: false },
    { sep: true },
    { label: 'Archive conversation', iconName: 'Archive', active: false },
  ];

  let curY = menuY + 8;
  const menuRowsSvg = menuRows
    .map((row) => {
      if (row.sep) {
        const ly = curY + 4;
        curY += 9;
        return `<line x1="${menuX + 8}" y1="${ly}" x2="${menuX + menuW - 8}" y2="${ly}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>`;
      }
      const ry = curY;
      curY += 29;
      const bg = row.active
        ? `<rect x="${menuX + 6}" y="${ry}" width="${menuW - 12}" height="26" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      const fg = row.active ? theme.text : theme.textMuted;
      return `${bg}
        ${icon(menuX + 14, ry + 6, 14, fg, batonIcon(row.iconName))}
        ${text(menuX + 36, ry + 17.5, row.label, { fill: theme.text, size: 12.5, weight: row.active ? 500 : 400 })}`;
    })
    .join('\n');

  const rules = [
    ['Eligibility', 'Completed turns only (status = completed)'],
    ['Whole thread', 'Header menu when idle with ≥ 1 turn'],
    ['Local snapshot', 'Copies turns & events in local tx'],
    ['Source safe', 'Deleting source leaves fork intact'],
    ['Adapter diff', 'Codex: thread/fork · Claude: lazy fork'],
  ];

  const rulesSvg = rules
    .map(([k, v], idx) => {
      const ry = ruleCardY + 48 + idx * 42;
      return `<g>
        ${text(ruleCardX + 14, ry, k, { fill: theme.text, size: 12, weight: 600 })}
        ${text(ruleCardX + 14, ry + 17, v, { fill: theme.textMuted, size: 11.5 })}
      </g>`;
    })
    .join('\n');

  return `<g id="v26_分叉01_入口与状态_${theme.slug}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(x + 18, y + 27, '01 · Fork Entry Points (Turn Action Bar & Header Menu)', { fill: theme.text, size: 14, weight: 600 })}
    <line x1="${x}" y1="${y + 42}" x2="${x + w}" y2="${y + 42}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    <rect x="${aX}" y="${aY}" width="${aW}" height="${aH}" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(aX + 14, aY + 21, 'ENTRY A · TURN ACTION BAR (ConversationForkAction)', { fill: theme.textMuted, size: 11, weight: 600, font: MONO })}
    ${text(aX + 14, aY + 44, 'Updated the token validator to reject expired session tickets. All 18 tests pass.', { fill: theme.text, size: 13 })}

    <g transform="translate(${aX + 14} ${aY + 86})">
      <rect x="0" y="0" width="26" height="26" rx="6" fill="none"/>
      ${icon(5, 5, 15, theme.textMuted, batonIcon('Copy'))}
      <rect x="30" y="0" width="26" height="26" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
      ${icon(35, 5, 15, theme.text, batonIcon('GitFork'))}
      ${text(66, 17, '14:32', { fill: theme.textMuted, size: 11.5, font: MONO })}

      <rect x="0" y="-26" width="126" height="22" rx="6" fill="${isDark ? '#272c3a' : '#18181b'}"/>
      <polygon points="39,-4 47,-4 43,0" fill="${isDark ? '#272c3a' : '#18181b'}"/>
      ${text(63, -11.5, 'Fork from this turn', { fill: '#f8fafc', size: 11.5, weight: 500, anchor: 'middle' })}
    </g>

    <g transform="translate(${aX + 14} ${aY + 122})">
      <rect x="0" y="0" width="118" height="26" rx="6" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${icon(8, 6, 14, theme.textMuted, batonIcon('GitFork'))}
      ${text(28, 17, 'Idle · Ready', { fill: theme.textMuted, size: 11.5 })}

      <rect x="126" y="0" width="144" height="26" rx="6" fill="${accentSoft}"/>
      ${icon(134, 6, 14, accentText, batonIcon('LoaderCircle'))}
      ${text(154, 17, 'Busy · Forking…', { fill: accentText, size: 11.5, weight: 500 })}

      <rect x="278" y="0" width="366" height="26" rx="6" fill="${warnBg}"/>
      ${icon(286, 6, 14, warnText, batonIcon('CircleAlert'))}
      ${text(306, 17, 'Error (alert): Fork timed out — retry from turn', { fill: warnText, size: 11.5, weight: 500 })}
    </g>

    <rect x="${menuCardX}" y="${menuCardY}" width="${menuCardW}" height="${menuCardH}" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(menuCardX + 14, menuCardY + 21, 'ENTRY B · HEADER MENU (WHOLE THREAD)', { fill: theme.textMuted, size: 11, weight: 600, font: MONO })}
    <rect x="${menuCardX + 12}" y="${menuCardY + 32}" width="${menuCardW - 24}" height="32" rx="7" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(menuCardX + 22, menuCardY + 52.5, 'new-multica / Auth refactor', { fill: theme.text, size: 12, weight: 500 })}
    <rect x="${menuCardX + menuCardW - 66}" y="${menuCardY + 36}" width="24" height="24" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${icon(menuCardX + menuCardW - 61.5, menuCardY + 40.5, 15, theme.text, batonIcon('Ellipsis'))}
    ${icon(menuCardX + menuCardW - 35, menuCardY + 40.5, 15, theme.textMuted, batonIcon('PanelRight'))}

    ${renderPanelSurface(menuX, menuY, menuW, menuH, 10, theme, 'md')}
    ${menuRowsSvg}

    <rect x="${ruleCardX}" y="${ruleCardY}" width="${ruleCardW}" height="${ruleCardH}" rx="10" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(ruleCardX + 14, ruleCardY + 21, 'FORK LIFECYCLE CONTRACT', { fill: theme.textMuted, size: 11, weight: 600, font: MONO })}
    ${rulesSvg}
  </g>`;
}

function renderCard02ForkedProvenance(x, y, w, h, theme, helpers) {
  const { text, icon, MONO } = helpers;
  const isDark = theme.slug === 'dark';
  const accentTone = theme.badgeTones[0];
  const linkColor = accentTone.text;
  const chipBg = isDark ? '#1c2230' : '#f4f4f5';
  const bubbleBg = isDark ? '#1a1f2a' : '#f3f4f6';
  const badgeBg = accentTone.fill;

  const paneX = x + 18;
  const paneY = y + 58;
  const paneW = w - 36;
  const paneH = h - 76;

  const ctxY = paneY + 42;
  const delY = ctxY + 40;
  const bodyY = delY + 50;

  return `<g id="v26_分叉02_来源上下文与分支流_${theme.slug}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(x + 18, y + 27, '02 · Forked Conversation Provenance & Context Bar', { fill: theme.text, size: 14, weight: 600 })}
    <line x1="${x}" y1="${y + 42}" x2="${x + w}" y2="${y + 42}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    <rect x="${paneX}" y="${paneY}" width="${paneW}" height="${paneH}" rx="10" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>

    <rect x="${paneX}" y="${paneY}" width="${paneW}" height="42" rx="10" fill="${theme.canvas}"/>
    <line x1="${paneX}" y1="${ctxY}" x2="${paneX + paneW}" y2="${ctxY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${paneX + 12}" y="${paneY + 11}" width="20" height="20" rx="5" fill="${accentTone.fill}"/>
    ${text(paneX + 22, paneY + 24.5, 'NM', { fill: accentTone.text, size: 10, weight: 700, font: MONO, anchor: 'middle' })}
    ${text(paneX + 40, paneY + 26, 'new-multica', { fill: theme.textMuted, size: 13 })}
    ${text(paneX + 122, paneY + 26, '/', { fill: theme.textMuted, size: 13, opacity: '0.5' })}
    ${text(paneX + 134, paneY + 26, 'Auth middleware refactor (try OAuth2 PKCE)', { fill: theme.text, size: 13, weight: 500 })}
    ${icon(paneX + paneW - 56, paneY + 13.5, 15, theme.textMuted, batonIcon('Ellipsis'))}
    ${icon(paneX + paneW - 29, paneY + 13.5, 15, theme.textMuted, batonIcon('PanelRight'))}

    <rect x="${paneX + 1}" y="${ctxY}" width="${paneW - 2}" height="38" fill="${theme.sidebar}"/>
    <line x1="${paneX}" y1="${ctxY + 38}" x2="${paneX + paneW}" y2="${ctxY + 38}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${icon(paneX + 14, ctxY + 12, 14, theme.textMuted, batonIcon('GitFork'))}
    ${text(paneX + 34, ctxY + 23.5, 'Forked from an existing turn', { fill: theme.textMuted, size: 12 })}
    ${text(paneX + 210, ctxY + 23.5, 'Open source', { fill: linkColor, size: 12, weight: 500 })}
    <rect x="${paneX + paneW - 114}" y="${ctxY + 7}" width="102" height="24" rx="6" fill="${chipBg}"/>
    ${text(paneX + paneW - 63, ctxY + 23, 'Load earlier', { fill: theme.textMuted, size: 11.5, weight: 500, anchor: 'middle' })}

    <rect x="${paneX + 12}" y="${delY + 6}" width="${paneW - 24}" height="34" rx="7" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1" stroke-dasharray="3 2"/>
    <rect x="${paneX + 20}" y="${delY + 13.5}" width="32" height="19" rx="4.5" fill="${chipBg}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="0.8"/>
    ${text(paneX + 36, delY + 26.5, 'ALT', { fill: theme.textMuted, size: 11, weight: 600, font: MONO, anchor: 'middle' })}
    ${icon(paneX + 60, delY + 16, 14, theme.textMuted, batonIcon('GitFork'))}
    ${text(paneX + 80, delY + 27, 'Delegated from: Refactor auth middleware', { fill: theme.textMuted, size: 12 })}
    ${text(paneX + 332, delY + 27, 'Open parent', { fill: linkColor, size: 12, weight: 500 })}
    <rect x="${paneX + paneW - 130}" y="${delY + 11}" width="108" height="24" rx="6" fill="${chipBg}"/>
    ${text(paneX + paneW - 76, delY + 27, 'Back to latest', { fill: theme.textMuted, size: 11.5, weight: 500, anchor: 'middle' })}

    <rect x="${paneX + 24}" y="${bodyY}" width="${paneW - 48}" height="56" rx="8" fill="${theme.sidebar}" fill-opacity="0.7" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(paneX + 38, bodyY + 22, 'Turn 1 – Turn 3 (copied snapshot from source conversation)', { fill: theme.textMuted, size: 12, weight: 500 })}
    ${text(paneX + 38, bodyY + 42, 'Preserved locally with renumbered seq 1..42 · independent of source deletion', { fill: theme.textMuted, size: 11.5, opacity: '0.84' })}

    <line x1="${paneX + 24}" y1="${bodyY + 78}" x2="${paneX + 216}" y2="${bodyY + 78}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${paneX + 224}" y="${bodyY + 66}" width="224" height="24" rx="12" fill="${badgeBg}"/>
    ${icon(paneX + 236, bodyY + 71, 14, linkColor, batonIcon('GitFork'))}
    ${text(paneX + 256, bodyY + 82, 'Forked at Turn 3 · New branch', { fill: linkColor, size: 11.5, weight: 500 })}
    <line x1="${paneX + 456}" y1="${bodyY + 78}" x2="${paneX + paneW - 24}" y2="${bodyY + 78}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    <rect x="${paneX + 186}" y="${bodyY + 106}" width="${paneW - 210}" height="38" rx="11" fill="${bubbleBg}"/>
    ${text(paneX + 202, bodyY + 130, 'Instead of HMAC cookies, switch this branch to OAuth2 PKCE.', { fill: theme.text, size: 13 })}

    ${text(paneX + 24, bodyY + 170, 'Sure — keeping the shared session store from Turn 3, I will replace the cookie', { fill: theme.text, size: 13 })}
    ${text(paneX + 24, bodyY + 192, 'handshake with PKCE verifier storage without touching your original thread.', { fill: theme.text, size: 13 })}

    <g transform="translate(${paneX + 24} ${bodyY + 212})">
      ${icon(0, 0, 14, theme.textMuted, batonIcon('Copy'))}
      ${icon(24, 0, 14, theme.textMuted, batonIcon('GitFork'))}
      ${text(48, 12, '14:36 · Same provider (Claude Code), independent session ID', { fill: theme.textMuted, size: 11.5, font: MONO })}
    </g>
  </g>`;
}

function renderCard03MidConversationModelSwitch(x, y, w, h, theme, helpers) {
  const { text, icon, MONO, renderPanelSurface, renderSingleLayerComposerRect } = helpers;
  const isDark = theme.slug === 'dark';
  const accentBg = theme.badgeTones[0].fill;
  const accentText = theme.badgeTones[0].text;
  const warnText = isDark ? '#fca5a5' : '#b91c1c';
  const pillBg = isDark ? '#252b39' : '#f4f4f5';

  const popX = x + 48;
  const popY = y + 76;
  const popW = 612;
  const popH = 286;
  const railW = 48;
  const midX = popX + railW;
  const midW = 354;
  const rightX = midX + midW;
  const rightW = popW - railW - midW;
  const footerY = popY + popH - 42;

  const claudeModels = [
    { label: 'Default model', sub: 'Sonnet 4.6', shortcut: '⌘1', active: false },
    { label: 'Claude Opus 4.6', sub: '', shortcut: '⌘2', active: true },
    { label: 'Claude Sonnet 4.6', sub: '', shortcut: '⌘3', active: false },
    { label: 'Claude Haiku 4.5', sub: '', shortcut: '⌘4', active: false },
  ];

  const modelsSvg = claudeModels
    .map((m, idx) => {
      const ry = popY + 48 + idx * 38;
      const bg = m.active
        ? `<rect x="${midX + 6}" y="${ry}" width="${midW - 12}" height="34" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `${bg}
        ${renderBrandInBox(midX + 14, ry + 9, 16, theme.text, 'claude', helpers)}
        ${text(midX + 38, ry + 21.5, m.label, { fill: theme.text, size: 13, weight: m.active ? 600 : 400 })}
        ${m.sub ? text(midX + 142, ry + 21.5, m.sub, { fill: theme.textMuted, size: 11.5 }) : ''}
        ${m.active ? icon(midX + midW - 58, ry + 10, 14, theme.text, batonIcon('Check')) : ''}
        ${text(midX + midW - 16, ry + 21.5, m.shortcut, { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end' })}`;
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
      const ey = popY + 44 + idx * 24;
      const bg = e.active
        ? `<rect x="${rightX + 8}" y="${ey - 2}" width="${rightW - 16}" height="22" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `${bg}
        ${text(rightX + 14, ey + 13, e.label, { fill: e.active ? theme.text : theme.textMuted, size: 12, weight: e.active ? 600 : 400 })}
        ${e.active ? icon(rightX + rightW - 26, ey + 2, 14, theme.text, batonIcon('Check')) : ''}`;
    })
    .join('\n');

  const compY = popY + popH + 16;
  const edgeY = compY + 56;
  const disabledOp = isDark ? '0.64' : '0.60';

  return `<g id="v26_改模型03_会话内切模型_${theme.slug}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(x + 18, y + 27, '03 · Switching Model Mid-Conversation (Active Session · Provider Locked)', { fill: theme.text, size: 14, weight: 600 })}
    <line x1="${x}" y1="${y + 42}" x2="${x + w}" y2="${y + 42}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(x + 18, y + 62, 'Active sessions lock the left rail to the owning provider; model, effort & tier remain switchable.', { fill: theme.textMuted, size: 12 })}

    ${renderPanelSurface(popX, popY, popW, popH, 10, theme, 'lg')}

    <line x1="${midX}" y1="${popY}" x2="${midX}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${popX + 7}" y="${popY + 8}" width="34" height="34" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${renderBrandInBox(popX + 15, popY + 16, 18, theme.text, 'claude', helpers)}
    <rect x="${popX + 11}" y="${popY + 50}" width="26" height="26" rx="6" fill="none" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1" stroke-dasharray="2 2"/>
    ${icon(popX + 17, popY + 56, 14, theme.textMuted, batonIcon('Lock'))}

    <line x1="${midX}" y1="${popY + 38}" x2="${popX + popW}" y2="${popY + 38}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${icon(midX + 13, popY + 11.5, 15, theme.textMuted, batonIcon('Search'))}
    ${text(midX + 35, popY + 23.5, 'Search models…', { fill: theme.textMuted, size: 13 })}
    ${modelsSvg}
    ${text(midX + 16, footerY - 14, 'Show more models', { fill: theme.textMuted, size: 12, weight: 500 })}

    <line x1="${rightX}" y1="${popY}" x2="${rightX}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(rightX + 14, popY + 23.5, 'Reasoning', { fill: theme.textMuted, size: 12, weight: 500 })}
    ${text(popX + popW - 14, popY + 23.5, 'Opus 4.6', { fill: theme.textMuted, size: 11.5, anchor: 'end', opacity: '0.8' })}
    ${effortsSvg}
    <line x1="${rightX}" y1="${popY + 168}" x2="${popX + popW}" y2="${popY + 168}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(rightX + 14, popY + 185, 'Context window', { fill: theme.textMuted, size: 11.5, weight: 500 })}
    <rect x="${rightX + 8}" y="${popY + 193}" width="${rightW - 16}" height="23" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${text(rightX + 14, popY + 208.5, 'Standard · 200K', { fill: theme.text, size: 12, weight: 600 })}
    ${icon(rightX + rightW - 26, popY + 197.5, 14, theme.text, batonIcon('Check'))}
    ${text(rightX + 14, popY + 232.5, 'Extended · 1M', { fill: theme.textMuted, size: 12 })}

    <line x1="${popX}" y1="${footerY}" x2="${popX + popW}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${popX + 10}" y="${footerY + 8}" width="150" height="26" rx="7" fill="${theme.secondary}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${popX + 12}" y="${footerY + 10}" width="76" height="22" rx="5" fill="#ffffff" fill-opacity="${isDark ? '0.11' : '1'}"/>
    ${text(popX + 50, footerY + 25, 'Standard', { fill: theme.text, size: 12, weight: 500, anchor: 'middle' })}
    ${icon(popX + 95, footerY + 14.5, 13, theme.textMuted, batonIcon('Lightning'))}
    ${text(popX + 112, footerY + 25, 'Fast', { fill: theme.textMuted, size: 12 })}

    <g opacity="${disabledOp}">
      <rect x="${popX + popW - 184}" y="${footerY + 8}" width="174" height="26" rx="7" fill="${pillBg}"/>
      ${icon(popX + popW - 174, footerY + 14, 14, theme.text, batonIcon('Bot'))}
      ${text(popX + popW - 154, footerY + 25, 'Auto-edit (running)', { fill: theme.text, size: 12 })}
    </g>

    ${renderSingleLayerComposerRect(popX, compY, popW, 42, 12, theme)}
    ${icon(popX + 12, compY + 13.5, 15, theme.textMuted, batonIcon('Plus'))}
    <rect x="${popX + 36}" y="${compY + 7}" width="242" height="28" rx="7" fill="${accentBg}"/>
    ${renderBrandInBox(popX + 44, compY + 13.5, 15, theme.text, 'claude', helpers)}
    ${text(popX + 66, compY + 25.5, 'Claude Opus 4.6', { fill: theme.text, size: 12.5, weight: 600 })}
    ${text(popX + 190, compY + 25.5, 'Extra High', { fill: accentText, size: 12 })}
    ${text(popX + 290, compY + 25.5, 'Applies to next turn (same thread)', { fill: theme.textMuted, size: 11.5 })}

    <rect x="${x + 18}" y="${edgeY}" width="328" height="84" rx="9" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(x + 30, edgeY + 21, 'EDGE A · NO ADJUSTABLE EFFORT', { fill: theme.textMuted, size: 11, weight: 600, font: MONO })}
    <rect x="${x + 30}" y="${edgeY + 34}" width="304" height="36" rx="7" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(x + 42, edgeY + 56.5, 'No adjustable reasoning effort', { fill: theme.textMuted, size: 12 })}

    <rect x="${x + 360}" y="${edgeY}" width="${w - 378}" height="84" rx="9" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(x + 372, edgeY + 21, 'EDGE B · CATALOG FETCH ERROR', { fill: theme.textMuted, size: 11, weight: 600, font: MONO })}
    <rect x="${x + 372}" y="${edgeY + 34}" width="${w - 402}" height="36" rx="7" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${icon(x + 384, edgeY + 45, 14, warnText, batonIcon('CircleAlert'))}
    ${text(x + 404, edgeY + 56.5, 'Failed to load models', { fill: warnText, size: 12 })}
    <rect x="${x + w - 102}" y="${edgeY + 40}" width="64" height="24" rx="6" fill="${pillBg}"/>
    ${text(x + w - 70, edgeY + 56, 'Retry', { fill: theme.text, size: 11.5, weight: 500, anchor: 'middle' })}
  </g>`;
}

function renderCard04ProviderSwitchAndStates(x, y, w, h, theme, helpers) {
  const { text, icon, MONO, renderPanelSurface } = helpers;
  const isDark = theme.slug === 'dark';
  const warnBg = isDark ? 'rgba(245,158,11,0.14)' : 'rgba(245,158,11,0.10)';
  const warnBorder = isDark ? 'rgba(245,158,11,0.34)' : 'rgba(217,119,6,0.30)';
  const warnText = isDark ? '#fcd34d' : '#b45309';
  const pillBg = isDark ? '#252b39' : '#f4f4f5';

  const popX = x + 48;
  const popY = y + 76;
  const popW = 612;
  const popH = 286;
  const railW = 48;
  const midX = popX + railW;
  const midW = 354;
  const rightX = midX + midW;
  const rightW = popW - railW - midW;
  const footerY = popY + popH - 42;

  const codexModels = [
    { label: 'Default model', sub: 'GPT-5.4', shortcut: '⌘1', active: false },
    { label: 'GPT-5.4', sub: '', shortcut: '⌘2', active: true },
    { label: 'GPT-5.3-Codex', sub: '', shortcut: '⌘3', active: false },
    { label: 'o4-mini', sub: '', shortcut: '⌘4', active: false },
  ];

  const codexSvg = codexModels
    .map((m, idx) => {
      const ry = popY + 48 + idx * 38;
      const bg = m.active
        ? `<rect x="${midX + 6}" y="${ry}" width="${midW - 12}" height="34" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `${bg}
        ${renderBrandInBox(midX + 14, ry + 9, 16, theme.text, 'openai', helpers)}
        ${text(midX + 38, ry + 21.5, m.label, { fill: theme.text, size: 13, weight: m.active ? 600 : 400 })}
        ${m.sub ? text(midX + 142, ry + 21.5, m.sub, { fill: theme.textMuted, size: 11.5 }) : ''}
        ${m.active ? icon(midX + midW - 58, ry + 10, 14, theme.text, batonIcon('Check')) : ''}
        ${text(midX + midW - 16, ry + 21.5, m.shortcut, { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end' })}`;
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
      const ey = popY + 44 + idx * 24;
      const bg = e.active
        ? `<rect x="${rightX + 8}" y="${ey - 2}" width="${rightW - 16}" height="22" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `${bg}
        ${text(rightX + 14, ey + 13, e.label, { fill: e.active ? theme.text : theme.textMuted, size: 12, weight: e.active ? 600 : 400 })}
        ${e.active ? icon(rightX + rightW - 26, ey + 2, 14, theme.text, batonIcon('Check')) : ''}`;
    })
    .join('\n');

  const bottomY = popY + popH + 16;
  const bottomH = h - (bottomY - y) - 18;
  const leftW = 328;
  const rightCardX = x + 18 + leftW + 14;
  const rightCardW = x + w - 18 - rightCardX;

  return `<g id="v26_Provider04_多Provider切换与降级_${theme.slug}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
    ${text(x + 18, y + 27, '04 · Multi-Provider Switcher (New Draft) & Unavailable States', { fill: theme.text, size: 14, weight: 600 })}
    <line x1="${x}" y1="${y + 42}" x2="${x + w}" y2="${y + 42}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(x + 18, y + 62, 'In new drafts (isDraft = true), the left rail lists installed providers (Claude · Codex · Antigravity).', { fill: theme.textMuted, size: 12 })}

    ${renderPanelSurface(popX, popY, popW, popH, 10, theme, 'lg')}

    <line x1="${midX}" y1="${popY}" x2="${midX}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <g opacity="0.65">${renderBrandInBox(popX + 15, popY + 16, 18, theme.textMuted, 'claude', helpers)}</g>
    <rect x="${popX + 7}" y="${popY + 48}" width="34" height="34" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${renderBrandInBox(popX + 15, popY + 56, 18, theme.text, 'openai', helpers)}
    <g opacity="0.65">${renderBrandInBox(popX + 14, popY + 95, 20, theme.textMuted, 'antigravity', helpers)}</g>

    <line x1="${midX}" y1="${popY + 38}" x2="${popX + popW}" y2="${popY + 38}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${icon(midX + 13, popY + 11.5, 15, theme.textMuted, batonIcon('Search'))}
    ${text(midX + 35, popY + 23.5, 'Search models…', { fill: theme.textMuted, size: 13 })}
    ${codexSvg}
    ${text(midX + 16, footerY - 14, 'Show more models', { fill: theme.textMuted, size: 12, weight: 500 })}

    <line x1="${rightX}" y1="${popY}" x2="${rightX}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(rightX + 14, popY + 23.5, 'Reasoning', { fill: theme.textMuted, size: 12, weight: 500 })}
    ${text(popX + popW - 14, popY + 23.5, 'GPT-5.4', { fill: theme.textMuted, size: 11.5, anchor: 'end', opacity: '0.8' })}
    ${codexEffortsSvg}
    <line x1="${rightX}" y1="${popY + 168}" x2="${popX + popW}" y2="${popY + 168}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(rightX + 14, popY + 185, 'Context window', { fill: theme.textMuted, size: 11.5, weight: 500 })}
    <rect x="${rightX + 8}" y="${popY + 193}" width="${rightW - 16}" height="23" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${text(rightX + 14, popY + 208.5, 'Standard · 200K', { fill: theme.text, size: 12, weight: 600 })}
    ${icon(rightX + rightW - 26, popY + 197.5, 14, theme.text, batonIcon('Check'))}
    ${text(rightX + 14, popY + 232.5, 'Extended · 1M', { fill: theme.textMuted, size: 12 })}

    <line x1="${popX}" y1="${footerY}" x2="${popX + popW}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${popX + 10}" y="${footerY + 8}" width="150" height="26" rx="7" fill="${theme.secondary}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${popX + 12}" y="${footerY + 10}" width="76" height="22" rx="5" fill="#ffffff" fill-opacity="${isDark ? '0.11' : '1'}"/>
    ${text(popX + 50, footerY + 25, 'Standard', { fill: theme.text, size: 12, weight: 500, anchor: 'middle' })}
    ${icon(popX + 95, footerY + 14.5, 13, theme.textMuted, batonIcon('Lightning'))}
    ${text(popX + 112, footerY + 25, 'Fast', { fill: theme.textMuted, size: 12 })}

    <rect x="${popX + popW - 122}" y="${footerY + 8}" width="112" height="26" rx="7" fill="${pillBg}"/>
    ${icon(popX + popW - 112, footerY + 14, 14, theme.text, batonIcon('ShieldCheck'))}
    ${text(popX + popW - 92, footerY + 25, 'Default', { fill: theme.text, size: 12, weight: 500 })}
    ${icon(popX + popW - 30, footerY + 14, 14, theme.textMuted, batonIcon('ChevronUp'))}

    <rect x="${x + 18}" y="${bottomY}" width="${leftW}" height="${bottomH}" rx="9" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(x + 30, bottomY + 20, 'ANTIGRAVITY ACP + FILTER', { fill: theme.textMuted, size: 11, weight: 600, font: MONO })}
    <rect x="${x + 30}" y="${bottomY + 32}" width="${leftW - 24}" height="54" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${x + 40}" y="${bottomY + 43}" width="32" height="32" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${renderBrandInBox(x + 46, bottomY + 49, 20, theme.text, 'antigravity', helpers)}
    ${text(x + 82, bottomY + 56, 'Antigravity · Gemini 3.1 Pro', { fill: theme.text, size: 12.5, weight: 600 })}
    ${text(x + 82, bottomY + 74, 'ACP provider · sidebar badge + filter', { fill: theme.textMuted, size: 11.5 })}

    <g transform="translate(${x + 30} ${bottomY + 100})">
      <rect x="0" y="0" width="40" height="26" rx="6" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${text(20, 17, 'All', { fill: theme.textMuted, size: 11.5, anchor: 'middle' })}
      <rect x="46" y="0" width="60" height="26" rx="6" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${text(76, 17, 'Claude', { fill: theme.textMuted, size: 11.5, anchor: 'middle' })}
      <rect x="112" y="0" width="58" height="26" rx="6" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${text(141, 17, 'Codex', { fill: theme.textMuted, size: 11.5, anchor: 'middle' })}
      <rect x="176" y="0" width="128" height="26" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}" stroke="${theme.borderShell}" stroke-opacity="${theme.borderShellOp}" stroke-width="1"/>
      ${renderBrandInBox(185, 5.5, 15, theme.text, 'antigravity', helpers)}
      ${text(206, 17, 'Antigravity', { fill: theme.text, size: 11.5, weight: 600 })}
    </g>

    <rect x="${rightCardX}" y="${bottomY}" width="${rightCardW}" height="${bottomH}" rx="9" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(rightCardX + 14, bottomY + 20, 'PROBE ERROR & UNAVAILABLE GUARD', { fill: theme.textMuted, size: 11, weight: 600, font: MONO })}
    <rect x="${rightCardX + 14}" y="${bottomY + 32}" width="${rightCardW - 28}" height="52" rx="8" fill="${warnBg}" stroke="${warnBorder}" stroke-width="1"/>
    ${icon(rightCardX + 24, bottomY + 50, 16, warnText, batonIcon('CircleAlert'))}
    ${text(rightCardX + 48, bottomY + 54, 'Failed to load agents', { fill: theme.text, size: 12.5, weight: 600 })}
    ${text(rightCardX + 48, bottomY + 72, 'CLI missing or not signed in', { fill: theme.textMuted, size: 11.5 })}
    <rect x="${rightCardX + rightCardW - 76}" y="${bottomY + 46}" width="52" height="24" rx="6" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(rightCardX + rightCardW - 50, bottomY + 62, 'Retry', { fill: theme.text, size: 11.5, weight: 500, anchor: 'middle' })}

    <rect x="${rightCardX + 14}" y="${bottomY + 96}" width="${rightCardW - 28}" height="40" rx="8" fill="${theme.canvas}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(rightCardX + 26, bottomY + 120.5, 'Select an available agent to send', { fill: theme.textMuted, size: 12 })}
    <g opacity="0.4">
      <circle cx="${rightCardX + rightCardW - 34}" cy="${bottomY + 116}" r="12" fill="${theme.text}"/>
      ${icon(rightCardX + rightCardW - 41, bottomY + 109, 14, theme.canvas, batonIcon('ArrowUp', { weight: 'bold' }))}
    </g>
  </g>`;
}

export function buildForkModelProviderV26Board(theme, helpers) {
  const { text } = helpers;
  const totalW = 1440;
  const bannerH = 38;
  const gap = 24;
  const colW = (totalW - gap) / 2;

  const row1Y = bannerH + 14;
  const row1H = 500;

  const row2Y = row1Y + row1H + 24;
  const row2H = 546;

  const height = row2Y + row2H;

  const themeName = theme.slug === 'dark' ? 'Dark' : 'Light';
  const body = `
    <rect x="0" y="0" width="${totalW}" height="${bannerH}" rx="8" fill="${theme.composerTray}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
    ${text(16, 24, `v26 · Fork Flow, Model Switching & Provider Scenarios (Mac 14" Scale) · ${themeName}`, { fill: theme.text, size: 14, weight: 600 })}

    ${renderCard01ForkEntries(0, row1Y, colW, row1H, theme, helpers)}
    ${renderCard02ForkedProvenance(colW + gap, row1Y, colW, row1H, theme, helpers)}
    ${renderCard03MidConversationModelSwitch(0, row2Y, colW, row2H, theme, helpers)}
    ${renderCard04ProviderSwitchAndStates(colW + gap, row2Y, colW, row2H, theme, helpers)}
  `;

  return { height, body };
}
