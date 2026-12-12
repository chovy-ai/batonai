import { type ChangeEvent, type KeyboardEvent, type MouseEvent, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import type { ConversationSidebarRowProps } from './conversation-sidebar-row-types';

export function useSidebarRowHandlers(
  props: ConversationSidebarRowProps,
  flags: { readonly archived: boolean; readonly isDraft: boolean },
) {
  const { id } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ readonly x: number; readonly y: number } | null>(null);

  const handleSelect = usePersistCallback(() => props.onSelect(id));
  const handleDoubleClick = usePersistCallback(() => {
    if (!flags.isDraft) {
      props.onStartRename?.(id);
    }
  });
  const handleContextMenu = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setMenuPos({ x: event.clientX, y: event.clientY });
    setMenuOpen(true);
  });
  const handleMenuOpenChange = usePersistCallback((nextOpen: boolean) => {
    setMenuOpen(nextOpen);
    if (!nextOpen) {
      setMenuPos(null);
    }
  });
  const handleQuickArchive = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    props.onToggleArchive?.(id, !flags.archived);
  });
  const handleQuickUnpin = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    props.onTogglePin?.(id, false);
  });
  const handleRenameInput = usePersistCallback((event: ChangeEvent<HTMLInputElement>) =>
    props.onChangeRename?.(event.target.value),
  );
  const handleRenameKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      props.onCommitRename?.(id);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      props.onCancelRename?.();
    }
  });
  const handleRenameBlur = usePersistCallback(() => props.onCommitRename?.(id));

  return {
    menuOpen,
    menuPos,
    handleSelect,
    handleDoubleClick,
    handleContextMenu,
    handleMenuOpenChange,
    handleQuickArchive,
    handleQuickUnpin,
    handleRenameInput,
    handleRenameKeyDown,
    handleRenameBlur,
  };
}
