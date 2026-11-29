import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import type { ConversationComposerProps } from '@batonai/ui/components';
import { useMemo } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { useConversationReferenceOptions } from './use-conversation-reference-options';
export function useComposerReferenceMenu(id: string) {
  const service = useService(IAgentConversationService);
  const baseReferences = useConversationReferenceOptions(id, service.list, service.workspace(id));
  const targets = service.delegationTargets;
  const referenceOptions = useMemo(
    () => ({
      categories: [
        ...baseReferences.categories,
        ...(!service.list.summaries.get(id)?.parentSessionId
          ? [
              {
                value: 'delegation',
                label: '派给',
                options: targets.map((target) => ({
                  value: `delegate:${target.kind}:${target.id}`,
                  label: target.name,
                  description: target.description,
                })),
              },
            ]
          : []),
      ],
    }),
    [baseReferences, targets, id, service],
  );
  const selectReference = usePersistCallback(
    ({
      text: nextText,
      ...selection
    }: Parameters<NonNullable<ConversationComposerProps['onReferenceSelect']>>[0]) => {
      if (selection.id.startsWith('delegate:')) {
        service.selectDelegationTarget(id, selection.id.slice('delegate:'.length), nextText);
        return;
      }
      if (selection.id.startsWith('file:') || selection.id.startsWith('skill:')) {
        service.setText(id, nextText);
        return;
      }
      service.insertReference(id, nextText, { kind: 'session', ...selection });
    },
  );
  return { referenceOptions, selectReference };
}
