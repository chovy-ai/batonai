import type { ShellDetailsSectionsRecord } from '@batonai/data-service';
import type { DaemonStreamStatus } from '@batonai/infra';
import { makeAutoObservable, observable } from 'mobx';
import type { IShellModel, RightPanelSurface, RightPanelTab } from '../contract/shell.interface';

const DEFAULT_SIDEBAR_WIDTH = 256;
export const MIN_SIDEBAR_WIDTH = 208;
export const MAX_SIDEBAR_WIDTH = 480;
export const DEFAULT_RIGHT_PANEL_WIDTH = 540;
export const MIN_RIGHT_PANEL_WIDTH = 360;
export const MAX_RIGHT_PANEL_WIDTH = 960;

export interface ScopedRightPanelState {
  readonly isOpen: boolean;
  readonly activeSurfaceId: string | null;
  readonly surfaces: readonly RightPanelSurface[];
  readonly width: number;
  readonly maximized: boolean;
}

export const DEFAULT_RIGHT_PANEL_STATE: ScopedRightPanelState = {
  isOpen: false,
  activeSurfaceId: null,
  surfaces: [],
  width: DEFAULT_RIGHT_PANEL_WIDTH,
  maximized: false,
};

function activeSurfaceToTab(
  surfaces: readonly RightPanelSurface[],
  activeId: string | null,
): RightPanelTab {
  const active = surfaces.find((item) => item.id === activeId);
  if (!active) {
    return 'subtasks';
  }
  switch (active.kind) {
    case 'diff':
      return 'diff';
    case 'files':
    case 'file':
      return 'files';
    case 'preview':
      return 'preview';
    default:
      return 'subtasks';
  }
}

export class ShellModel implements IShellModel {
  sidebarOpen = true;
  sidebarWidth = DEFAULT_SIDEBAR_WIDTH;
  activeScopeKey = 'global';
  readonly rightPanelByScope = new Map<string, ScopedRightPanelState>();
  addSurfaceMenuRequestId = 0;
  detailsPanelOpen = false;
  detailsVisibleSections: ShellDetailsSectionsRecord = {};
  commandPaletteOpen = false;
  jumpHintsVisible = false;
  renamingConversationId?: string = undefined;
  daemonStatus: DaemonStreamStatus = 'connecting';

  constructor() {
    makeAutoObservable(this, {
      rightPanelByScope: observable.shallow,
      detailsVisibleSections: observable.ref,
    });
  }

  get currentRightPanel(): ScopedRightPanelState {
    return this.rightPanelByScope.get(this.activeScopeKey) ?? DEFAULT_RIGHT_PANEL_STATE;
  }

  get rightPanelOpen(): boolean {
    return this.currentRightPanel.isOpen;
  }

  get rightPanelSurfaces(): readonly RightPanelSurface[] {
    return this.currentRightPanel.surfaces;
  }

  get rightPanelActiveSurfaceId(): string | null {
    return this.currentRightPanel.activeSurfaceId;
  }

  get rightPanelWidth(): number {
    return this.currentRightPanel.width;
  }

  get rightPanelMaximized(): boolean {
    return this.currentRightPanel.maximized;
  }

  get rightPanelTab(): RightPanelTab {
    return activeSurfaceToTab(
      this.currentRightPanel.surfaces,
      this.currentRightPanel.activeSurfaceId,
    );
  }
}
