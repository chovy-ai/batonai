import { Disposable } from '@batonai/bedrock/dispose';
import { IShellLayoutDataService, type ShellLayoutRecord } from '@batonai/data-service';
import { IDaemonStreamService } from '@batonai/infra';
import { runInAction } from 'mobx';
import type {
  IShellModel,
  IShellService,
  RightPanelSurface,
  RightPanelTab,
} from '../contract/shell.interface';
import { RightPanelStore, type ScopedRightPanelState } from './right-panel-store';
import { MAX_SIDEBAR_WIDTH, MIN_SIDEBAR_WIDTH, ShellModel } from './shell-model';

const VALID_TABS = new Set<RightPanelTab>(['subtasks', 'diff', 'files', 'preview', 'terminal']);

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function tabToSurface(tab: RightPanelTab): RightPanelSurface {
  switch (tab) {
    case 'diff':
      return { id: 'diff', kind: 'diff' };
    case 'files':
      return { id: 'files', kind: 'files' };
    case 'preview':
      return { id: 'preview:default', kind: 'preview' };
    default:
      return { id: 'subtasks', kind: 'subtasks' };
  }
}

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

export class ShellService extends Disposable implements IShellService {
  static readonly deps = [IShellLayoutDataService, IDaemonStreamService] as const;
  declare readonly _serviceBrand: undefined;
  private readonly state = new ShellModel();
  private readonly rightPanelStore: RightPanelStore;
  readonly model: IShellModel = this.state;
  private started = false;

  constructor(
    private readonly layoutData: IShellLayoutDataService,
    private readonly stream: IDaemonStreamService,
  ) {
    super();
    this.rightPanelStore = new RightPanelStore(layoutData);
  }

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    this.rightPanelStore.restore();
    this.restoreLayout();
    this.syncRightPanelState(this.rightPanelStore.current);
    this._register(
      this.stream.onDidChangeStatus((status) => {
        runInAction(() => {
          this.state.daemonStatus = status;
        });
      }),
    );
    runInAction(() => {
      this.state.daemonStatus = this.stream.status;
    });
  }

  setSidebarOpen(open: boolean): void {
    runInAction(() => {
      this.state.sidebarOpen = open;
    });
    this.persistLayout();
  }

  toggleSidebar(): void {
    this.setSidebarOpen(!this.state.sidebarOpen);
  }

  setSidebarWidth(width: number): void {
    runInAction(() => {
      this.state.sidebarWidth = clamp(width, MIN_SIDEBAR_WIDTH, MAX_SIDEBAR_WIDTH);
    });
    this.persistLayout();
  }

  setActiveScope(scopeKey: string): void {
    if (this.state.activeScopeKey === scopeKey) {
      return;
    }
    const next = this.rightPanelStore.setScope(scopeKey);
    runInAction(() => {
      this.state.activeScopeKey = this.rightPanelStore.activeScopeKey;
    });
    this.syncRightPanelState(next);
  }

  openRightPanel(tab?: RightPanelTab): void {
    const next = tab
      ? this.rightPanelStore.openSurface(tabToSurface(tab))
      : this.rightPanelStore.setOpen(true);
    this.syncRightPanelState(next);
    this.persistLayout();
  }

  closeRightPanel(): void {
    this.syncRightPanelState(this.rightPanelStore.setOpen(false));
    this.persistLayout();
  }

  toggleRightPanel(): void {
    if (this.state.rightPanelOpen) {
      this.closeRightPanel();
    } else {
      this.openRightPanel();
    }
  }

  setRightPanelWidth(width: number): void {
    this.syncRightPanelState(this.rightPanelStore.setWidth(width));
    this.persistLayout();
  }

  toggleRightPanelMaximized(): void {
    this.syncRightPanelState(this.rightPanelStore.toggleMaximized());
  }

  openSurface(surface: RightPanelSurface): void {
    this.syncRightPanelState(this.rightPanelStore.openSurface(surface));
    this.persistLayout();
  }

  updateSurface(
    surfaceId: string,
    updater: (surface: RightPanelSurface) => RightPanelSurface,
  ): void {
    this.syncRightPanelState(this.rightPanelStore.updateSurface(surfaceId, updater));
  }

  activateSurface(surfaceId: string): void {
    this.syncRightPanelState(this.rightPanelStore.activateSurface(surfaceId));
    this.persistLayout();
  }

  closeSurface(surfaceId: string): void {
    this.syncRightPanelState(this.rightPanelStore.closeSurface(surfaceId));
    this.persistLayout();
  }

  closeSurfaces(surfaceIds: readonly string[]): void {
    this.syncRightPanelState(this.rightPanelStore.closeSurfaces(surfaceIds));
    this.persistLayout();
  }

  closeOtherSurfaces(surfaceId: string): void {
    this.syncRightPanelState(this.rightPanelStore.closeOtherSurfaces(surfaceId));
    this.persistLayout();
  }

  closeSurfacesToRight(surfaceId: string): void {
    this.syncRightPanelState(this.rightPanelStore.closeSurfacesToRight(surfaceId));
    this.persistLayout();
  }

  closeAllSurfaces(): void {
    this.syncRightPanelState(this.rightPanelStore.closeAllSurfaces());
    this.persistLayout();
  }

  moveSurfaces(
    sourceIds: readonly string[],
    targetId: string,
    edge: 'left' | 'right' = 'left',
  ): void {
    this.syncRightPanelState(this.rightPanelStore.moveSurfaces(sourceIds, targetId, edge));
  }

  reopenLastClosedSurface(): void {
    this.syncRightPanelState(this.rightPanelStore.reopenLastClosed());
    this.persistLayout();
  }

  requestAddSurfaceMenu(): void {
    runInAction(() => {
      if (!this.state.rightPanelOpen) {
        this.syncRightPanelState(this.rightPanelStore.setOpen(true));
      }
      this.state.addSurfaceMenuRequestId += 1;
    });
  }

  setDetailsPanelOpen(open: boolean): void {
    runInAction(() => {
      this.state.detailsPanelOpen = open;
    });
  }

  toggleDetailsPanel(): void {
    this.setDetailsPanelOpen(!this.state.detailsPanelOpen);
  }

  setDetailsSectionVisible(section: string, visible: boolean): void {
    const next = { ...this.state.detailsVisibleSections, [section]: visible };
    runInAction(() => {
      this.state.detailsVisibleSections = next;
    });
    try {
      this.layoutData.saveDetailsSections(next);
    } catch {
      // Ignore storage persistence errors in restricted environments.
    }
  }

  setCommandPaletteOpen(open: boolean): void {
    runInAction(() => {
      this.state.commandPaletteOpen = open;
    });
  }

  setJumpHintsVisible(visible: boolean): void {
    if (this.state.jumpHintsVisible === visible) {
      return;
    }
    runInAction(() => {
      this.state.jumpHintsVisible = visible;
    });
  }

  requestRenameConversation(conversationId?: string): void {
    runInAction(() => {
      this.state.renamingConversationId = conversationId;
    });
  }

  private syncRightPanelState(next: ScopedRightPanelState): void {
    runInAction(() => {
      this.state.rightPanelOpen = next.isOpen;
      this.state.rightPanelSurfaces = [...next.surfaces];
      this.state.rightPanelActiveSurfaceId = next.activeSurfaceId;
      this.state.rightPanelWidth = next.width;
      this.state.rightPanelMaximized = next.maximized;
      this.state.rightPanelTab = activeSurfaceToTab(next.surfaces, next.activeSurfaceId);
    });
  }

  private restoreLayout(): void {
    try {
      const sections = this.layoutData.readDetailsSections();
      const parsed = this.layoutData.readLayout();
      runInAction(() => {
        this.state.detailsVisibleSections = sections;
        if (parsed && typeof parsed.sidebarOpen === 'boolean') {
          this.state.sidebarOpen = parsed.sidebarOpen;
        }
        if (parsed && typeof parsed.sidebarWidth === 'number') {
          this.state.sidebarWidth = clamp(
            parsed.sidebarWidth,
            MIN_SIDEBAR_WIDTH,
            MAX_SIDEBAR_WIDTH,
          );
        }
      });
      if (parsed && this.rightPanelStore.current.surfaces.length === 0) {
        if (parsed.rightPanelTab && VALID_TABS.has(parsed.rightPanelTab) && parsed.rightPanelOpen) {
          this.rightPanelStore.openSurface(tabToSurface(parsed.rightPanelTab));
        } else if (typeof parsed.rightPanelOpen === 'boolean') {
          this.rightPanelStore.setOpen(parsed.rightPanelOpen);
        }
        if (typeof parsed.rightPanelWidth === 'number') {
          this.rightPanelStore.setWidth(parsed.rightPanelWidth);
        }
      }
    } catch {
      // Ignore corrupt persisted layout and keep defaults.
    }
  }

  private persistLayout(): void {
    try {
      const payload: ShellLayoutRecord = {
        sidebarOpen: this.state.sidebarOpen,
        sidebarWidth: this.state.sidebarWidth,
        rightPanelOpen: this.state.rightPanelOpen,
        rightPanelTab: this.state.rightPanelTab,
        rightPanelWidth: this.state.rightPanelWidth,
      };
      this.layoutData.saveLayout(payload);
    } catch {
      // Ignore storage write errors in restricted environments.
    }
  }
}
