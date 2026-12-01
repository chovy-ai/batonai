import type { ComposerEditorHandle } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import type { RefObject } from 'react';
import { AgentMessageComposer } from '../composer/agent-message-composer';
import { ConversationDelegationStatus } from './conversation-delegation-status';
import { ConversationRunningTasks } from './conversation-running-tasks';

interface ConversationDockProps {
  readonly conversationId: string;
  readonly editorRef: RefObject<ComposerEditorHandle | null>;
  readonly readOnly?: boolean;
  readonly blockedReason?: string;
  readonly onJumpToQuote?: (id: string) => void;
}

export const ConversationDock = observer(function ConversationDock({
  conversationId,
  editorRef,
  readOnly,
  blockedReason,
  onJumpToQuote,
}: ConversationDockProps) {
  return (
    <div className="grid min-w-0 gap-2">
      <div className="grid min-w-0 gap-2 empty:hidden">
        <ConversationRunningTasks conversationId={conversationId} />
        <ConversationDelegationStatus conversationId={conversationId} />
      </div>
      <AgentMessageComposer
        id={conversationId}
        readOnly={readOnly}
        blockedReason={blockedReason}
        editorRef={editorRef}
        onJumpToQuote={onJumpToQuote}
      />
    </div>
  );
});
