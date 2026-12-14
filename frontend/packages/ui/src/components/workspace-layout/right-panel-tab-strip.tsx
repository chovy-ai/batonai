import { memo, type RefObject, useId } from 'react';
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
  readonly addTriggerRef?: RefObject<HTMLButtonElement | null>;
  readonly addTriggerLabel: string;
  readonly addTriggerTooltip?: string;
  readonly closeTabLabel: string;
  readonly onAddMenuOpenChange: (open: boolean) => void;
  readonly onActivateSurface: (surfaceId: string, shiftKey: boolean) => void;
  readonly onCloseSurface: (surfaceId: string) => void;
  readonly onKeepOpenSurface?: (surfaceId: string) => void;
  readonly onCreateSurface: (kind: RightPanelCreateKind) => void;
  readonly onContextMenu: (surface: RightPanelSurfaceTab, clientX: number, clientY: number) => void;
  readonly onMoveSurface?: (sourceId: string, targetId: string, edge: 'left' | 'right') => void;
  readonly onDragStartTab?: (surfaceId: string) => void;
}

export const RightPanelTabStrip = memo(function RightPanelTabStrip({
  surfaces,
  activeSurfaceId,
  selectedIds,
  createActions,
  addMenuOpen,
  addTriggerRef,
  addTriggerLabel,
  addTriggerTooltip,
  closeTabLabel,
  onAddMenuOpenChange,
  onActivateSurface,
  onCloseSurface,
  onKeepOpenSurface,
  onCreateSurface,
  onContextMenu,
  onMoveSurface,
  onDragStartTab,
}: RightPanelTabStripProps) {
  const tabIdPrefix = useId();
  const ownedTabIds = surfaces.map((_, index) => `${tabIdPrefix}-tab-${index}`).join(' ');
  const canAddSurface = createActions.some((action) => action.available);

  return (
    <div className="flex h-full w-max min-w-full items-center gap-1">
      {surfaces.length > 0 ? (
        <div role="tablist" aria-owns={ownedTabIds} className="sr-only" />
      ) : null}
      {surfaces.map((surface, index) => (
        <RightPanelTabItem
          key={surface.id}
          tabId={`${tabIdPrefix}-tab-${index}`}
          surface={surface}
          active={surface.id === activeSurfaceId}
          selected={selectedIds.includes(surface.id)}
          dragEnabled={Boolean(onMoveSurface)}
          closeLabel={closeTabLabel}
          onActivate={onActivateSurface}
          onClose={onCloseSurface}
          onKeepOpen={onKeepOpenSurface}
          onContextMenu={onContextMenu}
          onDropReorder={onMoveSurface}
          onDragStart={onDragStartTab}
        />
      ))}
      {canAddSurface ? (
        <RightPanelAddMenu
          open={addMenuOpen}
          triggerRef={addTriggerRef}
          onOpenChange={onAddMenuOpenChange}
          actions={createActions}
          triggerLabel={addTriggerLabel}
          triggerTooltip={addTriggerTooltip}
          onSelectAction={onCreateSurface}
        />
      ) : null}
    </div>
  );
});
