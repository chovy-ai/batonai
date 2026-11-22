import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type CreateSideConversationInput,
  IAgentConversationService,
} from '../../agent-conversation/agent-conversation.interface';

type SideSource = Omit<CreateSideConversationInput, 'sourceConversationId' | 'clientRequestId'>;

export function useConversationSide(conversationId: string) {
  const service = useService(IAgentConversationService);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string>();
  const request = useRef<CreateSideConversationInput | undefined>(undefined);
  const creatingRequest = useRef(false);
  const intent = useRef(0);
  useEffect(
    () => () => {
      ++intent.current;
    },
    [],
  );

  const select = usePersistCallback((id: string) => {
    service.activateSideTab(conversationId, {
      kind: 'side',
      key: `side:${id}`,
      conversationId: id,
    });
  });
  const create = usePersistCallback(async (source: SideSource) => {
    if (creatingRequest.current) {
      return;
    }
    const latest = request.current;
    const input =
      latest &&
      latest.quote === source.quote &&
      latest.sourceTurnId === source.sourceTurnId &&
      latest.queueTransfer?.submissionId === source.queueTransfer?.submissionId &&
      latest.queueTransfer?.queueRevision === source.queueTransfer?.queueRevision
        ? latest
        : {
            ...source,
            sourceConversationId: conversationId,
            clientRequestId: crypto.randomUUID(),
          };
    request.current = input;
    creatingRequest.current = true;
    setCreating(true);
    setError(undefined);
    service.activateSideTab(conversationId, { kind: 'sides', key: 'sides' });
    const check = ++intent.current;
    const result = await service.createSideConversation(input);
    if (check !== intent.current) {
      return;
    }
    creatingRequest.current = false;
    setCreating(false);
    if ('error' in result) {
      setError(result.error.message);
      return;
    }
    request.current = undefined;
  });

  const start = usePersistCallback(() => void create({}));
  const retry = usePersistCallback(() => {
    if (request.current) {
      void create(request.current);
    }
  });
  const quote = usePersistCallback((text: string, element: Element) => {
    const turnId = element.closest('[data-item-id]')?.getAttribute('data-item-id') ?? undefined;
    void create({ quote: text, sourceTurnId: turnId });
  });
  const transfer = usePersistCallback((submissionId: string, queueRevision: number) => {
    void create({ queueTransfer: { submissionId, queueRevision } });
  });
  return useMemo(
    () => ({
      creating,
      error,
      select,
      start,
      retry,
      quote,
      transfer,
    }),
    [creating, error],
  );
}
