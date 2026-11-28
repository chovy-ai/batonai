import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { ConversationToolGroup, ConversationWorkTimeline } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { ConversationToolEntry } from './conversation-tool-entry';
import { explorationGroups } from './exploration-groups';
import { formatToolDuration } from './tool-presentation';

export const ConversationToolRows = observer(function ConversationToolRows({
  conversationId,
  ids,
}: {
  readonly conversationId: string;
  readonly ids: readonly string[];
}) {
  const t = useTranslator(conversationMessages);
  const items = useService(IAgentConversationService).conversation(conversationId)?.items;
  if (!items) {
    return null;
  }
  return (
    <ConversationWorkTimeline density="compact">
      {explorationGroups(ids, items).map((group) =>
        group.ids.length < 2 ? (
          <ConversationToolEntry
            key={group.ids[0]}
            conversationId={conversationId}
            itemId={group.ids[0]}
          />
        ) : (
          <ConversationToolGroup
            key={group.ids[0]}
            label={`${t('toolExplored')} ${[
              group.files > 0 &&
                t(group.files === 1 ? 'toolExploreFile' : 'toolExploreFiles', {
                  count: group.files,
                }),
              group.searches > 0 &&
                t(group.searches === 1 ? 'toolExploreSearch' : 'toolExploreSearches', {
                  count: group.searches,
                }),
            ]
              .filter(Boolean)
              .join(', ')}`}
            detail={t('toolAutoGroupedReads')}
            summary={formatToolDuration(group.durationMs)}
          >
            {group.ids.map((id) => (
              <ConversationToolEntry key={id} conversationId={conversationId} itemId={id} />
            ))}
          </ConversationToolGroup>
        ),
      )}
    </ConversationWorkTimeline>
  );
});
