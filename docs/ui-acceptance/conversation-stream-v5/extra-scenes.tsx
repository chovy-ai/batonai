import {
  ConversationFileChangeEntry,
  ConversationStreamState,
  ConversationTurnBlock,
  ConversationWorkTimeline,
} from '@batonai/ui/components';
import { ConversationInteraction } from '../../../packages/features/agent-conversation/src/views/interaction/conversation-interaction';
import { ConversationHistoryToolbar } from '../../../packages/features/agent-conversation/src/views/transcript/conversation-history-toolbar';
import { ConversationImage } from '../../../packages/features/agent-conversation/src/views/transcript/conversation-image';
import { ConversationPendingMessages } from '../../../packages/features/agent-conversation/src/views/transcript/conversation-pending-messages';
import { ConversationToolEntry } from '../../../packages/features/agent-conversation/src/views/transcript/conversation-tool-entry';
import { patch } from './extended-fixtures';
import { conversation, noop } from './fixtures';
import { PanelScene } from './panel-scenes';

export function ExtraScene({ id }: { id: string }) {
  if (id.startsWith('delivery-')) {
    return renderDelivery(id);
  }
  if (
    id.startsWith('command-') ||
    id === 'thinking-live' ||
    id === 'mcp' ||
    id === 'background-item'
  ) {
    return (
      <ConversationWorkTimeline>
        <ConversationToolEntry conversationId="stream" itemId={id} />
      </ConversationWorkTimeline>
    );
  }
  if (id === 'thinking-expanded') {
    return (
      <ConversationWorkTimeline>
        <ConversationToolEntry conversationId="stream" itemId="thought" />
      </ConversationWorkTimeline>
    );
  }
  if (id === 'initial-loading') {
    return <ConversationStreamState state="loading" title="Loading conversation" />;
  }
  if (id === 'empty-stream') {
    return (
      <ConversationStreamState
        state="empty"
        title="No messages yet"
        description="Send a prompt below to start."
      />
    );
  }
  if (id === 'missing-stream') {
    return (
      <ConversationStreamState
        state="missing"
        title="Conversation not found"
        description="It may have been deleted."
        actionLabel="Back to conversation list"
        onAction={noop}
      />
    );
  }
  if (id === 'file-expanded') {
    return (
      <ConversationWorkTimeline>
        <ConversationFileChangeEntry
          files={[
            {
              path: 'conversation-tool-entry.tsx',
              kind: 'update',
              stats: { additions: 28, deletions: 9 },
              diff: patch,
            },
          ]}
          onOpenFile={noop}
        />
      </ConversationWorkTimeline>
    );
  }
  if (id === 'file-incomplete') {
    return (
      <ConversationWorkTimeline>
        <ConversationFileChangeEntry
          files={[
            { path: 'assets/icon-512.png', kind: 'update', evidence: 'Observed · Unconfirmed' },
          ]}
          incomplete
          onOpenFile={noop}
        />
      </ConversationWorkTimeline>
    );
  }
  if (['detached', 'resolved', 'question-resolved'].includes(id)) {
    return <ConversationInteraction conversationId="stream" interactionId={id} />;
  }
  if (id === 'stacked') {
    conversation.pendingApprovalIds = ['stack-1', 'stack-2'];
    return (
      <div>
        <ConversationInteraction conversationId="stream" interactionId="stack-1" compact />
        <ConversationInteraction conversationId="stream" interactionId="stack-2" compact />
      </div>
    );
  }
  if (['image-ready', 'image-loading', 'image-failed'].includes(id)) {
    return <ConversationImage conversationId="stream" fileId={id} label="Generated chart" />;
  }
  if (id === 'interrupted' || id === 'failed-footer') {
    return (
      <ConversationTurnBlock
        failure={{
          status: id === 'interrupted' ? 'interrupted' : 'failed',
          errorMessage:
            id === 'interrupted'
              ? 'Partial output preserved'
              : 'Provider request timed out after 120s',
          onRetry: noop,
        }}
      />
    );
  }
  if (id === 'history') {
    return (
      <ConversationHistoryToolbar
        conversationId="history"
        range={{ start: 12, end: 24 }}
        loading={false}
        onEarlier={noop}
        onLater={noop}
        onLatest={noop}
      />
    );
  }
  return <PanelScene id={id} />;
}

function renderDelivery(id: string) {
  const status = id.slice(9);
  const texts = {
    sending: 'Run go vet across daemon/internal/modules…',
    uncertain: 'Apply the migration and regenerate error codes.',
    failed: 'Re-run boundary tests on packages/ui.',
  };
  conversation.pending.set('delivery', {
    key: 'delivery',
    status,
    submitOnly: true,
    content: { text: texts[status], files: [], paths: [] },
    error:
      status === 'uncertain'
        ? { message: 'Request timed out' }
        : status === 'failed'
          ? { message: 'Local service disconnected' }
          : undefined,
  });
  return <ConversationPendingMessages conversationId="stream" />;
}
