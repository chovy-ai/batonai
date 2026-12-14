import { useService } from '@batonai/bedrock/di/react';
import { IConversationService } from '@batonai/feature-conversation';
import type { SubtaskThreadTarget } from '@batonai/feature-conversation/views';
import { IHostFileService } from '@batonai/infra';
import { formatShortcut, usePersistCallback, useTranslator } from '@batonai/ui';
import type { WorkspaceRightPanelProps } from '@batonai/ui/components';
import { useMemo, useRef } from 'react';
import { desktopMessages } from '../../desktop-i18n';
import { IShellService, type RightPanelSurface } from '../contract/shell.interface';

type SurfaceTab = NonNullable<WorkspaceRightPanelProps['surfaces']>[number];
type CreateAction = NonNullable<WorkspaceRightPanelProps['createActions']>[number];
type CreateKind = CreateAction['kind'];
type ContextAction = Parameters<NonNullable<WorkspaceRightPanelProps['onContextAction']>>[1];

function formatPreviewTitle(url: string | undefined, title: string | undefined, fallback: string) {
  const trimmedTitle = title?.trim();
  if (trimmedTitle && trimmedTitle !== url) {
    return trimmedTitle;
  }
  if (url) {
    try {
      return new URL(url).host || fallback;
    } catch {
      return url;
    }
  }
  return fallback;
}

function titleForSurface(
  surface: RightPanelSurface,
  defaults: {
    readonly subtasks: string;
    readonly diff: string;
    readonly files: string;
    readonly preview: string;
    readonly sideChat: string;
  },
): { title: string; tooltip?: string } {
  switch (surface.kind) {
    case 'subtasks':
      return { title: defaults.subtasks };
    case 'diff':
      return { title: defaults.diff };
    case 'files':
      return { title: defaults.files };
    case 'file':
      return { title: surface.path.split('/').pop() ?? surface.path, tooltip: surface.path };
    case 'preview':
      return {
        title: formatPreviewTitle(surface.url, surface.title, defaults.preview),
        tooltip: surface.url,
      };
    case 'thread':
      return {
        title:
          surface.title ??
          (surface.threadKind === 'side-chat' ? defaults.sideChat : defaults.subtasks),
      };
  }
}

function resolveSurfaceStatus(
  surface: RightPanelSurface,
  conversation: IConversationService,
): SurfaceTab['status'] {
  if (surface.kind === 'subtasks') {
    if (conversation.model.waitingSubtasks.length > 0) {
      return 'waiting';
    }
    const running = conversation.model.subtasks.some(
      (item) => item.status === 'running' || item.status === 'queued',
    );
    return running ? 'running' : 'idle';
  }
  if (surface.kind === 'thread') {
    const task = conversation.model.subtasks.find((item) => item.owner.id === surface.targetId);
    if (task?.interaction?.status === 'pending') {
      return 'waiting';
    }
    return task?.status === 'running' || task?.status === 'queued' ? 'running' : 'idle';
  }
  return 'idle';
}

function dispatchContextAction(
  shell: IShellService,
  surfaceId: string,
  action: ContextAction,
  selectedIds: readonly string[],
  onNavigateConversation?: (conversationId: string) => void,
): void {
  const target = shell.model.rightPanelSurfaces.find((item) => item.id === surfaceId);
  switch (action) {
    case 'open-in-main':
      if (target?.kind === 'thread') {
        onNavigateConversation?.(target.targetId);
        shell.closeSurface(surfaceId);
      }
      return;
    case 'keep-open':
      return;
    case 'copy-path':
      if (target?.kind === 'file') {
        void navigator.clipboard?.writeText(target.path);
      }
      return;
    case 'duplicate':
      if (target?.kind === 'preview') {
        shell.openSurface({
          id: `preview:${crypto.randomUUID()}`,
          kind: 'preview',
          url: target.url,
          title: target.title,
        });
      }
      return;
    case 'close':
      shell.closeSurface(surfaceId);
      return;
    case 'close-selected':
      shell.closeSurfaces(selectedIds.length > 0 ? selectedIds : [surfaceId]);
      return;
    case 'close-others':
      shell.closeOtherSurfaces(surfaceId);
      return;
    case 'close-right':
      shell.closeSurfacesToRight(surfaceId);
      return;
    case 'close-all':
      shell.closeAllSurfaces();
      return;
  }
}

export function useRightPanelHost(onNavigateConversation?: (conversationId: string) => void) {
  const shell = useService(IShellService);
  const conversation = useService(IConversationService);
  const hostFile = useService(IHostFileService);
  const t = useTranslator(desktopMessages);

  const hasConversation = Boolean(conversation.model.conversationId);
  const labels = useMemo(
    () => ({
      subtasks: t('rightPanelSubtasks'),
      diff: t('rightPanelDiff'),
      files: t('rightPanelFiles'),
      preview: t('rightPanelPreview'),
      terminal: t('rightPanelTerminal'),
      close: t('rightPanelClose'),
      maximize: t('rightPanelMaximize'),
      restore: t('rightPanelRestore'),
      resize: t('rightPanelResize'),
      placeholderTitle: t('rightPanelPlaceholderTitle'),
      placeholderDescription: t('rightPanelPlaceholderDescription'),
      panelTitle: t('rightPanelTitle'),
      addSurface: t('rightPanelAddSurface'),
      addSurfaceTooltip: `${t('rightPanelAddSurface')} (${formatShortcut(['Mod', 't'])})`,
      emptyStateTitle: t('rightPanelEmptyStateTitle'),
      closeTab: t('rightPanelCloseTab'),
      scrollTabsLeft: t('rightPanelScrollLeft'),
      scrollTabsRight: t('rightPanelScrollRight'),
      maximizeTooltip: t('rightPanelMaximizeTooltip', {
        shortcut: formatShortcut(['Mod', 'Alt', 'e']),
      }),
      restoreTooltip: t('rightPanelRestoreTooltip', {
        shortcut: formatShortcut(['Mod', 'Alt', 'e']),
      }),
      closeTooltip: t('rightPanelCloseTooltip', {
        shortcut: formatShortcut(['Mod', 'Alt', 'b']),
      }),
      contextOpenInMain: t('rightPanelContextOpenInMain'),
      contextCopyPath: t('rightPanelContextCopyPath'),
      contextDuplicate: t('rightPanelContextDuplicate'),
      contextClose: t('rightPanelContextClose'),
      contextCloseSelected: t('rightPanelContextCloseSelected'),
      contextCloseOthers: t('rightPanelContextCloseOthers'),
      contextCloseRight: t('rightPanelContextCloseRight'),
      contextCloseAll: t('rightPanelContextCloseAll'),
    }),
    [t],
  );

  const createActions = useMemo<readonly CreateAction[]>(
    () => [
      { kind: 'subtasks', label: t('rightPanelSubtasks'), shortcut: 'U', available: true },
      {
        kind: 'side-chat',
        label: t('rightPanelSideChat'),
        description: t('rightPanelSideChatDescription'),
        shortcut: 'S',
        available: hasConversation,
        disabledReason: t('rightPanelSideChatUnavailable'),
      },
      {
        kind: 'files',
        label: t('rightPanelFiles'),
        shortcut: 'F',
        available: hasConversation,
        disabledReason: t('rightPanelFilesUnavailable'),
      },
      {
        kind: 'diff',
        label: t('rightPanelDiff'),
        shortcut: 'D',
        available: hasConversation,
        disabledReason: t('rightPanelDiffUnavailable'),
      },
      { kind: 'preview', label: t('rightPanelPreview'), shortcut: 'B', available: true },
      {
        kind: 'terminal',
        label: t('rightPanelTerminal'),
        shortcut: 'T',
        available: false,
        disabledReason: t('rightPanelTerminalUnavailable'),
      },
    ],
    [hasConversation, t],
  );

  const titleDefaults = {
    subtasks: labels.subtasks,
    diff: labels.diff,
    files: labels.files,
    preview: labels.preview,
    sideChat: t('rightPanelSideChat'),
  };
  const surfaces: readonly SurfaceTab[] = shell.model.rightPanelSurfaces.map((surface) => {
    const meta = titleForSurface(surface, titleDefaults);
    return {
      id: surface.id,
      kind: surface.kind,
      title: meta.title,
      tooltip: meta.tooltip,
      status: resolveSurfaceStatus(surface, conversation),
      path: surface.kind === 'file' ? surface.path : undefined,
      threadKind: surface.kind === 'thread' ? surface.threadKind : undefined,
      targetId: surface.kind === 'thread' ? surface.targetId : undefined,
    };
  });

  const activeSurface = shell.model.rightPanelSurfaces.find(
    (item) => item.id === shell.model.rightPanelActiveSurfaceId,
  );

  const handleClose = usePersistCallback(() => shell.closeRightPanel());
  const handleWidthChange = usePersistCallback((w: number) => shell.setRightPanelWidth(w));
  const handleToggleMaximized = usePersistCallback(() => shell.toggleRightPanelMaximized());
  const handleActivate = usePersistCallback((id: string) => shell.activateSurface(id));
  const handleCloseSurface = usePersistCallback((id: string) => shell.closeSurface(id));
  const handleCloseActiveSurface = usePersistCallback(() => {
    if (activeSurface) {
      shell.closeSurface(activeSurface.id);
    }
  });
  const selectedIdsRef = useRef<readonly string[]>([]);
  const handleSelectedIdsChange = usePersistCallback((ids: readonly string[]) => {
    selectedIdsRef.current = ids;
  });
  const handleMoveSurface = usePersistCallback(
    (sourceId: string, targetId: string, edge: 'left' | 'right') => {
      const selected = selectedIdsRef.current;
      const idsToMove = selected.length > 0 && selected.includes(sourceId) ? selected : [sourceId];
      shell.moveSurfaces(idsToMove, targetId, edge);
    },
  );
  const handleCreateSurface = usePersistCallback((kind: CreateKind) => {
    if (kind === 'subtasks') {
      shell.openSurface({ id: 'subtasks', kind: 'subtasks' });
    } else if (kind === 'files') {
      shell.openSurface({ id: 'files', kind: 'files' });
    } else if (kind === 'diff') {
      shell.openSurface({ id: 'diff', kind: 'diff' });
    } else if (kind === 'preview') {
      shell.openSurface({ id: `preview:${crypto.randomUUID()}`, kind: 'preview' });
    } else if (kind === 'side-chat') {
      void conversation.createSideChat().then((created) => {
        if (created) {
          shell.openSurface({
            id: `thread:${created.conversationId}`,
            kind: 'thread',
            threadKind: 'side-chat',
            targetId: created.conversationId,
            ownerKind: 'agentconversation',
            title: created.title || t('rightPanelSideChat'),
          });
        }
      });
    }
  });
  const handleContextAction = usePersistCallback(
    (surfaceId: string, action: ContextAction, selectedIds: readonly string[]) => {
      dispatchContextAction(shell, surfaceId, action, selectedIds, onNavigateConversation);
    },
  );
  const handleOpenSubtask = usePersistCallback((target: SubtaskThreadTarget) => {
    shell.openSurface({
      id: `thread:${target.targetId}`,
      kind: 'thread',
      threadKind: 'subtask',
      targetId: target.targetId,
      ownerKind: target.ownerKind,
      agentId: target.agentId,
      title: target.title,
    });
  });
  const handleOpenFile = usePersistCallback((path: string) => {
    shell.openSurface({ id: `file:${path}`, kind: 'file', path });
  });
  const handleFolderTrailChange = usePersistCallback((trail: string) => {
    shell.updateSurface('files', (item) =>
      item.kind === 'files' ? { ...item, folderTrail: trail } : item,
    );
  });
  const handleOpenInEditor = usePersistCallback((cwd: string) => {
    void hostFile.openDirectoryInEditor(cwd);
  });
  const handlePreviewUrlChange = usePersistCallback((nextUrl: string) => {
    if (activeSurface?.kind !== 'preview') {
      return;
    }
    shell.updateSurface(activeSurface.id, (item) =>
      item.kind === 'preview' ? { ...item, url: nextUrl, title: nextUrl } : item,
    );
  });

  return {
    shell,
    t,
    labels,
    createActions,
    surfaces,
    activeSurface,
    handleClose,
    handleWidthChange,
    handleToggleMaximized,
    handleActivate,
    handleCloseSurface,
    handleCloseActiveSurface,
    handleSelectedIdsChange,
    handleMoveSurface,
    handleCreateSurface,
    handleContextAction,
    handleOpenSubtask,
    handleOpenFile,
    handleFolderTrailChange,
    handleOpenInEditor,
    handlePreviewUrlChange,
  };
}
