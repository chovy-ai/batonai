import { ConversationToolDetails, ConversationWorkTimeline } from '@batonai/ui/components';
import { Sparkle } from '@batonai/ui/icons';
import { useMemo } from 'react';
import { InstantiationContext } from '../../../packages/bedrock/src/di/context.web';
import { ConversationPendingMessages } from '../../../packages/features/agent-conversation/src/views/transcript/conversation-pending-messages';
import { ConversationUserMessage } from '../../../packages/features/agent-conversation/src/views/transcript/conversation-user-message';
import { commands, streamContainer, thought } from './stream-fixtures';

export function StreamScene({ variant }: { variant: string }) {
  const container = useMemo(() => streamContainer(variant), [variant]);
  return (
    <InstantiationContext instantiationService={container}>
      <main
        data-slot="stream-scene"
        style={{ width: 650, margin: 40, background: 'var(--baton-surface-canvas)' }}
      >
        {variant === 'steered' ? (
          <ConversationUserMessage conversationId="stream" messageId="steered" />
        ) : variant.startsWith('delivery-') ? (
          <ConversationPendingMessages conversationId="stream" />
        ) : (
          <ConversationWorkTimeline>{renderTool(variant)}</ConversationWorkTimeline>
        )}
      </main>
    </InstantiationContext>
  );
}

function renderTool(variant: string) {
  const running = variant === 'thinking-running';
  return variant.startsWith('thinking-') ? (
    <ConversationToolDetails
      title={running ? 'Thinking…' : thought.title}
      detail={running ? 'Checking virtualizer dynamic height measurement' : thought.detail}
      output={
        running
          ? 'When a user expands a single tool row inside a completed turn, TanStack Virtual\nre-measures the turn container via ResizeObserver without resetting scrollTop…'
          : thought.output
      }
      icon={<Sparkle size={14} />}
      appearance="reasoning"
      status={running ? 'in_progress' : 'completed'}
      open={running || variant === 'thinking-expanded'}
      summary={running ? '2.8s' : '1.9s'}
    />
  ) : (
    <ConversationToolDetails
      title="Bash"
      {...commands[variant.slice(5) as keyof typeof commands]}
    />
  );
}
