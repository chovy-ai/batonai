import type { SessionComposerSubmitPayload } from '@batonai/session-base/views';
import { usePersistCallback } from '@batonai/ui';
import type {
  AssistantCitation,
  AssistantCitationSourceAnchor,
  DraftHeroProjectOption,
  ImageLightboxItem,
} from '@batonai/ui/components';
import { useEffect, useRef, useState } from 'react';
import type { IConversationService } from '../conversation/conversation.interface';

export interface UseConversationPageActionsInput {
  readonly conversation: IConversationService;
  readonly conversationId?: string;
  readonly draftId?: string;
  readonly activeProject?: DraftHeroProjectOption;
  readonly rightPanelOpen: boolean;
  readonly onAddProject?: () => void;
  readonly onNewInProject?: (projectId?: string) => void;
  readonly onToggleRightPanel: () => void;
  readonly onNavigateConversation: (conversationId: string) => void;
}

export function useConversationPageActions({
  conversation,
  conversationId,
  draftId,
  activeProject,
  rightPanelOpen,
  onAddProject,
  onNewInProject,
  onToggleRightPanel,
  onNavigateConversation,
}: UseConversationPageActionsInput) {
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
  const jumpToCitationRef = useRef<((citation: AssistantCitation) => void) | null>(null);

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

  return {
    lightbox,
    citationAnchor,
    jumpToCitationRef,
    handleRename,
    handleFork,
    handleCompact,
    handleNewInProject,
    handleAddProject,
    handleSubmitDraft,
    handleOpenLink,
    handlePreviewImage,
    handleClosePreview,
    handleCiteSelection,
    handleJumpToCitation,
  };
}
