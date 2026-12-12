import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { DaemonStreamStatus } from '@batonai/infra';
import type { WorkspaceRightPanelTab } from '@batonai/ui/components';

export type RightPanelTab = WorkspaceRightPanelTab;

export type RightPanelSurface =
  | { readonly id: 'subtasks'; readonly kind: 'subtasks' }
  | { readonly id: 'diff'; readonly kind: 'diff' }
  | { readonly id: 'files'; readonly kind: 'files'; readonly folderTrail?: string }
  | {
      readonly id: `file:${string}`;
      readonly kind: 'file';
      readonly path: string;
      readonly grantId?: string;
      readonly revealLine?: number;
    }
  | {
      readonly id: `preview:${string}`;
      readonly kind: 'preview';
      readonly url?: string;
      readonly title?: string;
    }
  | {
      readonly id: `thread:${string}`;
      readonly kind: 'thread';
      readonly threadKind: 'subtask' | 'side-chat';
      readonly targetId: string;
      readonly ownerKind?: 'agentconversation' | 'agent';
      readonly agentId?: string;
      readonly title?: string;
    };

export interface IShellModel {
  readonly sidebarOpen: boolean;
  readonly sidebarWidth: number;
  readonly activeScopeKey: string;
  readonly rightPanelOpen: boolean;
  readonly rightPanelTab: RightPanelTab;
  readonly rightPanelSurfaces: readonly RightPanelSurface[];
  readonly rightPanelActiveSurfaceId: string | null;
  readonly rightPanelWidth: number;
  readonly rightPanelMaximized: boolean;
  readonly addSurfaceMenuRequestId: number;
  readonly detailsPanelOpen: boolean;
  readonly commandPaletteOpen: boolean;
  readonly jumpHintsVisible: boolean;
  readonly renamingConversationId?: string;
  readonly daemonStatus: DaemonStreamStatus;
}

/**
 * Owns desktop workspace chrome layout, per-conversation right panel surfaces,
 * command palette shell, and daemon stream connectivity state. Layout preferences
 * persist synchronously to origin storage; storage errors are ignored so layout
 * actions never throw.
 */
export interface IShellService extends BrandedService {
  readonly model: IShellModel;
  /** Starts observing daemon stream status and restores saved layout once. */
  start(): void;
  setSidebarOpen(open: boolean): void;
  toggleSidebar(): void;
  setSidebarWidth(width: number): void;
  setActiveScope(scopeKey: string): void;
  openRightPanel(tab?: RightPanelTab): void;
  closeRightPanel(): void;
  toggleRightPanel(): void;
  setRightPanelTab(tab: RightPanelTab): void;
  setRightPanelWidth(width: number): void;
  toggleRightPanelMaximized(): void;
  openSurface(surface: RightPanelSurface): void;
  updateSurface(
    surfaceId: string,
    updater: (surface: RightPanelSurface) => RightPanelSurface,
  ): void;
  activateSurface(surfaceId: string): void;
  closeSurface(surfaceId: string): void;
  closeSurfaces(surfaceIds: readonly string[]): void;
  closeOtherSurfaces(surfaceId: string): void;
  closeSurfacesToRight(surfaceId: string): void;
  closeAllSurfaces(): void;
  moveSurfaces(sourceIds: readonly string[], targetId: string, edge?: 'left' | 'right'): void;
  reopenLastClosedSurface(): void;
  requestAddSurfaceMenu(): void;
  setDetailsPanelOpen(open: boolean): void;
  toggleDetailsPanel(): void;
  setCommandPaletteOpen(open: boolean): void;
  setJumpHintsVisible(visible: boolean): void;
  requestRenameConversation(conversationId?: string): void;
}

export const IShellService = createServiceId<IShellService>()('shellService');
