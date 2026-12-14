import type { IAppStorageService } from '@batonai/infra';
import type { RightPanelSurface } from '../contract/shell.interface';
import {
  DEFAULT_RIGHT_PANEL_WIDTH,
  MAX_RIGHT_PANEL_WIDTH,
  MIN_RIGHT_PANEL_WIDTH,
} from './shell-model';

export type { RightPanelSurface };

export interface ScopedRightPanelState {
  isOpen: boolean;
  activeSurfaceId: string | null;
  surfaces: RightPanelSurface[];
  width: number;
  maximized: boolean;
}

interface PersistedRightPanelV2 {
  version: 2;
  byScope: Record<string, ScopedRightPanelState>;
}

const STORAGE_KEY = 'batonai.rightPanel.v2';
const MAX_CLOSED_STACK = 20;

function clampWidth(width: number): number {
  if (!Number.isFinite(width)) {
    return DEFAULT_RIGHT_PANEL_WIDTH;
  }
  return Math.max(MIN_RIGHT_PANEL_WIDTH, Math.min(MAX_RIGHT_PANEL_WIDTH, Math.round(width)));
}

function createDefaultScopeState(): ScopedRightPanelState {
  return {
    isOpen: false,
    activeSurfaceId: null,
    surfaces: [],
    width: DEFAULT_RIGHT_PANEL_WIDTH,
    maximized: false,
  };
}

function isValidSurface(candidate: unknown): candidate is RightPanelSurface {
  if (!candidate || typeof candidate !== 'object') {
    return false;
  }
  const obj = candidate as Record<string, unknown>;
  if (typeof obj.id !== 'string' || typeof obj.kind !== 'string') {
    return false;
  }
  switch (obj.kind) {
    case 'subtasks':
    case 'diff':
    case 'files':
      return obj.id === obj.kind;
    case 'file':
      return typeof obj.path === 'string' && obj.id.startsWith('file:');
    case 'preview':
      return obj.id.startsWith('preview:');
    case 'thread':
      return (
        obj.id.startsWith('thread:') &&
        typeof obj.targetId === 'string' &&
        (obj.threadKind === 'subtask' || obj.threadKind === 'side-chat')
      );
    default:
      return false;
  }
}

export class RightPanelStore {
  private scopeKey = 'global';
  private readonly byScope = new Map<string, ScopedRightPanelState>();
  private readonly closedStacks = new Map<string, RightPanelSurface[]>();

  constructor(private readonly storage: IAppStorageService) {}

  get activeScopeKey(): string {
    return this.scopeKey;
  }

  get current(): ScopedRightPanelState {
    let state = this.byScope.get(this.scopeKey);
    if (!state) {
      state = createDefaultScopeState();
      this.byScope.set(this.scopeKey, state);
    }
    return state;
  }

  restore(): void {
    try {
      const raw = this.storage.read(STORAGE_KEY);
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw) as Partial<PersistedRightPanelV2>;
      if (parsed.version !== 2 || !parsed.byScope || typeof parsed.byScope !== 'object') {
        return;
      }
      this.byScope.clear();
      for (const [key, value] of Object.entries(parsed.byScope)) {
        if (!value || typeof value !== 'object') {
          continue;
        }
        const surfaces = Array.isArray(value.surfaces) ? value.surfaces.filter(isValidSurface) : [];
        const activeSurfaceId =
          typeof value.activeSurfaceId === 'string' &&
          surfaces.some((s) => s.id === value.activeSurfaceId)
            ? value.activeSurfaceId
            : (surfaces[0]?.id ?? null);
        this.byScope.set(key, {
          isOpen: Boolean(value.isOpen),
          activeSurfaceId,
          surfaces,
          width: clampWidth(
            typeof value.width === 'number' ? value.width : DEFAULT_RIGHT_PANEL_WIDTH,
          ),
          maximized: Boolean(value.maximized),
        });
      }
    } catch {
      // Ignore corrupt persisted store and keep defaults.
    }
  }

  setScope(nextScopeKey: string): ScopedRightPanelState {
    this.scopeKey = nextScopeKey || 'global';
    return this.current;
  }

  setOpen(open: boolean): ScopedRightPanelState {
    const state = this.current;
    state.isOpen = open;
    if (!open) {
      state.maximized = false;
    }
    this.persist();
    return state;
  }

  setWidth(width: number): ScopedRightPanelState {
    const state = this.current;
    state.width = clampWidth(width);
    this.persist();
    return state;
  }

  setMaximized(maximized: boolean): ScopedRightPanelState {
    const state = this.current;
    state.maximized = maximized;
    if (maximized) {
      state.isOpen = true;
    }
    this.persist();
    return state;
  }

  toggleMaximized(): ScopedRightPanelState {
    return this.setMaximized(!this.current.maximized);
  }

  openSurface(surface: RightPanelSurface): ScopedRightPanelState {
    const state = this.current;
    const existingIndex = state.surfaces.findIndex((item) => item.id === surface.id);
    if (existingIndex >= 0) {
      state.surfaces = state.surfaces.map((item, idx) =>
        idx === existingIndex ? { ...item, ...surface } : item,
      );
    } else {
      state.surfaces = [...state.surfaces, surface];
    }
    state.activeSurfaceId = surface.id;
    state.isOpen = true;
    this.persist();
    return state;
  }

  updateSurface(
    surfaceId: string,
    updater: (surface: RightPanelSurface) => RightPanelSurface,
  ): ScopedRightPanelState {
    const state = this.current;
    state.surfaces = state.surfaces.map((item) => (item.id === surfaceId ? updater(item) : item));
    this.persist();
    return state;
  }

  activateSurface(surfaceId: string): ScopedRightPanelState {
    const state = this.current;
    if (state.surfaces.some((item) => item.id === surfaceId)) {
      state.activeSurfaceId = surfaceId;
      state.isOpen = true;
      this.persist();
    }
    return state;
  }

  closeSurface(surfaceId: string): ScopedRightPanelState {
    return this.closeSurfaces([surfaceId]);
  }

  closeSurfaces(surfaceIds: readonly string[]): ScopedRightPanelState {
    const state = this.current;
    const targetSet = new Set(surfaceIds);
    if (targetSet.size === 0) {
      return state;
    }
    const previous = state.surfaces;
    const activeIndex = state.activeSurfaceId
      ? previous.findIndex((item) => item.id === state.activeSurfaceId)
      : -1;
    const removed = previous.filter((item) => targetSet.has(item.id));
    if (removed.length === 0) {
      return state;
    }
    this.pushClosed(removed);
    const remaining = previous.filter((item) => !targetSet.has(item.id));
    state.surfaces = remaining;
    if (remaining.length === 0) {
      state.activeSurfaceId = null;
    } else if (state.activeSurfaceId && targetSet.has(state.activeSurfaceId)) {
      const nextIndex = Math.min(Math.max(0, activeIndex), remaining.length - 1);
      state.activeSurfaceId = remaining[nextIndex]?.id ?? remaining[0]?.id ?? null;
    }
    this.persist();
    return state;
  }

  closeOtherSurfaces(keepId: string): ScopedRightPanelState {
    const toClose = this.current.surfaces
      .filter((item) => item.id !== keepId)
      .map((item) => item.id);
    return this.closeSurfaces(toClose);
  }

  closeSurfacesToRight(pivotId: string): ScopedRightPanelState {
    const index = this.current.surfaces.findIndex((item) => item.id === pivotId);
    if (index < 0) {
      return this.current;
    }
    const toClose = this.current.surfaces.slice(index + 1).map((item) => item.id);
    return this.closeSurfaces(toClose);
  }

  closeAllSurfaces(): ScopedRightPanelState {
    const toClose = this.current.surfaces.map((item) => item.id);
    return this.closeSurfaces(toClose);
  }

  moveSurfaces(
    sourceIds: readonly string[],
    targetId: string,
    edge: 'left' | 'right' = 'left',
  ): ScopedRightPanelState {
    const state = this.current;
    const movingSet = new Set(sourceIds);
    if (movingSet.size === 0 || movingSet.has(targetId)) {
      return state;
    }
    const moving = state.surfaces.filter((item) => movingSet.has(item.id));
    if (moving.length === 0) {
      return state;
    }
    const remaining = state.surfaces.filter((item) => !movingSet.has(item.id));
    const targetIdx = remaining.findIndex((item) => item.id === targetId);
    if (targetIdx < 0) {
      return state;
    }
    const insertAt = edge === 'right' ? targetIdx + 1 : targetIdx;
    remaining.splice(insertAt, 0, ...moving);
    state.surfaces = remaining;
    this.persist();
    return state;
  }

  reopenLastClosed(): ScopedRightPanelState {
    const stack = this.closedStacks.get(this.scopeKey);
    const surface = stack?.pop();
    if (!surface) {
      return this.current;
    }
    return this.openSurface(surface);
  }

  private pushClosed(surfaces: readonly RightPanelSurface[]): void {
    const stack = this.closedStacks.get(this.scopeKey) ?? [];
    for (const surface of surfaces) {
      stack.push(surface);
    }
    if (stack.length > MAX_CLOSED_STACK) {
      stack.splice(0, stack.length - MAX_CLOSED_STACK);
    }
    this.closedStacks.set(this.scopeKey, stack);
  }

  private persist(): void {
    try {
      const byScope: Record<string, ScopedRightPanelState> = {};
      for (const [key, value] of this.byScope.entries()) {
        byScope[key] = value;
      }
      const payload: PersistedRightPanelV2 = { version: 2, byScope };
      this.storage.write(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors in restricted environments.
    }
  }
}
