import {
  type CSSProperties,
  type FocusEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { RIGHT_PANEL_WIDTH_VAR, usePanelInlineSize } from '../../hooks/use-panel-inline-size';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { computeShiftSelection, returnPanelFocus } from './right-panel-focus';
import type {
  RightPanelContextAction,
  RightPanelCreateKind,
  RightPanelSurfaceTab,
  WorkspaceRightPanelLabels,
  WorkspaceRightPanelTab,
} from './right-panel-types';

export interface UseWorkspaceRightPanelInput {
  readonly open: boolean;
  readonly isCompact: boolean;
  readonly width: number;
  readonly minWidth: number;
  readonly maxWidth?: number;
  readonly maximized: boolean;
  readonly labels: WorkspaceRightPanelLabels;
  readonly surfaces?: readonly RightPanelSurfaceTab[];
  readonly activeSurfaceId?: string | null;
  readonly addMenuRequestId: number;
  readonly activeTab?: WorkspaceRightPanelTab;
  readonly onSelectTab?: (tab: WorkspaceRightPanelTab) => void;
  readonly onClose: () => void;
  readonly onWidthChange: (width: number) => void;
  readonly onActivateSurface?: (surfaceId: string) => void;
  readonly onCloseSurface?: (surfaceId: string) => void;
  readonly onCreateSurface?: (kind: RightPanelCreateKind) => void;
  readonly onContextAction?: (
    surfaceId: string,
    action: RightPanelContextAction,
    selectedIds: readonly string[],
  ) => void;
  readonly onSelectedIdsChange?: (ids: readonly string[]) => void;
}

export function useWorkspaceRightPanel(input: UseWorkspaceRightPanelInput) {
  const {
    open,
    isCompact,
    width,
    minWidth,
    maxWidth,
    maximized,
    labels,
    surfaces: surfacesProp,
    activeSurfaceId: activeSurfaceIdProp,
    addMenuRequestId,
    activeTab,
    onSelectTab,
    onClose,
    onWidthChange,
    onActivateSurface,
    onCloseSurface,
    onCreateSurface,
    onContextAction,
    onSelectedIdsChange,
  } = input;

  const hostRef = useRef<HTMLElement | null>(null);
  const addTriggerRef = useRef<HTMLButtonElement | null>(null);
  const focusOriginRef = useRef<HTMLElement | null>(null);
  const lastBlurredRef = useRef<EventTarget | null>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (addMenuRequestId > 0 && open) {
      addTriggerRef.current?.focus();
      setAddMenuOpen(true);
    }
  }, [addMenuRequestId, open]);

  if (!open && addMenuOpen) {
    setAddMenuOpen(false);
  }

  const isDynamic = surfacesProp !== undefined;
  const effectiveSurfaces = useMemo<readonly RightPanelSurfaceTab[]>(() => {
    if (surfacesProp !== undefined) {
      return surfacesProp;
    }
    return [
      { id: 'subtasks', kind: 'subtasks', title: labels.subtasks },
      { id: 'diff', kind: 'diff', title: labels.diff },
      { id: 'files', kind: 'files', title: labels.files },
      { id: 'preview', kind: 'preview', title: labels.preview },
    ];
  }, [labels.diff, labels.files, labels.preview, labels.subtasks, surfacesProp]);

  const effectiveActiveId = isDynamic ? (activeSurfaceIdProp ?? null) : (activeTab ?? 'subtasks');

  const validSelectedIds = useMemo(() => {
    if (!open || selectedIds.length === 0) {
      return [];
    }
    const existing = new Set(effectiveSurfaces.map((item) => item.id));
    return selectedIds.filter((id) => existing.has(id));
  }, [effectiveSurfaces, open, selectedIds]);

  const inlineSize = usePanelInlineSize({
    width,
    minWidth,
    maxWidth,
    enabled: !isCompact && !maximized,
    onWidthCommit: onWidthChange,
  });

  const [transitionState, setTransitionState] = useState(() => ({
    open,
    width: inlineSize.width,
    maximized,
    animate: true,
  }));
  if (
    transitionState.open !== open ||
    transitionState.width !== inlineSize.width ||
    transitionState.maximized !== maximized
  ) {
    setTransitionState({
      open,
      width: inlineSize.width,
      maximized,
      animate: transitionState.open !== open,
    });
  }

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host || isCompact) {
      return;
    }
    if (!open && host.contains(host.ownerDocument.activeElement)) {
      returnPanelFocus(host, focusOriginRef.current);
      focusOriginRef.current = null;
    }
    host.toggleAttribute('inert', !open);
  }, [isCompact, open]);

  const attachHost = usePersistCallback((node: HTMLElement | null) => {
    hostRef.current = node;
    return node ? inlineSize.observeRow(node) : undefined;
  });

  const handleHostFocus = usePersistCallback((event: FocusEvent<HTMLElement>) => {
    const from = event.relatedTarget;
    if (from !== null && from !== lastBlurredRef.current) {
      focusOriginRef.current = from instanceof HTMLElement ? from : null;
    }
  });

  const handleHostBlur = usePersistCallback((event: FocusEvent<HTMLElement>) => {
    lastBlurredRef.current = event.target;
  });

  const handleActivate = usePersistCallback((surfaceId: string, shiftKey: boolean) => {
    if (!isDynamic) {
      onSelectTab?.(surfaceId as WorkspaceRightPanelTab);
      return;
    }
    if (shiftKey && effectiveSurfaces.length > 1) {
      const next = computeShiftSelection(effectiveSurfaces, effectiveActiveId, surfaceId);
      setSelectedIds(next);
      onSelectedIdsChange?.(next);
      return;
    }
    if (selectedIds.length > 0) {
      setSelectedIds([]);
      onSelectedIdsChange?.([]);
    }
    onActivateSurface?.(surfaceId);
  });

  const handleClearSelection = usePersistCallback(() => {
    setSelectedIds([]);
    onSelectedIdsChange?.([]);
  });

  const handleCloseSurface = usePersistCallback((surfaceId: string) => {
    if (selectedIds.includes(surfaceId)) {
      const next = selectedIds.filter((id) => id !== surfaceId);
      setSelectedIds(next);
      onSelectedIdsChange?.(next);
    }
    onCloseSurface?.(surfaceId);
  });

  const handleCreateSurface = usePersistCallback((kind: RightPanelCreateKind) => {
    onCreateSurface?.(kind);
  });

  const handleContextAction = usePersistCallback(
    (surfaceId: string, action: RightPanelContextAction) => {
      onContextAction?.(surfaceId, action, validSelectedIds);
      if (action === 'close-selected' || action === 'close-all' || action === 'close-others') {
        setSelectedIds([]);
        onSelectedIdsChange?.([]);
      }
    },
  );

  const handleKeepOpen = usePersistCallback((surfaceId: string) => {
    onContextAction?.(surfaceId, 'keep-open', validSelectedIds);
  });

  const handleSheetOpenChange = usePersistCallback(
    (nextOpen: boolean, details: { reason?: string; event?: Event; cancel?: () => void }) => {
      if (nextOpen) {
        return;
      }
      if (
        details.reason === 'escape-key' &&
        details.event instanceof KeyboardEvent &&
        details.event.repeat
      ) {
        details.cancel?.();
        return;
      }
      onClose();
    },
  );

  const inlineStyle = useMemo<CSSProperties>(
    () =>
      ({
        [RIGHT_PANEL_WIDTH_VAR]: `${inlineSize.width}px`,
        width: maximized ? '100%' : !open ? '0px' : `var(${RIGHT_PANEL_WIDTH_VAR})`,
        transitionDuration: transitionState.animate ? undefined : '0ms',
      }) as CSSProperties,
    [inlineSize.width, maximized, open, transitionState.animate],
  );

  const anchoredInnerStyle = useMemo<CSSProperties | undefined>(
    () => (maximized ? undefined : { width: `calc(var(${RIGHT_PANEL_WIDTH_VAR}) - 1px)` }),
    [maximized],
  );

  return {
    isDynamic,
    effectiveSurfaces,
    effectiveActiveId,
    inlineSize,
    addMenuOpen,
    addTriggerRef,
    setAddMenuOpen,
    selectedIds: validSelectedIds,
    attachHost,
    handleHostFocus,
    handleHostBlur,
    handleActivate,
    handleClearSelection,
    handleCloseSurface,
    handleKeepOpen,
    handleCreateSurface,
    handleContextAction,
    handleSheetOpenChange,
    inlineStyle,
    anchoredInnerStyle,
  };
}
