import type { KeyboardEvent, MouseEvent } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import type { ConversationListItemProps } from './conversation-list-item-types';

export function useConversationRowActions({
  onSelect,
  onOpenInNewTab,
  onDoubleClickTitle,
}: Pick<ConversationListItemProps, 'onSelect' | 'onOpenInNewTab' | 'onDoubleClickTitle'>) {
  const onClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if ((event.metaKey || event.ctrlKey) && onOpenInNewTab) {
      event.preventDefault();
      onOpenInNewTab();
    } else {
      onSelect();
    }
  });
  const onMouseDown = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (event.button === 1 && onOpenInNewTab) {
      event.preventDefault();
    }
  });
  const onAuxClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (event.button === 1 && onOpenInNewTab) {
      event.preventDefault();
      onOpenInNewTab();
    }
  });
  const onDoubleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (onDoubleClickTitle) {
      event.preventDefault();
      onDoubleClickTitle();
    }
  });
  const onKeyDown = usePersistCallback((event: KeyboardEvent<HTMLButtonElement>) => {
    if (
      event.key === 'F2' &&
      !event.repeat &&
      !event.nativeEvent.isComposing &&
      onDoubleClickTitle
    ) {
      event.preventDefault();
      onDoubleClickTitle();
    }
  });
  return { onClick, onMouseDown, onAuxClick, onDoubleClick, onKeyDown };
}
