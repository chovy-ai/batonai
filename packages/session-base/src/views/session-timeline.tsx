import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { TimelineFindBar, TimelineViewport } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ReactNode, useEffect, useMemo } from 'react';
import { ISessionBaseService, type TimelineEntry } from '../session-base/session-base.interface';
import { sessionBaseMessages } from './session-base-i18n';

export interface SessionTimelineProps {
  readonly sessionKey: string;
  readonly renderEntry: (
    entry: TimelineEntry,
    highlighted: boolean,
    isLatest: boolean,
  ) => ReactNode;
  readonly emptyState?: ReactNode;
}

export const SessionTimeline = observer(function SessionTimeline({
  sessionKey,
  renderEntry,
  emptyState,
}: SessionTimelineProps) {
  const sessionBase = useService(ISessionBaseService);
  const t = useTranslator(sessionBaseMessages);
  const model = sessionBase.session(sessionKey);

  const viewportLabels = useMemo(
    () => ({
      loadOlder: t('loadOlder'),
      loadingOlder: t('loadingOlder'),
      jumpToBottom: t('jumpToBottom'),
    }),
    [t],
  );

  const findLabels = useMemo(
    () => ({
      placeholder: t('findPlaceholder'),
      previous: t('findPrevious'),
      next: t('findNext'),
      close: t('findClose'),
    }),
    [t],
  );

  const handleLoadOlder = usePersistCallback(() => {
    void sessionBase.loadOlder(sessionKey);
  });

  const handleFindQuery = usePersistCallback((query: string) => {
    sessionBase.setFindQuery(sessionKey, query);
  });

  const handleFindPrev = usePersistCallback(() => {
    sessionBase.stepFind(sessionKey, -1);
  });

  const handleFindNext = usePersistCallback(() => {
    sessionBase.stepFind(sessionKey, 1);
  });

  const handleFindClose = usePersistCallback(() => {
    sessionBase.setFindOpen(sessionKey, false);
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        sessionBase.setFindOpen(sessionKey, true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sessionBase, sessionKey]);

  if (!model) {
    return null;
  }

  const entries = model.timelineEntries;
  const activeMatchId = model.findMatchIds[model.activeFindIndex];
  const lastEntry = entries.at(-1);
  const lastAssistantId = [...entries].reverse().find((item) => item.kind === 'assistant_text')?.id;
  const autoFollowKey = `${entries.length}:${lastEntry?.id ?? ''}:${
    lastEntry?.kind === 'assistant_text' ? (lastEntry.item.text?.length ?? 0) : 0
  }`;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TimelineFindBar
        open={model.findOpen}
        query={model.findQuery}
        matchCount={model.findMatchIds.length}
        activeMatchIndex={model.activeFindIndex}
        labels={findLabels}
        onQueryChange={handleFindQuery}
        onPrevious={handleFindPrev}
        onNext={handleFindNext}
        onClose={handleFindClose}
      />
      <TimelineViewport
        autoFollowKey={autoFollowKey}
        hasOlder={model.hasOlderTurns}
        loadingOlder={model.loadingOlder}
        labels={viewportLabels}
        onLoadOlder={handleLoadOlder}
      >
        {entries.length === 0 && emptyState
          ? emptyState
          : entries.map((entry) =>
              renderEntry(entry, activeMatchId === entry.id, entry.id === lastAssistantId),
            )}
      </TimelineViewport>
    </div>
  );
});
