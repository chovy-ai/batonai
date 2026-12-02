import {
  ConversationApproval,
  ConversationComposer,
  ConversationFileChangeEntry,
  ConversationMarkdown,
  ConversationMessageText,
  ConversationOrigin,
  ConversationStreamState,
  ConversationToolDetails,
  ConversationWorkTimeline,
} from '@batonai/ui/components';
import { GitFork } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

const meta = { title: 'Components/ConversationStreamV5', tags: ['catalog'] } satisfies Meta;
export default meta;
function StreamPanels() {
  const [answer, setAnswer] = useState('');
  return (
    <div className="baton-conversation mx-auto grid w-full max-w-3xl gap-5 p-4">
      <ConversationStreamState state="loading" title="Loading conversation" />
      <ConversationStreamState
        state="empty"
        title="No messages yet"
        description="Send a prompt below to start."
      />
      <ConversationOrigin
        icon={<GitFork />}
        label="Forked from"
        title="Main conversation GUI alignment"
        onOpen={() => setAnswer('Origin opened')}
      />
      <ConversationApproval
        title="Allow command execution?"
        cwd="daemon"
        command="git push -u origin codex/conversation-render-design"
        onApprove={() => setAnswer('Allowed once')}
        onApproveSession={() => setAnswer('Allowed session')}
        onDecline={() => setAnswer('Declined')}
      />
      <ConversationApproval
        compact
        position="1/2"
        title="Run make gen-codes"
        onApprove={() => setAnswer('Allowed once')}
        onDecline={() => setAnswer('Declined')}
      />
      <ConversationMarkdown
        text={
          '```typescript title="src/tool.ts" start=92 highlight=93\nexport const first = 1;\nexport const second = 2;\n```'
        }
      />
      <ConversationComposer
        compact
        label="Message"
        value=""
        onValueChange={() => {}}
        header={<span>Model settings</span>}
        submitAction={{
          label: 'Stop',
          intent: 'stop',
          status: 'ready',
          onActivate: () => setAnswer('Stopped'),
        }}
      />
      <ConversationWorkTimeline>
        <ConversationToolDetails
          title="pull_request_read"
          input={'{ "repo": "batonai", "pullNumber": 82 }'}
          output={'"state": "MERGED",\n"checks": "all_passed"'}
          resultFooter="MCP server: github · Completed in 310ms"
          open
        />
        <ConversationToolDetails
          title="Thinking"
          appearance="reasoning"
          status="in_progress"
          detail="Checking virtualizer dynamic height measurement"
          output="When a user expands a single tool row, the virtualizer re-measures the turn container without resetting scrollTop."
        />
        <ConversationToolDetails
          title="Bash"
          command="pnpm test"
          status="failed"
          exitCode={1}
          output={'FAIL TestTurnProjection_Order\nExpected 3 turn rows, got 2'}
        />
        <ConversationFileChangeEntry
          files={[
            {
              path: 'conversation-tool-entry.tsx',
              kind: 'update',
              stats: { additions: 2, deletions: 1 },
              diff: '@@ -1,2 +1,3 @@\n-before\n+after\n+next\n context',
            },
          ]}
          onOpenFile={() => setAnswer('Changes opened')}
        />
      </ConversationWorkTimeline>
      <p role="status">{answer}</p>
    </div>
  );
}
export const Panels: StoryObj = { render: () => <StreamPanels /> };

export const ApprovalLocations: StoryObj = {
  render: () => (
    <div className="baton-conversation mx-auto grid w-full max-w-3xl gap-4 p-4">
      <ConversationApproval
        inline
        title="Run validation"
        command="pnpm test"
        answering
        onApprove={() => {}}
        onDecline={() => {}}
      />
      <ConversationApproval
        title="Run validation"
        command="pnpm test"
        error="Could not send the decision. Try again."
        onApprove={() => {}}
        onDecline={() => {}}
      />
      <ConversationApproval inline title="Read-only request" command="pnpm test" />
    </div>
  ),
};

export const AttachedPaths: StoryObj = {
  render: () => (
    <div className="baton-conversation p-4">
      <ConversationMessageText
        text="Audit scroll anchoring in conversation-turn-panel.tsx and subagents."
        paths={[{ path: 'packages/features/agent-conversation/conversation-turn-panel.tsx' }]}
        onOpenPath={() => undefined}
      />
    </div>
  ),
};

export const CommandStates: StoryObj = {
  render: () => (
    <div className="baton-conversation grid gap-3 p-4">
      {(['in_progress', 'completed', 'failed', 'declined', 'cancelled'] as const).map((status) => (
        <ConversationToolDetails
          key={status}
          title="Command"
          command="pnpm test"
          status={status}
          summary={status}
          output="test output"
          exitCode={status === 'failed' ? 1 : undefined}
        />
      ))}
      <ConversationFileChangeEntry
        incomplete
        files={[{ path: 'asset.png', evidence: 'Observed · Unconfirmed' }]}
        onOpenFile={() => undefined}
      />
    </div>
  ),
};
