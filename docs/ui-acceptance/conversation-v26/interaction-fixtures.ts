import { observable, runInAction } from 'mobx';
import { InstantiationService, ServiceRegistry } from '../../../packages/bedrock/src/di';
import { IAgentConversationService } from '../../../packages/features/agent-conversation/src/agent-conversation/agent-conversation.interface';
import { ISessionBaseService, sessionFixture } from '../session-fixture';

export const approvalCommand = 'git push -u origin codex/conversation-render-design';
export const multilineCommand =
  'mkdir -p ~/.config/batonai && \\\n  cp ./scripts/default.toml ~/.config/batonai/config.toml';
export const questionOptions = [
  {
    label: 'Compact file row + click to expand inline hunk (Recommended)',
    description: 'Keeps 28px timeline rhythm; ↗ opens Changes panel',
  },
  {
    label: 'Always-expanded mini diff card in stream',
    description: 'Shows first 6 changed lines immediately without clicking',
  },
];
export const multiOptions = [
  'pnpm lint & typecheck',
  'pnpm test:boundaries',
  'Storybook Chromium visual snapshots',
].map((label) => ({ label, description: '' }));

export function interactionContainer(variant: string) {
  const multiSelect = variant === 'question-multi';
  const secret = variant === 'question-secret';
  const question = {
    id: 'question',
    header: '',
    text: secret
      ? 'Enter staging API token to run integration verification'
      : multiSelect
        ? 'Which checks should run before opening the PR?'
        : 'How should file edits display in the assistant work stream?',
    options: secret ? [] : multiSelect ? multiOptions : questionOptions,
    multiSelect,
    allowOther: false,
    secret,
  };
  const approval = {
    tool: 'Bash',
    command: approvalCommand,
    cwd: 'daemon',
    paths: [],
    reason: '',
    input: {},
  };
  const interaction = {
    interactionId: 'interaction',
    turnId: 'turn',
    kind: variant.startsWith('question-') ? 'question' : 'approval',
    request: variant.startsWith('question-')
      ? {
          questions:
            variant === 'question-single' ? [question, { ...question, id: 'second' }] : [question],
        }
      : approval,
    detached: variant === 'approval-detached',
    status: variant.endsWith('resolved')
      ? variant.startsWith('question-')
        ? 'answered'
        : 'approved'
      : 'pending',
    answer: { scope: 'once', answers: { question: [questionOptions[0].label] } },
    resolvedAt: variant === 'question-resolved' ? '2026-11-28T05:30:00Z' : '2026-11-28T05:29:00Z',
  };
  const conversation = observable({
    interactions: new Map([['interaction', { interaction, answering: false }]]),
    pendingApprovalIds: ['interaction'],
  });
  const service = {
    conversation: () => conversation,
    answer: (_conversationId: string, interactionId: string, answer: { status: string }) =>
      runInAction(() => {
        const current = conversation.interactions.get(interactionId);
        if (current) {
          Object.assign(current.interaction, { status: answer.status, answer });
        }
      }),
    list: { summaries: new Map([['stream', { runningDelegations: 2 }]]) },
    stopBackgroundTasks: async () => undefined,
  };
  return new InstantiationService(
    new ServiceRegistry()
      .registerInstance(
        ISessionBaseService,
        sessionFixture(service as unknown as IAgentConversationService),
      )
      .registerInstance(IAgentConversationService, service as unknown as IAgentConversationService),
  );
}
