import { InstantiationService, ServiceRegistry } from '../../../packages/bedrock/src/di';
import { IAgentConversationService } from '../../../packages/features/agent-conversation/src/agent-conversation/agent-conversation.interface';
import { noop } from './stream-fixtures';

export function statusContainer(variant: string) {
  const theme = document.documentElement.dataset.theme;
  const image =
    variant === 'image-ready'
      ? {
          status: 'ready',
          mimeType: 'image/png',
          url: `${location.origin}/docs/ui-acceptance/conversation-v26/media/chart-${theme}.svg`,
        }
      : variant === 'image-error'
        ? { status: 'error', error: { message: 'Unable to load image preview' } }
        : { status: 'loading' };
  const service = {
    image: () => image,
    holdImage: () => ({ dispose: noop }),
    retryImage: noop,
    openAttachment: noop,
  };
  return new InstantiationService(
    new ServiceRegistry().registerInstance(
      IAgentConversationService,
      service as unknown as IAgentConversationService,
    ),
  );
}

export const locatorItems = [
  { id: '1', summary: 'First turn' },
  { id: '2', summary: 'Second turn' },
  {
    id: '3',
    summary: 'Turn 3 · Audit scroll anchoring',
    detail: 'Worked for 48s · Edited 2 files',
    timestamp: 'Today 13:25',
  },
  { id: '4', summary: 'Latest turn', running: true },
];
