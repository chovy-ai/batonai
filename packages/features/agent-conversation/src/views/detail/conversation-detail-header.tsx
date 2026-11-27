import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  Input,
  ProjectIcon,
  Tooltip,
  TruncatedText,
  toast,
  useConversationSplitContext,
} from '@batonai/ui/components';
import { ArrowLeft, PanelRightClose, PanelRightOpen } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, type FormEvent, type KeyboardEvent, useRef, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import {
  compactWorkdir,
  conversationTitle,
  pathBasename,
  projectMonogram,
} from '../conversation-presentation';
import { conversationMessages } from '../i18n';
import { ConversationHeaderBreadcrumb } from './conversation-header-breadcrumb';
import { ConversationHeaderMenu } from './conversation-header-menu';
import { ConversationHeaderProviderBadge } from './conversation-header-provider-badge';

interface ConversationDetailHeaderProps {
  readonly conversationId: string;
  readonly density?: 'page' | 'panel';
  readonly sideOpen: boolean;
  readonly onToggleSide: () => void;
  readonly onOpenChanges: () => void;
  readonly onOpenList: () => void;
  readonly onOpenConversation: (id: string) => void;
  readonly onOpenTurnDirectory?: () => void;
}
export const ConversationDetailHeader = observer(function ConversationDetailHeader({
  conversationId,
  density = 'panel',
  sideOpen,
  onToggleSide,
  onOpenList,
  onOpenConversation,
  onOpenTurnDirectory,
}: ConversationDetailHeaderProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const split = useConversationSplitContext();
  const conversation = service.conversation(conversationId);
  const summary = service.list.summaries.get(conversationId) ?? conversation?.summary;
  const missing = service.isMissing(conversationId);
  const [renaming, setRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const savingRef = useRef(false);
  const title = conversationTitle(summary?.title);
  const matchedProject = summary?.cwd
    ? service.list.projects.find((project) => project.path === summary.cwd)
    : undefined;
  const projectLabel = matchedProject?.title || pathBasename(summary?.cwd);
  const monogram = projectLabel ? projectMonogram(projectLabel) : undefined;
  const startRename = usePersistCallback(() => {
    if (!summary || summary.archived) {
      return;
    }
    setDraftTitle(summary.title?.trim() || '');
    setRenaming(true);
  });
  const cancelRename = usePersistCallback(() => {
    setRenaming(false);
  });
  const commitRename = usePersistCallback(async () => {
    if (savingRef.current) {
      return;
    }
    const next = draftTitle.trim();
    setRenaming(false);
    if (!next || next === (summary?.title?.trim() ?? '')) {
      return;
    }
    savingRef.current = true;
    try {
      const error = await service.rename(conversationId, next);
      if (error) {
        toast.error(t('renameFailedTitle'), { description: error.message });
      }
    } finally {
      savingRef.current = false;
    }
  });
  const handleRenameSubmit = usePersistCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void commitRename();
  });
  const handleRenameKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelRename();
    }
  });
  const handleDraftTitleChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setDraftTitle(event.target.value);
  });
  return (
    <header
      data-slot="conversation-detail-header"
      className={`baton-conversation @container flex shrink-0 items-center gap-1.75 bg-background ring-shadow-divider ${density === 'page' ? 'h-10 px-4' : 'h-9 px-2.5'}`}
    >
      {split?.isSinglePane && (
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t('backToConversationList')}
          onClick={onOpenList}
        >
          <ArrowLeft aria-hidden="true" />
        </Button>
      )}
      <Tooltip content={compactWorkdir(summary?.cwd ?? '') || projectLabel || title}>
        <span className="flex shrink-0">
          <ProjectIcon
            monogram={monogram}
            isDefault={!summary?.cwd}
            iconDataUrl={matchedProject?.iconDataUrl}
            colorKey={matchedProject?.path ?? summary?.cwd}
          />
        </span>
      </Tooltip>
      <ConversationHeaderBreadcrumb
        conversationId={conversationId}
        projectLabel={projectLabel}
        onOpenConversation={onOpenConversation}
      />
      <div className="flex min-w-0 flex-1 items-center gap-1.75">
        {renaming ? (
          <form onSubmit={handleRenameSubmit} className="min-w-0 max-w-sm flex-1">
            <Input
              aria-label={t('renameConversation')}
              size="sm"
              autoFocus
              value={draftTitle}
              onChange={handleDraftTitleChange}
              onBlur={commitRename}
              onKeyDown={handleRenameKeyDown}
            />
          </form>
        ) : (
          <h1
            className={`min-w-0 flex-1 truncate font-semibold text-foreground ${density === 'page' ? 'text-label' : 'text-caption'}`}
            onDoubleClick={startRename}
          >
            <TruncatedText text={title} focusable={false} />
          </h1>
        )}
      </div>
      {conversation && !missing && (
        <div className="flex shrink-0 items-center gap-1">
          <ConversationHeaderProviderBadge conversationId={conversationId} />
          <ConversationHeaderMenu
            conversationId={conversationId}
            onOpenConversation={onOpenConversation}
            onStartRename={startRename}
            onOpenTurnDirectory={onOpenTurnDirectory}
          />
          <Tooltip content={sideOpen ? t('collapseSidePanel') : t('expandSidePanel')}>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={
                sideOpen ? t('closeConversationResources') : t('openConversationResources')
              }
              aria-expanded={sideOpen}
              onClick={onToggleSide}
            >
              {sideOpen ? (
                <PanelRightClose aria-hidden="true" />
              ) : (
                <PanelRightOpen aria-hidden="true" />
              )}
            </Button>
          </Tooltip>
        </div>
      )}
    </header>
  );
});
