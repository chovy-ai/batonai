import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import type { ConversationViewportHandle } from '@batonai/ui/components';
import { type RefObject, useLayoutEffect, useRef, useState } from 'react';
import {
  ISessionBaseService,
  type ISessionModel,
  type NavigationPage,
  type TurnNavigationQuery,
} from '../../session-base/session-base.interface';
import { conversationDetailState, type HistoryRange } from '../conversation-view-state';
import { conversationMessages } from '../i18n';

interface TurnLocation {
  readonly turnId: string;
  readonly focus: boolean;
}

interface HistoryError {
  readonly message: string;
  readonly request?: { readonly query: TurnNavigationQuery; readonly location?: TurnLocation };
}

export function useConversationHistory(
  sessionKey: string,
  tabScope: object,
  viewport: RefObject<ConversationViewportHandle | null>,
) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const view = conversationDetailState(tabScope, sessionKey);
  const [range, setRange] = useState(view.history);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<HistoryError>();
  const nextScroll = useRef<TurnLocation | 'end' | undefined>(undefined);
  const intent = useRef(0);
  useLayoutEffect(() => {
    const scroll = nextScroll.current;
    nextScroll.current = undefined;
    if (scroll === 'end') {
      viewport.current?.scrollToLatest();
    } else if (scroll) {
      viewport.current?.scrollToItem(scroll.turnId, scroll.focus);
    }
  });
  useLayoutEffect(
    () => () => {
      intent.current++;
    },
    [],
  );

  const read = usePersistCallback(async (query: TurnNavigationQuery, location?: TurnLocation) => {
    const sequence = ++intent.current;
    if (!location) {
      viewport.current?.preservePosition(true);
    }
    setLoading(true);
    const result = await service.readTurnNavigation(sessionKey, {
      ...query,
      limit: 10,
      includeTurns: true,
    });
    if (sequence !== intent.current) {
      return;
    }
    setLoading(false);
    if (!result || 'error' in result) {
      setError({
        message:
          result && 'error' in result ? result.error.message : t('loadConversationTurnsFailed'),
        request: { query, location },
      });
      return;
    }
    const { page } = result;
    const next = windowRange(page, query, range);
    if (!next || (location && !page.entries.some(({ turnId }) => turnId === location.turnId))) {
      setError({ message: t('conversationRecordNotFound') });
      return;
    }
    setError(undefined);
    nextScroll.current = location;
    view.history = next;
    setRange(next);
  });
  const locate = usePersistCallback(
    (index: number, turnId: string) => void read({ aroundIndex: index }, { turnId, focus: true }),
  );
  const earlier = usePersistCallback(() => {
    if (range?.hasEarlier) {
      void read({ beforeIndex: range.start });
    }
  });
  const later = usePersistCallback(() => {
    if (range?.hasLater) {
      void read({ afterIndex: range.end });
    }
  });
  const retry = usePersistCallback(() => {
    if (error?.request) {
      void read(error.request.query, error.request.location);
    }
  });
  const latest = usePersistCallback(() => {
    ++intent.current;
    nextScroll.current = 'end';
    view.history = undefined;
    view.position = undefined;
    setError(undefined);
    setLoading(false);
    setRange(undefined);
  });
  return {
    range,
    loading,
    error: error?.message,
    retry: error?.request ? retry : undefined,
    locate,
    earlier,
    later,
    latest,
  };
}

export function conversationHistoryActions(
  conversation: ISessionModel | undefined,
  history: ReturnType<typeof useConversationHistory>,
  showingHistory: boolean,
  loadOlder: () => void,
) {
  const olderError = showingHistory ? undefined : conversation?.olderError?.message;
  const range = history.range;
  const onEarlier = showingHistory
    ? range?.hasEarlier && history.earlier
    : conversation?.hasOlderTurns && loadOlder;
  return {
    range,
    loading: Boolean(conversation?.loadingOlder || history.loading),
    error: history.error ?? olderError,
    onRetry: history.retry ?? (olderError ? loadOlder : undefined),
    onEarlier: onEarlier || undefined,
    onLater: showingHistory && range?.hasLater ? history.later : undefined,
    onLatest: showingHistory ? history.latest : undefined,
  };
}

function windowRange(
  page: NavigationPage,
  query: TurnNavigationQuery,
  previous: HistoryRange | undefined,
): HistoryRange | undefined {
  const first = page.entries[0];
  const last = page.entries.at(-1);
  if (!first || !last) {
    return undefined;
  }
  if (previous && query.afterIndex) {
    return { ...previous, end: last.index, hasLater: page.hasLater };
  }
  if (previous && query.beforeIndex) {
    return { ...previous, start: first.index, hasEarlier: page.hasEarlier };
  }
  return {
    start: first.index,
    end: last.index,
    hasEarlier: page.hasEarlier,
    hasLater: page.hasLater,
  };
}
