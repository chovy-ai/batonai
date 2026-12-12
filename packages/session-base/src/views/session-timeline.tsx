import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  type AssistantCitation,
  type AssistantCitationSourceAnchor,
  AssistantSelectionToolbar,
  MarkdownFindContext,
  TimelineFindBar,
  TimelineMinimap,
  TimelineViewport,
  type TimelineViewportHandle,
  type TimelineViewportVisibleRange,
  useThreadFindHighlights,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { ISessionBaseService, type TimelineEntry } from '../session-base/session-base.interface';
import { sessionBaseMessages } from './session-base-i18n';
import { buildMinimapItems, useSessionTimelineActions } from './session-timeline-helpers';

export interface SessionTimelineProps {
  readonly sessionKey: string;
  readonly renderEntry: (
    entry: TimelineEntry,
    highlighted: boolean,
    isLatest: boolean,
  ) => ReactNode;
  readonly emptyState?: ReactNode;
  readonly jumpToCitationRef?: RefObject<((citation: AssistantCitation) => void) | null>;
  readonly onCiteSelection?: (
    citation: AssistantCitation,
    anchor: AssistantCitationSourceAnchor,
  ) => void;
}

export const SessionTimeline = observer(function SessionTimeline({
  sessionKey,
  renderEntry,
  emptyState,
  jumpToCitationRef,
  onCiteSelection,
}: SessionTimelineProps) {
  const sessionBase = useService(ISessionBaseService);
  const t = useTranslator(sessionBaseMessages);
  const model = sessionBase.session(sessionKey);
  const viewportRef = useRef<TimelineViewportHandle | null>(null);
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  const [visibleRange, setVisibleRange] = useState<TimelineViewportVisibleRange>({
    start: 0,
    end: 0,
    atEnd: true,
  });
  const [pinnedCitationId, setPinnedCitationId] = useState<string | undefined>();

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

  const actions = useSessionTimelineActions({
    sessionBase,
    sessionKey,
    viewportRef,
    jumpToCitationRef,
    onCiteSelection,
    onPinCitation: setPinnedCitationId,
  });

  const hasModel = Boolean(model);
  useEffect(() => {
    setScrollEl(hasModel ? (viewportRef.current?.getScrollElement() ?? null) : null);
  }, [hasModel]);

  const entries = model?.timelineEntries ?? [];
  const activeMatch = model?.findMatches[model.activeFindIndex];
  const lastEntry = entries.at(-1);
  const lastAssistantId = [...entries].reverse().find((item) => item.kind === 'assistant_text')?.id;

  useEffect(() => {
    if (model?.findOpen && activeMatch) {
      viewportRef.current?.scrollToEntryId(activeMatch.entryId, 'center');
    }
  }, [activeMatch, model?.findOpen]);

  useThreadFindHighlights({
    scrollElement: scrollEl,
    open: Boolean(model?.findOpen),
    query: model?.findQuery ?? '',
    activeTarget: activeMatch,
    revision: `${entries.length}:${model?.activeFindIndex ?? 0}:${visibleRange.start}`,
  });

  const minimapItems = useMemo(() => buildMinimapItems(entries), [entries]);
  const alwaysRenderIds = useMemo(() => {
    const ids = new Set<string>();
    if (activeMatch) {
      ids.add(activeMatch.entryId);
    }
    if (pinnedCitationId) {
      ids.add(pinnedCitationId);
    }
    return ids;
  }, [activeMatch, pinnedCitationId]);

  const getItemKey = usePersistCallback((entry: TimelineEntry) => entry.id);
  const renderVirtualEntry = useMemo(
    () => (entry: TimelineEntry) =>
      renderEntry(entry, activeMatch?.entryId === entry.id, entry.id === lastAssistantId),
    [activeMatch?.entryId, lastAssistantId, renderEntry],
  );

  if (!model) {
    return null;
  }

  const autoFollowKey = `${entries.length}:${lastEntry?.id ?? ''}:${
    lastEntry?.kind === 'assistant_text' ? (lastEntry.item.text?.length ?? 0) : 0
  }`;

  return (
    <MarkdownFindContext.Provider value={model.findOpen}>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <TimelineViewport
          ref={viewportRef}
          sessionKey={sessionKey}
          items={entries}
          getItemKey={getItemKey}
          renderItem={renderVirtualEntry}
          alwaysRenderIds={alwaysRenderIds}
          autoFollowKey={autoFollowKey}
          hasOlder={model.hasOlderTurns}
          loadingOlder={model.loadingOlder}
          bottomSummary={model.isRunning ? t('streamingSummary') : undefined}
          labels={viewportLabels}
          onLoadOlder={actions.handleLoadOlder}
          onVisibleRangeChange={setVisibleRange}
          overlay={
            <>
              <TimelineFindBar
                open={model.findOpen}
                query={model.findQuery}
                matchCount={model.findMatches.length}
                activeMatchIndex={model.activeFindIndex}
                focusRequestId={model.findFocusRequestId}
                labels={findLabels}
                onQueryChange={actions.handleFindQuery}
                onPrevious={actions.handleFindPrev}
                onNext={actions.handleFindNext}
                onClose={actions.handleFindClose}
              />
              <TimelineMinimap
                items={minimapItems}
                visibleStart={visibleRange.start}
                visibleEnd={visibleRange.end}
                atEnd={visibleRange.atEnd}
                previousLabel={t('previousTurn')}
                nextLabel={t('nextTurn')}
                fallbackUserLabel={t('userMessageFallback')}
                onSelect={actions.handleSelectMinimap}
                onWheel={actions.handleMinimapWheel}
              />
            </>
          }
        >
          {entries.length === 0 ? emptyState : null}
        </TimelineViewport>
        <AssistantSelectionToolbar
          viewport={scrollEl}
          citeLabel={t('cite')}
          shortenLabel={t('shortenSelection')}
          onCite={actions.handleCite}
        />
      </div>
    </MarkdownFindContext.Provider>
  );
});
