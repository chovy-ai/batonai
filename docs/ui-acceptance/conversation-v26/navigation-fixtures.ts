import { InstantiationService, ServiceRegistry } from '../../../packages/bedrock/src/di';
import { IAgentConversationService } from '../../../packages/features/agent-conversation/src/agent-conversation/agent-conversation.interface';
import { ISessionBaseService, sessionFixture } from '../session-fixture';
import { noop } from './stream-fixtures';

export function navigationContainer(variant = '') {
  const summary = {
    conversationId: 'stream',
    title:
      variant === 'rename'
        ? 'Refactor assistant timeline'
        : variant.startsWith('breadcrumb-')
          ? 'Refactor timeline'
          : 'Align workspace & queue',
    fork:
      variant === 'rename' || variant.startsWith('breadcrumb-')
        ? { sourceConversationId: 'parent', sourceTurnId: 'turn-1' }
        : undefined,
    cwd: '/a/new-multica',
    status: 'idle',
    archived: false,
  };
  const previews = [
    'Audit scroll anchoring in turn panel',
    'Wire tool input previews & unit tests',
    'Verify light/dark diff contrast tokens',
  ];
  const entries = previews.map((preview, i) => ({
    index: i + 12,
    turnId: `turn-${i + 12}`,
    preview,
  }));
  const conversation = {
    summary,
    orderedTurnIds: ['turn-12'],
    navigationEntries: new Map(entries.map((e) => [e.index, e])),
    settings: {},
  };
  const service = {
    conversation: () => conversation,
    isMissing: () => false,
    list: {
      summaries: new Map([
        ['stream', summary],
        ['parent', { ...summary, title: 'Main conversation GUI alignment' }],
      ]),
      projects: [{ path: '/a/new-multica', title: 'new-multica' }],
    },
    readTurnNavigation: async () => ({ page: { entries, hasEarlier: true } }),
    rename: async () => undefined,
    compact: noop,
    setArchived: noop,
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
