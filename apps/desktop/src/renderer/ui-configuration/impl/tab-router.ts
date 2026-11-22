import {
  Disposable,
  type IDisposable,
  MutableDisposable,
  makeSafeDisposable,
} from '@batonai/bedrock/dispose';
import { createMemoryRouter, createPath, parsePath, type RouteObject } from 'react-router';
import type { PageParams, PageRouter } from '../ui-configuration.interface';

export interface TabHistory {
  readonly entries: readonly string[];
  readonly index: number;
  readonly persistenceKey?: string;
}

/** Owns one memory router and projects its committed history into a restorable snapshot. */
export class TabRouter extends Disposable {
  readonly router: PageRouter;
  private history: TabHistory;
  private readonly hold = this._register(new MutableDisposable<IDisposable>());
  private heldPath?: string;
  private readonly remappedPaths = new Map<string, string>();

  constructor(
    routes: RouteObject[],
    history: TabHistory,
    private readonly retain: (pageId: string, params: PageParams) => IDisposable | undefined,
    private readonly onChange: () => void,
  ) {
    super();
    this.history = history;
    this.router = createMemoryRouter(routes, {
      initialEntries: history.entries.map((path, index) => ({ ...parsePath(path), state: index })),
      initialIndex: history.index,
    });
    this._register(makeSafeDisposable(() => this.router.dispose()));
    this.retainCurrentRoute();
    this._register(
      makeSafeDisposable(
        this.router.subscribe((state) => {
          const location = state.location;
          const index: unknown = location.state;
          if (typeof index !== 'number' || !Number.isSafeInteger(index) || index < 0) {
            return;
          }
          const path = createPath(location);
          const remapped = this.remappedPaths.get(location.pathname);
          if (remapped) {
            void this.router.navigate(remapped, { replace: true, state: index });
            return;
          }
          const previous = this.history;
          if (index === previous.index && path === previous.entries[index]) {
            return;
          }
          const entries = this.updateEntries(state.historyAction, path, index);
          this.history = { entries, index };
          this.retainCurrentRoute();
          this.onChange();
        }),
      ),
    );
  }

  get snapshot(): TabHistory {
    const { entries, index } = this.history;
    return {
      entries: entries.map(
        (entry) => this.remappedPaths.get(parsePath(entry).pathname ?? '') ?? entry,
      ),
      index,
    };
  }

  get path(): string {
    return createPath(this.router.state.location);
  }

  get pageId(): string | undefined {
    return this.router.state.matches.at(-1)?.route.id;
  }

  get params(): PageParams {
    return this.router.state.matches.at(-1)?.params ?? {};
  }

  navigate(path: string, replace = false): void {
    if (path !== this.path) {
      void this.router.navigate(path, {
        replace,
        state: replace ? this.history.index : this.history.index + 1,
      });
    }
  }

  reset(path: string): void {
    this.remappedPaths.clear();
    this.history = { entries: [this.path], index: 0 };
    if (path === this.path) {
      this.onChange();
    } else {
      void this.router.navigate(path, { replace: true, state: 0 });
    }
  }

  remap(previous: string, next: string): void {
    if (
      previous === next ||
      !this.history.entries.some((entry) => parsePath(entry).pathname === previous)
    ) {
      return;
    }
    this.remappedPaths.set(previous, next);
    if (this.router.state.location.pathname === previous) {
      this.navigate(next, true);
    } else {
      this.onChange();
    }
  }

  go(delta: -1 | 1): void {
    const index = this.history.index + delta;
    if (index >= 0 && index < this.history.entries.length) {
      void this.router.navigate(delta);
    }
  }

  private retainCurrentRoute(): void {
    const match = this.router.state.matches.at(-1);
    const path = this.router.state.location.pathname;
    if (path !== this.heldPath) {
      this.hold.value = match?.route.id ? this.retain(match.route.id, match.params) : undefined;
      this.heldPath = path;
    }
  }

  private updateEntries(action: PageRouter['state']['historyAction'], path: string, index: number) {
    const { entries } = this.history;
    switch (action) {
      case 'PUSH':
        return [...entries.slice(0, index), path];
      case 'REPLACE':
        return entries.map((entry, position) => (position === index ? path : entry));
      default:
        return entries;
    }
  }
}
