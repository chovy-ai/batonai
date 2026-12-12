import { IInstantiationService } from '@batonai/bedrock/di';
import { Disposable, DisposableStore } from '@batonai/bedrock/dispose';
import { runInAction } from 'mobx';
import { generatePath, matchRoutes, type RouteObject } from 'react-router';
import type {
  IUiConfigurationService,
  PageLeaveConfirmation,
  PageParams,
  TabStorage,
  UIConfiguration,
  UIPageRegistration,
  UIPageTarget,
  UITabScope,
} from '../ui-configuration.interface';
import { RegisteredPage } from '../views/registered-page';
import { type TabHistory, TabRouter } from './tab-router';
import { loadSavedTabs, saveTabs } from './tab-storage';
import { type TabDescription, UIConfigurationModel } from './ui-configuration-model';

interface OpenTab {
  readonly id: string;
  readonly route: TabRouter;
  readonly resources: DisposableStore;
  readonly scope: UITabScope;
  readonly onClose: () => void;
}

export class UiConfigurationService extends Disposable implements IUiConfigurationService {
  static readonly deps = [IInstantiationService] as const;
  declare readonly _serviceBrand: undefined;
  private readonly current = new UIConfigurationModel();
  readonly model: IUiConfigurationService['model'] = this.current;
  private readonly resources = this._register(new DisposableStore());
  private readonly pages = new Map<string, UIPageRegistration>();
  private routes: RouteObject[] = [];
  private tabs: OpenTab[] = [];
  private nextId = 1;
  private pendingLeave?: () => void;

  constructor(
    private readonly configuration: UIConfiguration,
    private readonly getStorage: () => TabStorage | undefined,
    private readonly services: IInstantiationService,
  ) {
    super();
  }

  initialize(): void {
    const { pages, defaultPageId } = this.configuration;
    const paths = new Set<string>();
    for (const page of pages) {
      this.registerPage(page, paths);
    }
    const fallback = this.pages.get(defaultPageId);
    if (!fallback?.navigation) {
      throw new Error(`Default page "${defaultPageId}" must have a navigation entry`);
    }
    for (const page of pages) {
      if (page.ownerPageId && !this.pages.get(page.ownerPageId)?.navigation) {
        throw new Error(`Page "${page.id}" has an unknown navigation owner "${page.ownerPageId}"`);
      }
    }

    this.routes = pages.map(({ id, path }) => ({
      id,
      path,
      caseSensitive: true,
      Component: RegisteredPage,
    }));
    runInAction(() => {
      this.current.navigation = pages
        .filter((page) => page.navigation)
        .sort((left, right) => (left.navigation?.order ?? 0) - (right.navigation?.order ?? 0));
    });
  }

  restoreTabs(): void {
    if (this.tabs.length) {
      return;
    }
    const saved = loadSavedTabs(this.getStorage, (path) => this.isRestorable(path));
    const restored = saved ? this.deduplicateRestoredTabs(saved.tabs, saved.active) : undefined;
    if (restored) {
      this.tabs = restored.tabs.map((tab) => this.createTab(tab));
      this.publish(this.tabs[restored.active]?.id);
      return;
    }
    this.openPage(this.configuration.defaultPageId);
  }

  private deduplicateRestoredTabs(
    savedTabs: readonly TabHistory[],
    savedActive: number,
  ): { readonly tabs: readonly TabHistory[]; readonly active: number } | undefined {
    const tabs: TabHistory[] = [];
    const indexByKey = new Map<string, number>();
    let active = 0;
    for (const [position, rawTab] of savedTabs.entries()) {
      const history = this.restoreHistory(rawTab);
      const currentPath = history.entries[history.index];
      const key = currentPath ? this.tabRouteKey(currentPath) : undefined;
      const existingIndex = key ? indexByKey.get(key) : undefined;
      if (existingIndex !== undefined) {
        if (position === savedActive) {
          tabs[existingIndex] = history;
          active = existingIndex;
        }
        continue;
      }
      if (key) {
        indexByKey.set(key, tabs.length);
      }
      if (position === savedActive) {
        active = tabs.length;
      }
      tabs.push(history);
    }
    return tabs.length ? { tabs, active } : undefined;
  }

  getPage(pageId: string): UIPageRegistration | undefined {
    return this.pages.get(pageId);
  }

  getRouter(tabId: string) {
    return this.tabs.find((tab) => tab.id === tabId)?.route.router;
  }

  getTabScope(tabId: string): UITabScope | undefined {
    return this.tabs.find((tab) => tab.id === tabId)?.scope;
  }

  openPage(pageId: string, params: PageParams = {}): void {
    const path = this.pagePath(pageId, params);
    if (path) {
      this.openPath(path);
    }
  }

  openNewTab(): boolean {
    const target = this.configuration.createTab?.(this.services);
    if (!target) {
      return false;
    }
    this.openPage(target.pageId, target.params);
    return true;
  }

  replacePage(tabId: string, pageId: string, params: PageParams = {}, clearHistory = false): void {
    const tab = this.tabs.find((entry) => entry.id === tabId);
    const path = this.pagePath(pageId, params);
    if (tab && path && this.match(path)) {
      const existing = this.findTab(path);
      if (existing && existing !== tab) {
        const wasActive = this.current.activeTabId === tabId;
        this.closeTab(tabId);
        if (wasActive) {
          this.selectTab(existing.id);
        }
      } else if (clearHistory) {
        tab.route.reset(path);
      } else {
        tab.route.navigate(path, true);
      }
    }
  }

  remapPage(tabId: string, from: UIPageTarget, to: UIPageTarget): void {
    const tab = this.tabs.find((entry) => entry.id === tabId);
    const previous = this.pagePath(from.pageId, from.params ?? {});
    const next = this.pagePath(to.pageId, to.params ?? {});
    if (tab && previous && next && this.match(next)) {
      tab.route.remap(previous, next);
    }
  }

  openNativePath(path: string): void {
    this.restoreTabs();
    this.openPath(path);
  }

  navigatePage(pageId: string, params: PageParams = {}): void {
    const path = this.pagePath(pageId, params);
    if (path) {
      this.navigate(path);
    }
  }

  navigateTab(tabId: string, pageId: string, params: PageParams = {}): void {
    const tab = this.tabs.find(({ id }) => id === tabId);
    const path = this.pagePath(pageId, params);
    if (tab && path && this.match(path) && tab.route.path !== path) {
      const existing = this.findTab(path);
      if (existing && existing !== tab) {
        if (this.current.activeTabId === tabId) {
          this.publish(existing.id);
        }
        return;
      }
      this.leave([this.leaveConfirmation(tab)], () => tab.route.navigate(path));
    }
  }

  private pagePath(pageId: string, params: PageParams): string | undefined {
    const page = this.pages.get(pageId);
    if (!page) {
      return undefined;
    }
    const pathParams = Object.fromEntries(
      Object.entries(params).map(([key, value]) => [key, value ?? null]),
    );
    return generatePath(page.path, pathParams);
  }

  openPath(path: string): void {
    if (!this.match(path)) {
      return;
    }
    const existing = this.findTab(path);
    if (existing) {
      this.publish(existing.id);
      return;
    }

    const index = this.tabs.findIndex((tab) => tab.id === this.current.activeTabId);
    const tab = this.createTab({ entries: [path], index: 0 });
    this.tabs.splice(index + 1, 0, tab);
    this.publish(tab.id);
  }

  navigate(path: string): void {
    if (this.match(path)) {
      const tab = this.activeTab;
      if (tab && tab.route.path !== path) {
        const existing = this.findTab(path);
        if (existing && existing !== tab) {
          this.publish(existing.id);
          return;
        }
        this.leave([this.leaveConfirmation(tab)], () => tab.route.navigate(path));
      }
    }
  }

  selectTab(tabId: string): void {
    if (tabId !== this.current.activeTabId && this.tabs.some((tab) => tab.id === tabId)) {
      this.publish(tabId);
    }
  }

  closeTab(tabId: string): void {
    const index = this.tabs.findIndex((tab) => tab.id === tabId);
    const tab = this.tabs[index];
    if (!tab || this.tabs.length === 1 || !this.canClose(tab)) {
      return;
    }
    this.leave(this.closeConfirmations(tab), () => {
      const currentIndex = this.tabs.indexOf(tab);
      if (currentIndex === -1) {
        return;
      }
      this.tabs.splice(currentIndex, 1);
      tab.onClose();
      this.resources.delete(tab.resources);
      const active =
        tabId === this.current.activeTabId
          ? (this.tabs[currentIndex - 1] ?? this.tabs[currentIndex])?.id
          : this.current.activeTabId;
      this.publish(active);
    });
  }

  closeOtherTabs(tabId: string): void {
    const target = this.tabs.find((tab) => tab.id === tabId);
    if (!target || this.tabs.length === 1) {
      return;
    }
    const others = this.tabs.filter((tab) => tab !== target);
    if (others.some((tab) => !this.canClose(tab))) {
      return;
    }
    this.leave(
      others.flatMap((tab) => this.closeConfirmations(tab)),
      () => {
        for (const tab of others) {
          tab.onClose();
          this.resources.delete(tab.resources);
        }
        const closing = new Set(others);
        this.tabs = this.tabs.filter((tab) => !closing.has(tab));
        this.publish(target.id);
      },
    );
  }

  resolveLeave(confirmed: boolean): void {
    const proceed = this.pendingLeave;
    this.pendingLeave = undefined;
    runInAction(() => {
      this.current.leaveConfirmation = undefined;
    });
    if (confirmed) {
      proceed?.();
    }
  }

  goBack(): void {
    this.go(-1);
  }

  goForward(): void {
    this.go(1);
  }

  private go(delta: -1 | 1): void {
    const tab = this.activeTab;
    if (tab?.route.snapshot.entries[tab.route.snapshot.index + delta]) {
      this.leave([this.leaveConfirmation(tab)], () => tab.route.go(delta));
    }
  }

  private leaveConfirmation(tab: OpenTab): PageLeaveConfirmation | undefined {
    return this.pages.get(tab.route.pageId ?? '')?.confirmLeave?.(tab.route.params, this.services);
  }

  private canClose(tab: OpenTab): boolean {
    return tab.route.snapshot.entries.every((path) => {
      const match = this.match(path);
      return (
        !match?.route.id ||
        (this.pages.get(match.route.id)?.canClose?.(match.params, this.services) ?? true)
      );
    });
  }

  private closeConfirmations(tab: OpenTab): readonly (PageLeaveConfirmation | undefined)[] {
    const confirmations = [...new Set(tab.route.snapshot.entries)].map((entry) => {
      const match = this.match(entry);
      return match?.route.id
        ? this.pages.get(match.route.id)?.confirmClose?.(match.params, this.services)
        : undefined;
    });
    return [this.leaveConfirmation(tab), ...confirmations];
  }

  private leave(
    confirmations: readonly (PageLeaveConfirmation | undefined)[],
    proceed: () => void,
  ): void {
    if (this.pendingLeave) {
      return;
    }
    const required = confirmations.filter((item) => item !== undefined);
    if (!required.length) {
      proceed();
      return;
    }
    const descriptions = [...new Set(required.map(({ description }) => description))];
    this.pendingLeave = () => {
      for (const { discard } of required) {
        discard?.();
      }
      proceed();
    };
    runInAction(() => {
      this.current.leaveConfirmation = descriptions.join(' ');
    });
  }

  private restoreHistory(history: TabHistory): TabHistory {
    const entries = [...history.entries];
    const entry = entries[history.index];
    if (!entry) {
      return history;
    }
    const match = this.match(entry);
    if (match?.route.id) {
      const params = this.pages.get(match.route.id)?.restoreParams?.(match.params, this.services);
      if (params) {
        entries[history.index] = this.pagePath(match.route.id, params) ?? entry;
      }
    }
    return { ...history, entries };
  }

  private get activeTab(): OpenTab | undefined {
    return this.tabs.find((tab) => tab.id === this.current.activeTabId);
  }

  private registerPage(page: UIPageRegistration, paths: Set<string>): void {
    const pattern = page.path.replace(/:[\w-]+/g, ':');
    if (this.pages.has(page.id)) {
      throw new Error(`Duplicate UI page "${page.id}"`);
    }
    if (!page.path.startsWith('/') || page.path.startsWith('//') || paths.has(pattern)) {
      throw new Error(`Invalid or duplicate UI route "${page.path}"`);
    }
    if (page.navigation && /[:*?]/.test(page.path)) {
      throw new Error(`Navigation page "${page.id}" must have a static route`);
    }
    paths.add(pattern);
    this.pages.set(page.id, page);
  }

  private match(path: string) {
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) {
      return undefined;
    }
    return matchRoutes(this.routes, path)?.at(-1);
  }

  private tabRouteKey(path: string): string | undefined {
    const match = this.match(path);
    return match ? `${match.route.id}\0${match.pathnameBase}` : undefined;
  }

  private findTab(path: string): OpenTab | undefined {
    const key = this.tabRouteKey(path);
    if (!key) {
      return undefined;
    }
    return this.tabs.find((tab) => this.tabRouteKey(tab.route.path) === key);
  }

  private isRestorable(path: string): boolean {
    const pageId = this.match(path)?.route.id;
    return Boolean(pageId && this.pages.get(pageId)?.transient !== true);
  }

  private createTab(history: TabHistory): OpenTab {
    const id = String(this.nextId++);
    const resources = this.resources.add(new DisposableStore());
    const retainedPaths = new Set<string>();
    const scope = { persistenceKey: history.persistenceKey ?? crypto.randomUUID() };
    const onClose = this.tabCloseHandlers(history, scope);
    const route = resources.add(
      new TabRouter(
        this.routes,
        history,
        (pageId, params) => {
          const page = this.pages.get(pageId);
          const path = this.pagePath(pageId, params);
          if (path && page?.onCloseTab && !onClose.has(path)) {
            onClose.set(path, () => page.onCloseTab?.(params, this.services, scope));
          }
          if (page?.retainForTab) {
            if (path && !retainedPaths.has(path)) {
              const handle = page.retainForTab(params, this.services, scope);
              if (handle) {
                retainedPaths.add(path);
                resources.add(handle);
              }
            }
          }
          return page?.retain?.(params, this.services);
        },
        () => this.publish(this.current.activeTabId),
      ),
    );
    return {
      id,
      route,
      resources,
      scope,
      onClose: () => {
        for (const clean of onClose.values()) {
          clean();
        }
      },
    };
  }

  private tabCloseHandlers(history: TabHistory, scope: UITabScope): Map<string, () => void> {
    const result = new Map<string, () => void>();
    for (const path of history.entries) {
      const match = this.match(path);
      const close = match?.route.id && this.pages.get(match.route.id)?.onCloseTab;
      if (close && match) {
        result.set(path, () => close(match.params, this.services, scope));
      }
    }
    return result;
  }

  private publish(activeTabId: string | undefined): void {
    const tabs = this.tabs.map((tab): TabDescription => {
      const pageId = tab.route.pageId ?? this.configuration.defaultPageId;
      const page = this.pages.get(pageId);
      if (!page) {
        throw new Error(`Tab "${tab.id}" has no registered page`);
      }
      const { index, entries } = tab.route.snapshot;
      const params = tab.route.params;
      return {
        id: tab.id,
        pageId,
        ownerPageId: page.ownerPageId ?? pageId,
        params,
        resolveTitle: () => page.resolveTitle?.(params, this.services) || page.title,
        resolveIcon: () => page.resolveIcon?.(params, this.services) ?? page.icon,
        canGoBack: index > 0,
        canGoForward: index < entries.length - 1,
      };
    });
    runInAction(() => {
      this.current.entries = tabs;
      this.current.activeTabId = activeTabId;
    });
    saveTabs(
      this.getStorage,
      {
        tabs: this.tabs.map(({ route, scope }) => ({
          ...route.snapshot,
          persistenceKey: scope.persistenceKey,
        })),
        active: this.tabs.findIndex((tab) => tab.id === activeTabId),
      },
      (path) => this.isRestorable(path),
    );
  }
}
