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
import {
  buildMinimapItems,
  buildTimelineLabels,
  computeAutoFollowKey,
  useSessionTimelineActions,
  useTimelineSideGutter,
} from './session-timeline-helpers';

const HEADER_SENTINEL = { kind: '__header__' as const, id: '__timeline-header__' };
type TimelineViewportRow = TimelineEntry | typeof HEADER_SENTINEL;

export interface SessionTimelineProps {
  readonly sessionKey: string;
  readonly renderEntry: (
    entry: TimelineEntry,
    highlighted: boolean,
    isLatest: boolean,
  ) => ReactNode;
  readonly headerSlot?: ReactNode;
  readonly emptyState?: ReactNode;
  readonly enableFindShortcut?: boolean;
  readonly jumpToCitationRef?: RefObject<((citation: AssistantCitation) => void) | null>;
  readonly onCiteSelection?: (
    citation: AssistantCitation,
    anchor: AssistantCitationSourceAnchor,
  ) => void;
}

export const SessionTimeline = observer(function SessionTimeline({
  sessionKey,
  renderEntry,
  headerSlot,
  emptyState,
  enableFindShortcut = true,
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

  const labels = useMemo(() => buildTimelineLabels(t as unknown as (key: never) => string), [t]);

  const actions = useSessionTimelineActions({
    sessionBase,
    sessionKey,
    viewportRef,
    jumpToCitationRef,
    enableFindShortcut,
    onCiteSelection,
    onPinCitation: setPinnedCitationId,
  });

  const hasModel = Boolean(model);
  useEffect(() => {
    setScrollEl(hasModel ? (viewportRef.current?.getScrollElement() ?? null) : null);
  }, [hasModel]);
  const sideGutter = useTimelineSideGutter(scrollEl);

  const entries = model?.timelineEntries ?? [];
  const activeMatch = model?.findMatches[model.activeFindIndex];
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

  const hasHeader = Boolean(headerSlot);
  const viewportItems = useMemo<readonly TimelineViewportRow[]>(
    () => (entries.length === 0 ? [] : hasHeader ? [HEADER_SENTINEL, ...entries] : entries),
    [entries, hasHeader],
  );
  const minimapItems = useMemo(
    () => buildMinimapItems(entries, hasHeader ? 1 : 0),
    [entries, hasHeader],
  );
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

  const getItemKey = usePersistCallback((row: TimelineViewportRow) => row.id);
  const renderVirtualEntry = useMemo(
    () => (row: TimelineViewportRow) =>
      row.kind === '__header__'
        ? headerSlot
        : renderEntry(row, activeMatch?.entryId === row.id, row.id === lastAssistantId),
    [activeMatch?.entryId, headerSlot, lastAssistantId, renderEntry],
  );

  if (!model) {
    return null;
  }

  return (
    <MarkdownFindContext.Provider value={model.findOpen}>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <TimelineViewport
          ref={viewportRef}
          sessionKey={sessionKey}
          items={viewportItems}
          getItemKey={getItemKey}
          renderItem={renderVirtualEntry}
          alwaysRenderIds={alwaysRenderIds}
          autoFollowKey={computeAutoFollowKey(entries)}
          hasOlder={model.hasOlderTurns}
          loadingOlder={model.loadingOlder}
          bottomSummary={model.isRunning ? t('streamingSummary') : undefined}
          labels={labels.viewport}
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
                labels={labels.find}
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
                sideGutter={sideGutter}
                previousLabel={t('previousTurn')}
                nextLabel={t('nextTurn')}
                fallbackUserLabel={t('userMessageFallback')}
                onSelect={actions.handleSelectMinimap}
                onWheel={actions.handleMinimapWheel}
              />
            </>
          }
        >
          {entries.length === 0 ? (
            <>
              {headerSlot}
              {emptyState}
            </>
          ) : null}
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
