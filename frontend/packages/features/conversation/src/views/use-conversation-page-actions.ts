import type {
  SessionComposerProps,
  SessionComposerSubmitPayload,
  SessionEntryViewProps,
} from '@batonai/session-base/views';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  type AssistantCitation,
  type AssistantCitationSourceAnchor,
  type ConversationHeaderProps,
  type DetailsResourceItem,
  type DraftHeroProjectOption,
  type ImageLightboxItem,
  type ParsedTodoItem,
  PopoverCreateHandle,
  type SystemEventRowProps,
  type ThreadNowRowProps,
} from '@batonai/ui/components';
import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  ConversationSummary,
  IConversationService,
} from '../conversation/contract/conversation.interface';
import type { ConversationDetailsViewProps } from './conversation-details-view';
import { conversationMessages } from './conversation-i18n';

export interface ConversationPageProps {
  readonly conversationId?: string;
  readonly draftId?: string;
  readonly draftCwd?: string;
  readonly activeSummary?: ConversationSummary;
  readonly detailsOpen: boolean;
  readonly rightPanelOpen: boolean;
  readonly rightPanelMaximized?: boolean;
  readonly showRightPanelControl?: boolean;
  readonly projects?: readonly DraftHeroProjectOption[];
  readonly parentConversation?: ConversationHeaderProps['parentConversation'];
  readonly relatedConversations?: ConversationDetailsViewProps['relatedConversations'];
  readonly todos?: readonly ParsedTodoItem[];
  readonly detailsVisibleSections?: ConversationDetailsViewProps['visibleSections'];
  readonly composerPreferences?: SessionComposerProps['composerPreferences'];
  readonly toolCallVisibility?: SessionEntryViewProps['toolCallVisibility'];
  readonly headerLeadingSlot?: ReactNode;
  readonly onAddProject?: () => void;
  readonly onTogglePinProject?: (projectId: string) => void;
  readonly onNewInProject?: (projectId?: string) => void;
  readonly onDraftSubmitted?: (draftId: string) => void;
  readonly onOpenFile?: (path: string) => void;
  readonly onOpenDiff?: (path?: string) => void;
  readonly onTogglePinConversation?: () => void;
  readonly onToggleArchiveConversation?: () => void;
  readonly onDeleteConversation?: () => void;
  readonly onToggleDetails: () => void;
  readonly onSetDetailsOpen?: (open: boolean) => void;
  readonly onToggleRightPanel: () => void;
  readonly onToggleRightPanelMaximized?: () => void;
  readonly onOpenSubtasksPanel: () => void;
  readonly onOpenSubtask?: ConversationDetailsViewProps['onOpenSubtask'];
  readonly onOpenSideChat?: (conversationId: string, title: string) => void;
  readonly onOpenInEditor?: (cwd: string) => void;
  readonly onOpenResource?: (item: DetailsResourceItem) => void;
  readonly onToggleDetailsSection?: ConversationDetailsViewProps['onToggleSection'];
  readonly onNavigateConversation: (conversationId: string) => void;
}

const DETAILS_INLINE_MIN_WIDTH_PX = 880;
const DRAFT_FLIP_DURATION_MS = 280;
const DRAFT_FLIP_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function normalizeWorkspaceFilePath(href: string, cwd: string): string {
  let path = href.trim();
  if (path.startsWith('file://')) {
    const raw = path.slice('file://'.length);
    try {
      path = decodeURIComponent(raw);
    } catch {
      path = raw;
    }
  }
  path = path.replace(/#L\d+(?:C\d+)?(?:-L?\d+(?:C\d+)?)?$/i, '');
  const colonMatch = /^(.+):(\d+)(?::(\d+))?$/.exec(path);
  if (colonMatch?.[1] && !/^[a-zA-Z]$/.test(colonMatch[1])) {
    path = colonMatch[1];
  }
  const normPath = path.replace(/\\/g, '/');
  const normCwd = cwd.replace(/\\/g, '/').replace(/\/+$/, '');
  if (normCwd && (normPath === normCwd || normPath.startsWith(`${normCwd}/`))) {
    return normPath.slice(normCwd.length).replace(/^\/+/, '') || normPath;
  }
  return normPath.replace(/^\.\//, '');
}

function useConversationTranslator() {
  return useTranslator(conversationMessages);
}

type ConversationTranslator = ReturnType<typeof useConversationTranslator>;

function buildLineageProps(
  summary: ConversationSummary | undefined,
  parentTitle: string | undefined,
  t: ConversationTranslator,
  onNavigateConversation: (id: string) => void,
): SystemEventRowProps | undefined {
  if (!summary) {
    return undefined;
  }
  if (summary.fork) {
    const parentId = summary.fork.sourceConversationId;
    return {
      kind: 'lineage',
      lineageKind: 'fork',
      title: t('lineageForkedFrom'),
      detail: parentTitle,
      actionLabel: t('lineageOpenParent'),
      onAction: parentId ? () => onNavigateConversation(parentId) : undefined,
    };
  }
  if (summary.side) {
    const parentId = summary.side.sourceConversationId;
    return {
      kind: 'lineage',
      lineageKind: 'side',
      title: t('lineageSideChatOf'),
      detail: parentTitle ?? summary.side.quote,
      actionLabel: t('lineageOpenParent'),
      onAction: parentId ? () => onNavigateConversation(parentId) : undefined,
    };
  }
  if (summary.parentSessionId) {
    const parentId = summary.parentSessionId;
    return {
      kind: 'lineage',
      lineageKind: 'subagent',
      title: t('lineageSubagentOf'),
      detail: parentTitle,
      actionLabel: t('lineageOpenParent'),
      onAction: () => onNavigateConversation(parentId),
    };
  }
  return undefined;
}

function buildThreadNowProps(
  conversation: IConversationService,
  summary: ConversationSummary | undefined,
  t: ConversationTranslator,
  onInspectSubagent: (id: string) => void,
  onOpenSubtasksPanel: () => void,
  onStopBackgroundTasks: () => void,
): ThreadNowRowProps {
  const waiting = conversation.model.waitingSubtasks;
  const firstWaiting = waiting[0];
  const waitingSubtask = firstWaiting
    ? {
        taskId: firstWaiting.taskId,
        title:
          waiting.length > 1
            ? t('waitingSubtasksBanner', { count: waiting.length })
            : `${firstWaiting.title || firstWaiting.target.name} · ${
                firstWaiting.status === 'waiting_answer'
                  ? t('threadNowWaitingAnswer')
                  : t('threadNowWaitingApproval')
              }`,
        kind: (firstWaiting.status === 'waiting_answer' ? 'question' : 'approval') as
          | 'approval'
          | 'question',
        actionLabel: t('inspectWaitingSubtasks'),
        onAction: () =>
          waiting.length === 1
            ? onInspectSubagent(firstWaiting.owner.id || firstWaiting.taskId)
            : onOpenSubtasksPanel(),
      }
    : undefined;
  const bgCount = summary?.backgroundTasks ?? 0;
  const backgroundWork =
    bgCount > 0
      ? {
          count: bgCount,
          label: t('threadNowBackgroundTasks', { count: bgCount }),
          stopLabel: t('threadNowStopBackground'),
          onStop: onStopBackgroundTasks,
        }
      : undefined;
  return { waitingSubtask, backgroundWork };
}

export interface UseConversationPageActionsInput {
  readonly conversation: IConversationService;
  readonly pageProps: ConversationPageProps;
  readonly isDraftHeroState: boolean;
  readonly activeProject?: DraftHeroProjectOption;
}

export function useConversationPageActions({
  conversation,
  pageProps,
  isDraftHeroState,
  activeProject,
}: UseConversationPageActionsInput) {
  const {
    conversationId,
    draftId,
    draftCwd,
    rightPanelOpen,
    onAddProject,
    onNewInProject,
    onToggleRightPanel,
    onNavigateConversation,
  } = pageProps;
  const t = useConversationTranslator();

  const headerLabels = useMemo(
    () => ({
      untitled: t('untitled'),
      actions: t('actions'),
      titleActions: t('titleActions'),
      newInProject: t('newInProject'),
      openParentConversation: t('openParentConversation'),
      emptyTitleWarning: t('emptyTitleWarning'),
      pin: t('pin'),
      unpin: t('unpin'),
      rename: t('rename'),
      fork: t('fork'),
      compact: t('compact'),
      copy: t('copy'),
      copyPath: t('copyPath'),
      copyConversationId: t('copyConversationId'),
      copied: t('copied'),
      archive: t('archive'),
      restore: t('restore'),
      delete: t('delete'),
      deleteConfirmTitle: t('deleteConfirmTitle'),
      deleteConfirmDescription: t('deleteConfirmDescription'),
      cancel: t('cancel'),
      toggleDetails: t('toggleDetails'),
      toggleRightPanel: t('toggleRightPanel'),
      rightPanelUnavailable: t('rightPanelUnavailable'),
      maximizeRightPanel: t('maximizeRightPanel'),
      restoreRightPanel: t('restoreRightPanel'),
    }),
    [t],
  );

  useEffect(() => {
    if (conversationId) {
      void conversation.openConversation(conversationId);
    } else {
      void conversation.openDraft(draftId ?? 'default', draftCwd ? { path: draftCwd } : undefined);
    }
  }, [conversation, conversationId, draftCwd, draftId]);

  const [lightbox, setLightbox] = useState<{
    images: readonly ImageLightboxItem[];
    index: number;
  } | null>(null);
  const [citationAnchor, setCitationAnchor] = useState<{
    citationId: string;
    anchor: AssistantCitationSourceAnchor;
  }>();
  const [detailsPresentation, setDetailsPresentation] = useState<'inline' | 'popover'>('inline');
  const [detailsPopoverHandle] = useState(() => PopoverCreateHandle());
  const jumpToCitationRef = useRef<((citation: AssistantCitation) => void) | null>(null);
  const headerAnchorRef = useRef<HTMLDivElement | null>(null);
  const detailsContainerRef = useRef<HTMLDivElement | null>(null);
  const transitionGroupRef = useRef<HTMLDivElement | null>(null);
  const composerAnchorRef = useRef<HTMLDivElement | null>(null);
  const previousDraftStateRef = useRef(isDraftHeroState);
  const previousComposerRectRef = useRef<DOMRect | null>(null);
  const flipAnimationRef = useRef<Animation | null>(null);
  const workspaceImageCacheRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    const cache = workspaceImageCacheRef.current;
    const activeId = conversationId;
    return () => {
      if (activeId !== undefined && typeof URL !== 'undefined') {
        for (const url of cache.values()) {
          URL.revokeObjectURL?.(url);
        }
      }
      cache.clear();
    };
  }, [conversationId]);

  useEffect(() => {
    const container = detailsContainerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') {
      return;
    }
    const update = () => {
      const width = container.getBoundingClientRect().width;
      if (width > 0) {
        setDetailsPresentation(width < DETAILS_INLINE_MIN_WIDTH_PX ? 'popover' : 'inline');
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const group = transitionGroupRef.current;
    const nextRect = composerAnchorRef.current?.getBoundingClientRect() ?? null;
    const changed = previousDraftStateRef.current !== isDraftHeroState;
    flipAnimationRef.current?.cancel();
    flipAnimationRef.current = null;
    const prevRect = previousComposerRectRef.current;
    if (
      changed &&
      !prefersReducedMotion() &&
      group &&
      prevRect &&
      nextRect &&
      typeof group.animate === 'function'
    ) {
      const dx = prevRect.left - nextRect.left;
      const dy = prevRect.top - nextRect.top;
      if (Math.abs(dx) >= 0.5 || Math.abs(dy) >= 0.5) {
        flipAnimationRef.current = group.animate(
          [
            { transform: `translate3d(${dx}px, ${dy}px, 0)` },
            { transform: 'translate3d(0, 0, 0)' },
          ],
          { duration: DRAFT_FLIP_DURATION_MS, easing: DRAFT_FLIP_EASING },
        );
      }
    }
    previousDraftStateRef.current = isDraftHeroState;
    previousComposerRectRef.current = nextRect;
  }, [isDraftHeroState]);

  const handleRename = usePersistCallback((title: string) => void conversation.rename(title));
  const handleFork = usePersistCallback((turnId?: string) => {
    void conversation.fork(turnId).then((forked) => {
      if (forked) {
        onNavigateConversation(forked.conversationId);
      }
    });
  });
  const handleCompact = usePersistCallback(() => void conversation.compact());
  const handleNewInProject = usePersistCallback(() => onNewInProject?.(activeProject?.id));
  const handleAddProject = usePersistCallback(() => onAddProject?.());
  const handleSubmitDraft = usePersistCallback((payload: SessionComposerSubmitPayload) => {
    const submittedDraftId = draftId ?? conversation.model.draftId ?? 'default';
    previousComposerRectRef.current = composerAnchorRef.current?.getBoundingClientRect() ?? null;
    void conversation.submitDraft(payload).then((created) => {
      if (created) {
        pageProps.onDraftSubmitted?.(submittedDraftId);
        onNavigateConversation(created.conversationId);
      }
    });
  });
  const handleOpenLink = usePersistCallback((href: string, isFile: boolean) => {
    if (isFile) {
      const relPath = normalizeWorkspaceFilePath(href, conversation.model.cwd);
      if (pageProps.onOpenFile) {
        pageProps.onOpenFile(relPath);
      } else if (pageProps.onOpenResource) {
        pageProps.onOpenResource({
          id: `file:${relPath}`,
          kind: 'file',
          label: relPath,
          path: relPath,
        });
      } else if (!rightPanelOpen) {
        onToggleRightPanel();
      }
      return;
    }
    window.open(href, '_blank', 'noopener,noreferrer');
  });
  const handleOpenDiff = usePersistCallback((path: string) => {
    if (pageProps.onOpenDiff) {
      pageProps.onOpenDiff(path);
    } else if (pageProps.onOpenResource) {
      pageProps.onOpenResource({
        id: `change:${path}`,
        kind: 'change',
        label: path,
        path,
      });
    } else if (!rightPanelOpen) {
      onToggleRightPanel();
    }
  });
  const handleLoadChangeDiff = usePersistCallback((itemId: string, changeIndex: number) => {
    void conversation.loadChangeDiff(itemId, changeIndex);
  });
  const resolveWorkspaceImage = usePersistCallback(
    async (src: string): Promise<string | undefined> => {
      if (!conversation.model.conversationId) {
        return undefined;
      }
      const normalized = normalizeWorkspaceFilePath(src, conversation.model.cwd);
      const cached = workspaceImageCacheRef.current.get(normalized);
      if (cached) {
        return cached;
      }
      try {
        const preview = await conversation.readWorkspaceFile(normalized);
        if (
          preview.kind === 'image' &&
          typeof URL !== 'undefined' &&
          typeof URL.createObjectURL === 'function'
        ) {
          const url = URL.createObjectURL(preview.image);
          workspaceImageCacheRef.current.set(normalized, url);
          return url;
        }
      } catch {
        return undefined;
      }
      return undefined;
    },
  );
  const handleInspectSubagent = usePersistCallback((id: string) => {
    const matched = conversation.model.subtasks.find(
      (task) => task.taskId === id || task.owner.id === id,
    );
    if (matched && pageProps.onOpenSubtask) {
      pageProps.onOpenSubtask({
        taskId: matched.taskId,
        targetId: matched.owner.id,
        title: matched.title || matched.target.name,
        targetName: matched.target.name,
        status: matched.status,
        waiting: matched.interaction?.status === 'pending',
      });
      return;
    }
    pageProps.onOpenSubtasksPanel();
  });
  const handleStopBackgroundTasks = usePersistCallback(() => {
    void conversation.stopBackgroundTasks();
  });
  const handlePreviewImage = usePersistCallback((src: string, alt?: string, index: number = 0) => {
    setLightbox({ images: [{ src, alt, name: alt }], index });
  });
  const handlePreviewGallery = usePersistCallback(
    (images: readonly ImageLightboxItem[], index: number) => {
      if (images.length > 0) {
        setLightbox({ images, index });
      }
    },
  );
  const handleClosePreview = usePersistCallback(() => setLightbox(null));
  const handleCiteSelection = usePersistCallback(
    (citation: AssistantCitation, anchor: AssistantCitationSourceAnchor) => {
      setCitationAnchor({ citationId: citation.id, anchor });
    },
  );
  const handleJumpToCitation = usePersistCallback((citation: AssistantCitation) => {
    jumpToCitationRef.current?.(citation);
  });

  const { model } = conversation;
  const isConversation = !isDraftHeroState;
  const isNoProjectsState =
    !isConversation &&
    (pageProps.projects?.length ?? 0) === 0 &&
    !model.cwd &&
    Boolean(onAddProject);
  const effectiveSummary = isConversation ? (pageProps.activeSummary ?? model.summary) : undefined;
  const breadcrumbProject = activeProject?.title ?? model.cwd.split(/[\\/]/).filter(Boolean).pop();

  const headerProps: ConversationHeaderProps = {
    projectTitle: isNoProjectsState ? undefined : breadcrumbProject,
    projectIconDataUrl: isNoProjectsState ? undefined : activeProject?.iconDataUrl,
    parentConversation: effectiveSummary ? pageProps.parentConversation : undefined,
    title: effectiveSummary?.title ?? '',
    showTitle: !isNoProjectsState,
    canMutate: isConversation,
    pinned: effectiveSummary?.pinned,
    archived: effectiveSummary?.archived,
    isRunning: effectiveSummary?.status === 'running',
    cwd: model.cwd,
    conversationId: model.conversationId,
    detailsOpen: pageProps.detailsOpen,
    detailsPresentation,
    detailsPopoverHandle,
    showDetailsControl: !isNoProjectsState,
    showRightPanelControl: isNoProjectsState ? false : (pageProps.showRightPanelControl ?? true),
    rightPanelOpen: pageProps.rightPanelOpen,
    rightPanelMaximized: pageProps.rightPanelMaximized,
    leadingSlot: pageProps.headerLeadingSlot,
    labels: headerLabels,
    onNewInProject: onNewInProject ? handleNewInProject : undefined,
    onNavigateConversation,
    onRename: handleRename,
    onFork: handleFork,
    onCompact: handleCompact,
    onTogglePin: pageProps.onTogglePinConversation,
    onToggleArchive: pageProps.onToggleArchiveConversation,
    onDelete: pageProps.onDeleteConversation,
    onToggleDetails: pageProps.onToggleDetails,
    onToggleRightPanel,
    onToggleRightPanelMaximized: pageProps.onToggleRightPanelMaximized,
  };

  const detailsProps: ConversationDetailsViewProps = {
    mode: detailsPresentation,
    open: pageProps.detailsOpen,
    popoverHandle: detailsPopoverHandle,
    popoverAnchor: headerAnchorRef,
    relatedConversations: effectiveSummary ? pageProps.relatedConversations : undefined,
    todos: effectiveSummary ? pageProps.todos : undefined,
    visibleSections: pageProps.detailsVisibleSections,
    onOpenChange: pageProps.onSetDetailsOpen,
    onOpenSubtasks: pageProps.onOpenSubtasksPanel,
    onOpenSubtask: pageProps.onOpenSubtask,
    onNavigateConversation,
    onOpenSideChat: pageProps.onOpenSideChat,
    onOpenInEditor: pageProps.onOpenInEditor,
    onOpenResource: pageProps.onOpenResource,
    onToggleSection: pageProps.onToggleDetailsSection,
  };

  const lineageProps = buildLineageProps(
    effectiveSummary,
    pageProps.parentConversation?.title,
    t,
    onNavigateConversation,
  );
  const threadNowProps = buildThreadNowProps(
    conversation,
    effectiveSummary,
    t,
    handleInspectSubagent,
    pageProps.onOpenSubtasksPanel,
    handleStopBackgroundTasks,
  );

  return {
    t,
    isNoProjectsState,
    headerProps,
    detailsProps,
    lineageProps,
    threadNowProps,
    lightbox,
    citationAnchor,
    jumpToCitationRef,
    headerAnchorRef,
    detailsContainerRef,
    transitionGroupRef,
    composerAnchorRef,
    handleFork,
    handleAddProject,
    handleSubmitDraft,
    handleOpenLink,
    handleOpenDiff,
    handleLoadChangeDiff,
    handleInspectSubagent,
    handlePreviewImage,
    handlePreviewGallery,
    handleClosePreview,
    handleCiteSelection,
    handleJumpToCitation,
    resolveWorkspaceImage,
  };
}
