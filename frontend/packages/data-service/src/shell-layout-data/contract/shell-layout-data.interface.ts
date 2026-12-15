import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

export type ShellRightPanelTab = 'subtasks' | 'diff' | 'files' | 'preview' | 'terminal';

export type ShellRightPanelSurface =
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

export interface ShellLayoutRecord {
  readonly sidebarOpen?: boolean;
  readonly sidebarWidth?: number;
  readonly rightPanelOpen?: boolean;
  readonly rightPanelTab?: ShellRightPanelTab;
  readonly rightPanelWidth?: number;
}

export interface ShellScopedRightPanelState {
  readonly isOpen: boolean;
  readonly activeSurfaceId: string | null;
  readonly surfaces: readonly ShellRightPanelSurface[];
  readonly width: number;
  readonly maximized: boolean;
}

export interface ShellRightPanelStoreRecord {
  readonly version: 2;
  readonly byScope: Readonly<Record<string, ShellScopedRightPanelState>>;
}

export type ShellDetailsSectionsRecord = Readonly<Record<string, boolean>>;

/**
 * Reads and persists desktop shell chrome layout, per-scope right panel surfaces,
 * and details drawer section visibility synchronously in the current profile storage.
 * Missing or malformed records return undefined or empty defaults; storage errors propagate.
 */
export interface IShellLayoutDataService extends BrandedService {
  readLayout(): ShellLayoutRecord | undefined;
  saveLayout(layout: ShellLayoutRecord): void;
  readRightPanelStore(): ShellRightPanelStoreRecord | undefined;
  saveRightPanelStore(store: ShellRightPanelStoreRecord): void;
  readDetailsSections(): ShellDetailsSectionsRecord;
  saveDetailsSections(sections: ShellDetailsSectionsRecord): void;
}

export const IShellLayoutDataService =
  createServiceId<IShellLayoutDataService>()('shellLayoutDataService');
