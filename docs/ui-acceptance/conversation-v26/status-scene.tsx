import {
  Banner,
  Button,
  ConversationStreamState,
  ConversationSubagentBar,
  ConversationTurnBlock,
  ConversationTurnNavigator,
} from '@batonai/ui/components';
import { Archive, ClaudeLogo, OpenAIBlossom } from '@batonai/ui/icons';
import { useMemo } from 'react';
import { InstantiationContext } from '../../../packages/bedrock/src/di/context.web';
import { ConversationImage } from '../../../packages/features/agent-conversation/src/views/transcript/conversation-image';
import { locatorItems, statusContainer } from './status-fixtures';
import { noop } from './stream-fixtures';

export function StatusScene({ variant }: { variant: string }) {
  const container = useMemo(() => statusContainer(variant), [variant]);
  const width = variant.startsWith('image-')
    ? variant === 'image-ready'
      ? 272
      : 364
    : variant === 'empty' || variant === 'missing'
      ? 317
      : 650;
  return (
    <InstantiationContext instantiationService={container}>
      <main
        data-slot="status-scene"
        style={{ width, margin: 40, background: 'var(--baton-surface-canvas)' }}
      >
        {renderState(variant)}
      </main>
    </InstantiationContext>
  );
}

function renderState(variant: string) {
  if (variant === 'processing' || variant === 'streaming') {
    return (
      <ConversationTurnBlock
        running={variant === 'processing'}
        streaming={variant === 'streaming'}
      />
    );
  }
  if (variant.startsWith('image-')) {
    return <ConversationImage fileId="chart" label="Generated chart" conversationId="stream" />;
  }
  if (variant === 'ruler') {
    return (
      <div className="baton-conversation relative h-36">
        <ConversationTurnNavigator items={locatorItems} activeId="3" onLocate={noop} />
      </div>
    );
  }
  if (variant.startsWith('subagent-')) {
    return renderSubagent(variant === 'subagent-running');
  }
  if (variant === 'execution-error') {
    return (
      <Banner
        appearance="conversation-error"
        variant="destructive"
        title="Execution error · Tool runner crashed unexpectedly"
        description="Provider process exited with signal SIGKILL while reading workspace index."
        meta="trace_id logged"
      />
    );
  }
  if (variant === 'stopped' || variant === 'failed') {
    return (
      <ConversationTurnBlock
        failure={{
          status: variant === 'stopped' ? 'interrupted' : 'failed',
          errorMessage:
            variant === 'stopped'
              ? 'Partial output preserved'
              : 'Provider request timed out after 120s',
          onRetry: noop,
        }}
      />
    );
  }
  if (variant === 'archived') {
    return (
      <Banner
        appearance="conversation"
        icon={<Archive size={16} />}
        title="This conversation is archived"
        meta="Read-only · Composer disabled"
      />
    );
  }
  if (variant === 'syncing') {
    return (
      <Banner
        appearance="conversation"
        variant="info"
        loading
        title="Syncing conversation…"
        meta="Replaying missed seq"
      />
    );
  }
  if (variant === 'sync-error') {
    return (
      <Banner
        appearance="conversation"
        variant="destructive"
        title="Unable to sync conversation"
        description="WebSocket replay gap exceeded buffer. Retry to reload snapshot."
        action={
          <Button size="xs" variant="outline" onClick={noop}>
            <span>Retry</span>
          </Button>
        }
      />
    );
  }
  if (variant === 'loading') {
    return <ConversationStreamState state="loading" title="Loading conversation" />;
  }
  if (variant === 'empty') {
    return (
      <ConversationStreamState
        state="empty"
        title="No messages yet"
        description="Send a prompt below to start."
      />
    );
  }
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

function renderSubagent(working: boolean) {
  return (
    <ConversationSubagentBar
      icon={working ? <OpenAIBlossom /> : <ClaudeLogo />}
      model={working ? 'GPT-5.4 Codex' : 'Claude Sonnet 4.6'}
      effort={working ? 'xHigh' : 'High'}
      status={working ? 'Working · 14s' : 'Completed · 19s'}
      working={working}
      parentLabel="Open parent"
      onOpenParent={noop}
    />
  );
}
