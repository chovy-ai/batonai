import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ConversationToolGroup, ConversationWorkTimeline } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { ISessionBaseService } from '../../session-base/session-base.interface';
import type { WorkEntryDisclosureProps } from '../conversation-view-state';
import { conversationMessages } from '../i18n';
import { ConversationToolEntry } from './conversation-tool-entry';
import { explorationGroups } from './exploration-groups';
import { formatToolDuration } from './tool-presentation';

interface ConversationToolRowsProps extends WorkEntryDisclosureProps {
  readonly sessionKey: string;
  readonly ids: readonly string[];
}

export const ConversationToolRows = observer(function ConversationToolRows({
  sessionKey,
  ids,
  entryDisclosures,
  onEntryDisclosureChange,
}: ConversationToolRowsProps) {
  const t = useTranslator(conversationMessages);
  const items = useService(ISessionBaseService).session(sessionKey)?.items;
  const changeGroup = usePersistCallback((open: boolean, id?: string) => {
    if (id) {
      onEntryDisclosureChange?.(`exploration:${id}`, open);
    }
  });
  if (!items) {
    return null;
  }
  const entry = (id: string) => (
    <ConversationToolEntry
      key={id}
      sessionKey={sessionKey}
      itemId={id}
      open={entryDisclosures?.get(id)}
      onDisclosureChange={onEntryDisclosureChange}
    />
  );
  return (
    <ConversationWorkTimeline
      density="compact"
      className={ids.length > 1 ? 'ps-2.5 ring-shadow-divider-start' : undefined}
    >
      {explorationGroups(ids, items).map((group) =>
        group.ids.length < 2 ? (
          entry(group.ids[0])
        ) : (
          <ConversationToolGroup
            key={group.ids[0]}
            anchorId={group.ids[0]}
            open={
              entryDisclosures?.get(`exploration:${group.ids[0]}`) ??
              group.ids.some((id) => entryDisclosures?.get(id) === true)
            }
            onOpenChange={changeGroup}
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
            {group.ids.map(entry)}
          </ConversationToolGroup>
        ),
      )}
    </ConversationWorkTimeline>
  );
});
