import {
  ConversationQueuedMessage,
  ConversationQueuedMessageActions,
  ConversationQueueStatus,
} from '@batonai/ui/components';
import { Bot, GripVertical } from '@batonai/ui/icons';
import { noop } from './stream-fixtures';

export function QueueScene({ variant }: { variant: string }) {
  const editing = variant === 'editing',
    wake = variant === 'wake';
  return (
    <main
      data-slot="queue-scene"
      style={{ width: 650, margin: 40, background: 'var(--baton-surface-canvas)' }}
    >
      {variant === 'paused' || variant === 'edit-bar' ? (
        renderQueueStatus(variant)
      ) : (
        <ConversationQueuedMessage
          text={
            wake
              ? 'Wake: Subtask "SQLite migration" finished'
              : editing
                ? 'Keep tool calls muted gray instead of bold black in stream'
                : 'Optimize usage panel: move Compact to top-right & stack meters'
          }
          editing={editing}
          readOnly={wake}
          prefix={wake ? <Bot size={13} /> : undefined}
          badge={wake ? 'Daemon · Lock' : undefined}
          dragHandle={<GripVertical size={14} />}
          attachments={
            editing ? (
              <img
                src={`/docs/ui-acceptance/conversation-v26/media/queue-${document.documentElement.dataset.theme}.svg`}
                alt="Attached screenshot"
                className="size-5.5 rounded-[5px] bg-background object-cover ring-shadow-divider"
              />
            ) : undefined
          }
          footer={
            <ConversationQueuedMessageActions
              editing={editing}
              timestamp={editing ? '13:29' : undefined}
              labels={{
                send: 'Send now',
                edit: 'Edit',
                remove: 'Remove',
                more: 'More',
                editing: 'Editing in the composer',
                cancel: 'Cancel',
              }}
              onSend={noop}
              onEdit={noop}
              onRemove={noop}
              onCancel={noop}
              menu={[
                { id: 'up', label: 'Move up', onSelect: noop },
                { id: 'down', label: 'Move down', onSelect: noop },
                { id: 'side', label: 'Send to side', onSelect: noop },
              ]}
            />
          }
        />
      )}
    </main>
  );
}

function renderQueueStatus(variant: string) {
  return (
    <ConversationQueueStatus
      kind={variant === 'paused' ? 'paused' : 'editing'}
      title={variant === 'paused' ? 'Queue paused' : 'Editing #2'}
      description={
        variant === 'paused'
          ? 'Paused after previous turn failed'
          : 'Re-send updates original slot in-place'
      }
      actionLabel={variant === 'paused' ? 'Resume' : 'Save ↵'}
      onAction={noop}
      onCancel={variant === 'edit-bar' ? noop : undefined}
      cancelLabel="Cancel"
    />
  );
}
