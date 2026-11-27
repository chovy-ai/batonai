function popoverShell(x, y, w, h, theme, id, helpers) {
  return `<g id="${id}">
    ${helpers.renderPanelSurface(x, y, w, h, 10, theme, 'md')}`;
}

function kbdChip(x, y, label, theme, helpers) {
  const { text, MONO } = helpers;
  const w = Math.max(22, label.length * 7.6 + 12);
  return {
    w,
    svg: `<rect x="${x}" y="${y}" width="${w}" height="20" rx="5" fill="${theme.secondary}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${text(x + w / 2, y + 13.5, label, { fill: theme.textMuted, size: 11, font: MONO, anchor: 'middle' })}`,
  };
}

function renderEditorLine(ix, iy, placeholderText, theme, helpers, draftText) {
  const { text, MONO } = helpers;
  if (!draftText) {
    return text(ix, iy, placeholderText, {
      fill: theme.textMuted,
      size: 14,
      opacity: '0.78',
    });
  }
  return `${text(ix, iy, draftText.prefix, { fill: theme.text, size: 14 })}
     ${text(ix + draftText.tokenOffset, iy, draftText.token, { fill: theme.accent, size: 14, font: draftText.mono ? MONO : undefined, weight: 500 })}
     <rect x="${ix + draftText.caretX}" y="${iy - 13}" width="1.5" height="16" rx="0.75" fill="${theme.accent}"/>`;
}

function renderComposerToolbar(ix, barY, iw, theme, activeTrigger, helpers, quotaRatio, hasDraft) {
  const { text, icon, claudeBrandIcon, renderQuotaRing, ICONS } = helpers;
  const pillFillOp = activeTrigger === 'model' ? theme.selectionOp : theme.selectionSoftOp;
  const ringX = ix + iw - 60;
  const sendCx = ix + iw - 23;
  const sendBtn = `<circle cx="${sendCx}" cy="${barY + 8}" r="15" fill="${theme.actionFill}"/>
    ${icon(sendCx - 8, barY, 16, theme.actionText, ICONS.arrowUp, 2.2)}`;
  const sendMarkup = hasDraft ? sendBtn : `<g opacity="0.4">${sendBtn}</g>`;

  return `${icon(ix + 14, barY, 16, theme.textMuted, ICONS.plus, 1.85)}
    ${icon(ix + 40, barY, 16, theme.textMuted, ICONS.atSign, 1.8)}
    <rect x="${ix + 66}" y="${barY - 7}" width="208" height="30" rx="8" fill="${theme.selection}" fill-opacity="${pillFillOp}"/>
    ${claudeBrandIcon(ix + 75, barY, 16, theme.claude, 1)}
    ${text(ix + 97, barY + 12.5, 'Claude Sonnet 4.6', { fill: theme.text, size: 13.5, weight: 500 })}
    ${text(ix + 231, barY + 12.5, 'High', { fill: theme.textMuted, size: 13, weight: 400 })}
    ${renderQuotaRing(ringX, barY + 8, quotaRatio, theme, {
      r: 7.9,
      strokeW: 2.2,
      hitR: 14,
      active: activeTrigger === 'quota' || activeTrigger === 'quota-hover',
    })}
    ${sendMarkup}`;
}

function renderComposerDock(x, y, w, theme, activeTrigger, helpers, draftText, quotaRatio = 0) {
  const { text, icon, ICONS, MONO } = helpers;
  const h = 140;
  const innerX = x + 4;
  const innerY = y + 38;
  const innerW = w - 8;
  const innerH = h - 42;

  const trayPill = (px, py, pw, ph, isActive) => {
    if (!isActive) {
      return '';
    }
    return theme.slug === 'dark'
      ? `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="6" fill="#ffffff" fill-opacity="0.08"/>`
      : `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="6" fill="#ffffff" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>`;
  };

  const placeholderText =
    'Describe what you want to build, @ to reference files or skills, / for commands';
  const branchLabel = 'codex/devin-ui-architec...';

  return `<g id="双层嵌套输入框">
    ${helpers.renderComposerTrayRect(x, y, w, h, 18, theme)}
    <g id="顶部上下文栏">
      ${trayPill(x + 9, y + 6, 118, 26, activeTrigger === 'directory')}
      ${icon(x + 16, y + 11.5, 15, activeTrigger === 'directory' ? theme.text : theme.textMuted, ICONS.folder, 1.75)}
      ${text(x + 36, y + 23.5, 'new-multica', { fill: activeTrigger === 'directory' ? theme.text : theme.textMuted, size: 13, weight: activeTrigger === 'directory' ? 500 : 400 })}

      ${trayPill(x + 131, y + 6, 248, 26, activeTrigger === 'branch')}
      ${icon(x + 138, y + 11.5, 15, activeTrigger === 'branch' ? theme.text : theme.textMuted, ICONS.gitBranch, 1.75)}
      ${text(x + 158, y + 23.5, branchLabel, { fill: activeTrigger === 'branch' ? theme.text : theme.textMuted, size: 13, font: MONO, weight: activeTrigger === 'branch' ? 500 : 400 })}
    </g>

    <g id="内层输入卡片">
      ${helpers.renderComposerCardRect(innerX, innerY, innerW, innerH, 14, theme, { active: Boolean(draftText) })}
      ${renderEditorLine(innerX + 14, innerY + 28, placeholderText, theme, helpers, draftText)}
      ${renderComposerToolbar(innerX, innerY + 65, innerW, theme, activeTrigger, helpers, quotaRatio, Boolean(draftText))}
    </g>
  </g>`;
}

function renderSingleLayerComposerDock(
  x,
  y,
  w,
  theme,
  activeTrigger,
  helpers,
  draftText,
  quotaRatio = 0.38,
) {
  const h = 112;
  const placeholderText = 'Continue conversation, @ to mention, / for commands';
  return `<g id="发送后单层输入框">
    ${helpers.renderSingleLayerComposerRect(x, y, w, h, 15, theme, { active: Boolean(draftText) })}
    ${renderEditorLine(x + 16, y + 30, placeholderText, theme, helpers, draftText)}
    ${renderComposerToolbar(x, y + 72, w, theme, activeTrigger, helpers, quotaRatio, Boolean(draftText))}
  </g>`;
}

function scrollbarThumb(x, y, h, theme) {
  const fill = theme.slug === 'dark' ? '#ffffff' : '#0f1720';
  const op = theme.slug === 'dark' ? '0.18' : '0.16';
  return `<rect x="${x}" y="${y}" width="3" height="${h}" rx="1.5" fill="${fill}" fill-opacity="${op}"/>`;
}

function renderPermissionPanel(px, py, theme, helpers) {
  const { text, icon, ICONS } = helpers;
  const w = 340;
  const headerH = 38;
  const bodyH = 166;
  const h = headerH + bodyH;

  return `<g id="面板_权限模式选择">
    ${helpers.renderPanelSurface(px, py, w, h, 10, theme, 'lg')}
    ${text(px + 14, py + 23.5, 'Permission mode', { fill: theme.textMuted, size: 12.5, weight: 500 })}
    ${text(px + w - 14, py + 23.5, 'Default', { fill: theme.textMuted, size: 12, anchor: 'end', opacity: '0.8' })}
    <line x1="${px}" y1="${py + headerH}" x2="${px + w}" y2="${py + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    <rect x="${px + 6}" y="${py + headerH + 6}" width="${w - 12}" height="48" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${icon(px + 14, py + headerH + 22, 16, theme.text, ICONS.shield, 1.8)}
    ${text(px + 38, py + headerH + 25, 'Default', { fill: theme.text, size: 13.5, weight: 500 })}
    ${text(px + 38, py + headerH + 43, 'Ask before file edits & commands', { fill: theme.textMuted, size: 12 })}
    ${icon(px + w - 26, py + headerH + 22.5, 15, theme.text, ICONS.check, 2.1)}

    ${icon(px + 14, py + headerH + 74, 16, theme.textMuted, ICONS.bot, 1.8)}
    ${text(px + 38, py + headerH + 77, 'Auto-edit', { fill: theme.text, size: 13.5, weight: 400 })}
    ${text(px + 38, py + headerH + 95, 'Auto-approve edits, ask on commands', { fill: theme.textMuted, size: 12 })}

    ${icon(px + 14, py + headerH + 126, 16, theme.textMuted, ICONS.lockOpen, 1.8)}
    ${text(px + 38, py + headerH + 129, 'Full auto', { fill: theme.text, size: 13.5, weight: 400 })}
    ${text(px + 38, py + headerH + 147, 'Run edits and commands automatically', { fill: theme.textMuted, size: 12 })}
  </g>`;
}

function renderDirectoryPanel(px, py, theme, helpers) {
  const { text, icon, ICONS, MONO } = helpers;
  const w = 344;
  const headerH = 38;
  const footerH = 40;
  const bodyH = 200;
  const h = headerH + bodyH + footerH;
  const footerY = py + headerH + bodyH;
  const rows = [
    { monogram: 'NM', tone: 0, title: 'new-multica', path: '~/Desktop/new-multica', active: true },
    { monogram: 'CM', tone: 3, title: 'chovy-multica', path: '~/Desktop/chovy-multica' },
    { monogram: 'BD', tone: 5, title: 'batonai-docs', path: '~/workspace/batonai-docs' },
    { monogram: '', tone: 0, title: 'Unassigned', path: '~/.baton/workspace' },
  ];

  const rowsSvg = rows
    .map((r, idx) => {
      const ry = py + headerH + 6 + idx * 40;
      const bg = r.active
        ? `<rect x="${px + 6}" y="${ry}" width="${w - 16}" height="38" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      const badge = r.monogram
        ? `<rect x="${px + 12}" y="${ry + 9}" width="20" height="20" rx="4.5" fill="${theme.badgeTones[r.tone].fill}"/>` +
          text(px + 22, ry + 22.5, r.monogram, {
            fill: theme.badgeTones[r.tone].text,
            size: 10,
            weight: 700,
            font: MONO,
            anchor: 'middle',
          })
        : `<rect x="${px + 12.5}" y="${ry + 9.5}" width="19" height="19" rx="4.5" fill="none" stroke="${theme.borderControl}" stroke-opacity="${theme.slug === 'dark' ? '0.40' : '0.28'}" stroke-width="1" stroke-dasharray="2.5 2"/>`;
      return `${bg}
        ${badge}
        ${text(px + 40, ry + 16.5, r.title, { fill: theme.text, size: 13, weight: r.active ? 500 : 400 })}
        ${text(px + 40, ry + 32, r.path, { fill: theme.textMuted, size: 11.5, font: MONO })}
        ${r.active ? icon(px + w - 28, ry + 12, 14, theme.text, ICONS.check, 2.1) : ''}`;
    })
    .join('\n');

  const loadMoreY = py + headerH + 170;

  return `${popoverShell(px, py, w, h, theme, '面板_工作目录选择', helpers)}
    ${icon(px + 13, py + 11.5, 15, theme.textMuted, ICONS.search, 1.8)}
    ${text(px + 35, py + 23.5, 'Search projects or folders…', { fill: theme.textMuted, size: 13, opacity: '0.78' })}
    <line x1="${px}" y1="${py + headerH}" x2="${px + w}" y2="${py + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    ${rowsSvg}
    ${text(px + 14, loadMoreY + 18, 'Load more folders', { fill: theme.textMuted, size: 12.5 })}
    ${scrollbarThumb(px + w - 5, py + headerH + 8, 64, theme)}

    <line x1="${px}" y1="${footerY}" x2="${px + w}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${icon(px + 13, footerY + 12.5, 15, theme.textMuted, ICONS.folder, 1.75)}
    ${text(px + 35, footerY + 24.5, 'Choose another folder…', { fill: theme.textMuted, size: 13 })}
    ${text(px + w - 14, footerY + 24, '⌘O', { fill: theme.textMuted, size: 12, font: MONO, anchor: 'end', opacity: '0.72' })}
  </g>`;
}

function renderBranchPanel(px, py, theme, helpers) {
  const { text, icon, ICONS, MONO } = helpers;
  const w = 382;
  const headerH = 38;
  const footerH = 40;
  const bodyH = 172;
  const h = headerH + bodyH + footerH;
  const footerY = py + headerH + bodyH;
  const wtTone = theme.badgeTones[5];
  const branches = [
    { name: 'main', time: '2m' },
    { name: 'feat/composer-dock', time: '1h' },
    { name: 'fix/project-icon-probe', time: '1d' },
  ];

  const branchRows = branches
    .map((b, idx) => {
      const ry = py + headerH + 44 + idx * 32;
      return `${icon(px + 13, ry + 8, 14, theme.textMuted, ICONS.gitBranch, 1.75)}
        ${text(px + 34, ry + 19.5, b.name, { fill: theme.text, size: 12.5, font: MONO })}
        ${text(px + w - 16, ry + 19.5, b.time, { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.78' })}`;
    })
    .join('\n');

  const loadMoreY = py + headerH + 142;

  return `${popoverShell(px, py, w, h, theme, '面板_Git分支与Worktree', helpers)}
    ${icon(px + 13, py + 11.5, 15, theme.textMuted, ICONS.search, 1.8)}
    ${text(px + 35, py + 23.5, 'Search or create a branch…', { fill: theme.textMuted, size: 13, opacity: '0.78' })}
    <line x1="${px}" y1="${py + headerH}" x2="${px + w}" y2="${py + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    <rect x="${px + 6}" y="${py + headerH + 6}" width="${w - 16}" height="34" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${icon(px + 13, py + headerH + 15.5, 15, theme.text, ICONS.gitBranch, 1.8)}
    ${text(px + 34, py + headerH + 27.5, 'codex/devin-ui-architecture', { fill: theme.text, size: 12.5, font: MONO, weight: 500 })}
    <rect x="${px + w - 98}" y="${py + headerH + 13}" width="62" height="20" rx="5" fill="${wtTone.fill}"/>
    ${text(px + w - 67, py + headerH + 26.5, 'Worktree', { fill: wtTone.text, size: 11, weight: 500, anchor: 'middle' })}
    ${icon(px + w - 28, py + headerH + 16, 14, theme.text, ICONS.check, 2.1)}

    ${branchRows}
    ${text(px + 14, loadMoreY + 18, 'Load more branches', { fill: theme.textMuted, size: 12.5 })}
    ${scrollbarThumb(px + w - 5, py + headerH + 8, 56, theme)}

    <line x1="${px}" y1="${footerY}" x2="${px + w}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${icon(px + 13, footerY + 12.5, 15, theme.textMuted, ICONS.plus, 1.85)}
    ${text(px + 35, footerY + 24.5, 'New worktree branch from main', { fill: theme.text, size: 13, weight: 500 })}
    ${icon(px + w - 26, footerY + 13, 14, theme.textMuted, ICONS.chevRight, 1.8)}
  </g>`;
}

function renderModelPanel(px, py, theme, helpers, opts = {}) {
  const { text, icon, claudeBrandIcon, openaiBrandIcon, antigravityBrandIcon, ICONS, MONO } =
    helpers;
  const permissionOpen = Boolean(opts.permissionOpen);
  const w = 576;
  const headerH = 38;
  const bodyH = 250;
  const footerH = 42;
  const h = bodyH + footerH;
  const railW = 46;
  const rightW = 196;
  const cmdX = px + railW;
  const cmdW = w - railW - rightW;
  const effX = px + w - rightW;
  const footerY = py + bodyH;

  const models = [
    { name: 'Default model', shortcut: '⌘1', active: false },
    { name: 'Claude Sonnet 4.6', shortcut: '⌘2', active: true },
    { name: 'Claude Opus 4.6', shortcut: '⌘3', active: false },
    { name: 'Claude Haiku 4.5', shortcut: '⌘4', active: false },
    { name: 'Claude Sonnet 4.5', shortcut: '⌘5', active: false },
  ];

  const modelsSvg = models
    .map((m, idx) => {
      const ry = py + headerH + 6 + idx * 34;
      const bg = m.active
        ? `<rect x="${cmdX + 6}" y="${ry}" width="${cmdW - 16}" height="31" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      const inlineCheck = m.active
        ? icon(cmdX + cmdW - 58, ry + 8.5, 14, theme.textMuted, ICONS.check, 2.1)
        : '';
      return `${bg}
        ${claudeBrandIcon(cmdX + 13, ry + 8, 15, theme.claude, 1)}
        ${text(cmdX + 36, ry + 20, m.name, { fill: theme.text, size: 13, weight: m.active ? 500 : 400 })}
        ${inlineCheck}
        ${text(cmdX + cmdW - 16, ry + 20, m.shortcut, { fill: theme.textMuted, size: 12, font: MONO, anchor: 'end', opacity: '0.74' })}`;
    })
    .join('\n');

  const efforts = [
    { label: 'Low', active: false },
    { label: 'Medium', active: false },
    { label: 'High', active: true },
    { label: 'Extra High', active: false },
    { label: 'Max', active: false },
  ];

  const effortsSvg = efforts
    .map((e, idx) => {
      const ry = py + headerH + 6 + idx * 28;
      const bg = e.active
        ? `<rect x="${effX + 6}" y="${ry}" width="${rightW - 12}" height="25" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `${bg}
        ${text(effX + 14, ry + 16.5, e.label, { fill: e.active ? theme.text : theme.textMuted, size: 12.5, weight: e.active ? 500 : 400 })}
        ${e.active ? icon(effX + rightW - 24, ry + 5.5, 14, theme.text, ICONS.check, 2.1) : ''}`;
    })
    .join('\n');

  const permTriggerBg = permissionOpen
    ? `<rect x="${px + w - 120}" y="${footerY + 7}" width="110" height="28" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
    : '';
  const permTriggerInk = permissionOpen ? theme.text : theme.textMuted;

  return `${popoverShell(px, py, w, h, theme, '面板_复刻三栏底栏模型选择器', helpers)}
    <line x1="${cmdX}" y1="${py + headerH}" x2="${px + w}" y2="${py + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <line x1="${cmdX}" y1="${py}" x2="${cmdX}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <line x1="${effX}" y1="${py}" x2="${effX}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    <rect x="${px + 6}" y="${py + 6}" width="34" height="34" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${claudeBrandIcon(px + 14, py + 14, 18, theme.claude, 1)}
    ${openaiBrandIcon(px + 14, py + 54, 18, theme.openai, 0.72)}
    ${antigravityBrandIcon ? antigravityBrandIcon(px + 13, py + 93, 20, theme.textMuted, 0.85) : ''}

    ${icon(cmdX + 13, py + 11.5, 15, theme.textMuted, ICONS.search, 1.8)}
    ${text(cmdX + 35, py + 23.5, 'Search models…', { fill: theme.textMuted, size: 13, opacity: '0.78' })}
    ${modelsSvg}
    ${text(cmdX + 14, py + 234, 'Show more models', { fill: theme.textMuted, size: 12.5 })}
    ${scrollbarThumb(cmdX + cmdW - 5, py + headerH + 8, 68, theme)}

    ${text(effX + 14, py + 23.5, 'Reasoning', { fill: theme.textMuted, size: 12.5, weight: 500 })}
    ${text(effX + rightW - 14, py + 23.5, 'Sonnet 4.6', { fill: theme.textMuted, size: 11.5, anchor: 'end', opacity: '0.8' })}
    ${effortsSvg}

    <line x1="${effX}" y1="${py + 188}" x2="${px + w}" y2="${py + 188}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(effX + 14, py + 208, 'Context window', { fill: theme.textMuted, size: 11.5 })}
    <rect x="${effX + 6}" y="${py + 214}" width="${rightW - 12}" height="26" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionSoftOp}"/>
    ${text(effX + 14, py + 231, 'Standard · 200K', { fill: theme.text, size: 12.5, weight: 500 })}
    ${icon(effX + rightW - 24, py + 220, 14, theme.text, ICONS.check, 2.1)}

    <line x1="${px}" y1="${footerY}" x2="${px + w}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${px + 10}" y="${footerY + 7}" width="150" height="28" rx="7" fill="${theme.secondary}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${px + 12}" y="${footerY + 9}" width="76" height="24" rx="5" fill="#ffffff" fill-opacity="${theme.slug === 'dark' ? '0.09' : '1'}"/>
    ${text(px + 50, footerY + 25.5, 'Standard', { fill: theme.text, size: 12.5, weight: 500, anchor: 'middle' })}
    ${icon(px + 95, footerY + 14.5, 13, theme.textMuted, ICONS.zap, 1.8)}
    ${text(px + 112, footerY + 25.5, 'Fast', { fill: theme.textMuted, size: 12.5 })}

    ${permTriggerBg}
    ${icon(px + w - 110, footerY + 14, 14, permTriggerInk, ICONS.shield, 1.75)}
    ${text(px + w - 90, footerY + 25.5, 'Default', { fill: permTriggerInk, size: 12.5, weight: permissionOpen ? 500 : 400 })}
    ${icon(px + w - 28, footerY + 14.5, 13, permTriggerInk, ICONS.chevUp, 1.8)}
  </g>`;
}

function renderSlashPanel(px, py, theme, helpers) {
  const { text, icon, ICONS, MONO } = helpers;
  const w = 524;
  const headerH = 38;
  const bodyH = 198;
  const footerH = 36;
  const h = headerH + bodyH + footerH;
  const footerY = py + headerH + bodyH;
  const skillTone = theme.badgeTones[1];

  const commands = [
    {
      cmd: '/review',
      desc: 'Review branch changes & list risks',
      tag: 'Skill',
      icon: ICONS.skills,
      active: true,
    },
    {
      cmd: '/verify-ui',
      desc: 'Capture Storybook shots in Chromium',
      tag: 'Skill',
      icon: ICONS.skills,
      active: false,
    },
    {
      cmd: '/compact',
      desc: 'Compact context to free window space',
      tag: '',
      icon: ICONS.terminal,
      active: false,
    },
    {
      cmd: '/clear',
      desc: 'Clear draft and start a fresh context',
      tag: '',
      icon: ICONS.terminal,
      active: false,
    },
    {
      cmd: '/pr',
      desc: 'Summarize diff & open or update PR',
      tag: 'Skill',
      icon: ICONS.skills,
      active: false,
    },
  ];

  const rowsSvg = commands
    .map((c, idx) => {
      const ry = py + headerH + 6 + idx * 32;
      const bg = c.active
        ? `<rect x="${px + 6}" y="${ry}" width="${w - 16}" height="29" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      const tagBadge = c.tag
        ? `<rect x="${px + w - 58}" y="${ry + 5.5}" width="40" height="18" rx="4.5" fill="${skillTone.fill}"/>
           ${text(px + w - 38, ry + 18, c.tag, { fill: skillTone.text, size: 11, weight: 500, anchor: 'middle' })}`
        : '';
      return `${bg}
        ${icon(px + 14, ry + 7.5, 14, c.active ? theme.text : theme.textMuted, c.icon, 1.75)}
        ${text(px + 35, ry + 19, c.cmd, { fill: theme.text, size: 12.5, font: MONO, weight: c.active ? 600 : 500 })}
        ${text(px + 132, ry + 19, c.desc, { fill: theme.textMuted, size: 12 })}
        ${tagBadge}`;
    })
    .join('\n');

  const kTab = kbdChip(px + 14, footerY + 8, 'Tab', theme, helpers);
  const kArrows = kbdChip(px + 134, footerY + 8, '↑ ↓', theme, helpers);
  const kEnter = kbdChip(px + 242, footerY + 8, '↵', theme, helpers);

  return `${popoverShell(px, py, w, h, theme, '面板_Slash斜杠指令', helpers)}
    ${text(px + 16, py + 23.5, 'All', { fill: theme.text, size: 13, weight: 500 })}
    <rect x="${px + 14}" y="${py + headerH - 2}" width="22" height="2" rx="1" fill="${theme.text}"/>
    ${text(px + 54, py + 23.5, 'Skills', { fill: theme.textMuted, size: 13 })}
    ${text(px + 106, py + 23.5, 'Built-in', { fill: theme.textMuted, size: 13 })}
    ${text(px + w - 14, py + 23.5, '/ Commands', { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.75' })}
    <line x1="${px}" y1="${py + headerH}" x2="${px + w}" y2="${py + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    ${rowsSvg}
    ${text(px + 14, py + headerH + 183, 'Load more commands', { fill: theme.textMuted, size: 12.5 })}
    ${scrollbarThumb(px + w - 5, py + headerH + 8, 60, theme)}

    <line x1="${px}" y1="${footerY}" x2="${px + w}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${kTab.svg}
    ${text(px + 14 + kTab.w + 6, footerY + 22, 'Switch tab', { fill: theme.textMuted, size: 12 })}
    ${kArrows.svg}
    ${text(px + 134 + kArrows.w + 6, footerY + 22, 'Navigate', { fill: theme.textMuted, size: 12 })}
    ${kEnter.svg}
    ${text(px + 242 + kEnter.w + 6, footerY + 22, 'Run', { fill: theme.textMuted, size: 12 })}
  </g>`;
}

function renderMentionPanel(px, py, theme, helpers) {
  const { text, icon, ICONS, MONO } = helpers;
  const w = 532;
  const headerH = 38;
  const bodyH = 204;
  const footerH = 36;
  const h = headerH + bodyH + footerH;
  const footerY = py + headerH + bodyH;

  const files = [
    { name: 'app-top-bar.tsx', path: 'apps/desktop/src/renderer', active: true },
    { name: 'app.tsx', path: 'apps/desktop/src/renderer', active: false },
    { name: 'composer-reference-menu.tsx', path: 'packages/ui/src/components', active: false },
  ];

  const fileRows = files
    .map((f, idx) => {
      const ry = py + headerH + 26 + idx * 30;
      const bg = f.active
        ? `<rect x="${px + 6}" y="${ry}" width="${w - 16}" height="28" rx="7" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `${bg}
        ${icon(px + 14, ry + 7, 14, f.active ? theme.text : theme.textMuted, ICONS.fileCode, 1.75)}
        ${text(px + 35, ry + 18.5, f.name, { fill: theme.text, size: 12.5, font: MONO, weight: f.active ? 500 : 400 })}
        ${text(px + w - 16, ry + 18.5, f.path, { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.75' })}`;
    })
    .join('\n');

  const convY = py + headerH + 124;
  const kTab = kbdChip(px + 14, footerY + 8, 'Tab', theme, helpers);
  const kArrows = kbdChip(px + 134, footerY + 8, '↑ ↓', theme, helpers);
  const kEnter = kbdChip(px + 242, footerY + 8, '↵', theme, helpers);

  return `${popoverShell(px, py, w, h, theme, '面板_At引用菜单', helpers)}
    ${text(px + 16, py + 23.5, 'Files', { fill: theme.text, size: 13, weight: 500 })}
    <rect x="${px + 14}" y="${py + headerH - 2}" width="32" height="2" rx="1" fill="${theme.text}"/>
    ${text(px + 62, py + 23.5, 'Threads', { fill: theme.textMuted, size: 13 })}
    ${text(px + 130, py + 23.5, 'Skills', { fill: theme.textMuted, size: 13 })}
    ${text(px + w - 14, py + 23.5, '@ Mention', { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.75' })}
    <line x1="${px}" y1="${py + headerH}" x2="${px + w}" y2="${py + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    ${text(px + 14, py + headerH + 18, 'Workspace files · new-multica', { fill: theme.textMuted, size: 11.5, weight: 500 })}
    ${fileRows}

    ${text(px + 14, convY + 12, 'Recent threads', { fill: theme.textMuted, size: 11.5, weight: 500 })}
    ${icon(px + 14, convY + 22, 14, theme.textMuted, ICONS.chat, 1.75)}
    ${text(px + 35, convY + 33.5, 'Align Devin layout & dual-layer composer', { fill: theme.text, size: 12.5 })}
    ${text(px + w - 16, convY + 33.5, 'new-multica', { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end', opacity: '0.75' })}

    ${text(px + 14, py + headerH + 188, 'Load more mentions', { fill: theme.textMuted, size: 12.5 })}
    ${scrollbarThumb(px + w - 5, py + headerH + 8, 60, theme)}

    <line x1="${px}" y1="${footerY}" x2="${px + w}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${kTab.svg}
    ${text(px + 14 + kTab.w + 6, footerY + 22, 'Switch tab', { fill: theme.textMuted, size: 12 })}
    ${kArrows.svg}
    ${text(px + 134 + kArrows.w + 6, footerY + 22, 'Navigate', { fill: theme.textMuted, size: 12 })}
    ${kEnter.svg}
    ${text(px + 242 + kEnter.w + 6, footerY + 22, 'Insert', { fill: theme.textMuted, size: 12 })}
  </g>`;
}

function renderQuotaBar(x, y, w, ratio, theme) {
  const clamped = Math.max(0, Math.min(1, ratio));
  const isDark = theme.slug === 'dark';
  const trackFill = isDark ? '#ffffff' : '#0f1720';
  const trackOp = isDark ? '0.1' : '0.08';
  let barFill = theme.accent;
  if (clamped >= 0.9) {
    barFill = isDark ? '#fb7185' : '#dc2626';
  } else if (clamped >= 0.75) {
    barFill = isDark ? '#fbbf24' : '#d97706';
  }
  const fillW = Math.max(4, Math.round(w * clamped));
  return `<rect x="${x}" y="${y}" width="${w}" height="5" rx="2.5" fill="${trackFill}" fill-opacity="${trackOp}"/>
    <rect x="${x}" y="${y}" width="${fillW}" height="5" rx="2.5" fill="${barFill}"/>`;
}

function renderQuotaPanel(px, py, theme, helpers) {
  const { text, icon, ICONS, MONO } = helpers;
  const isDark = theme.slug === 'dark';
  const w = 324;
  const headerH = 38;
  const h = 232;
  const barW = w - 28;
  const compactFill = isDark ? theme.composerInner : theme.secondary;
  const compactW = 84;
  const compactX = px + w - 34 - compactW - 6;
  const compactY = py + 7;

  const meters = [
    {
      title: 'Context window',
      used: '38% used',
      ratio: 0.38,
      left: '76K / 200K tokens',
      right: '124K left',
    },
    {
      title: '5-hour window',
      used: '38% used',
      ratio: 0.38,
      left: 'Resets in 2h 14m',
      right: '62% left',
    },
    {
      title: 'Weekly limit',
      used: '16% used',
      ratio: 0.16,
      left: 'Resets Thu 18:00',
      right: '84% left',
    },
  ];

  const metersSvg = meters
    .map((m, idx) => {
      const ry = py + headerH + 14 + idx * 62;
      return `
        ${text(px + 14, ry + 11, m.title, { fill: theme.text, size: 13, weight: 500 })}
        ${text(px + w - 14, ry + 11, m.used, { fill: theme.text, size: 12.5, font: MONO, weight: 500, anchor: 'end' })}
        ${renderQuotaBar(px + 14, ry + 19.5, barW, m.ratio, theme)}
        ${text(px + 14, ry + 38.5, m.left, { fill: theme.textMuted, size: 11.5, font: MONO })}
        ${text(px + w - 14, ry + 38.5, m.right, { fill: theme.textMuted, size: 11.5, font: MONO, anchor: 'end' })}`;
    })
    .join('\n');

  return `${popoverShell(px, py, w, h, theme, '面板_上下文与账户额度', helpers)}
    ${text(px + 14, py + 23.5, 'Usage & Quota', { fill: theme.textMuted, size: 13, weight: 500 })}
    <g id="按钮_右上角压缩上下文">
      <rect x="${compactX}" y="${compactY}" width="${compactW}" height="24" rx="6" fill="${compactFill}" stroke="${theme.borderControl}" stroke-opacity="${isDark ? '0.16' : '0.1'}" stroke-width="0.75"/>
      ${icon(compactX + 8, compactY + 6, 12, theme.textMuted, ICONS.layers, 1.85)}
      ${text(compactX + 25, compactY + 16, 'Compact', { fill: theme.text, size: 12, weight: 500 })}
    </g>
    ${icon(px + w - 28, py + 11.5, 15, theme.textMuted, ICONS.refresh, 1.8)}
    <line x1="${px}" y1="${py + headerH}" x2="${px + w}" y2="${py + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${metersSvg}
  </g>`;
}

function renderQuotaStatesShowcase(fx, fy, podX, podW, podY, theme, helpers) {
  const { text, renderQuotaRing, quotaRingTone, renderPanelSurface, MONO } = helpers;
  const isDark = theme.slug === 'dark';
  const tileY = fy + 44;
  const tileW = 124;
  const tileH = 112;
  const tileGap = 12;

  const samples = [
    { label: 'Idle · 0%', sub: 'New thread', ratio: 0, active: false },
    { label: 'Normal · 38%', sub: '< 75% used', ratio: 0.38, active: false },
    { label: 'Warn · 78%', sub: '75–89% used', ratio: 0.78, active: false },
    { label: 'Critical · 94%', sub: '≥ 90% used', ratio: 0.94, active: false },
    { label: 'Active · 38%', sub: 'Hover / Open', ratio: 0.38, active: true },
  ];

  const tilesSvg = samples
    .map((s, idx) => {
      const tx = fx + podX + idx * (tileW + tileGap);
      const cx = tx + tileW / 2;
      const cy = tileY + 38;
      const valueColor = s.ratio >= 0.75 ? quotaRingTone(s.ratio, theme, s.active) : theme.text;
      return `<g id="额度状态卡_${idx + 1}">
        <rect x="${tx}" y="${tileY}" width="${tileW}" height="${tileH}" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
        ${renderQuotaRing(cx, cy, s.ratio, theme, { r: 12, strokeW: 3, active: s.active, hitR: 20 })}
        ${text(cx, tileY + 79, s.label, { fill: valueColor, size: 12, font: MONO, weight: 600, anchor: 'middle' })}
        ${text(cx, tileY + 98, s.sub, { fill: theme.textMuted, size: 11, anchor: 'middle' })}
      </g>`;
    })
    .join('\n');

  const specY = tileY + tileH + 12;
  const specH = 70;

  const ringX = fx + podX + podW - 60;
  const tipW = 216;
  const tipH = 30;
  const tipX = fx + podX + podW - tipW;
  const tipY = fy + podY - tipH - 13;
  const tipBg = isDark ? '#232834' : '#111418';
  const tipBorder = isDark ? ' stroke="#ffffff" stroke-opacity="0.14" stroke-width="0.8"' : '';
  const tipFg = '#ffffff';

  return `<g id="额度圆环状态与规范说明">
    ${tilesSvg}
    <rect x="${fx + podX}" y="${specY}" width="${podW}" height="${specH}" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(fx + podX + 14, specY + 26, 'Geometry · 18×18 ring (r 7.9, stroke 2.2, round cap) · 28×28 hit · 8px to Send', { fill: theme.text, size: 11.5, font: MONO })}
    ${text(fx + podX + 14, specY + 50, 'Replaces bottom-right Permission pill (kept in Model footer) · Hover tooltip / Click popover', { fill: theme.textMuted, size: 12 })}

    ${renderPanelSurface(tipX, tipY, tipW, tipH, 7, theme, 'sm')}
    <rect x="${tipX}" y="${tipY}" width="${tipW}" height="${tipH}" rx="7" fill="${tipBg}"${tipBorder}/>
    <polygon points="${ringX - 5},${tipY + tipH} ${ringX + 5},${tipY + tipH} ${ringX},${tipY + tipH + 5}" fill="${tipBg}"/>
    ${text(tipX + tipW / 2, tipY + 19, 'Context 82% · 164K / 200K', { fill: tipFg, size: 11.5, font: MONO, weight: 500, anchor: 'middle' })}
  </g>`;
}

export function buildComposerStateBoardV26(theme, helpers) {
  const { text } = helpers;
  const W = 1440;
  const cardW = 708;
  const gap = 24;
  const headerH = 48;
  const row0H = 496;
  const row1H = 444;
  const row2H = 472;
  const row3H = 460;
  const podW = 668;
  const podX = 20;
  const row1Y = row0H + gap;
  const row2Y = row1Y + row1H + gap;
  const row3Y = row2Y + row2H + gap;
  const titleLabel = theme.slug === 'dark' ? 'Dark' : 'Light';

  const states = [
    {
      id: 'v26_状态01_工作目录选择',
      title: '01 · Working directory',
      col: 0,
      y: 0,
      h: row0H,
      podY: 336,
      trigger: 'directory',
      panel: (fx, fy, podY) => renderDirectoryPanel(fx + podX + 9, fy + podY - 288, theme, helpers),
    },
    {
      id: 'v26_状态02_分支与Worktree',
      title: '02 · Branch & Worktree',
      col: 1,
      y: 0,
      h: row0H,
      podY: 336,
      trigger: 'branch',
      panel: (fx, fy, podY) => renderBranchPanel(fx + podX + 131, fy + podY - 252, theme, helpers),
    },
    {
      id: 'v26_状态03_模型与推理强度',
      title: '03 · Provider & Model',
      col: 0,
      y: row1Y,
      h: row1H,
      podY: 284,
      trigger: 'model',
      panel: (fx, fy, podY) =>
        renderModelPanel(fx + podX + 12, fy + podY + 88 - 292, theme, helpers),
    },
    {
      id: 'v26_状态04_权限模式选择',
      title: '04 · Permission mode (anchored to Model footer)',
      col: 1,
      y: row1Y,
      h: row1H,
      podY: 284,
      trigger: 'model',
      panel: (fx, fy, podY) => {
        const modelX = fx + podX + 12;
        const modelY = fy + podY + 88 - 292;
        return `${renderModelPanel(modelX, modelY, theme, helpers, { permissionOpen: true })}
          ${renderPermissionPanel(modelX + 576 - 340, modelY + 250 - 8 - 204, theme, helpers)}`;
      },
    },
    {
      id: 'v26_状态05_Slash斜杠指令',
      title: '05 · Slash commands',
      col: 0,
      y: row2Y,
      h: row2H,
      podY: 312,
      trigger: 'slash',
      draftText: { prefix: '', token: '/rev', tokenOffset: 0, caretX: 36, mono: true },
      panel: (fx, fy, podY) =>
        renderSlashPanel(fx + podX + 12, fy + podY + 30 - 272, theme, helpers),
    },
    {
      id: 'v26_状态06_At引用菜单',
      title: '06 · @ Mentions',
      col: 1,
      y: row2Y,
      h: row2H,
      podY: 312,
      trigger: 'mention',
      draftText: { prefix: 'Check ', token: '@app', tokenOffset: 46, caretX: 82, mono: true },
      panel: (fx, fy, podY) =>
        renderMentionPanel(fx + podX + 12, fy + podY + 30 - 278, theme, helpers),
    },
    {
      id: 'v26_状态07_圆圈额度展示浮层',
      title: '07 · Active 1-layer composer · Quota ring & Usage popover',
      col: 0,
      y: row3Y,
      h: row3H,
      podY: 330,
      singleLayer: true,
      trigger: 'quota',
      quotaRatio: 0.38,
      panel: (fx, fy, podY) =>
        renderQuotaPanel(fx + podX + podW - 324, fy + podY - 8 - 232, theme, helpers),
    },
    {
      id: 'v26_状态08_额度圆环阈值与悬停态',
      title: '08 · Active 1-layer composer · Quota states & hover tooltip',
      col: 1,
      y: row3Y,
      h: row3H,
      podY: 330,
      singleLayer: true,
      trigger: 'quota-hover',
      quotaRatio: 0.82,
      draftText: {
        prefix: 'Refine ',
        token: 'quota ring',
        tokenOffset: 47,
        caretX: 117,
        mono: false,
      },
      panel: (fx, fy, podY) => renderQuotaStatesShowcase(fx, fy, podX, podW, podY, theme, helpers),
    },
  ];

  const cards = states
    .map((s) => {
      const fx = s.col * (cardW + gap);
      const fy = s.y;
      const composerSvg = s.singleLayer
        ? renderSingleLayerComposerDock(
            fx + podX,
            fy + s.podY,
            podW,
            theme,
            s.trigger,
            helpers,
            s.draftText,
            s.quotaRatio ?? 0.38,
          )
        : renderComposerDock(
            fx + podX,
            fy + s.podY,
            podW,
            theme,
            s.trigger,
            helpers,
            s.draftText,
            s.quotaRatio ?? 0,
          );
      return `<g id="${s.id}">
        <rect x="${fx}" y="${fy}" width="${cardW}" height="${s.h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
        ${text(fx + 18, fy + 26, s.title, { fill: theme.textMuted, size: 13.5, weight: 600 })}
        ${composerSvg}
        ${s.panel(fx, fy, s.podY)}
      </g>`;
    })
    .join('\n');

  return {
    height: headerH + row3Y + row3H,
    body: `
      <g id="v26_输入框状态板标题_${theme.slug}">
        <rect x="0" y="0" width="${W}" height="38" rx="8" fill="${theme.composerTray}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
        ${text(16, 24, `Composer State Panels (Mac 14" Scale · 8 Interactive Popovers) · ${titleLabel}`, { fill: theme.text, size: 14, weight: 600 })}
      </g>
      <g transform="translate(0 ${headerH})">
        ${cards}
      </g>
    `,
  };
}
