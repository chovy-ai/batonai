import { ConversationApproval } from '@batonai/ui/components';
import { useMemo } from 'react';
import { InstantiationContext } from '../../../packages/bedrock/src/di/context.web';
import { ConversationDelegationStatus } from '../../../packages/features/agent-conversation/src/views/detail/conversation-delegation-status';
import { ConversationInteraction } from '../../../packages/features/agent-conversation/src/views/interaction/conversation-interaction';
import { approvalCommand, interactionContainer, multilineCommand } from './interaction-fixtures';
import { noop } from './stream-fixtures';

export function InteractionScene({ variant }: { variant: string }) {
  const container = useMemo(() => interactionContainer(variant), [variant]);
  return (
    <InstantiationContext instantiationService={container}>
      <main
        data-slot="interaction-scene"
        style={{ width: 650, margin: 40, background: 'var(--baton-surface-canvas)' }}
      >
        {variant === 'approval-single' || variant === 'approval-multi' ? (
          <ConversationApproval
            title={
              variant === 'approval-single'
                ? 'Allow command execution?'
                : 'Write outside workspace root (2 paths)'
            }
            command={variant === 'approval-single' ? approvalCommand : multilineCommand}
            cwd={variant === 'approval-single' ? 'daemon' : undefined}
            paths={
              variant === 'approval-multi'
                ? ['~/.config/batonai/config.toml', 'scripts/default.toml']
                : undefined
            }
            error={
              variant === 'approval-multi'
                ? 'Failed to submit approval: daemon stream reconnecting — retry.'
                : undefined
            }
            onApprove={noop}
            onDecline={noop}
            onApproveSession={noop}
          />
        ) : variant === 'approval-stack' ? (
          <div>
            <ConversationApproval
              title="Run make gen-codes"
              position="1/2"
              compact
              onApprove={noop}
              onDecline={noop}
            />
            <ConversationApproval
              title="Run go test ./internal/modules/..."
              position="2/2"
              compact
              onApprove={noop}
              onDecline={noop}
            />
          </div>
        ) : variant === 'background' ? (
          <ConversationDelegationStatus conversationId="stream" />
        ) : (
          <ConversationInteraction conversationId="stream" interactionId="interaction" />
        )}
      </main>
    </InstantiationContext>
  );
}
