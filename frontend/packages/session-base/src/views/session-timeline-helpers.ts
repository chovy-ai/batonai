import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  type AssistantCitation,
  type AssistantCitationSourceAnchor,
  syncTimelineMinimapInView,
  type TimelineMinimapItem,
  type TimelineViewportHandle,
  type TimelineViewportVisibleRange,
  triggerAssistantCitationPulse,
  useThreadFindHighlights,
} from '@batonai/ui/components';
import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ISessionBaseService,
  ISessionModel,
  TimelineEntry,
} from '../session-base/contract/session-base.interface';
import { ISessionComposerService } from '../session-composer/contract/session-composer.interface';

export function computeAutoFollowKey(entries: readonly TimelineEntry[]): string {
  const lastEntry = entries.at(-1);
  const tailLen = lastEntry?.kind === 'assistant_text' ? (lastEntry.item.text?.length ?? 0) : 0;
  return `${entries.length}:${lastEntry?.id ?? ''}:${tailLen}`;
}

export function buildTimelineLabels(t: (key: never) => string) {
  const tr = t as unknown as (key: string) => string;
  return {
    viewport: {
      loadOlder: tr('loadOlder'),
      loadingOlder: tr('loadingOlder'),
      jumpToBottom: tr('jumpToBottom'),
    },
    find: {
      placeholder: tr('findPlaceholder'),
      previous: tr('findPrevious'),
      next: tr('findNext'),
      close: tr('findClose'),
    },
  };
}

export function buildMinimapItems(
  entries: readonly TimelineEntry[],
  rowIndexOffset = 0,
): readonly TimelineMinimapItem[] {
  const result: TimelineMinimapItem[] = [];
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (entry?.kind !== 'user_message') {
      continue;
    }
    let assistantText: string | undefined;
    for (let j = i + 1; j < entries.length; j += 1) {
      const next = entries[j];
      if (next?.kind === 'user_message') {
        break;
      }
      if (next?.kind === 'assistant_text' && next.item.text?.trim()) {
        assistantText = next.item.text.trim();
      }
    }
    result.push({
      id: entry.id,
      rowIndex: i + rowIndexOffset,
      userText: entry.message.text.trim(),
      assistantText,
    });
  }
  return result;
}

export function useTimelineSideGutter(scrollEl: HTMLDivElement | null): number {
  const [sideGutter, setSideGutter] = useState(64);

  useEffect(() => {
    if (!scrollEl || typeof ResizeObserver === 'undefined') {
      return;
    }
    const measure = () => {
      const viewportWidth = scrollEl.clientWidth || scrollEl.getBoundingClientRect().width;
      const contentEl =
        scrollEl.querySelector<HTMLElement>('[data-timeline-content-lane="true"]') ??
        (scrollEl.firstElementChild as HTMLElement | null);
      const contentWidth = contentEl ? contentEl.getBoundingClientRect().width : viewportWidth;
      if (viewportWidth > 0) {
        setSideGutter(Math.max(0, (viewportWidth - contentWidth) / 2));
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scrollEl);
    const lane =
      scrollEl.querySelector<HTMLElement>('[data-timeline-content-lane="true"]') ??
      scrollEl.firstElementChild;
    if (lane) {
      observer.observe(lane);
    }
    return () => observer.disconnect();
  }, [scrollEl]);

  return sideGutter;
}

export interface UseSessionTimelineActionsInput {
  readonly sessionBase: ISessionBaseService;
  readonly sessionKey: string;
  readonly viewportRef: RefObject<TimelineViewportHandle | null>;
  readonly jumpToCitationRef?: RefObject<((citation: AssistantCitation) => void) | null>;
  readonly enableFindShortcut?: boolean;
  readonly onCiteSelection?: (
    citation: AssistantCitation,
    anchor: AssistantCitationSourceAnchor,
  ) => void;
  readonly onPinCitation: (id: string) => void;
}

export function useSessionTimelineActions({
  sessionBase,
  sessionKey,
  viewportRef,
  jumpToCitationRef,
  enableFindShortcut = true,
  onCiteSelection,
  onPinCitation,
}: UseSessionTimelineActionsInput) {
  const composers = useService(ISessionComposerService);
  const handleLoadOlder = usePersistCallback(() => void sessionBase.loadOlder(sessionKey));
  const handleFindQuery = usePersistCallback((q: string) =>
    sessionBase.setFindQuery(sessionKey, q),
  );
  const handleFindPrev = usePersistCallback(() => sessionBase.stepFind(sessionKey, -1));
  const handleFindNext = usePersistCallback(() => sessionBase.stepFind(sessionKey, 1));
  const handleFindClose = usePersistCallback(() => sessionBase.setFindOpen(sessionKey, false));
  const handleSelectMinimap = usePersistCallback((item: TimelineMinimapItem) =>
    viewportRef.current?.scrollToEntryId(item.id, 'start'),
  );
  const handleMinimapWheel = usePersistCallback((event: WheelEvent) => {
    const el = viewportRef.current?.getScrollElement();
    if (!el) {
      return;
    }
    event.preventDefault();
    el.scrollTop += event.deltaY;
  });
  const handleCite = usePersistCallback(
    (citation: AssistantCitation, anchor: AssistantCitationSourceAnchor) => {
      composers.addCitation(sessionKey, citation, true);
      onCiteSelection?.(citation, anchor);
      return true;
    },
  );
  const jumpToCitation = usePersistCallback((citation: AssistantCitation) => {
    const targetId = `item:${citation.messageId}`;
    onPinCitation(targetId);
    viewportRef.current?.scrollToEntryId(targetId, 'center');
    window.requestAnimationFrame(() => {
      const el = viewportRef.current?.getScrollElement();
      const src = el?.querySelector<HTMLElement>(
        `[data-assistant-citation-source="${citation.messageId}"]`,
      );
      if (src) {
        triggerAssistantCitationPulse(src, citation, el);
      }
    });
  });

  useEffect(() => {
    if (!jumpToCitationRef) {
      return;
    }
    jumpToCitationRef.current = jumpToCitation;
    return () => {
      jumpToCitationRef.current = null;
    };
  }, [jumpToCitationRef]);

  useEffect(() => {
    if (!enableFindShortcut) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        sessionBase.setFindOpen(sessionKey, true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enableFindShortcut, sessionBase, sessionKey]);

  return {
    handleLoadOlder,
    handleFindQuery,
    handleFindPrev,
    handleFindNext,
    handleFindClose,
    handleSelectMinimap,
    handleMinimapWheel,
    handleCite,
  };
}

export function useSessionTimelineScrollBridge(input: {
  readonly model: ISessionModel | undefined;
  readonly scrollEl: HTMLDivElement | null;
  readonly viewportRef: RefObject<TimelineViewportHandle | null>;
  readonly entries: readonly TimelineEntry[];
  readonly minimapItems: readonly TimelineMinimapItem[];
}) {
  const { model, scrollEl, viewportRef, entries, minimapItems } = input;
  const stripMapRef = useRef<Map<string, HTMLSpanElement>>(new Map());
  const visibleRangeRef = useRef<TimelineViewportVisibleRange>({ start: 0, end: 0, atEnd: true });
  const [minimapRange, setMinimapRange] = useState<TimelineViewportVisibleRange>({
    start: 0,
    end: 0,
    atEnd: true,
  });
  const [anchorEntryId, setAnchorEntryId] = useState<string | null>(null);
  const prevLastUserIdRef = useRef<string | undefined>(undefined);

  const activeMatch = model?.findMatches[model.activeFindIndex];
  const lastUserEntry = [...entries].reverse().find((item) => item.kind === 'user_message');
  const lastEntry = entries.at(-1);

  useEffect(() => {
    const nextUserId = lastUserEntry?.id;
    if (
      prevLastUserIdRef.current !== undefined &&
      nextUserId &&
      nextUserId !== prevLastUserIdRef.current &&
      lastEntry?.id === nextUserId
    ) {
      setAnchorEntryId(nextUserId);
    } else if (anchorEntryId && lastEntry && lastEntry.id !== anchorEntryId) {
      setAnchorEntryId(null);
    }
    prevLastUserIdRef.current = nextUserId;
  }, [anchorEntryId, lastEntry, lastUserEntry?.id]);

  useEffect(() => {
    if (model?.findOpen && activeMatch) {
      viewportRef.current?.scrollToEntryId(activeMatch.entryId, 'center');
    }
  }, [activeMatch, model?.findOpen, viewportRef]);

  useThreadFindHighlights({
    scrollElement: scrollEl,
    open: Boolean(model?.findOpen),
    query: model?.findQuery ?? '',
    activeTarget: activeMatch,
    revision: `${entries.length}:${model?.activeFindIndex ?? 0}:${minimapRange.start}`,
  });

  const handleReleaseAnchor = usePersistCallback(() => setAnchorEntryId(null));
  const handleVisibleRangeChange = usePersistCallback((range: TimelineViewportVisibleRange) => {
    const prev = visibleRangeRef.current;
    visibleRangeRef.current = range;
    syncTimelineMinimapInView(stripMapRef.current, minimapItems, range.start, range.end);
    if (prev.atEnd !== range.atEnd || Math.abs(prev.start - range.start) >= 4) {
      setMinimapRange(range);
    }
  });

  const activeTurnStartedAt = useMemo(
    () =>
      model?.isRunning
        ? model.turns.find((item) => item.turn.turnId === model.activeTurnId)?.turn.startedAt
        : undefined,
    [model?.activeTurnId, model?.isRunning, model?.turns],
  );

  return {
    stripMap: stripMapRef.current,
    minimapRange,
    anchorEntryId,
    activeMatch,
    lastEntry,
    activeTurnStartedAt,
    handleReleaseAnchor,
    handleVisibleRangeChange,
  };
}

export function buildAlwaysRenderIds(
  activeMatchEntryId: string | undefined,
  pinnedCitationId: string | undefined,
): ReadonlySet<string> {
  const ids = new Set<string>();
  if (activeMatchEntryId) {
    ids.add(activeMatchEntryId);
  }
  if (pinnedCitationId) {
    ids.add(pinnedCitationId);
  }
  return ids;
}
