import { conversationDetailState } from '../../../packages/features/agent-conversation/src/views/conversation-view-state';
import { ConversationDetail } from '../../../packages/features/agent-conversation/src/views/detail/conversation-detail';
import { ConversationDetailHeader } from '../../../packages/features/agent-conversation/src/views/detail/conversation-detail-header';
import { ConversationHeaderMenu } from '../../../packages/features/agent-conversation/src/views/detail/conversation-header-menu';
import { SideConversation } from '../../../packages/features/agent-conversation/src/views/side/side-conversation';
import { ConversationTurnDirectory } from '../../../packages/features/agent-conversation/src/views/transcript/conversation-turn-directory';
import { prepareAssembly } from './extended-fixtures';
import { addItem, conversation, messages, noop, summary } from './fixtures';

const tabScope = {};
export function PanelScene({ id }: { id: string }) {
  if (id === 'application' || id === 'assembled') {
    prepareAssembly();
    conversationDetailState(tabScope, 'stream').scrollTop = 0;
    conversation.turnIds = ['earlier-1', 'earlier-2', 't1', 't2'];
    conversation.orderedTurnIds = ['earlier-1', 'earlier-2', 't1', 't2'];
    conversation.recentTurnIds = ['earlier-1', 'earlier-2', 't1', 't2'];
    return (
      <div style={{ height: 612, display: 'flex', overflow: 'hidden' }}>
        <ConversationDetail
          conversationId="stream"
          tabScope={tabScope}
          onOpenList={noop}
          onOpenConversation={noop}
        />
      </div>
    );
  }
  if (id === 'menu') {
    summary.status = 'idle';
    conversation.orderedTurnIds = ['t1'];
    return (
      <ConversationHeaderMenu
        conversationId="stream"
        onOpenConversation={noop}
        onStartRename={noop}
        onOpenTurnDirectory={noop}
      />
    );
  }
  if (id === 'directory') {
    return (
      <ConversationTurnDirectory conversationId="stream" open onOpenChange={noop} onLocate={noop} />
    );
  }
  if (id === 'header-narrow') {
    return (
      <ConversationDetailHeader
        conversationId="stream"
        sideOpen={false}
        onToggleSide={noop}
        onOpenChanges={noop}
        onOpenList={noop}
        onOpenConversation={noop}
        onOpenTurnDirectory={noop}
      />
    );
  }
  if (id === 'side') {
    Object.assign(summary, {
      title: 'Side · Discuss ring-shadow fallback',
      status: 'idle',
      fork: undefined,
      runningDelegations: 0,
      side: {
        sourceConversationId: 'parent',
        quote: '"Reply code blocks use subtle surface contrast so answers stay scannable"',
      },
    });
    conversation.turnIds = ['side-turn'];
    conversation.orderedTurnIds = ['side-turn'];
    conversation.recentTurnIds = ['side-turn'];
    messages.set('side-user', {
      message: {
        messageId: 'side-user',
        text: 'Should dark mode match #0e1117?',
        files: [],
        paths: [],
        createdAt: '2026-11-27T05:25:00Z',
      },
    });
    addItem('side-reply', {
      kind: 'assistant_text',
      text: 'Yes — matches --baton-surface-code in tokens.css.',
    });
    conversation.turns.set('side-turn', {
      turn: { turnId: 'side-turn', index: 1, status: 'completed' },
      rows: [
        { type: 'user_message', id: 'side-user' },
        { type: 'assistant_text', id: 'side-reply', reasoningIds: [] },
      ],
      messageIds: ['side-user'],
      finalItemId: 'side-reply',
      workCollapsed: false,
      showProcessing: false,
    });
    return <SideConversation conversationId="stream" tabScope={tabScope} onBack={noop} />;
  }
  return null;
}
