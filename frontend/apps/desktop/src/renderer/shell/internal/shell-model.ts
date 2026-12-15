import type { ShellDetailsSectionsRecord } from '@batonai/data-service';
import type { DaemonStreamStatus } from '@batonai/infra';
import { makeAutoObservable } from 'mobx';
import type { IShellModel, RightPanelSurface, RightPanelTab } from '../contract/shell.interface';

const DEFAULT_SIDEBAR_WIDTH = 256;
export const MIN_SIDEBAR_WIDTH = 208;
export const MAX_SIDEBAR_WIDTH = 480;
export const DEFAULT_RIGHT_PANEL_WIDTH = 540;
export const MIN_RIGHT_PANEL_WIDTH = 360;
export const MAX_RIGHT_PANEL_WIDTH = 960;

export class ShellModel implements IShellModel {
  sidebarOpen = true;
  sidebarWidth = DEFAULT_SIDEBAR_WIDTH;
  activeScopeKey = 'global';
  rightPanelOpen = false;
  rightPanelTab: RightPanelTab = 'subtasks';
  rightPanelSurfaces: RightPanelSurface[] = [];
  rightPanelActiveSurfaceId: string | null = null;
  rightPanelWidth = DEFAULT_RIGHT_PANEL_WIDTH;
  rightPanelMaximized = false;
  addSurfaceMenuRequestId = 0;
  detailsPanelOpen = false;
  detailsVisibleSections: ShellDetailsSectionsRecord = {};
  commandPaletteOpen = false;
  jumpHintsVisible = false;
  renamingConversationId?: string = undefined;
  daemonStatus: DaemonStreamStatus = 'connecting';

  constructor() {
    makeAutoObservable(this);
  }
}
