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
  WorkingTimelineRow,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import {
  ISessionBaseService,
  type TimelineEntry,
} from '../session-base/contract/session-base.interface';
import { sessionBaseMessages } from './session-base-i18n';
import {
  buildAlwaysRenderIds,
  buildMinimapItems,
  buildTimelineLabels,
  computeAutoFollowKey,
  useSessionTimelineActions,
  useSessionTimelineScrollBridge,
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
  readonly footerSlot?: ReactNode;
  readonly topFadeEnabled?: boolean;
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
  footerSlot,
  topFadeEnabled = false,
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
  const hasHeader = Boolean(headerSlot);
  const viewportItems = useMemo<readonly TimelineViewportRow[]>(
    () => (entries.length === 0 ? [] : hasHeader ? [HEADER_SENTINEL, ...entries] : entries),
    [entries, hasHeader],
  );
  const minimapItems = useMemo(
    () => buildMinimapItems(entries, hasHeader ? 1 : 0),
    [entries, hasHeader],
  );
  const bridge = useSessionTimelineScrollBridge({
    model,
    scrollEl,
    viewportRef,
    entries,
    minimapItems,
  });
  const lastAssistantId = [...entries].reverse().find((item) => item.kind === 'assistant_text')?.id;
  const alwaysRenderIds = useMemo(
    () => buildAlwaysRenderIds(bridge.activeMatch?.entryId, pinnedCitationId),
    [bridge.activeMatch?.entryId, pinnedCitationId],
  );

  const getItemKey = usePersistCallback((row: TimelineViewportRow) => row.id);
  const renderVirtualEntry = useMemo(
    () => (row: TimelineViewportRow) =>
      row.kind === '__header__'
        ? headerSlot
        : renderEntry(row, bridge.activeMatch?.entryId === row.id, row.id === lastAssistantId),
    [bridge.activeMatch?.entryId, headerSlot, lastAssistantId, renderEntry],
  );

  if (!model) {
    return null;
  }

  const showWorkingRow = model.isRunning && bridge.lastEntry?.kind === 'user_message';
  const combinedFooter =
    showWorkingRow || footerSlot ? (
      <>
        {showWorkingRow ? <WorkingTimelineRow startedAt={bridge.activeTurnStartedAt} /> : null}
        {footerSlot}
      </>
    ) : undefined;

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
          anchorEntryId={bridge.anchorEntryId}
          onReleaseAnchor={bridge.handleReleaseAnchor}
          hasOlder={model.hasOlderTurns}
          loadingOlder={model.loadingOlder}
          topFadeEnabled={topFadeEnabled}
          findOpen={model.findOpen}
          bottomSummary={model.isRunning ? t('streamingSummary') : undefined}
          footerSlot={combinedFooter}
          labels={labels.viewport}
          onLoadOlder={actions.handleLoadOlder}
          onVisibleRangeChange={bridge.handleVisibleRangeChange}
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
                visibleStart={bridge.minimapRange.start}
                visibleEnd={bridge.minimapRange.end}
                atEnd={bridge.minimapRange.atEnd}
                sideGutter={sideGutter}
                stripMap={bridge.stripMap}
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
