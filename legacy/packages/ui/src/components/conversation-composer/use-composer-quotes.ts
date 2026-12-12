import { useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import type { ComposerQuote } from './conversation-composer-types';

interface UseComposerQuotesOptions {
  readonly quote?: string;
  readonly quoteSource?: string;
  readonly onRemoveQuote?: () => void;
  readonly quotes?: readonly ComposerQuote[];
  readonly onRemoveQuoteItem?: (id: string) => void;
  readonly onClearQuotes?: () => void;
  readonly readOnly: boolean;
}

export function useComposerQuotes({
  quote,
  quoteSource,
  onRemoveQuote,
  quotes,
  onRemoveQuoteItem,
  onClearQuotes,
  readOnly,
}: UseComposerQuotesOptions) {
  const resolvedQuotes = useMemo<readonly ComposerQuote[]>(() => {
    if (quotes && quotes.length > 0) {
      return quotes;
    }
    if (quote) {
      return [{ id: 'single-quote', text: quote, source: quoteSource }];
    }
    return [];
  }, [quotes, quote, quoteSource]);

  const handleRemoveQuoteItem = usePersistCallback((quoteId: string) => {
    if (quotes && quotes.length > 0) {
      onRemoveQuoteItem?.(quoteId);
      return;
    }
    onRemoveQuote?.();
  });

  const handleClearQuotes = usePersistCallback(() => {
    if (quotes && quotes.length > 0) {
      onClearQuotes?.();
      return;
    }
    onRemoveQuote?.();
  });

  const canModifyQuotes =
    !readOnly &&
    Boolean(quotes && quotes.length > 0 ? onRemoveQuoteItem || onClearQuotes : onRemoveQuote);

  return {
    resolvedQuotes,
    canModifyQuotes,
    handleRemoveQuoteItem,
    handleClearQuotes,
  };
}
