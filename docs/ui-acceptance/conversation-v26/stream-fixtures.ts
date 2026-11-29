import { InstantiationService, ServiceRegistry } from '../../../packages/bedrock/src/di';
import { IAgentConversationService } from '../../../packages/features/agent-conversation/src/agent-conversation/agent-conversation.interface';
import { ISessionBaseService, sessionFixture } from '../session-fixture';

export const noop = () => undefined;
export const deliveryText = {
  sending: 'Run go vet across daemon/internal/modules…',
  uncertain: 'Apply the migration and regenerate error codes.',
  failed: 'Re-run boundary tests on packages/ui.',
};

/** Only runtime dependencies are stubbed; all rendered nodes use production components. */
export function streamContainer(variant: string) {
  const status = variant.slice('delivery-'.length) as keyof typeof deliveryText;
  const conversation = {
    submissions: new Map(),
    messages: new Map([
      [
        'steered',
        {
          message: {
            messageId: 'steered',
            role: 'user',
            text: 'Skip Storybook for now and run unit tests first.',
            files: [],
            paths: [],
            steered: true,
            createdAt: '2026-11-28T06:00:00Z',
          },
        },
      ],
    ]),
    delegationSources: new Map(),
    pending: new Map(
      variant.startsWith('delivery-')
        ? [
            [
              'delivery',
              {
                key: 'delivery',
                status,
                submitOnly: true,
                content: { text: deliveryText[status], files: [], paths: [] },
                error:
                  status === 'uncertain'
                    ? { message: 'Request timed out' }
                    : status === 'failed'
                      ? { message: 'Local service disconnected' }
                      : undefined,
              },
            ],
          ]
        : [],
    ),
  };
  const service = { conversation: () => conversation, previewWorkspaceFile: noop, resend: noop };
  return new InstantiationService(
    new ServiceRegistry()
      .registerInstance(
        ISessionBaseService,
        sessionFixture(service as unknown as IAgentConversationService),
      )
      .registerInstance(IAgentConversationService, service as unknown as IAgentConversationService),
  );
}

export const thought = {
  title: 'Thought',
  detail: 'Trace how ConversationToolEntry maps Item.input to subtitle',
  output:
    'Inspecting raw `Item.input` across Claude Code and Codex adapters:\n- Keep reasoning in 13px prose (never inside a `CodeBlock` header);\n- Strip leading \\*\\*bold\\*\\* headings to populate the collapsed 1-line preview;\n- Keep all reasoning and tool-call rows muted regular weight so replies stay primary.',
};
export const commands = {
  running: {
    command: 'pnpm --filter @batonai/desktop typecheck',
    cwd: 'apps/desktop',
    output: '> @batonai/desktop@0.1.0 typecheck\n> tsc --noEmit --pretty false',
    summary: 'Running · 3.2s',
    status: 'in_progress',
  },
  completed: {
    command: 'pnpm lint && pnpm test:boundaries',
    summary: '640ms',
    status: 'completed',
  },
  expanded: {
    command: 'pnpm --filter @batonai/ui test conversation-tool',
    summary: '412ms',
    status: 'completed',
    exitCode: 0,
    open: true,
    output:
      '✓ src/components/conversation-transcript/tool-details.test.tsx (6)\n✓ src/components/conversation-transcript/file-change.test.tsx (5)\nTest Files  2 passed (2)  ·  Duration  412ms',
  },
  failed: {
    command: 'go test ./internal/modules/agentconversation/...',
    cwd: 'daemon',
    summary: 'Exit 1 · 1.4s',
    status: 'failed',
    exitCode: 1,
    output:
      '--- FAIL: TestTurnProjection_Order (0.02s)\n    projection_test.go:84: expected 3 turn rows, got 2\nFAIL  github.com/chovy-ai/batonai/daemon/internal/...  1.412s',
  },
  declined: {
    command: 'rm -rf ./tmp-cache && git reset --hard',
    summary: 'Declined',
    status: 'declined',
  },
  cancelled: {
    command: 'pnpm --filter @batonai/ui test:browser',
    summary: 'Cancelled',
    status: 'cancelled',
  },
} as const;
