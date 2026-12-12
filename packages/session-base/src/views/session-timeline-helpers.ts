import { usePersistCallback } from '@batonai/ui';
import {
  type AssistantCitation,
  type AssistantCitationSourceAnchor,
  type TimelineMinimapItem,
  type TimelineViewportHandle,
  triggerAssistantCitationPulse,
} from '@batonai/ui/components';
import { type RefObject, useEffect, useState } from 'react';
import type { ISessionBaseService, TimelineEntry } from '../session-base/session-base.interface';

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
      const contentEl = scrollEl.firstElementChild as HTMLElement | null;
      const contentWidth = contentEl ? contentEl.getBoundingClientRect().width : viewportWidth;
      if (viewportWidth > 0) {
        setSideGutter(Math.max(0, (viewportWidth - contentWidth) / 2));
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scrollEl);
    if (scrollEl.firstElementChild) {
      observer.observe(scrollEl.firstElementChild);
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
      sessionBase.addCitation(sessionKey, citation, true);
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
