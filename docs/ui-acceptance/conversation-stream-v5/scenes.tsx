import {
  Banner,
  Button,
  ConversationCompactionDivider,
  ConversationDelegationCard,
  ConversationFileChangeEntry,
  ConversationMarkdown,
  ConversationMessage,
  ConversationNotice,
  ConversationSelection,
  ConversationWorkTimeline,
} from '@batonai/ui/components';
import { AntigravityLogo, ClaudeLogo, Inbox, OpenAIBlossom } from '@batonai/ui/icons';
import { ConversationQueue } from '../../../packages/features/agent-conversation/src/views/composer/conversation-queue';
import { ConversationDelegationStatus } from '../../../packages/features/agent-conversation/src/views/detail/conversation-delegation-status';
import { ConversationDetailHeader } from '../../../packages/features/agent-conversation/src/views/detail/conversation-detail-header';
import { ConversationInteraction } from '../../../packages/features/agent-conversation/src/views/interaction/conversation-interaction';
import { ConversationHistoryToolbar } from '../../../packages/features/agent-conversation/src/views/transcript/conversation-history-toolbar';
import { ConversationToolEntry } from '../../../packages/features/agent-conversation/src/views/transcript/conversation-tool-entry';
import { ConversationUserMessage } from '../../../packages/features/agent-conversation/src/views/transcript/conversation-user-message';
import { patch } from './extended-fixtures';
import { ExtraScene } from './extra-scenes';
import { conversation, noop, summary } from './fixtures';

const delegationRows = [
  {
    title: 'Audit daemon store transaction boundaries',
    summary: 'Reading internal/modules/agentconversation/internal/data…',
    provider: 'Claude Code',
    status: 'running',
    timestamp: '34s',
    icon: <ClaudeLogo size={20} />,
  },
  {
    title: 'Generate SQLite migration & error codes',
    summary: 'Needs your confirmation: Run make gen-codes',
    provider: 'Codex',
    status: 'pending',
    icon: <OpenAIBlossom size={20} />,
  },
  {
    title: 'Verify Storybook light/dark contrast',
    summary: 'Checked 14 transcript stories in headless Chromium',
    provider: 'Antigravity',
    status: 'completed',
    timestamp: '1m 12s',
    icon: <AntigravityLogo size={20} />,
  },
  {
    title: 'Run full integration benchmark',
    summary: 'Child session stopped: provider rate limit exceeded',
    provider: 'Claude Code',
    status: 'failed',
    icon: <ClaudeLogo size={20} />,
  },
  {
    title: 'Backfill legacy session fixtures',
    summary: 'Stopped by parent conversation (ErrCancelledByParent)',
    provider: 'Codex',
    status: 'interrupted',
    icon: <OpenAIBlossom size={20} />,
  },
] as const;
const changes = [
  { path: 'conversation-tool-entry.tsx', diff: patch, stats: { additions: 28, deletions: 9 } },
];
const markdown =
  "**Why frameless code blocks blended into prose**\n\nReply code blocks use subtle surface contrast so answers stay scannable:\n- Defined in tokens via `ring-shadow-divider` at [code-block.tsx:94](file:///repo/code-block.tsx:94)\n\n> Clicking any workspace file path opens the side preview or shows an access error toast.\n\n| Surface Role | Token | Type / Leading |\n| --- | --- | --- |\n| Reply prose | `text-conversation` | `14px / 22.75px (1.625)` |\n| Reply code block | `bg-code · ring-shadow` | `13px / 17.9px (Menlo)` |\n\n```typescript title=\"packages/ui/src/components/code-block/code-block.tsx\" start=92 highlight=93\nexport function resolveCodeSurface(appearance: CodeAppearance) {\n  return appearance === 'card' ? 'bg-code ring-shadow-divider' : '';\n}\n// Virtualizes rows automatically beyond 80 lines\nexport const CODE_VIRTUAL_THRESHOLD = 80;\n```";

export function Scene({ id }: { id: string }) {
  if (id === 'thinking') {
    return (
      <ConversationWorkTimeline>
        <ConversationToolEntry conversationId="stream" itemId="thought" />
      </ConversationWorkTimeline>
    );
  }
  if (id === 'command') {
    return (
      <ConversationWorkTimeline>
        <ConversationToolEntry conversationId="stream" itemId="command" />
      </ConversationWorkTimeline>
    );
  }
  if (id === 'tools') {
    return (
      <ConversationWorkTimeline>
        {['read', 'search', 'glob', 'fetch'].map((itemId) => (
          <ConversationToolEntry key={itemId} conversationId="stream" itemId={itemId} />
        ))}
      </ConversationWorkTimeline>
    );
  }
  if (id === 'changes') {
    return (
      <ConversationWorkTimeline>
        <ConversationFileChangeEntry files={changes} onOpenFile={noop} />
      </ConversationWorkTimeline>
    );
  }
  if (id === 'reply') {
    return (
      <ConversationSelection
        onQuote={noop}
        onSide={(text, context) =>
          window.dispatchEvent(
            new CustomEvent('validation-action', {
              detail: {
                name: 'side-selection',
                text,
                contextSlot: context.getAttribute('data-slot'),
              },
            }),
          )
        }
      >
        <ConversationMessage label="Agent reply">
          <ConversationMarkdown text={markdown} onOpenResource={noop} />
        </ConversationMessage>
      </ConversationSelection>
    );
  }
  if (id === 'error') {
    return <ConversationToolEntry conversationId="stream" itemId="error" />;
  }
  if (id === 'delegation') {
    return (
      <div style={{ display: 'grid', gap: 4 }}>
        {delegationRows.map((row) => (
          <ConversationDelegationCard key={row.title} {...row} onOpen={noop} />
        ))}
      </div>
    );
  }
  if (id === 'notices') {
    return (
      <div style={{ display: 'grid', gap: 9 }}>
        <ConversationCompactionDivider inProgress label="Compacting conversation context…" />
        <ConversationCompactionDivider label="Compacted conversation context · 84k tokens freed" />
        <ConversationNotice
          text={'Subtask "Verify Storybook contrast" completed'}
          actionLabel="View"
          onAction={noop}
        />
        <ConversationNotice text="Switched model to Claude Opus 4.7 · High effort" />
      </div>
    );
  }
  if (
    id === 'approval' ||
    id === 'multi-approval' ||
    id === 'question' ||
    id === 'multi-question' ||
    id === 'secret-question'
  ) {
    return <ConversationInteraction conversationId="stream" interactionId={id} />;
  }
  if (id === 'steered') {
    return <ConversationUserMessage conversationId="stream" messageId="steered" />;
  }
  if (id === 'queue') {
    conversation.queue.submissionIds = ['s1', 's2'];
    conversation.queue.prioritySubmissionId = 's2';
    for (const [index, text] of [
      'Add unit tests for ConversationQueueItem reorder',
      'Update design.md with new ring-shadow tokens',
    ].entries()) {
      conversation.submissions.set(`s${index + 1}`, {
        submissionId: `s${index + 1}`,
        status: 'queued',
        item: { source: 'user', text, files: [], paths: [] },
      });
    }
    return (
      <ConversationQueue conversationId="stream" editorRef={{ current: null }} onTransfer={noop} />
    );
  }
  if (id === 'background') {
    return <ConversationDelegationStatus conversationId="stream" />;
  }
  if (id === 'banners') {
    return (
      <div style={{ display: 'grid', gap: 8 }}>
        <Banner
          appearance="conversation"
          variant="neutral"
          title="This conversation is archived"
          icon={<Inbox size={13} />}
          meta="Read-only · Composer disabled"
        />
        <Banner
          appearance="conversation"
          variant="info"
          title="Syncing conversation…"
          meta="Replaying missed seq"
          loading
        />
        <Banner
          appearance="conversation"
          variant="destructive"
          title="Unable to sync conversation"
          description="WebSocket replay gap exceeded buffer. Retry to reload snapshot."
          action={
            <Button size="xs" variant="outline" onClick={noop}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }
  if (id === 'header') {
    summary.title = 'Refactor timeline';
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
  if (id === 'lineage') {
    return (
      <ConversationHistoryToolbar
        conversationId="stream"
        loading={false}
        onOpenConversation={noop}
      />
    );
  }
  return <ExtraScene id={id} />;
}
