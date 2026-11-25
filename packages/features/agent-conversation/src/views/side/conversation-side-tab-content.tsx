import { useTranslator } from '@batonai/ui';
import { Alert } from '@batonai/ui/components';
import { memo } from 'react';
import type { SideTab } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { ConversationSidePreview } from './conversation-side-preview';
import { ConversationWorkspaceBrowser } from './conversation-workspace-browser';
import { SideConversation } from './side-conversation';
import { SideConversationList } from './side-conversation-list';
import type { useConversationSide } from './use-conversation-side';

interface ConversationSideTabContentProps {
  readonly conversationId: string;
  readonly tabScope: object;
  readonly tab: SideTab;
  readonly activeKey?: string;
  readonly cwd?: string;
  readonly side: ReturnType<typeof useConversationSide>;
  readonly onBackToSides: () => void;
  readonly onOpenFile: () => void;
  readonly onShowWeb: () => void;
  readonly onCloseFile: () => void;
}

export const ConversationSideTabContent = memo(function ConversationSideTabContent({
  conversationId,
  tabScope,
  tab,
  activeKey,
  cwd,
  side,
  onBackToSides,
  onOpenFile,
  onShowWeb,
  onCloseFile,
}: ConversationSideTabContentProps) {
  const t = useTranslator(conversationMessages);
  if (tab.kind === 'sides') {
    return (
      <div className="baton-scrollbar min-h-0 flex-1 overflow-auto p-3">
        <SideConversationList
          conversationId={conversationId}
          creating={side.creating}
          error={side.error}
          onCreate={side.start}
          onOpen={side.select}
          onRetry={side.retry}
        />
      </div>
    );
  }
  if (tab.kind === 'side') {
    return (
      <div className="baton-scrollbar min-h-0 flex-1 overflow-auto p-3">
        <SideConversation
          conversationId={tab.conversationId}
          tabScope={tabScope}
          onBack={onBackToSides}
        />
      </div>
    );
  }
  if (tab.kind === 'file' || tab.kind === 'attachment' || tab.kind === 'web') {
    return (
      <ConversationSidePreview
        conversationId={conversationId}
        tab={tab}
        activeKey={activeKey}
        cwd={cwd}
        onOpenFile={onOpenFile}
        onShowWeb={onShowWeb}
        onCloseFile={onCloseFile}
      />
    );
  }
  if (tab.kind === 'folder') {
    return (
      <div className="baton-scrollbar min-h-0 flex-1 overflow-auto p-3">
        {tab.grantId || (cwd && (!tab.root || cwd === tab.root)) ? (
          <ConversationWorkspaceBrowser
            conversationId={conversationId}
            root={tab.root || cwd || ''}
            path={tab.path}
            grantId={tab.grantId}
          />
        ) : (
          <Alert variant="info" title={t('cannotOpenDirectory')} />
        )}
      </div>
    );
  }
  return null;
});
