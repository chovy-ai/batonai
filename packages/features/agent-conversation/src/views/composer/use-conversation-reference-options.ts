import { useMemo } from 'react';
import type { IConversationListModel } from '../../agent-conversation/agent-conversation.interface';
import { conversationTitle } from '../conversation-presentation';

export function useConversationReferenceOptions(currentId: string, list: IConversationListModel) {
  const groups = list.referenceConversations;
  return useMemo(
    () => ({
      categories: [
        {
          value: 'conversations',
          label: '本机会话',
          options: groups
            .filter(({ conversationId }) => conversationId !== currentId)
            .map(({ conversationId, title, cwd }) => ({
              value: conversationId,
              label: conversationTitle(title).replace(/\s+/g, ' '),
              description: cwd || undefined,
              group: cwd || undefined,
            })),
        },
      ],
    }),
    [currentId, groups],
  );
}
