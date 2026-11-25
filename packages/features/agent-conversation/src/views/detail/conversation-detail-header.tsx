import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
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
import { conversationTitle, pathBasename, projectMonogram } from '../conversation-presentation';
import { ConversationHeaderMenu } from './conversation-header-menu';

interface ConversationDetailHeaderProps {
  readonly conversationId: string;
  readonly sideOpen: boolean;
  readonly onToggleSide: () => void;
  readonly onOpenList: () => void;
  readonly onOpenConversation: (id: string) => void;
}

export const ConversationDetailHeader = observer(function ConversationDetailHeader({
  conversationId,
  sideOpen,
  onToggleSide,
  onOpenList,
  onOpenConversation,
}: ConversationDetailHeaderProps) {
  const service = useService(IAgentConversationService);
  const split = useConversationSplitContext();
  const conversation = service.conversation(conversationId);
  const summary = service.list.summaries.get(conversationId) ?? conversation?.summary;
  const resources = service.resources(conversationId);
  const hasChanges = Boolean(
    resources?.entries.some((entry) => entry.kind === 'change') || resources?.changes.size,
  );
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
        toast.error('无法重命名对话', { description: error.message });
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

  const openChanges = usePersistCallback(() => {
    service.activateSideTab(conversationId, { key: 'changes', kind: 'changes' });
    service.setSideOpen(conversationId, true);
  });

  return (
    <header
      data-slot="conversation-detail-header"
      className="flex h-(--baton-page-header-height) shrink-0 items-center gap-2 border-b border-divider bg-card px-3"
    >
      {split?.isSinglePane && (
        <Button variant="ghost" size="icon-xs" aria-label="返回对话列表" onClick={onOpenList}>
          <ArrowLeft aria-hidden="true" />
        </Button>
      )}
      <ProjectIcon
        monogram={monogram}
        isDefault={!summary?.cwd}
        iconDataUrl={matchedProject?.iconDataUrl}
        colorKey={matchedProject?.path ?? summary?.cwd}
      />
      <div className="min-w-0 flex-1">
        {renaming ? (
          <form onSubmit={handleRenameSubmit} className="max-w-sm">
            <Input
              aria-label="重命名对话"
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
            className="min-w-0 truncate text-body font-medium text-foreground"
            onDoubleClick={startRename}
          >
            <TruncatedText text={title} focusable={false} />
          </h1>
        )}
      </div>
      {conversation && !missing && (
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="subtle" size="xs" onClick={openChanges}>
            {hasChanges && (
              <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-info" />
            )}
            变更
          </Button>
          <ConversationHeaderMenu
            conversationId={conversationId}
            onOpenConversation={onOpenConversation}
            onStartRename={startRename}
          />
          <Tooltip content={sideOpen ? '收起右侧面板' : '展开右侧面板'}>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={sideOpen ? '关闭会话资源' : '打开会话资源'}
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
