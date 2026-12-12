import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { DaemonStreamStatus } from '@batonai/infra';
import type { WorkspaceRightPanelTab } from '@batonai/ui/components';

export type RightPanelTab = WorkspaceRightPanelTab;

export interface IShellModel {
  readonly sidebarOpen: boolean;
  readonly sidebarWidth: number;
  readonly rightPanelOpen: boolean;
  readonly rightPanelTab: RightPanelTab;
  readonly rightPanelWidth: number;
  readonly rightPanelMaximized: boolean;
  readonly detailsPanelOpen: boolean;
  readonly commandPaletteOpen: boolean;
  readonly jumpHintsVisible: boolean;
  readonly renamingConversationId?: string;
  readonly daemonStatus: DaemonStreamStatus;
}

/**
 * Owns desktop workspace chrome layout, right panel tabs, command palette shell,
 * and daemon stream connectivity state. Layout preferences persist synchronously
 * to origin storage; storage errors are ignored so layout actions never throw.
 */
export interface IShellService extends BrandedService {
  readonly model: IShellModel;
  /** Starts observing daemon stream status and restores saved layout once. */
  start(): void;
  setSidebarOpen(open: boolean): void;
  toggleSidebar(): void;
  setSidebarWidth(width: number): void;
  openRightPanel(tab?: RightPanelTab): void;
  closeRightPanel(): void;
  setRightPanelTab(tab: RightPanelTab): void;
  setRightPanelWidth(width: number): void;
  toggleRightPanelMaximized(): void;
  setDetailsPanelOpen(open: boolean): void;
  toggleDetailsPanel(): void;
  setCommandPaletteOpen(open: boolean): void;
  setJumpHintsVisible(visible: boolean): void;
  requestRenameConversation(conversationId?: string): void;
}

export const IShellService = createServiceId<IShellService>()('shellService');
