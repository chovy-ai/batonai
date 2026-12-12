import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { toast } from '@batonai/ui/components';
import { useRef, useState } from 'react';
import { ISessionBaseService } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';

interface QuoteSource {
  readonly sessionKey: string;
  readonly text: string;
  readonly turnId: string;
  readonly itemId: string;
}

/** Tracks the source of the active draft quote for the lifetime of this view. */
export function useConversationQuoteSource(
  sessionKey: string,
  onQuote: (text: string) => void,
  getDraft?: () => { readonly quote?: string; readonly queueEdit?: unknown },
) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState<QuoteSource>();
  const capture = usePersistCallback((text: string, body: HTMLElement) => {
    const turnId = body.closest<HTMLElement>('[data-item-id]')?.dataset.itemId;
    const itemId = body.dataset.conversationQuoteSource;
    setSource(turnId && itemId ? { sessionKey, text, turnId, itemId } : undefined);
    onQuote(text);
  });
  const draft =
    source?.sessionKey === sessionKey ? (getDraft?.() ?? service.composer(sessionKey)) : undefined;
  const activeSource =
    draft && !draft.queueEdit && source?.text === draft.quote ? source : undefined;
  const jump = usePersistCallback(() => {
    if (!activeSource) {
      return;
    }
    const { turnId, itemId } = activeSource;
    const body = transcriptRef.current?.querySelector<HTMLElement>(
      `[data-item-id="${CSS.escape(turnId)}"] [data-conversation-quote-source="${CSS.escape(itemId)}"]`,
    );
    if (!body?.isConnected || body.closest('[inert]') || !body.getClientRects().length) {
      toast.error(t('quoteSourceUnavailable'));
      return;
    }
    body.scrollIntoView({ block: 'center', inline: 'nearest' });
    body.focus({ preventScroll: true });
  });
  return { transcriptRef, capture, jump: activeSource ? jump : undefined };
}
