import { Disposable } from '@batonai/bedrock/dispose';
import { IShellLayoutDataService, type ShellRightPanelStoreRecord } from '@batonai/data-service';
import { runInAction } from 'mobx';
import type { RightPanelSurface } from '../contract/shell.interface';
import {
  DEFAULT_RIGHT_PANEL_STATE,
  DEFAULT_RIGHT_PANEL_WIDTH,
  MAX_RIGHT_PANEL_WIDTH,
  MIN_RIGHT_PANEL_WIDTH,
  type ScopedRightPanelState,
  type ShellModel,
} from './shell-model';

const MAX_CLOSED_STACK = 20;

function clampWidth(width: number): number {
  if (!Number.isFinite(width) || width <= 0) {
    return DEFAULT_RIGHT_PANEL_WIDTH;
  }
  return Math.max(MIN_RIGHT_PANEL_WIDTH, Math.min(MAX_RIGHT_PANEL_WIDTH, Math.round(width)));
}

export class RightPanelManager extends Disposable {
  static readonly deps = [IShellLayoutDataService] as const;
  private readonly closedStacks = new Map<string, RightPanelSurface[]>();

  constructor(
    private readonly state: ShellModel,
    private readonly layoutData: IShellLayoutDataService,
  ) {
    super();
  }

  restore(): void {
    try {
      const parsed = this.layoutData.readRightPanelStore();
      if (!parsed) {
        return;
      }
      runInAction(() => {
        this.state.rightPanelByScope.clear();
        for (const [key, value] of Object.entries(parsed.byScope)) {
          this.state.rightPanelByScope.set(key, {
            isOpen: value.isOpen,
            activeSurfaceId: value.activeSurfaceId,
            surfaces: [...value.surfaces],
            width: clampWidth(value.width),
            maximized: value.maximized,
          });
        }
      });
    } catch {
      // Ignore corrupt persisted store and keep defaults.
    }
  }

  setScope(nextScopeKey: string): void {
    const normalized = nextScopeKey || 'global';
    if (this.state.activeScopeKey === normalized) {
      return;
    }
    runInAction(() => {
      this.state.activeScopeKey = normalized;
    });
  }

  setOpen(open: boolean): void {
    const current = this.current();
    this.writeCurrent({
      ...current,
      isOpen: open,
      maximized: open ? current.maximized : false,
    });
  }

  setWidth(width: number): void {
    const current = this.current();
    this.writeCurrent({ ...current, width: clampWidth(width) });
  }

  setMaximized(maximized: boolean): void {
    const current = this.current();
    this.writeCurrent({
      ...current,
      maximized,
      isOpen: maximized ? true : current.isOpen,
    });
  }

  toggleMaximized(): void {
    this.setMaximized(!this.current().maximized);
  }

  openSurface(surface: RightPanelSurface): void {
    const current = this.current();
    const existingIndex = current.surfaces.findIndex((item) => item.id === surface.id);
    const surfaces =
      existingIndex >= 0
        ? current.surfaces.map((item, idx) =>
            idx === existingIndex ? { ...item, ...surface } : item,
          )
        : [...current.surfaces, surface];
    this.writeCurrent({
      ...current,
      surfaces,
      activeSurfaceId: surface.id,
      isOpen: true,
    });
  }

  updateSurface(
    surfaceId: string,
    updater: (surface: RightPanelSurface) => RightPanelSurface,
  ): void {
    const current = this.current();
    const surfaces = current.surfaces.map((item) => (item.id === surfaceId ? updater(item) : item));
    this.writeCurrent({ ...current, surfaces });
  }

  activateSurface(surfaceId: string): void {
    const current = this.current();
    if (!current.surfaces.some((item) => item.id === surfaceId)) {
      return;
    }
    this.writeCurrent({ ...current, activeSurfaceId: surfaceId, isOpen: true });
  }

  closeSurface(surfaceId: string): void {
    this.closeSurfaces([surfaceId]);
  }

  closeSurfaces(surfaceIds: readonly string[]): void {
    const current = this.current();
    const targetSet = new Set(surfaceIds);
    if (targetSet.size === 0) {
      return;
    }
    const previous = current.surfaces;
    const activeIndex = current.activeSurfaceId
      ? previous.findIndex((item) => item.id === current.activeSurfaceId)
      : -1;
    const removed = previous.filter((item) => targetSet.has(item.id));
    if (removed.length === 0) {
      return;
    }
    this.pushClosed(removed);
    const remaining = previous.filter((item) => !targetSet.has(item.id));
    let activeSurfaceId = current.activeSurfaceId;
    if (remaining.length === 0) {
      activeSurfaceId = null;
    } else if (activeSurfaceId && targetSet.has(activeSurfaceId)) {
      const nextIndex = Math.min(Math.max(0, activeIndex), remaining.length - 1);
      activeSurfaceId = remaining[nextIndex]?.id ?? remaining[0]?.id ?? null;
    }
    this.writeCurrent({ ...current, surfaces: remaining, activeSurfaceId });
  }

  closeOtherSurfaces(keepId: string): void {
    const toClose = this.current()
      .surfaces.filter((item) => item.id !== keepId)
      .map((item) => item.id);
    this.closeSurfaces(toClose);
  }

  closeSurfacesToRight(pivotId: string): void {
    const current = this.current();
    const index = current.surfaces.findIndex((item) => item.id === pivotId);
    if (index < 0) {
      return;
    }
    this.closeSurfaces(current.surfaces.slice(index + 1).map((item) => item.id));
  }

  closeAllSurfaces(): void {
    this.closeSurfaces(this.current().surfaces.map((item) => item.id));
  }

  moveSurfaces(
    sourceIds: readonly string[],
    targetId: string,
    edge: 'left' | 'right' = 'left',
  ): void {
    const current = this.current();
    const movingSet = new Set(sourceIds);
    if (movingSet.size === 0 || movingSet.has(targetId)) {
      return;
    }
    const moving = current.surfaces.filter((item) => movingSet.has(item.id));
    if (moving.length === 0) {
      return;
    }
    const remaining = current.surfaces.filter((item) => !movingSet.has(item.id));
    const targetIdx = remaining.findIndex((item) => item.id === targetId);
    if (targetIdx < 0) {
      return;
    }
    const insertAt = edge === 'right' ? targetIdx + 1 : targetIdx;
    remaining.splice(insertAt, 0, ...moving);
    this.writeCurrent({ ...current, surfaces: remaining });
  }

  reopenLastClosed(): void {
    const stack = this.closedStacks.get(this.state.activeScopeKey);
    const surface = stack?.pop();
    if (!surface) {
      return;
    }
    this.openSurface(surface);
  }

  private current(): ScopedRightPanelState {
    return this.state.rightPanelByScope.get(this.state.activeScopeKey) ?? DEFAULT_RIGHT_PANEL_STATE;
  }

  private writeCurrent(next: ScopedRightPanelState): void {
    runInAction(() => {
      this.state.rightPanelByScope.set(this.state.activeScopeKey, next);
    });
    this.persist();
  }

  private pushClosed(surfaces: readonly RightPanelSurface[]): void {
    const scopeKey = this.state.activeScopeKey;
    const stack = this.closedStacks.get(scopeKey) ?? [];
    for (const surface of surfaces) {
      stack.push(surface);
    }
    if (stack.length > MAX_CLOSED_STACK) {
      stack.splice(0, stack.length - MAX_CLOSED_STACK);
    }
    this.closedStacks.set(scopeKey, stack);
  }

  private persist(): void {
    try {
      const byScope: Record<string, ShellRightPanelStoreRecord['byScope'][string]> = {};
      for (const [key, value] of this.state.rightPanelByScope.entries()) {
        byScope[key] = {
          isOpen: value.isOpen,
          activeSurfaceId: value.activeSurfaceId,
          surfaces: [...value.surfaces],
          width: value.width,
          maximized: value.maximized,
        };
      }
      const payload: ShellRightPanelStoreRecord = { version: 2, byScope };
      this.layoutData.saveRightPanelStore(payload);
    } catch {
      // Ignore storage errors in restricted environments.
    }
  }
}
