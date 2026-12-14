import { useService } from '@batonai/bedrock/di/react';
import type {
  PullRequestChecksStatus,
  PullRequestDraftFilter,
  PullRequestInvolvementFilter,
  PullRequestListPreferences,
  PullRequestListStateFilter,
  PullRequestRef,
  PullRequestReviewStatus,
  PullRequestSortMode,
} from '@batonai/data-service';
import type { ConversationPageProps } from '@batonai/feature-conversation/views';
import { IConversationListService } from '@batonai/feature-conversation-list';
import { IPullRequestService } from '@batonai/feature-pull-request';
import { ISettingsService } from '@batonai/feature-settings';
import { IAppStorageService, IHostFileService } from '@batonai/infra';
import { ISessionBaseService } from '@batonai/session-base';
import { usePersistCallback } from '@batonai/ui';
import {
  type DetailsResourceItem,
  type ParsedTodoItem,
  parseTodoWriteInput,
} from '@batonai/ui/components';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useMatch, useNavigate, useNavigationType } from 'react-router';
import { IDesktopBridgeService } from '../../desktop-bridge/contract/desktop-bridge.interface';
import { IShellService } from '../contract/shell.interface';

const DETAILS_SECTIONS_STORAGE_KEY = 'batonai.details.sections.v1';

let lastMainAppHref = '/';
let cachedPullRequestPrefs: PullRequestListPreferences | undefined;

export function getLastMainAppHref(): string {
  return lastMainAppHref;
}

const VALID_PR_STATES = new Set<PullRequestListStateFilter>(['open', 'closed', 'merged', 'all']);
const VALID_PR_INVOLVEMENTS = new Set<PullRequestInvolvementFilter>([
  'all',
  'reviewing',
  'authored',
]);
const VALID_PR_SORTS = new Set<PullRequestSortMode>([
  'ready',
  'blocked',
  'updated',
  'newest',
  'oldest',
  'largest',
  'smallest',
]);
const VALID_PR_DRAFTS = new Set<PullRequestDraftFilter>(['all', 'only', 'hide']);
const VALID_PR_REVIEWS = new Set<PullRequestReviewStatus | 'all'>([
  'all',
  'none',
  'pending',
  'approved',
  'changes_requested',
]);
const VALID_PR_CHECKS = new Set<PullRequestChecksStatus | 'all'>([
  'all',
  'none',
  'pending',
  'running',
  'passed',
  'failed',
  'cancelled',
]);

export function parsePullRequestRefFromParams(
  repoParam: string | null,
  numberParam: string | null,
): PullRequestRef | undefined {
  if (!repoParam || !numberParam) {
    return undefined;
  }
  const num = Number.parseInt(numberParam, 10);
  if (!Number.isFinite(num) || num <= 0) {
    return undefined;
  }
  const parts = repoParam.split('/').filter(Boolean);
  if (parts.length === 2) {
    return {
      repo: { host: 'github.com', owner: parts[0] ?? '', repo: parts[1] ?? '' },
      number: num,
    };
  }
  if (parts.length === 3) {
    return {
      repo: { host: parts[0] ?? 'github.com', owner: parts[1] ?? '', repo: parts[2] ?? '' },
      number: num,
    };
  }
  return undefined;
}

export function parsePullRequestSearchPatch(
  params: URLSearchParams,
): Partial<PullRequestListPreferences> {
  const patch: Record<string, unknown> = {};
  const state = params.get('state') as PullRequestListStateFilter | null;
  if (state && VALID_PR_STATES.has(state)) {
    patch.state = state;
  }
  const involvement = params.get('involvement') as PullRequestInvolvementFilter | null;
  if (involvement && VALID_PR_INVOLVEMENTS.has(involvement)) {
    patch.involvement = involvement;
  }
  const sort = params.get('sort') as PullRequestSortMode | null;
  if (sort && VALID_PR_SORTS.has(sort)) {
    patch.sort = sort;
  }
  const project = params.get('project');
  if (project !== null) {
    patch.repositoryKey = project;
  }
  const author = params.get('author');
  if (author !== null) {
    patch.author = author;
  }
  const draft = params.get('draft') as PullRequestDraftFilter | null;
  if (draft && VALID_PR_DRAFTS.has(draft)) {
    patch.draft = draft;
  }
  const review = params.get('review') as PullRequestReviewStatus | 'all' | null;
  if (review && VALID_PR_REVIEWS.has(review)) {
    patch.reviewStatus = review;
  }
  const checks = params.get('checks') as PullRequestChecksStatus | 'all' | null;
  if (checks && VALID_PR_CHECKS.has(checks)) {
    patch.checksStatus = checks;
  }
  const q = params.get('q');
  if (q !== null) {
    patch.searchQuery = q;
  }
  const labels = params.getAll('labels').filter(Boolean);
  if (labels.length > 0) {
    patch.labels = labels;
  }
  return patch as Partial<PullRequestListPreferences>;
}

export function writePullRequestPrefsToParams(
  params: URLSearchParams,
  prefs: PullRequestListPreferences,
): void {
  const setOrDelete = (key: string, value: string, defaultValue: string) => {
    if (value && value !== defaultValue) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
  };
  setOrDelete('state', prefs.state, 'open');
  setOrDelete('involvement', prefs.involvement, 'all');
  setOrDelete('sort', prefs.sort, 'ready');
  setOrDelete('project', prefs.repositoryKey, '');
  setOrDelete('author', prefs.author, '');
  setOrDelete('draft', prefs.draft, 'all');
  setOrDelete('review', prefs.reviewStatus, 'all');
  setOrDelete('checks', prefs.checksStatus, 'all');
  setOrDelete('q', prefs.searchQuery.trim(), '');
  params.delete('labels');
  for (const label of prefs.labels) {
    params.append('labels', label);
  }
}

export function buildPullRequestsRouteUrl(
  prefs: PullRequestListPreferences | undefined = cachedPullRequestPrefs,
): string {
  if (!prefs) {
    return '/pulls';
  }
  const params = new URLSearchParams();
  writePullRequestPrefsToParams(params, prefs);
  const query = params.toString();
  return query ? `/pulls?${query}` : '/pulls';
}
type DetailsVisibleSections = NonNullable<ConversationPageProps['detailsVisibleSections']>;
type RelatedConversations = NonNullable<ConversationPageProps['relatedConversations']>;
type SubtaskOpenItem = Parameters<NonNullable<ConversationPageProps['onOpenSubtask']>>[0];

function consumeKeyEvent(event: KeyboardEvent): void {
  event.preventDefault();
  event.stopPropagation();
}

function handleAltPanelShortcut(event: KeyboardEvent, key: string, shell: IShellService): void {
  if (key === 'b') {
    consumeKeyEvent(event);
    shell.toggleRightPanel();
  } else if (key === 'e') {
    consumeKeyEvent(event);
    if (!shell.model.rightPanelOpen) {
      shell.openRightPanel();
    }
    shell.toggleRightPanelMaximized();
  }
}

function handleModPanelShortcut(
  event: KeyboardEvent,
  key: string,
  shell: IShellService,
  settings: ISettingsService,
): void {
  if (key === ',') {
    consumeKeyEvent(event);
    settings.toggle();
    return;
  }
  if (key === 'i') {
    consumeKeyEvent(event);
    shell.toggleDetailsPanel();
    return;
  }
  if (key === 'd') {
    consumeKeyEvent(event);
    if (shell.model.rightPanelOpen && shell.model.rightPanelActiveSurfaceId === 'diff') {
      shell.closeSurface('diff');
    } else {
      shell.openSurface({ id: 'diff', kind: 'diff' });
    }
    return;
  }
  if (!shell.model.rightPanelOpen) {
    return;
  }
  if (key === 't') {
    consumeKeyEvent(event);
    shell.requestAddSurfaceMenu();
  } else if (key === 'w' && shell.model.rightPanelActiveSurfaceId) {
    consumeKeyEvent(event);
    shell.closeSurface(shell.model.rightPanelActiveSurfaceId);
  }
}

function handleRightPanelShortcut(
  event: KeyboardEvent,
  isMac: boolean,
  shell: IShellService,
  settings: ISettingsService,
): void {
  const mod = isMac ? event.metaKey : event.ctrlKey;
  if (event.isComposing || !mod) {
    return;
  }
  const key = event.key.toLowerCase();
  if (event.altKey && !event.shiftKey) {
    handleAltPanelShortcut(event, key, shell);
  } else if (!event.altKey && event.shiftKey && key === 't') {
    consumeKeyEvent(event);
    shell.reopenLastClosedSurface();
  } else if (!event.altKey && !event.shiftKey) {
    handleModPanelShortcut(event, key, shell, settings);
  }
}

function readStoredDetailsSections(storage: IAppStorageService): DetailsVisibleSections {
  try {
    const raw = storage.read(DETAILS_SECTIONS_STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as DetailsVisibleSections) : {};
  } catch {
    return {};
  }
}

function extractLatestTodos(
  sessionBase: ISessionBaseService,
  conversationId?: string,
): readonly ParsedTodoItem[] {
  if (!conversationId) {
    return [];
  }
  const entries = sessionBase.session(`conversation:${conversationId}`)?.timelineEntries;
  if (!entries || entries.length === 0) {
    return [];
  }
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (entry?.kind !== 'work_group') {
      continue;
    }
    for (let j = entry.items.length - 1; j >= 0; j--) {
      const item = entry.items[j];
      if (item?.kind === 'tool_call' && item.tool === 'TodoWrite') {
        const parsed = parseTodoWriteInput(item.input);
        if (parsed && parsed.length > 0) {
          return parsed;
        }
      }
    }
  }
  return [];
}

function deriveLineage(
  conversationList: IConversationListService,
  conversationId?: string,
  untitledFallback = 'New conversation',
): {
  parentConversation?: ConversationPageProps['parentConversation'];
  relatedConversations: RelatedConversations;
} {
  if (!conversationId) {
    return { relatedConversations: [] };
  }
  const conversations = conversationList.model.conversations;
  const current = conversations.find((item) => item.conversationId === conversationId);
  const parentId =
    current?.fork?.sourceConversationId ??
    current?.side?.sourceConversationId ??
    current?.parentSessionId;
  const parent = parentId
    ? conversations.find((item) => item.conversationId === parentId)
    : undefined;
  const parentConversation = parent
    ? { id: parent.conversationId, title: parent.title.trim() || untitledFallback }
    : undefined;
  const related: { id: string; title: string; relation: 'parent' | 'fork' | 'side' }[] = [];
  if (parentConversation) {
    related.push({ ...parentConversation, relation: 'parent' });
  }
  for (const item of conversations) {
    if (item.conversationId === conversationId) {
      continue;
    }
    if (item.fork?.sourceConversationId === conversationId) {
      related.push({
        id: item.conversationId,
        title: item.title.trim() || untitledFallback,
        relation: 'fork',
      });
    } else if (item.side?.sourceConversationId === conversationId) {
      related.push({
        id: item.conversationId,
        title: item.title.trim() || untitledFallback,
        relation: 'side',
      });
    }
  }
  return { parentConversation, relatedConversations: related };
}

export function useAppShellState(untitledLabel = 'New conversation') {
  const shell = useService(IShellService);
  const conversationList = useService(IConversationListService);
  const pullRequest = useService(IPullRequestService);
  const settings = useService(ISettingsService);
  const desktopBridge = useService(IDesktopBridgeService);
  const hostFile = useService(IHostFileService);
  const storage = useService(IAppStorageService);
  const sessionBase = useService(ISessionBaseService);
  const navigate = useNavigate();
  const location = useLocation();
  const navigationType = useNavigationType();
  const activeConversationId = useMatch('/c/:conversationId')?.params.conversationId;
  const activeDraftId = useMatch('/draft/:draftId')?.params.draftId;
  const isMemoryRoute = Boolean(useMatch('/memory'));

  cachedPullRequestPrefs = pullRequest.model.list.preferences;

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
  const lineage = deriveLineage(conversationList, activeConversationId, untitledLabel);
  const todos = extractLatestTodos(sessionBase, activeConversationId);

  const historyRef = useRef({ index: 0, keys: [location.key] });
  const [historyNav, setHistoryNav] = useState({ canBack: false, canForward: false });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [diffTargetPath, setDiffTargetPath] = useState<string | undefined>(undefined);
  const [resourceLightbox, setResourceLightbox] = useState<{ src: string; alt: string } | null>(
    null,
  );
  const [detailsVisibleSections, setDetailsVisibleSections] = useState<DetailsVisibleSections>(() =>
    readStoredDetailsSections(storage),
  );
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
      setDetailsVisibleSections((prev) => {
        const next = { ...prev, [section]: visible };
        try {
          storage.write(DETAILS_SECTIONS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage persistence errors.
        }
        return next;
      });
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
      const url = sessionBase.fileUrl(fileId);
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
    projects,
    lineage,
    todos,
    historyNav,
    isFullscreen,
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
    addProject,
    togglePinProject,
    newInProject,
    renameHandled,
    toggleActivePin,
    toggleActiveArchive,
    deleteActiveConversation,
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
