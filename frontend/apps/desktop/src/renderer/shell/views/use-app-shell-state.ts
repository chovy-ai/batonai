import { useService } from '@batonai/bedrock/di/react';
import { IConversationService } from '@batonai/feature-conversation';
import type { ConversationPageProps } from '@batonai/feature-conversation/views';
import { ISettingsService } from '@batonai/feature-settings';
import { IHostFileService } from '@batonai/infra';
import { usePersistCallback } from '@batonai/ui';
import type { DetailsResourceItem } from '@batonai/ui/components';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useMatch, useNavigate, useNavigationType } from 'react-router';
import { IDesktopBridgeService } from '../../desktop-bridge';
import { IShellService } from '../contract/shell.interface';
import { handleRightPanelShortcut } from './shell-shortcuts';

let lastMainAppHref = '/';

export function getLastMainAppHref(): string {
  return lastMainAppHref;
}

type DetailsVisibleSections = NonNullable<ConversationPageProps['detailsVisibleSections']>;
type SubtaskOpenItem = Parameters<NonNullable<ConversationPageProps['onOpenSubtask']>>[0];

export function useAppShellState(untitledLabel = 'New conversation') {
  const shell = useService(IShellService);
  const conversation = useService(IConversationService);
  const conversationList = conversation.list;
  const settings = useService(ISettingsService);
  const desktopBridge = useService(IDesktopBridgeService);
  const hostFile = useService(IHostFileService);
  const navigate = useNavigate();
  const location = useLocation();
  const navigationType = useNavigationType();
  const activeConversationId = useMatch('/c/:conversationId')?.params.conversationId;
  const activeDraftId = useMatch('/draft/:draftId')?.params.draftId;
  const isMemoryRoute = Boolean(useMatch('/memory'));

  useEffect(() => {
    if (location.pathname !== '/pulls') {
      lastMainAppHref = `${location.pathname}${location.search}`;
    }
  }, [location.pathname, location.search]);

  useEffect(() => {
    const scope = activeConversationId
      ? `c:${activeConversationId}`
      : activeDraftId
        ? `draft:${activeDraftId}`
        : 'global';
    shell.setActiveScope(scope);
  }, [activeConversationId, activeDraftId, shell]);

  const projectSortOrder = settings.model.preferences.sidebarProjectSortOrder;
  const conversationSortOrder = settings.model.preferences.sidebarConversationSortOrder;

  useEffect(() => {
    conversationList.setSortPreferences({ projectSortOrder, conversationSortOrder });
  }, [conversationList, conversationSortOrder, projectSortOrder]);

  useEffect(() => {
    conversationList.setActiveSelection({
      conversationId: activeConversationId,
      draftId: activeDraftId,
    });
  }, [activeConversationId, activeDraftId, conversationList]);

  const pinnedSet = useMemo(
    () => new Set(conversationList.model.pinnedProjectIds),
    [conversationList.model.pinnedProjectIds],
  );
  const projects = useMemo(
    () =>
      conversationList.model.visibleProjects.map((project) => ({
        id: project.id,
        title: project.title,
        path: project.path,
        iconDataUrl: project.iconDataUrl,
        pinned: pinnedSet.has(project.id),
      })),
    [conversationList.model.visibleProjects, pinnedSet],
  );
  const activeSummary = activeConversationId
    ? conversationList.model.conversations.find(
        (item) => item.conversationId === activeConversationId,
      )
    : undefined;
  const activeDraft = activeDraftId
    ? conversationList.model.drafts.find((item) => item.draftId === activeDraftId)
    : undefined;
  const hasUndoNotice = Boolean(conversationList.model.undoNotice);
  const lineage = conversation.deriveLineage(activeConversationId, untitledLabel);
  const todos = activeConversationId
    ? (conversation.sessions.session(`conversation:${activeConversationId}`)?.latestTodos ?? [])
    : [];

  const historyRef = useRef({ index: 0, keys: [location.key] });
  const [historyNav, setHistoryNav] = useState({ canBack: false, canForward: false });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hostLabel, setHostLabel] = useState<string | undefined>(undefined);
  const [diffTargetPath, setDiffTargetPath] = useState<string | undefined>(undefined);
  const [resourceLightbox, setResourceLightbox] = useState<{ src: string; alt: string } | null>(
    null,
  );
  const detailsVisibleSections = shell.model.detailsVisibleSections as DetailsVisibleSections;
  const [isCompact, setIsCompact] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 980px)').matches
      : false,
  );
  const isMac = desktopBridge.getPlatform?.() === 'darwin';

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const query = window.matchMedia('(max-width: 980px)');
    const sync = () => setIsCompact(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const history = historyRef.current;
    if (navigationType === 'PUSH') {
      history.keys = [...history.keys.slice(0, history.index + 1), location.key];
      history.index = history.keys.length - 1;
    } else if (navigationType === 'REPLACE') {
      history.keys[history.index] = location.key;
    } else if (navigationType === 'POP') {
      const found = history.keys.indexOf(location.key);
      if (found >= 0) {
        history.index = found;
      }
    }
    setHistoryNav({
      canBack: history.index > 0,
      canForward: history.index < history.keys.length - 1,
    });
  }, [location.key, navigationType]);

  useEffect(() => {
    let active = true;
    void desktopBridge.getDaemonEndpoint().then(
      (endpoint) => {
        if (active && endpoint.hostname) {
          setHostLabel(endpoint.hostname);
        }
      },
      () => {
        // Hostname label is optional when running headless or before daemon attaches.
      },
    );
    return () => {
      active = false;
    };
  }, [desktopBridge]);

  useEffect(() => {
    let active = true;
    void (desktopBridge.getWindowFullscreenState?.() ?? Promise.resolve(false)).then((value) => {
      if (active) {
        setIsFullscreen(value);
      }
    });
    const unsub = desktopBridge.onWindowFullscreenStateChange?.(setIsFullscreen) ?? (() => {});
    return () => {
      active = false;
      unsub();
    };
  }, [desktopBridge]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const onKeyDownCapture = (event: KeyboardEvent) =>
      handleRightPanelShortcut(event, isMac, shell, settings);
    window.addEventListener('keydown', onKeyDownCapture, true);
    return () => window.removeEventListener('keydown', onKeyDownCapture, true);
  }, [isMac, settings, shell]);

  useEffect(() => {
    if (typeof window === 'undefined' || location.pathname !== '/pulls') {
      return;
    }
    const onEscape = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.key !== 'Escape') {
        return;
      }
      if (
        event.target instanceof HTMLElement &&
        event.target.closest(
          'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"], [role="listbox"]',
        )
      ) {
        return;
      }
      event.preventDefault();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      if (historyRef.current.index > 0) {
        void navigate(-1);
      } else {
        void navigate(getLastMainAppHref());
      }
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [location.pathname, navigate]);

  const goBack = usePersistCallback(() => {
    if (historyNav.canBack) {
      void navigate(-1);
    }
  });
  const goForward = usePersistCallback(() => {
    if (historyNav.canForward) {
      void navigate(1);
    }
  });
  const openTarget = usePersistCallback((entry: { kind: 'draft' | 'conversation'; id: string }) => {
    conversationList.setActiveSelection(
      entry.kind === 'draft' ? { draftId: entry.id } : { conversationId: entry.id },
    );
    void navigate(entry.kind === 'draft' ? `/draft/${entry.id}` : `/c/${entry.id}`);
  });
  const toggleDetailsSection = usePersistCallback(
    (section: keyof DetailsVisibleSections, visible: boolean) => {
      shell.setDetailsSectionVisible(section, visible);
    },
  );
  const openInEditor = usePersistCallback((cwd: string) => {
    void hostFile.openDirectoryInEditor(cwd);
  });
  const openFile = usePersistCallback((path: string) => {
    shell.openSurface({ id: `file:${path}`, kind: 'file', path });
  });
  const openDiff = usePersistCallback((path?: string) => {
    setDiffTargetPath(path);
    shell.openSurface({ id: 'diff', kind: 'diff' });
  });
  const openResource = usePersistCallback((item: DetailsResourceItem) => {
    if (item.kind === 'change') {
      openDiff(item.path);
      return;
    }
    if (item.kind === 'file' && !item.path && item.id.startsWith('file:')) {
      const fileId = item.id.split(':').slice(2).join(':');
      if (!fileId) {
        return;
      }
      const url = conversation.sessions.fileUrl(fileId);
      if (/\.(?:png|jpe?g|gif|webp|avif|bmp|ico|svg)$/i.test(item.label)) {
        setResourceLightbox({ src: url, alt: item.label });
      } else if (typeof window !== 'undefined') {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    if (item.path) {
      openFile(item.path);
    }
  });
  const closeResourceLightbox = usePersistCallback(() => setResourceLightbox(null));
  const resourceLightboxImages = useMemo(
    () => (resourceLightbox ? [resourceLightbox] : undefined),
    [resourceLightbox],
  );
  const openSubtask = usePersistCallback((item: SubtaskOpenItem) => {
    if (settings.model.preferences.sideThreadOpenTarget === 'main') {
      void navigate(`/c/${item.targetId}`);
      return;
    }
    shell.openSurface({
      id: `thread:${item.targetId}`,
      kind: 'thread',
      threadKind: 'subtask',
      targetId: item.targetId,
      title: item.title,
    });
  });
  const openSideChat = usePersistCallback((id: string, title: string) => {
    if (settings.model.preferences.sideThreadOpenTarget === 'main') {
      void navigate(`/c/${id}`);
      return;
    }
    shell.openSurface({
      id: `thread:${id}`,
      kind: 'thread',
      threadKind: 'side-chat',
      targetId: id,
      title,
    });
  });
  const setSidebarOpen = usePersistCallback((open: boolean) => shell.setSidebarOpen(open));
  const setSidebarWidth = usePersistCallback((width: number) => shell.setSidebarWidth(width));
  const toggleDetails = usePersistCallback(() => shell.toggleDetailsPanel());
  const setDetailsOpen = usePersistCallback((open: boolean) => shell.setDetailsPanelOpen(open));
  const toggleRightPanel = usePersistCallback(() => shell.toggleRightPanel());
  const toggleRightPanelMaximized = usePersistCallback(() => shell.toggleRightPanelMaximized());
  const openSubtasksPanel = usePersistCallback(() =>
    shell.openSurface({ id: 'subtasks', kind: 'subtasks' }),
  );
  const openConversation = usePersistCallback((id: string) => void navigate(`/c/${id}`));
  const openDraft = usePersistCallback((draftId: string) => void navigate(`/draft/${draftId}`));
  const navigateHome = usePersistCallback(() => void navigate('/'));
  const handleDraftSubmitted = usePersistCallback((draftId: string) =>
    conversationList.removeDraft(draftId),
  );
  const addProject = usePersistCallback(() => void conversationList.addProject());
  const togglePinProject = usePersistCallback((projectId: string) =>
    conversationList.togglePinProject(projectId),
  );
  const newInProject = usePersistCallback(
    (projectId?: string) =>
      void navigate(`/draft/${conversationList.createDraft(projectId).draftId}`),
  );
  const renameHandled = usePersistCallback(() => shell.requestRenameConversation(undefined));
  const toggleActivePin = usePersistCallback(() => {
    if (activeConversationId) {
      void conversationList.pin(activeConversationId, !activeSummary?.pinned);
    }
  });
  const toggleActiveArchive = usePersistCallback(() => {
    if (!activeConversationId) {
      return;
    }
    if (activeSummary?.archived) {
      void conversationList.restore(activeConversationId);
    } else {
      void conversationList.archive(activeConversationId);
    }
  });
  const deleteActiveConversation = usePersistCallback(() => {
    if (activeConversationId) {
      void conversationList.remove(activeConversationId).then(() => void navigate('/'));
    }
  });

  const shortcuts = useMemo(
    () => ({
      isMac,
      onToggleCommandPalette: () => shell.setCommandPaletteOpen(!shell.model.commandPaletteOpen),
      onToggleSidebar: () => shell.toggleSidebar(),
      onNewConversation: () => void navigate(`/draft/${conversationList.createDraft().draftId}`),
      onNavigateBack: historyNav.canBack ? goBack : undefined,
      onNavigateForward: historyNav.canForward ? goForward : undefined,
      onJumpHintsChange: (visible: boolean) => shell.setJumpHintsVisible(visible),
      onJumpToIndex: (index: number) => {
        const entry = conversationList.model.visibleNavigationItems[index];
        if (entry) {
          openTarget(entry);
        }
      },
      onStepConversation: (direction: 'up' | 'down') => {
        const items = conversationList.model.visibleNavigationItems;
        if (items.length === 0) {
          return;
        }
        const currentId =
          conversationList.model.activeConversationId ?? conversationList.model.activeDraftId;
        const delta = direction === 'down' ? 1 : -1;
        const next =
          items[
            (items.findIndex((item) => item.id === currentId) + delta + items.length) % items.length
          ];
        if (next) {
          openTarget(next);
        }
      },
      onRenameActive: () => {
        if (conversationList.model.activeConversationId) {
          shell.requestRenameConversation(conversationList.model.activeConversationId);
        }
      },
      onUndoArchive: hasUndoNotice
        ? () => {
            if (conversationList.model.undoNotice) {
              void conversationList.undoLastArchive();
            }
          }
        : undefined,
    }),
    [
      conversationList,
      hasUndoNotice,
      historyNav.canBack,
      historyNav.canForward,
      isMac,
      navigate,
      shell,
    ],
  );

  const hasProjects = projects.length > 0;
  return {
    shell,
    settings,
    isMemoryRoute,
    activeConversationId,
    activeDraftId,
    activeDraftCwd: activeDraft?.cwd,
    activeSummary,
    diffTargetPath,
    resourceLightboxImages,
    closeResourceLightbox,
    projects: hasProjects ? projects : undefined,
    lineage,
    todos,
    historyNav,
    isFullscreen,
    hostLabel,
    isCompact,
    isMac,
    detailsVisibleSections,
    goBack,
    goForward,
    setSidebarOpen,
    setSidebarWidth,
    toggleDetails,
    setDetailsOpen,
    toggleRightPanel,
    toggleRightPanelMaximized,
    openSubtasksPanel,
    openConversation,
    openDraft,
    navigateHome,
    handleDraftSubmitted,
    addProject: hasProjects ? addProject : undefined,
    togglePinProject: hasProjects ? togglePinProject : undefined,
    newInProject: hasProjects ? newInProject : undefined,
    renameHandled,
    toggleActivePin: activeConversationId ? toggleActivePin : undefined,
    toggleActiveArchive: activeConversationId ? toggleActiveArchive : undefined,
    deleteActiveConversation: activeConversationId ? deleteActiveConversation : undefined,
    toggleDetailsSection,
    openInEditor,
    openFile,
    openDiff,
    openResource,
    openSubtask,
    openSideChat,
    shortcuts,
  };
}
