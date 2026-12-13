import {
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import { flushSync } from 'react-dom';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { observeResize } from '../../lib/observe-resize';
import { toastManager } from '../toast/toast-store';
import type { ConversationHeaderProps, HeaderMenuAnchorPoint } from './conversation-header-types';

export function formatHeaderTemplate(
  template: string | undefined,
  token: string,
  value: string,
  fallback: string,
): string {
  return template ? template.replace(token, value) : fallback;
}

export function resolveBreadcrumbLabels(input: {
  readonly projectTitle?: string;
  readonly parentTitle?: string;
  readonly title: string;
  readonly labels: ConversationHeaderProps['labels'];
}) {
  const displayTitle = input.title.trim() || input.labels.untitled;
  return {
    displayTitle,
    projectTooltip: input.projectTitle
      ? formatHeaderTemplate(
          input.labels.newInProject,
          '{project}',
          input.projectTitle,
          `New conversation in ${input.projectTitle}`,
        )
      : undefined,
    titleAriaLabel: formatHeaderTemplate(
      input.labels.titleActions,
      '{title}',
      displayTitle,
      `Conversation actions for ${displayTitle}`,
    ),
    parentAriaLabel: input.parentTitle
      ? formatHeaderTemplate(
          input.labels.openParentConversation,
          '{title}',
          input.parentTitle,
          `Open parent conversation: ${input.parentTitle}`,
        )
      : undefined,
  };
}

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
  const { conversationId, projectTitle, parentConversation, title, canMutate, labels } = props;
  const headerRef = useRef<HTMLElement>(null);
  const breadcrumbContainerRef = useRef<HTMLDivElement>(null);
  const titleButtonRef = useRef<HTMLButtonElement>(null);
  const renameCommittedRef = useRef(false);
  const [collapseParentTitle, setCollapseParentTitle] = useState(false);
  const [editing, setEditing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HeaderMenuAnchorPoint | null>(null);
  const [resetKey, setResetKey] = useState(`${conversationId ?? ''}:${canMutate}`);
  const currentResetKey = `${conversationId ?? ''}:${canMutate}`;
  if (resetKey !== currentResetKey) {
    setResetKey(currentResetKey);
    if (editing) {
      setEditing(false);
    }
    if (menuOpen) {
      setMenuOpen(false);
    }
  }
  const measureSignature = `${editing}:${projectTitle ?? ''}:${parentConversation?.title ?? ''}:${title}`;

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

  const closeRename = usePersistCallback(() => {
    flushSync(() => setEditing(false));
    titleButtonRef.current?.focus({ preventScroll: true });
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
      event.preventDefault();
      renameCommittedRef.current = true;
      commitRename(event.currentTarget.value);
      closeRename();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      renameCommittedRef.current = true;
      closeRename();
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
    titleButtonRef,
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
