import type {
  SessionComposerProps,
  SessionComposerSubmitPayload,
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
} from '@batonai/ui/components';
import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { IConversationService } from '../conversation/conversation.interface';
import type { ConversationDetailsViewProps } from './conversation-details-view';
import { conversationMessages } from './conversation-i18n';

export interface ConversationPageProps {
  readonly conversationId?: string;
  readonly draftId?: string;
  readonly detailsOpen: boolean;
  readonly rightPanelOpen: boolean;
  readonly rightPanelMaximized?: boolean;
  readonly projects?: readonly DraftHeroProjectOption[];
  readonly parentConversation?: ConversationHeaderProps['parentConversation'];
  readonly relatedConversations?: ConversationDetailsViewProps['relatedConversations'];
  readonly todos?: readonly ParsedTodoItem[];
  readonly detailsVisibleSections?: ConversationDetailsViewProps['visibleSections'];
  readonly composerPreferences?: SessionComposerProps['composerPreferences'];
  readonly headerLeadingSlot?: ReactNode;
  readonly onAddProject?: () => void;
  readonly onTogglePinProject?: (projectId: string) => void;
  readonly onNewInProject?: (projectId?: string) => void;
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
    rightPanelOpen,
    onAddProject,
    onNewInProject,
    onToggleRightPanel,
    onNavigateConversation,
  } = pageProps;
  const t = useTranslator(conversationMessages);

  const headerLabels = useMemo(
    () => ({
      untitled: t('untitled'),
      actions: t('actions'),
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
      maximizeRightPanel: t('maximizeRightPanel'),
      restoreRightPanel: t('restoreRightPanel'),
    }),
    [t],
  );

  useEffect(() => {
    if (conversationId) {
      void conversation.openConversation(conversationId);
    } else {
      void conversation.openDraft(draftId ?? 'default');
    }
  }, [conversation, conversationId, draftId]);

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
  const detailsContainerRef = useRef<HTMLDivElement | null>(null);
  const transitionGroupRef = useRef<HTMLDivElement | null>(null);
  const composerAnchorRef = useRef<HTMLDivElement | null>(null);
  const previousDraftStateRef = useRef(isDraftHeroState);
  const previousComposerRectRef = useRef<DOMRect | null>(null);
  const flipAnimationRef = useRef<Animation | null>(null);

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
    previousComposerRectRef.current = composerAnchorRef.current?.getBoundingClientRect() ?? null;
    void conversation.submitDraft(payload).then((created) => {
      if (created) {
        onNavigateConversation(created.conversationId);
      }
    });
  });
  const handleOpenLink = usePersistCallback((href: string, isFile: boolean) => {
    if (isFile) {
      if (!rightPanelOpen) {
        onToggleRightPanel();
      }
      return;
    }
    window.open(href, '_blank', 'noopener,noreferrer');
  });
  const handlePreviewImage = usePersistCallback((src: string, alt?: string, index: number = 0) => {
    setLightbox({ images: [{ src, alt, name: alt }], index });
  });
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
  const summary = isConversation ? model.summary : undefined;
  const breadcrumbProject = activeProject?.title ?? model.cwd.split(/[\\/]/).filter(Boolean).pop();

  const headerProps: ConversationHeaderProps = {
    projectTitle: breadcrumbProject,
    projectIconDataUrl: activeProject?.iconDataUrl,
    parentConversation: summary ? pageProps.parentConversation : undefined,
    title: summary?.title ?? '',
    showTitle: true,
    canMutate: isConversation,
    pinned: summary?.pinned,
    archived: summary?.archived,
    isRunning: summary?.status === 'running',
    cwd: model.cwd,
    conversationId: model.conversationId,
    detailsOpen: pageProps.detailsOpen,
    detailsPresentation,
    detailsPopoverHandle,
    showDetailsControl: true,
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
    popoverAnchor: detailsContainerRef,
    relatedConversations: summary ? pageProps.relatedConversations : undefined,
    todos: summary ? pageProps.todos : undefined,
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

  return {
    t,
    headerProps,
    detailsProps,
    lightbox,
    citationAnchor,
    jumpToCitationRef,
    detailsContainerRef,
    transitionGroupRef,
    composerAnchorRef,
    handleFork,
    handleAddProject,
    handleSubmitDraft,
    handleOpenLink,
    handlePreviewImage,
    handleClosePreview,
    handleCiteSelection,
    handleJumpToCitation,
  };
}
