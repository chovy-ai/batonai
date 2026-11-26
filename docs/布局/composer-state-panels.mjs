function popoverShell(x, y, w, h, theme, id, helpers) {
  return `<g id="${id}">
    ${helpers.renderPanelSurface(x, y, w, h, 10, theme, 'md')}`;
}

function kbdChip(x, y, label, theme, helpers) {
  const { text, MONO } = helpers;
  const w = Math.max(18, label.length * 7 + 10);
  return {
    w,
    svg: `<rect x="${x}" y="${y}" width="${w}" height="17" rx="4" fill="${theme.secondary}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
      ${text(x + w / 2, y + 11.5, label, { fill: theme.textMuted, size: 10, font: MONO, anchor: 'middle' })}`,
  };
}

function renderComposerDock(x, y, w, theme, activeTrigger, helpers, draftText, quotaRatio = 0.38) {
  const { text, icon, claudeBrandIcon, renderQuotaRing, ICONS, MONO } = helpers;
  const h = 128;
  const innerX = x + 4;
  const innerY = y + 34;
  const innerW = w - 8;
  const innerH = h - 38;

  const triggerPill = (px, py, pw, ph, isActive, alwaysSoft = false, onTray = false) => {
    if (isActive && onTray) {
      return theme.slug === 'dark'
        ? `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="6" fill="#ffffff" fill-opacity="0.08"/>`
        : `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="6" fill="#ffffff" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>`;
    }
    if (isActive) {
      return `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`;
    }
    if (alwaysSoft) {
      return `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionSoftOp}"/>`;
    }
    return '';
  };

  const placeholderText =
    activeTrigger === 'permission' || activeTrigger === 'quota'
      ? 'Ask anything, @ files, / commands'
      : 'Describe what you want to build, @ to reference files or skills, / for commands';

  const branchLabel =
    activeTrigger === 'permission' || activeTrigger === 'quota'
      ? 'codex/ui-polish'
      : 'codex/devin-ui-architec...';

  const editorLine = draftText
    ? `${text(innerX + 14, innerY + 26, draftText.prefix, { fill: theme.text, size: 13 })}
       ${text(innerX + 14 + draftText.tokenOffset, innerY + 26, draftText.token, { fill: theme.accent, size: 13, font: draftText.mono ? MONO : undefined, weight: 500 })}
       <rect x="${innerX + 14 + draftText.caretX}" y="${innerY + 14}" width="1.5" height="15" rx="0.75" fill="${theme.accent}"/>`
    : text(innerX + 14, innerY + 26, placeholderText, {
        fill: theme.textMuted,
        size: 13,
        opacity: '0.78',
      });

  return `<g id="双层嵌套输入框">
    ${helpers.renderComposerTrayRect(x, y, w, h, 16, theme)}
    <g id="顶部上下文栏">
      ${triggerPill(x + 9, y + 6, 108, 22, activeTrigger === 'directory', false, true)}
      ${icon(x + 16, y + 10.5, 13, activeTrigger === 'directory' ? theme.text : theme.textMuted, ICONS.folder, 1.75)}
      ${text(x + 35, y + 21, 'new-multica', { fill: activeTrigger === 'directory' ? theme.text : theme.textMuted, size: 12, weight: activeTrigger === 'directory' ? 500 : 400 })}

      ${triggerPill(x + 121, y + 6, 228, 22, activeTrigger === 'branch', false, true)}
      ${icon(x + 128, y + 10.5, 13, activeTrigger === 'branch' ? theme.text : theme.textMuted, ICONS.gitBranch, 1.75)}
      ${text(x + 146, y + 21, branchLabel, { fill: activeTrigger === 'branch' ? theme.text : theme.textMuted, size: 12, font: MONO, weight: activeTrigger === 'branch' ? 500 : 400 })}
    </g>

    <g id="内层输入卡片">
      ${helpers.renderComposerCardRect(innerX, innerY, innerW, innerH, 13, theme, { active: Boolean(draftText) })}
      ${editorLine}

      ${icon(innerX + 12, innerY + 60, 15, theme.textMuted, ICONS.plus, 1.85)}
      ${triggerPill(innerX + 34, innerY + 54, 178, 26, activeTrigger === 'model', true)}
      ${claudeBrandIcon(innerX + 41, innerY + 60, 14, theme.claude, 1)}
      ${text(innerX + 61, innerY + 71.5, 'Claude Sonnet 4.6', { fill: theme.text, size: 12.5, weight: 500 })}
      ${text(innerX + 176, innerY + 71.5, 'High', { fill: theme.textMuted, size: 12, weight: 400 })}

      ${
        activeTrigger === 'permission'
          ? `${triggerPill(innerX + innerW - 152, innerY + 55, 78, 24, true)}
      ${icon(innerX + innerW - 144, innerY + 60, 14, theme.text, ICONS.shield, 1.75)}
      ${text(innerX + innerW - 126, innerY + 71.5, 'Default', { fill: theme.text, size: 12, weight: 500 })}`
          : ''
      }
      ${renderQuotaRing(innerX + innerW - 53, innerY + 67, quotaRatio, theme, {
        active: activeTrigger === 'quota' || activeTrigger === 'quota-hover',
      })}
      <circle cx="${innerX + innerW - 21}" cy="${innerY + 67}" r="13.5" fill="${theme.actionFill}"/>
      ${icon(innerX + innerW - 28, innerY + 60, 14, theme.actionText, ICONS.arrowUp, 2.2)}
    </g>
  </g>`;
}

function scrollbarThumb(x, y, h, theme) {
  const fill = theme.slug === 'dark' ? '#ffffff' : '#0f1720';
  const op = theme.slug === 'dark' ? '0.18' : '0.16';
  return `<rect x="${x}" y="${y}" width="3" height="${h}" rx="1.5" fill="${fill}" fill-opacity="${op}"/>`;
}

function renderPermissionPanel(px, py, theme, helpers) {
  const { text, icon, ICONS } = helpers;
  const w = 276;
  const headerH = 34;
  const bodyH = 144;
  const h = headerH + bodyH;

  return `${popoverShell(px, py, w, h, theme, '面板_权限模式选择', helpers)}
    ${text(px + 12, py + 21, 'Permission mode', { fill: theme.textMuted, size: 11.5 })}
    ${text(px + w - 12, py + 21, 'Default', { fill: theme.textMuted, size: 11, anchor: 'end', opacity: '0.8' })}
    <line x1="${px}" y1="${py + headerH}" x2="${px + w}" y2="${py + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    <rect x="${px + 5}" y="${py + headerH + 5}" width="${w - 10}" height="42" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${icon(px + 13, py + headerH + 19, 14, theme.text, ICONS.shield, 1.8)}
    ${text(px + 33, py + headerH + 22, 'Default', { fill: theme.text, size: 12, weight: 500 })}
    ${text(px + 33, py + headerH + 37, 'Ask before file edits & commands', { fill: theme.textMuted, size: 10.5 })}
    ${icon(px + w - 23, py + headerH + 20, 12.5, theme.text, ICONS.check, 2.1)}

    ${icon(px + 13, py + headerH + 65, 14, theme.textMuted, ICONS.bot, 1.8)}
    ${text(px + 33, py + headerH + 68, 'Auto-edit', { fill: theme.text, size: 12, weight: 400 })}
    ${text(px + 33, py + headerH + 83, 'Auto-approve edits, ask on commands', { fill: theme.textMuted, size: 10.5 })}

    ${icon(px + 13, py + headerH + 111, 14, theme.textMuted, ICONS.lockOpen, 1.8)}
    ${text(px + 33, py + headerH + 114, 'Full auto', { fill: theme.text, size: 12, weight: 400 })}
    ${text(px + 33, py + headerH + 129, 'Run edits and commands automatically', { fill: theme.textMuted, size: 10.5 })}
  </g>`;
}

function renderDirectoryPanel(px, py, theme, helpers) {
  const { text, icon, ICONS, MONO } = helpers;
  const w = 296;
  const headerH = 34;
  const footerH = 36;
  const bodyH = 162;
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
      const ry = py + headerH + 5 + idx * 32;
      const bg = r.active
        ? `<rect x="${px + 5}" y="${ry}" width="${w - 14}" height="30" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      const badge = r.monogram
        ? `<rect x="${px + 12}" y="${ry + 6}" width="18" height="18" rx="3" fill="${theme.badgeTones[r.tone].fill}"/>` +
          text(px + 21, ry + 18.5, r.monogram, {
            fill: theme.badgeTones[r.tone].text,
            size: 9.5,
            weight: 600,
            font: MONO,
            anchor: 'middle',
          })
        : `<rect x="${px + 12.5}" y="${ry + 6.5}" width="17" height="17" rx="3" fill="none" stroke="${theme.borderControl}" stroke-opacity="${theme.borderControlOp}" stroke-width="1" stroke-dasharray="2.5 2"/>`;
      return `${bg}
        ${badge}
        ${text(px + 37, ry + 13.5, r.title, { fill: theme.text, size: 12, weight: r.active ? 500 : 400 })}
        ${text(px + 37, ry + 25.5, r.path, { fill: theme.textMuted, size: 10, font: MONO })}
        ${r.active ? icon(px + w - 26, ry + 9, 12.5, theme.text, ICONS.check, 2.1) : ''}`;
    })
    .join('\n');

  const loadMoreY = py + headerH + 135;

  return `${popoverShell(px, py, w, h, theme, '面板_工作目录选择', helpers)}
    <!-- 顶部 34px 固定无框搜索栏 -->
    ${icon(px + 12, py + 11, 12.5, theme.textMuted, ICONS.search, 1.8)}
    ${text(px + 31, py + 21, 'Search projects or folders…', { fill: theme.textMuted, size: 12, opacity: '0.78' })}
    <line x1="${px}" y1="${py + headerH}" x2="${px + w}" y2="${py + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    <!-- 紧凑滚动列表区 + 内联 Load More（规范：不展示剩余数量） -->
    ${rowsSvg}
    ${text(px + 13, loadMoreY + 15, 'Load more folders', { fill: theme.textMuted, size: 11.5 })}
    ${scrollbarThumb(px + w - 5, py + headerH + 6, 56, theme)}

    <!-- 底部 36px 固定操作栏 -->
    <line x1="${px}" y1="${footerY}" x2="${px + w}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${icon(px + 12, footerY + 11.5, 13, theme.textMuted, ICONS.folder, 1.75)}
    ${text(px + 31, footerY + 22, 'Choose another folder…', { fill: theme.textMuted, size: 11.5 })}
    ${text(px + w - 12, footerY + 21.5, '⌘O', { fill: theme.textMuted, size: 10.5, font: MONO, anchor: 'end', opacity: '0.7' })}
  </g>`;
}

function renderBranchPanel(px, py, theme, helpers) {
  const { text, icon, ICONS, MONO } = helpers;
  const w = 314;
  const headerH = 34;
  const footerH = 36;
  const bodyH = 140;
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
      const ry = py + headerH + 35 + idx * 26;
      return `${icon(px + 12, ry + 6.5, 12.5, theme.textMuted, ICONS.gitBranch, 1.75)}
        ${text(px + 31, ry + 16.5, b.name, { fill: theme.text, size: 11.5, font: MONO })}
        ${text(px + w - 16, ry + 16.5, b.time, { fill: theme.textMuted, size: 10.5, font: MONO, anchor: 'end', opacity: '0.75' })}`;
    })
    .join('\n');

  const loadMoreY = py + headerH + 115;

  return `${popoverShell(px, py, w, h, theme, '面板_Git分支与Worktree', helpers)}
    <!-- 顶部 34px 固定无框搜索栏 -->
    ${icon(px + 12, py + 11, 12.5, theme.textMuted, ICONS.search, 1.8)}
    ${text(px + 31, py + 21, 'Search or create a branch…', { fill: theme.textMuted, size: 12, opacity: '0.78' })}
    <line x1="${px}" y1="${py + headerH}" x2="${px + w}" y2="${py + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    <!-- 紧凑滚动分支区 + 内联 Load More（规范：不展示剩余数量） -->
    <rect x="${px + 5}" y="${py + headerH + 5}" width="${w - 14}" height="28" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${icon(px + 12, py + headerH + 12.5, 12.5, theme.text, ICONS.gitBranch, 1.8)}
    ${text(px + 31, py + headerH + 22.5, 'codex/devin-ui-architecture', { fill: theme.text, size: 11.5, font: MONO, weight: 500 })}
    <rect x="${px + w - 82}" y="${py + headerH + 11}" width="48" height="16" rx="4" fill="${wtTone.fill}"/>
    ${text(px + w - 58, py + headerH + 22, 'Worktree', { fill: wtTone.text, size: 9.5, weight: 500, anchor: 'middle' })}
    ${icon(px + w - 26, py + headerH + 12.5, 12.5, theme.text, ICONS.check, 2.1)}

    ${branchRows}
    ${text(px + 13, loadMoreY + 15, 'Load more branches', { fill: theme.textMuted, size: 11.5 })}
    ${scrollbarThumb(px + w - 5, py + headerH + 6, 48, theme)}

    <!-- 底部 36px 固定操作栏 -->
    <line x1="${px}" y1="${footerY}" x2="${px + w}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${icon(px + 12, footerY + 11.5, 13, theme.textMuted, ICONS.plus, 1.85)}
    ${text(px + 31, footerY + 22, 'New worktree branch from main', { fill: theme.text, size: 11.5, weight: 500 })}
    ${icon(px + w - 22, footerY + 12.5, 11.5, theme.textMuted, ICONS.chevRight, 1.8)}
  </g>`;
}

function renderModelPanel(px, py, theme, helpers) {
  const { text, icon, claudeBrandIcon, openaiBrandIcon, antigravityBrandIcon, ICONS, MONO } =
    helpers;
  const w = 488;
  const headerH = 34;
  const bodyH = 216;
  const footerH = 38;
  const h = bodyH + footerH;
  const railW = 40;
  const rightW = 160;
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
      const ry = py + headerH + 5 + idx * 29;
      const bg = m.active
        ? `<rect x="${cmdX + 5}" y="${ry}" width="${cmdW - 14}" height="27" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      const inlineCheck = m.active
        ? icon(cmdX + 150, ry + 7.5, 11.5, theme.textMuted, ICONS.check, 2.1)
        : '';
      return `${bg}
        ${claudeBrandIcon(cmdX + 12, ry + 7, 13, theme.claude, 1)}
        ${text(cmdX + 32, ry + 17.5, m.name, { fill: theme.text, size: 12, weight: m.active ? 500 : 400 })}
        ${inlineCheck}
        ${text(cmdX + cmdW - 16, ry + 17, m.shortcut, { fill: theme.textMuted, size: 10.5, font: MONO, anchor: 'end', opacity: '0.7' })}`;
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
      const ry = py + headerH + 5 + idx * 25;
      const bg = e.active
        ? `<rect x="${effX + 5}" y="${ry}" width="${rightW - 10}" height="23" rx="5" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `${bg}
        ${text(effX + 12, ry + 15.5, e.label, { fill: e.active ? theme.text : theme.textMuted, size: 12, weight: e.active ? 500 : 400 })}
        ${e.active ? icon(effX + rightW - 21, ry + 5.5, 12, theme.text, ICONS.check, 2.1) : ''}`;
    })
    .join('\n');

  return `${popoverShell(px, py, w, h, theme, '面板_复刻三栏底栏模型选择器', helpers)}
    <!-- 顶部 34px 分割线 + 纵向三栏分割线 -->
    <line x1="${cmdX}" y1="${py + headerH}" x2="${px + w}" y2="${py + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <line x1="${cmdX}" y1="${py}" x2="${cmdX}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <line x1="${effX}" y1="${py}" x2="${effX}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    <!-- 左栏 40px：纯 Provider 品牌图标纵栏（Claude / Codex / Antigravity） -->
    <rect x="${px + 5}" y="${py + 5}" width="30" height="30" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>
    ${claudeBrandIcon(px + 12, py + 12, 16, theme.claude, 1)}
    ${openaiBrandIcon(px + 12, py + 47, 16, theme.openai, 0.72)}
    ${antigravityBrandIcon ? antigravityBrandIcon(px + 12, py + 82, 16, theme.textMuted, 0.85) : ''}

    <!-- 中栏 288px：搜索模型 + 紧凑列表 + 显示更多（规范：不展示剩余数量） -->
    ${icon(cmdX + 12, py + 11, 12.5, theme.textMuted, ICONS.search, 1.8)}
    ${text(cmdX + 31, py + 21, 'Search models…', { fill: theme.textMuted, size: 12, opacity: '0.78' })}
    ${modelsSvg}
    ${text(cmdX + 13, py + 201, 'Show more models', { fill: theme.textMuted, size: 11.5 })}
    ${scrollbarThumb(cmdX + cmdW - 5, py + headerH + 6, 60, theme)}

    <!-- 右栏 160px：推理强度 + 底部上下文档位 -->
    ${text(effX + 12, py + 21, 'Reasoning', { fill: theme.textMuted, size: 11.5 })}
    ${text(effX + rightW - 12, py + 21, 'Sonnet 4.6', { fill: theme.textMuted, size: 11, anchor: 'end', opacity: '0.8' })}
    ${effortsSvg}

    <line x1="${effX}" y1="${py + 168}" x2="${px + w}" y2="${py + 168}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(effX + 12, py + 186, 'Context window', { fill: theme.textMuted, size: 10.5 })}
    ${text(effX + 12, py + 203, 'Standard · 200K', { fill: theme.text, size: 12, weight: 500 })}
    ${icon(effX + rightW - 20, py + 189, 11.5, theme.textMuted, ICONS.chevRight, 1.8)}

    <!-- 底部 38px 紧凑横贯工具栏 -->
    <line x1="${px}" y1="${footerY}" x2="${px + w}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${px + 8}" y="${footerY + 6}" width="122" height="26" rx="6" fill="${theme.secondary}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    <rect x="${px + 10}" y="${footerY + 8}" width="62" height="22" rx="4.5" fill="${theme.slug === 'dark' ? '#ffffff' : '#ffffff'}" fill-opacity="${theme.slug === 'dark' ? '0.09' : '1'}"/>
    ${text(px + 41, footerY + 23, 'Standard', { fill: theme.text, size: 11.5, weight: 500, anchor: 'middle' })}
    ${icon(px + 79, footerY + 13.5, 11, theme.textMuted, ICONS.zap, 1.8)}
    ${text(px + 93, footerY + 23, 'Fast', { fill: theme.textMuted, size: 11.5 })}

    ${icon(px + w - 92, footerY + 12.5, 12.5, theme.textMuted, ICONS.shield, 1.75)}
    ${text(px + w - 74, footerY + 23, 'Default', { fill: theme.textMuted, size: 11.5 })}
    ${icon(px + w - 25, footerY + 13.5, 10.5, theme.textMuted, ICONS.chevUp, 1.8)}
  </g>`;
}

function renderSlashPanel(px, py, theme, helpers) {
  const { text, icon, ICONS, MONO } = helpers;
  const w = 432;
  const headerH = 34;
  const bodyH = 166;
  const footerH = 32;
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
      const ry = py + headerH + 5 + idx * 27;
      const bg = c.active
        ? `<rect x="${px + 5}" y="${ry}" width="${w - 14}" height="25" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      const tagBadge = c.tag
        ? `<rect x="${px + w - 50}" y="${ry + 5}" width="32" height="15" rx="4" fill="${skillTone.fill}"/>
           ${text(px + w - 34, ry + 15.5, c.tag, { fill: skillTone.text, size: 9.5, weight: 500, anchor: 'middle' })}`
        : '';
      return `${bg}
        ${icon(px + 12, ry + 6, 12.5, c.active ? theme.text : theme.textMuted, c.icon, 1.75)}
        ${text(px + 30, ry + 16, c.cmd, { fill: theme.text, size: 11.5, font: MONO, weight: c.active ? 600 : 500 })}
        ${text(px + 114, ry + 16, c.desc, { fill: theme.textMuted, size: 11 })}
        ${tagBadge}`;
    })
    .join('\n');

  const kTab = kbdChip(px + 12, footerY + 7.5, 'Tab', theme, helpers);
  const kArrows = kbdChip(px + 116, footerY + 7.5, '↑ ↓', theme, helpers);
  const kEnter = kbdChip(px + 206, footerY + 7.5, '↵', theme, helpers);

  return `${popoverShell(px, py, w, h, theme, '面板_Slash斜杠指令', helpers)}
    <!-- 顶部 34px 分类下划线 Tab 栏 -->
    ${text(px + 14, py + 21, 'All', { fill: theme.text, size: 11.5, weight: 500 })}
    <rect x="${px + 12}" y="${py + headerH - 2}" width="20" height="2" rx="1" fill="${theme.text}"/>
    ${text(px + 48, py + 21, 'Skills', { fill: theme.textMuted, size: 11.5 })}
    ${text(px + 94, py + 21, 'Built-in', { fill: theme.textMuted, size: 11.5 })}
    ${text(px + w - 12, py + 21, '/ Commands', { fill: theme.textMuted, size: 10.5, font: MONO, anchor: 'end', opacity: '0.75' })}
    <line x1="${px}" y1="${py + headerH}" x2="${px + w}" y2="${py + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    <!-- 紧凑指令列表 + Load More（规范：不展示剩余数量） -->
    ${rowsSvg}
    ${text(px + 13, py + headerH + 154, 'Load more commands', { fill: theme.textMuted, size: 11.5 })}
    ${scrollbarThumb(px + w - 5, py + headerH + 6, 54, theme)}

    <!-- 底部 32px 紧凑键盘提示栏 -->
    <line x1="${px}" y1="${footerY}" x2="${px + w}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${kTab.svg}
    ${text(px + 12 + kTab.w + 5, footerY + 19.5, 'Switch tab', { fill: theme.textMuted, size: 10.5 })}
    ${kArrows.svg}
    ${text(px + 116 + kArrows.w + 5, footerY + 19.5, 'Navigate', { fill: theme.textMuted, size: 10.5 })}
    ${kEnter.svg}
    ${text(px + 206 + kEnter.w + 5, footerY + 19.5, 'Run', { fill: theme.textMuted, size: 10.5 })}
  </g>`;
}

function renderMentionPanel(px, py, theme, helpers) {
  const { text, icon, ICONS, MONO } = helpers;
  const w = 432;
  const headerH = 34;
  const bodyH = 172;
  const footerH = 32;
  const h = headerH + bodyH + footerH;
  const footerY = py + headerH + bodyH;

  const files = [
    { name: 'app-top-bar.tsx', path: 'apps/desktop/src/renderer', active: true },
    { name: 'app.tsx', path: 'apps/desktop/src/renderer', active: false },
    { name: 'composer-reference-menu.tsx', path: 'packages/ui/src/components', active: false },
  ];

  const fileRows = files
    .map((f, idx) => {
      const ry = py + headerH + 22 + idx * 26;
      const bg = f.active
        ? `<rect x="${px + 5}" y="${ry}" width="${w - 14}" height="24" rx="6" fill="${theme.selection}" fill-opacity="${theme.selectionOp}"/>`
        : '';
      return `${bg}
        ${icon(px + 12, ry + 5.5, 12.5, f.active ? theme.text : theme.textMuted, ICONS.fileCode, 1.75)}
        ${text(px + 30, ry + 15.5, f.name, { fill: theme.text, size: 11.5, font: MONO, weight: f.active ? 500 : 400 })}
        ${text(px + w - 16, ry + 15.5, f.path, { fill: theme.textMuted, size: 10.5, font: MONO, anchor: 'end', opacity: '0.72' })}`;
    })
    .join('\n');

  const convY = py + headerH + 106;
  const kTab = kbdChip(px + 12, footerY + 7.5, 'Tab', theme, helpers);
  const kArrows = kbdChip(px + 116, footerY + 7.5, '↑ ↓', theme, helpers);
  const kEnter = kbdChip(px + 206, footerY + 7.5, '↵', theme, helpers);

  return `${popoverShell(px, py, w, h, theme, '面板_At引用菜单', helpers)}
    <!-- 顶部 34px 分类下划线 Tab 栏（对齐 ComposerReferenceMenu） -->
    ${text(px + 14, py + 21, 'Files', { fill: theme.text, size: 11.5, weight: 500 })}
    <rect x="${px + 12}" y="${py + headerH - 2}" width="28" height="2" rx="1" fill="${theme.text}"/>
    ${text(px + 54, py + 21, 'Threads', { fill: theme.textMuted, size: 11.5 })}
    ${text(px + 114, py + 21, 'Skills', { fill: theme.textMuted, size: 11.5 })}
    ${text(px + w - 12, py + 21, '@ Mention', { fill: theme.textMuted, size: 10.5, font: MONO, anchor: 'end', opacity: '0.75' })}
    <line x1="${px}" y1="${py + headerH}" x2="${px + w}" y2="${py + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    <!-- 分组 1：工作区文件 -->
    ${text(px + 13, py + headerH + 15, 'Workspace files · new-multica', { fill: theme.textMuted, size: 10.5, weight: 500 })}
    ${fileRows}

    <!-- 分组 2：本机会话 -->
    ${text(px + 13, convY + 12, 'Recent threads', { fill: theme.textMuted, size: 10.5, weight: 500 })}
    ${icon(px + 12, convY + 21, 12.5, theme.textMuted, ICONS.chat, 1.75)}
    ${text(px + 30, convY + 31, 'Align Devin layout & dual-layer composer', { fill: theme.text, size: 11.5 })}
    ${text(px + w - 16, convY + 31, 'new-multica', { fill: theme.textMuted, size: 10.5, font: MONO, anchor: 'end', opacity: '0.72' })}

    <!-- 内联 Load More（规范：不展示剩余数量） -->
    ${text(px + 13, py + headerH + 160, 'Load more mentions', { fill: theme.textMuted, size: 11.5 })}
    ${scrollbarThumb(px + w - 5, py + headerH + 6, 52, theme)}

    <!-- 底部 32px 紧凑键盘提示栏 -->
    <line x1="${px}" y1="${footerY}" x2="${px + w}" y2="${footerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${kTab.svg}
    ${text(px + 12 + kTab.w + 5, footerY + 19.5, 'Switch tab', { fill: theme.textMuted, size: 10.5 })}
    ${kArrows.svg}
    ${text(px + 116 + kArrows.w + 5, footerY + 19.5, 'Navigate', { fill: theme.textMuted, size: 10.5 })}
    ${kEnter.svg}
    ${text(px + 206 + kEnter.w + 5, footerY + 19.5, 'Insert', { fill: theme.textMuted, size: 10.5 })}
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
  const w = 276;
  const headerH = 34;
  const h = 264;
  const barW = w - 24;
  const dividerY = py + 132;

  return `${popoverShell(px, py, w, h, theme, '面板_上下文与账户额度', helpers)}
    <!-- 顶部标题栏 + 刷新图标 -->
    ${text(px + 12, py + 21, 'Usage & Quota', { fill: theme.textMuted, size: 11.5, weight: 500 })}
    ${icon(px + w - 24, py + 10.5, 13, theme.textMuted, ICONS.refresh, 1.8)}
    <line x1="${px}" y1="${py + headerH}" x2="${px + w}" y2="${py + headerH}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    <!-- 分区 1：当前会话上下文 -->
    ${text(px + 12, py + headerH + 20, 'Context window', { fill: theme.text, size: 12, weight: 500 })}
    ${text(px + w - 12, py + headerH + 20, '38% used', { fill: theme.text, size: 11.5, font: MONO, weight: 500, anchor: 'end' })}
    ${renderQuotaBar(px + 12, py + headerH + 29, barW, 0.38, theme)}
    ${text(px + 12, py + headerH + 48, '76K / 200K tokens', { fill: theme.textMuted, size: 10.5, font: MONO })}
    ${text(px + w - 12, py + headerH + 48, '124K left', { fill: theme.textMuted, size: 10.5, font: MONO, anchor: 'end' })}
    <rect x="${px + 12}" y="${py + headerH + 60}" width="${barW}" height="26" rx="6" fill="${theme.secondary}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(px + w / 2, py + headerH + 77, 'Compact context', { fill: theme.text, size: 11.5, weight: 500, anchor: 'middle' })}

    <!-- 分割线 -->
    <line x1="${px}" y1="${dividerY}" x2="${px + w}" y2="${dividerY}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>

    <!-- 分区 2：账户额度窗口 -->
    ${text(px + 12, dividerY + 18, 'Account quota', { fill: theme.textMuted, size: 10.5, weight: 500 })}

    ${text(px + 12, dividerY + 37, '5-hour window', { fill: theme.text, size: 12 })}
    ${text(px + w - 12, dividerY + 37, '38% used', { fill: theme.text, size: 11, font: MONO, weight: 500, anchor: 'end' })}
    ${renderQuotaBar(px + 12, dividerY + 45, barW, 0.38, theme)}
    ${text(px + 12, dividerY + 62, 'Resets in 2h 14m', { fill: theme.textMuted, size: 10, font: MONO })}
    ${text(px + w - 12, dividerY + 62, '62% left', { fill: theme.textMuted, size: 10, font: MONO, anchor: 'end' })}

    ${text(px + 12, dividerY + 86, 'Weekly limit', { fill: theme.text, size: 12 })}
    ${text(px + w - 12, dividerY + 86, '16% used', { fill: theme.text, size: 11, font: MONO, weight: 500, anchor: 'end' })}
    ${renderQuotaBar(px + 12, dividerY + 94, barW, 0.16, theme)}
    ${text(px + 12, dividerY + 111, 'Resets Thu 18:00', { fill: theme.textMuted, size: 10, font: MONO })}
    ${text(px + w - 12, dividerY + 111, '84% left', { fill: theme.textMuted, size: 10, font: MONO, anchor: 'end' })}
  </g>`;
}

function renderQuotaStatesShowcase(fx, fy, podX, podW, podY, theme, helpers) {
  const { text, renderQuotaRing, quotaRingTone, renderPanelSurface, MONO } = helpers;
  const isDark = theme.slug === 'dark';
  const tileY = fy + 44;
  const tileW = 108;
  const tileH = 106;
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
        ${renderQuotaRing(cx, cy, s.ratio, theme, { r: 11, strokeW: 2.8, active: s.active, hitR: 18 })}
        ${text(cx, tileY + 76, s.label, { fill: valueColor, size: 11, font: MONO, weight: 600, anchor: 'middle' })}
        ${text(cx, tileY + 93, s.sub, { fill: theme.textMuted, size: 10, anchor: 'middle' })}
      </g>`;
    })
    .join('\n');

  const specY = tileY + tileH + 14;
  const specH = 62;

  // Hover tooltip positioned cleanly above the 82% amber quota ring in the bottom composer
  const innerX = fx + podX + 4;
  const innerW = podW - 8;
  const innerY = fy + podY + 34;
  const tipW = 176;
  const tipH = 26;
  const tipX = innerX + innerW - tipW - 10;
  const tipY = innerY + 14;
  const tipBg = isDark ? '#232834' : '#111418';
  const tipBorder = isDark ? ' stroke="#ffffff" stroke-opacity="0.14" stroke-width="0.8"' : '';
  const tipFg = '#ffffff';

  return `<g id="额度圆环状态与规范说明">
    ${tilesSvg}
    <rect x="${fx + podX}" y="${specY}" width="${podW}" height="${specH}" rx="8" fill="${theme.sidebar}" stroke="${theme.borderDivider}" stroke-opacity="${theme.borderDividerOp}" stroke-width="1"/>
    ${text(fx + podX + 12, specY + 23, 'Geometry · 16×16 ring (r 7.25, stroke 2.1, round cap) · 26×26 hit · 8px to Send', { fill: theme.text, size: 10.5, font: MONO })}
    ${text(fx + podX + 12, specY + 43, 'Replaces bottom-right Permission pill (kept in Model footer) · Hover tooltip / Click popover', { fill: theme.textMuted, size: 11 })}

    <!-- 悬停提示胶囊示例（悬浮于底部输入框 82% 预警圆环正上方） -->
    ${renderPanelSurface(tipX, tipY, tipW, tipH, 7, theme, 'sm')}
    <rect x="${tipX}" y="${tipY}" width="${tipW}" height="${tipH}" rx="7" fill="${tipBg}"${tipBorder}/>
    ${text(tipX + tipW / 2, tipY + 16.5, 'Context 82% · 164K / 200K', { fill: tipFg, size: 10.5, font: MONO, weight: 500, anchor: 'middle' })}
  </g>`;
}

export function buildComposerStateBoard(theme, helpers) {
  const { text } = helpers;
  const cardW = 628;
  const row0H = 424;
  const row1H = 428;
  const row2H = 416;
  const row3H = 440;
  const gap = 24;
  const podW = 588;
  const podX = 20;
  const row3Y = row0H + gap + row1H + gap + row2H + gap;

  const states = [
    {
      id: '状态01_工作目录选择',
      title: '01 · Working directory',
      col: 0,
      row: 0,
      y: 0,
      h: row0H,
      podY: 278,
      trigger: 'directory',
      panel: (fx, fy, podY) => renderDirectoryPanel(fx + podX + 9, fy + podY - 240, theme, helpers),
    },
    {
      id: '状态02_分支与Worktree',
      title: '02 · Branch & Worktree',
      col: 1,
      row: 0,
      y: 0,
      h: row0H,
      podY: 278,
      trigger: 'branch',
      panel: (fx, fy, podY) => renderBranchPanel(fx + podX + 121, fy + podY - 218, theme, helpers),
    },
    {
      id: '状态03_模型与推理强度',
      title: '03 · Provider & Model',
      col: 0,
      row: 1,
      y: row0H + gap,
      h: row1H,
      podY: 282,
      trigger: 'model',
      panel: (fx, fy, podY) =>
        renderModelPanel(fx + podX + 12, fy + podY + 80 - 254, theme, helpers),
    },
    {
      id: '状态04_权限模式选择',
      title: '04 · Permission mode (via Model footer / standalone spec)',
      col: 1,
      row: 1,
      y: row0H + gap,
      h: row1H,
      podY: 282,
      trigger: 'permission',
      panel: (fx, fy, podY) =>
        renderPermissionPanel(fx + podX + podW - 284, fy + podY + 80 - 178, theme, helpers),
    },
    {
      id: '状态05_Slash斜杠指令',
      title: '05 · Slash commands',
      col: 0,
      row: 2,
      y: row0H + gap + row1H + gap,
      h: row2H,
      podY: 270,
      trigger: 'slash',
      draftText: { prefix: '', token: '/rev', tokenOffset: 0, caretX: 31, mono: true },
      panel: (fx, fy, podY) =>
        renderSlashPanel(fx + podX + 12, fy + podY + 34 - 238, theme, helpers),
    },
    {
      id: '状态06_At引用菜单',
      title: '06 · @ Mentions',
      col: 1,
      row: 2,
      y: row0H + gap + row1H + gap,
      h: row2H,
      podY: 270,
      trigger: 'mention',
      draftText: { prefix: 'Check ', token: '@app', tokenOffset: 42, caretX: 76, mono: true },
      panel: (fx, fy, podY) =>
        renderMentionPanel(fx + podX + 12, fy + podY + 34 - 244, theme, helpers),
    },
    {
      id: '状态07_圆圈额度展示浮层',
      title: '07 · Circular quota ring & Usage popover',
      col: 0,
      row: 3,
      y: row3Y,
      h: row3H,
      podY: 294,
      trigger: 'quota',
      quotaRatio: 0.38,
      panel: (fx, fy, podY) =>
        renderQuotaPanel(fx + podX + podW - 284, fy + podY - 188, theme, helpers),
    },
    {
      id: '状态08_额度圆环阈值与悬停态',
      title: '08 · Quota ring states, thresholds & hover tooltip',
      col: 1,
      row: 3,
      y: row3Y,
      h: row3H,
      podY: 294,
      trigger: 'quota-hover',
      quotaRatio: 0.82,
      draftText: {
        prefix: 'Refine ',
        token: 'quota ring',
        tokenOffset: 47,
        caretX: 112,
        mono: false,
      },
      panel: (fx, fy, podY) => renderQuotaStatesShowcase(fx, fy, podX, podW, podY, theme, helpers),
    },
  ];

  const body = states
    .map((s) => {
      const fx = s.col * (cardW + gap);
      const fy = s.y;
      return `<g id="${s.id}">
        <rect x="${fx}" y="${fy}" width="${cardW}" height="${s.h}" rx="12" fill="${theme.canvas}" stroke="${theme.borderSubtle}" stroke-opacity="${theme.borderSubtleOp}" stroke-width="1"/>
        ${text(fx + 16, fy + 24, s.title, { fill: theme.textMuted, size: 12, weight: 500 })}
        ${renderComposerDock(fx + podX, fy + s.podY, podW, theme, s.trigger, helpers, s.draftText, s.quotaRatio ?? 0.38)}
        ${s.panel(fx, fy, s.podY)}
      </g>`;
    })
    .join('\n');

  return {
    height: row3Y + row3H,
    body,
  };
}
