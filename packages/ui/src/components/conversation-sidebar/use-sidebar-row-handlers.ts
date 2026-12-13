import {
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import type { ConversationSidebarRowProps } from './conversation-sidebar-row-types';

export function useSidebarRowHandlers(
  props: ConversationSidebarRowProps,
  flags: { readonly archived: boolean; readonly isDraft: boolean; readonly editing: boolean },
) {
  const { id } = props;
  const [menuOpen, setMenuOpen] = useState(props.defaultMenuOpen ?? false);
  const [menuPos, setMenuPos] = useState<{ readonly x: number; readonly y: number } | null>(null);
  const renameSettledRef = useRef(false);

  useEffect(() => {
    if (flags.editing) {
      renameSettledRef.current = false;
    }
  }, [flags.editing]);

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
  const handleRowKeyDown = usePersistCallback((event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'F2' && !flags.isDraft && !flags.editing && props.onStartRename) {
      event.preventDefault();
      props.onStartRename(id);
      return;
    }
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault();
      const rect = event.currentTarget.getBoundingClientRect();
      setMenuPos({ x: rect.left, y: rect.bottom });
      setMenuOpen(true);
    }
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
  const handleRenameFocus = usePersistCallback((event: FocusEvent<HTMLInputElement>) => {
    event.currentTarget.select();
  });
  const handleRenameKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation();
    if (event.nativeEvent.isComposing || event.key === 'Process' || event.keyCode === 229) {
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      renameSettledRef.current = true;
      props.onCommitRename?.(id);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      renameSettledRef.current = true;
      props.onCancelRename?.();
    }
  });
  const handleRenameBlur = usePersistCallback(() => {
    if (!renameSettledRef.current) {
      renameSettledRef.current = true;
      props.onCommitRename?.(id);
    }
  });

  return {
    menuOpen,
    menuPos,
    handleSelect,
    handleDoubleClick,
    handleContextMenu,
    handleRowKeyDown,
    handleMenuOpenChange,
    handleQuickArchive,
    handleQuickUnpin,
    handleRenameInput,
    handleRenameFocus,
    handleRenameKeyDown,
    handleRenameBlur,
  };
}
