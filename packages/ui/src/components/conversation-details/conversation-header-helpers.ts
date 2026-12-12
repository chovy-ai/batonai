import {
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { observeResize } from '../../lib/observe-resize';
import { toastManager } from '../toast/toast-store';
import type { ConversationHeaderProps, HeaderMenuAnchorPoint } from './conversation-header-types';

export function createVirtualAnchor(anchorPoint: HeaderMenuAnchorPoint | null) {
  if (!anchorPoint) {
    return undefined;
  }
  const { x, y } = anchorPoint;
  return {
    getBoundingClientRect: () => ({
      x,
      y,
      top: y,
      left: x,
      right: x,
      bottom: y,
      width: 0,
      height: 0,
      toJSON: () => ({}),
    }),
  };
}

export function measureBreadcrumbOverflow(list: HTMLOListElement): boolean {
  const gap = Number.parseFloat(getComputedStyle(list).columnGap) || 0;
  let width = gap * Math.max(0, list.children.length - 1);
  for (const item of Array.from(list.children)) {
    const label = item.querySelector<HTMLElement>('[data-slot="workspace-breadcrumb-text"]');
    const ellipsis = item.querySelector<HTMLElement>('[data-parent-breadcrumb-ellipsis]');
    const extra =
      label && getComputedStyle(label).maxWidth === 'none'
        ? Math.max(0, label.scrollWidth - label.clientWidth)
        : 0;
    width +=
      (item.firstElementChild?.getBoundingClientRect().width ?? 0) +
      extra -
      (ellipsis?.getBoundingClientRect().width ?? 0);
  }
  return width > list.clientWidth;
}

export function useConversationHeaderState(props: ConversationHeaderProps) {
  const { projectTitle, parentConversation, title, canMutate, labels } = props;
  const headerRef = useRef<HTMLElement>(null);
  const breadcrumbContainerRef = useRef<HTMLDivElement>(null);
  const renameCommittedRef = useRef(false);
  const [collapseParentTitle, setCollapseParentTitle] = useState(false);
  const [editing, setEditing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HeaderMenuAnchorPoint | null>(null);
  const measureSignature = `${editing}:${projectTitle ?? ''}:${title}`;

  useEffect(() => {
    const list = breadcrumbContainerRef.current?.querySelector('ol');
    if (!list || !parentConversation) {
      setCollapseParentTitle(false);
      return;
    }
    const measure = () => {
      if (measureSignature.length >= 0) {
        setCollapseParentTitle(measureBreadcrumbOverflow(list));
      }
    };
    measure();
    const frame = requestAnimationFrame(measure);
    document.fonts?.addEventListener?.('loadingdone', measure);
    const stopObserving = observeResize(list, measure);
    return () => {
      cancelAnimationFrame(frame);
      document.fonts?.removeEventListener?.('loadingdone', measure);
      stopObserving();
    };
  }, [measureSignature, parentConversation]);

  useEffect(() => {
    const header = headerRef.current;
    if (!header || editing || !canMutate) {
      return;
    }
    const onContextMenu = (event: globalThis.MouseEvent) => {
      event.preventDefault();
      setMenuAnchor({ x: event.clientX, y: event.clientY });
      setMenuOpen(true);
    };
    header.addEventListener('contextmenu', onContextMenu);
    return () => header.removeEventListener('contextmenu', onContextMenu);
  }, [canMutate, editing]);

  const startRename = usePersistCallback(() => {
    if (!canMutate) {
      return;
    }
    renameCommittedRef.current = false;
    setMenuOpen(false);
    setEditing(true);
  });

  const commitRename = usePersistCallback((nextValue: string) => {
    setEditing(false);
    const trimmed = nextValue.trim();
    if (trimmed.length === 0) {
      toastManager.add({
        type: 'warning',
        title: labels.emptyTitleWarning ?? 'Conversation title cannot be empty',
      });
      return;
    }
    if (trimmed !== title) {
      props.onRename(trimmed);
    }
  });

  const handleRenameKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    if (event.key === 'Enter') {
      renameCommittedRef.current = true;
      commitRename(event.currentTarget.value);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      renameCommittedRef.current = true;
      setEditing(false);
    }
  });

  const handleRenameBlur = usePersistCallback((event: FocusEvent<HTMLInputElement>) => {
    if (renameCommittedRef.current) {
      return;
    }
    if (event.relatedTarget instanceof HTMLElement && event.relatedTarget.closest('button')) {
      setEditing(false);
      return;
    }
    commitRename(event.currentTarget.value);
  });

  const handleRenameFocus = usePersistCallback((event: FocusEvent<HTMLInputElement>) => {
    event.currentTarget.select();
  });

  const handleTitleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (event.detail >= 2) {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    setMenuAnchor({ x: rect.left, y: rect.bottom + 4 });
    setMenuOpen(true);
  });

  const handleTitleDoubleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    if ((event.target as HTMLElement).closest('[data-conversation-title-chevron]') !== null) {
      return;
    }
    setMenuOpen(false);
    startRename();
  });

  const handleOpenParent = usePersistCallback(() => {
    if (parentConversation) {
      props.onNavigateConversation?.(parentConversation.id);
    }
  });

  return {
    headerRef,
    breadcrumbContainerRef,
    collapseParentTitle,
    editing,
    menuOpen,
    menuAnchor,
    setMenuOpen,
    startRename,
    handleRenameKeyDown,
    handleRenameBlur,
    handleRenameFocus,
    handleTitleClick,
    handleTitleDoubleClick,
    handleOpenParent,
  };
}
