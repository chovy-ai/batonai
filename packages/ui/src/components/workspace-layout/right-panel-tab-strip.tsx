import { memo } from 'react';
import { RightPanelAddMenu } from './right-panel-add-menu';
import { RightPanelTabItem } from './right-panel-tab-item';
import type {
  RightPanelCreateAction,
  RightPanelCreateKind,
  RightPanelSurfaceTab,
} from './right-panel-types';

export interface RightPanelTabStripProps {
  readonly surfaces: readonly RightPanelSurfaceTab[];
  readonly activeSurfaceId: string | null;
  readonly selectedIds: readonly string[];
  readonly createActions: readonly RightPanelCreateAction[];
  readonly addMenuOpen: boolean;
  readonly addTriggerLabel: string;
  readonly closeTabLabel: string;
  readonly onAddMenuOpenChange: (open: boolean) => void;
  readonly onActivateSurface: (surfaceId: string, shiftKey: boolean) => void;
  readonly onCloseSurface: (surfaceId: string) => void;
  readonly onCreateSurface: (kind: RightPanelCreateKind) => void;
  readonly onContextMenu: (surface: RightPanelSurfaceTab, clientX: number, clientY: number) => void;
  readonly onMoveSurface?: (sourceId: string, targetId: string, edge: 'left' | 'right') => void;
}

export const RightPanelTabStrip = memo(function RightPanelTabStrip({
  surfaces,
  activeSurfaceId,
  selectedIds,
  createActions,
  addMenuOpen,
  addTriggerLabel,
  closeTabLabel,
  onAddMenuOpenChange,
  onActivateSurface,
  onCloseSurface,
  onCreateSurface,
  onContextMenu,
  onMoveSurface,
}: RightPanelTabStripProps) {
  return (
    <div role="tablist" className="flex h-full w-max min-w-full items-center gap-1">
      {surfaces.map((surface) => (
        <RightPanelTabItem
          key={surface.id}
          surface={surface}
          active={surface.id === activeSurfaceId}
          selected={selectedIds.includes(surface.id)}
          dragEnabled={Boolean(onMoveSurface)}
          closeLabel={closeTabLabel}
          onActivate={onActivateSurface}
          onClose={onCloseSurface}
          onContextMenu={onContextMenu}
          onDropReorder={onMoveSurface}
        />
      ))}
      {createActions.length > 0 ? (
        <RightPanelAddMenu
          open={addMenuOpen}
          onOpenChange={onAddMenuOpenChange}
          actions={createActions}
          triggerLabel={addTriggerLabel}
          onSelectAction={onCreateSurface}
        />
      ) : null}
    </div>
  );
});
