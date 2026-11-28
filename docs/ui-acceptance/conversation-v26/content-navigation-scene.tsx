import { Button, ConversationMessageActions, ConversationOrigin } from '@batonai/ui/components';
import { Bot, GitFork, MessageSquare } from '@batonai/ui/icons';
import { noop } from './stream-fixtures';

export function renderContentNavigation(variant: string) {
  if (variant.startsWith('origin-')) {
    return (
      <ConversationOrigin
        icon={
          variant === 'origin-subagent' ? (
            <Bot />
          ) : variant === 'origin-side' ? (
            <MessageSquare />
          ) : (
            <GitFork />
          )
        }
        label={
          variant === 'origin-subagent'
            ? 'Subagent of'
            : variant === 'origin-side'
              ? 'Context from'
              : 'Forked from'
        }
        title="Main conversation GUI alignment"
        onOpen={noop}
      />
    );
  }
  if (variant === 'footer') {
    return (
      <ConversationMessageActions
        copyText="Reply"
        timestamp="2026-11-28T13:28:00+08:00"
        timestampLabel="Today 13:28"
        meta="142 tokens · 4.2s"
      >
        <Button variant="ghost" size="xs">
          <GitFork />
          <span>Fork from turn</span>
        </Button>
      </ConversationMessageActions>
    );
  }
}
