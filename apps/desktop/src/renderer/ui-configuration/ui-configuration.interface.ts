import {
  type BrandedService,
  createServiceId,
  type IInstantiationService,
} from '@batonai/bedrock/di';
import type { IDisposable } from '@batonai/bedrock/dispose';
import type { ComponentType } from 'react';
import type { createMemoryRouter } from 'react-router';

export type PageParams = Readonly<Record<string, string | undefined>>;

export interface UITabScope {
  readonly persistenceKey: string;
}

export interface PageSlotProps {
  readonly tabScope: UITabScope;
  readonly pageId: string;
  readonly title: string;
  readonly icon: ComponentType;
  readonly params: PageParams;
}

export interface UIPageRegistration {
  readonly id: string;
  readonly path: string;
  readonly title: string;
  readonly icon: ComponentType;
  readonly navigation?: {
    readonly area: 'primary' | 'footer';
    readonly order: number;
  };
  readonly ownerPageId?: string;
  readonly transient?: boolean;
  readonly resolveTitle?: (
    params: PageParams,
    services: IInstantiationService,
  ) => string | undefined;
  readonly resolveIcon?: (
    params: PageParams,
    services: IInstantiationService,
  ) => ComponentType | undefined;
  /** A hold retained while the tab displays this route, including in the background. */
  readonly retain?: (
    params: PageParams,
    services: IInstantiationService,
  ) => IDisposable | undefined;
  /** Keeps a resource owned by the tab after the route is left. */
  readonly retainForTab?: (
    params: PageParams,
    services: IInstantiationService,
    tabScope: UITabScope,
  ) => IDisposable | undefined;
  /** Cleans up page data when the user closes its tab. Renderer shutdown preserves saved state. */
  readonly onCloseTab?: (
    params: PageParams,
    services: IInstantiationService,
    tabScope: UITabScope,
  ) => void;
  /** The entire page inside the application shell, including its header and scrolling regions. */
  readonly component: ComponentType<PageSlotProps>;
}

export interface UIPageTarget {
  readonly pageId: string;
  readonly params?: PageParams;
}

export interface UIConfiguration {
  readonly defaultPageId: string;
  readonly pages: readonly UIPageRegistration[];
  readonly createTab?: (services: IInstantiationService) => {
    readonly pageId: string;
    readonly params?: PageParams;
  };
}

export interface UITab {
  readonly id: string;
  readonly pageId: string;
  readonly ownerPageId: string;
  readonly params: PageParams;
  readonly title: string;
  readonly icon: ComponentType;
  readonly canGoBack: boolean;
  readonly canGoForward: boolean;
}

export interface IUIConfigurationModel {
  readonly navigation: readonly UIPageRegistration[];
  readonly tabs: readonly UITab[];
  readonly activeTabId: string | undefined;
}

export type PageRouter = ReturnType<typeof createMemoryRouter>;
export type TabStorage = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * Initializes page and slot registrations once per renderer container. Invalid registrations fail
 * startup. Navigation updates the local tab model and persists restorable histories when storage is
 * available. Unknown paths leave the current tab selected.
 */
export interface IUiConfigurationService extends BrandedService {
  readonly model: IUIConfigurationModel;
  initialize(): void;
  restoreTabs(): void;
  getPage(pageId: string): UIPageRegistration | undefined;
  getRouter(tabId: string): PageRouter | undefined;
  getTabScope(tabId: string): UITabScope | undefined;
  openPage(pageId: string, params?: PageParams): void;
  openNewTab(): boolean;
  replacePage(tabId: string, pageId: string, params?: PageParams): void;
  remapPage(tabId: string, from: UIPageTarget, to: UIPageTarget): void;
  openNativePath(path: string): void;
  openPath(path: string): void;
  navigatePage(pageId: string, params?: PageParams): void;
  navigate(path: string): void;
  selectTab(tabId: string): void;
  closeTab(tabId: string): void;
  closeOtherTabs(tabId: string): void;
  goBack(): void;
  goForward(): void;
}

export const IUiConfigurationService =
  createServiceId<IUiConfigurationService>()('uiConfigurationService');
