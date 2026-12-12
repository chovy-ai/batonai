import { Disposable } from '@batonai/bedrock/dispose';
import { IAppStorageService, IDaemonStreamService } from '@batonai/infra';
import { runInAction } from 'mobx';
import type { IShellModel, IShellService, RightPanelTab } from '../shell.interface';
import {
  MAX_RIGHT_PANEL_WIDTH,
  MAX_SIDEBAR_WIDTH,
  MIN_RIGHT_PANEL_WIDTH,
  MIN_SIDEBAR_WIDTH,
  ShellModel,
} from './shell-model';

const STORAGE_KEY = 'batonai.shell.layout.v1';
const VALID_TABS = new Set<RightPanelTab>(['subtasks', 'diff', 'files', 'preview', 'terminal']);

interface PersistedLayout {
  sidebarOpen?: boolean;
  sidebarWidth?: number;
  rightPanelOpen?: boolean;
  rightPanelTab?: RightPanelTab;
  rightPanelWidth?: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

export class ShellService extends Disposable implements IShellService {
  static readonly deps = [IAppStorageService, IDaemonStreamService] as const;
  declare readonly _serviceBrand: undefined;
  private readonly state = new ShellModel();
  readonly model: IShellModel = this.state;
  private started = false;

  constructor(
    private readonly storage: IAppStorageService,
    private readonly stream: IDaemonStreamService,
  ) {
    super();
  }

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    this.restoreLayout();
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

  openRightPanel(tab?: RightPanelTab): void {
    runInAction(() => {
      this.state.rightPanelOpen = true;
      if (tab) {
        this.state.rightPanelTab = tab;
      }
    });
    this.persistLayout();
  }

  closeRightPanel(): void {
    runInAction(() => {
      this.state.rightPanelOpen = false;
      this.state.rightPanelMaximized = false;
    });
    this.persistLayout();
  }

  setRightPanelTab(tab: RightPanelTab): void {
    runInAction(() => {
      this.state.rightPanelTab = tab;
      this.state.rightPanelOpen = true;
    });
    this.persistLayout();
  }

  setRightPanelWidth(width: number): void {
    runInAction(() => {
      this.state.rightPanelWidth = clamp(width, MIN_RIGHT_PANEL_WIDTH, MAX_RIGHT_PANEL_WIDTH);
    });
    this.persistLayout();
  }

  toggleRightPanelMaximized(): void {
    runInAction(() => {
      this.state.rightPanelMaximized = !this.state.rightPanelMaximized;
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

  private restoreLayout(): void {
    try {
      const raw = this.storage.read(STORAGE_KEY);
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw) as PersistedLayout;
      runInAction(() => {
        if (typeof parsed.sidebarOpen === 'boolean') {
          this.state.sidebarOpen = parsed.sidebarOpen;
        }
        if (typeof parsed.sidebarWidth === 'number') {
          this.state.sidebarWidth = clamp(
            parsed.sidebarWidth,
            MIN_SIDEBAR_WIDTH,
            MAX_SIDEBAR_WIDTH,
          );
        }
        if (typeof parsed.rightPanelOpen === 'boolean') {
          this.state.rightPanelOpen = parsed.rightPanelOpen;
        }
        if (parsed.rightPanelTab && VALID_TABS.has(parsed.rightPanelTab)) {
          this.state.rightPanelTab = parsed.rightPanelTab;
        }
        if (typeof parsed.rightPanelWidth === 'number') {
          this.state.rightPanelWidth = clamp(
            parsed.rightPanelWidth,
            MIN_RIGHT_PANEL_WIDTH,
            MAX_RIGHT_PANEL_WIDTH,
          );
        }
      });
    } catch {
      // Ignore corrupt persisted layout and keep defaults.
    }
  }

  private persistLayout(): void {
    try {
      const payload: PersistedLayout = {
        sidebarOpen: this.state.sidebarOpen,
        sidebarWidth: this.state.sidebarWidth,
        rightPanelOpen: this.state.rightPanelOpen,
        rightPanelTab: this.state.rightPanelTab,
        rightPanelWidth: this.state.rightPanelWidth,
      };
      this.storage.write(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage write errors in restricted environments.
    }
  }
}
