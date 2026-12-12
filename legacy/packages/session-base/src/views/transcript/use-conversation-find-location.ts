import { usePersistCallback } from '@batonai/ui';
import type { ConversationViewportHandle } from '@batonai/ui/components';
import { type RefObject, useLayoutEffect, useState } from 'react';
import type { ConversationFindLocation } from './conversation-find';
import { conversationFindRange } from './conversation-find-matches';

const highlightName = 'baton-conversation-find';

export function useConversationFindLocation(
  viewport: RefObject<ConversationViewportHandle | null>,
) {
  const [location, setLocation] = useState<ConversationFindLocation>();
  const detach = usePersistCallback(() => viewport.current?.preservePosition(true));
  const locate = usePersistCallback((next?: ConversationFindLocation) => {
    if (next || location) {
      detach();
      setLocation(next);
    }
  });

  useLayoutEffect(() => {
    if (!location) {
      return;
    }
    const { match, pattern } = location;
    let range: Range | undefined;
    let highlight: Highlight | undefined;
    const cancel = viewport.current?.scrollToItem(match.turnId, false, (row) => {
      const body = row.querySelector(`[data-conversation-find-body="${CSS.escape(match.bodyId)}"]`);
      range = body ? conversationFindRange(body, pattern, match.occurrence) : undefined;
      if (range && typeof Highlight !== 'undefined') {
        highlight = CSS.highlights.get(highlightName) ?? new Highlight();
        highlight.add(range);
        CSS.highlights.set(highlightName, highlight);
      }
      return range ?? body;
    });
    return () => {
      cancel?.();
      if (range) {
        highlight?.delete(range);
      }
    };
  }, [location, viewport]);

  return { detach, locate, match: location?.match };
}
