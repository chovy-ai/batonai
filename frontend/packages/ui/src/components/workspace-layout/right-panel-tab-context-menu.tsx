import { type MouseEvent, memo, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Copy, ExternalLink, Pin, Plus, X } from '../../icons';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuSeparator } from '../menu/menu-separator';
import type {
  RightPanelContextAction,
  RightPanelSurfaceTab,
  WorkspaceRightPanelLabels,
} from './right-panel-types';

export interface RightPanelContextTarget {
  readonly surface: RightPanelSurfaceTab;
  readonly x: number;
  readonly y: number;
}

export interface RightPanelTabContextMenuProps {
  readonly target: RightPanelContextTarget | null;
  readonly surfaceCount: number;
  readonly hasRightNeighbors: boolean;
  readonly isTargetSelected: boolean;
  readonly selectedCount: number;
  readonly labels: WorkspaceRightPanelLabels;
  readonly onCloseMenu: () => void;
  readonly onAction: (surfaceId: string, action: RightPanelContextAction) => void;
}

export const RightPanelTabContextMenu = memo(function RightPanelTabContextMenu({
  target,
  surfaceCount,
  hasRightNeighbors,
  isTargetSelected,
  selectedCount,
  labels,
  onCloseMenu,
  onAction,
}: RightPanelTabContextMenuProps) {
  const virtualAnchor = useMemo(() => {
    if (!target) {
      return undefined;
    }
    const { x, y } = target;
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
  }, [target]);

  const handleOpenChange = usePersistCallback((nextOpen: boolean) => {
    if (!nextOpen) {
      onCloseMenu();
    }
  });

  const handleActionClick = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    const action = event.currentTarget.dataset.contextAction as RightPanelContextAction | undefined;
    if (action && target) {
      onCloseMenu();
      onAction(target.surface.id, action);
    }
  });

  const kind = target?.surface.kind;
  const isPreviewFile = Boolean(target?.surface.preview);
  const hasSpecific = kind === 'thread' || kind === 'file' || kind === 'preview' || isPreviewFile;

  return (
    <Menu open={Boolean(target)} onOpenChange={handleOpenChange}>
      <MenuPopup
        anchor={virtualAnchor}
        align="start"
        side="bottom"
        sideOffset={2}
        data-context-menu="true"
      >
        {kind === 'thread' ? (
          <MenuItem data-context-action="open-in-main" onClick={handleActionClick}>
            <ExternalLink aria-hidden />
            <span>{labels.contextOpenInMain ?? 'Open in main view'}</span>
          </MenuItem>
        ) : null}
        {isPreviewFile ? (
          <MenuItem data-context-action="keep-open" onClick={handleActionClick}>
            <Pin aria-hidden />
            <span>{labels.contextKeepOpen ?? 'Keep open'}</span>
          </MenuItem>
        ) : null}
        {kind === 'file' ? (
          <MenuItem data-context-action="copy-path" onClick={handleActionClick}>
            <Copy aria-hidden />
            <span>{labels.contextCopyPath ?? 'Copy path'}</span>
          </MenuItem>
        ) : null}
        {kind === 'preview' ? (
          <MenuItem data-context-action="duplicate" onClick={handleActionClick}>
            <Plus aria-hidden />
            <span>{labels.contextDuplicate ?? 'Duplicate'}</span>
          </MenuItem>
        ) : null}
        {hasSpecific ? <MenuSeparator /> : null}
        {isTargetSelected && selectedCount > 1 ? (
          <MenuItem data-context-action="close-selected" onClick={handleActionClick}>
            <X aria-hidden />
            <span>{labels.contextCloseSelected ?? 'Close selected tabs'}</span>
          </MenuItem>
        ) : (
          <MenuItem data-context-action="close" onClick={handleActionClick}>
            <X aria-hidden />
            <span>{labels.contextClose ?? 'Close'}</span>
          </MenuItem>
        )}
        <MenuItem
          inset
          data-context-action="close-others"
          disabled={surfaceCount <= 1}
          onClick={handleActionClick}
        >
          <span>{labels.contextCloseOthers ?? 'Close others'}</span>
        </MenuItem>
        <MenuItem
          inset
          data-context-action="close-right"
          disabled={!hasRightNeighbors}
          onClick={handleActionClick}
        >
          <span>{labels.contextCloseRight ?? 'Close to the right'}</span>
        </MenuItem>
        <MenuItem
          inset
          data-context-action="close-all"
          disabled={surfaceCount === 0}
          onClick={handleActionClick}
        >
          <span>{labels.contextCloseAll ?? 'Close all'}</span>
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
});
