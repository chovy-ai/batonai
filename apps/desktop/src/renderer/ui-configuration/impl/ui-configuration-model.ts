import { makeAutoObservable, observable } from 'mobx';
import type { ComponentType } from 'react';
import type {
  IUIConfigurationModel,
  UIPageRegistration,
  UITab,
} from '../ui-configuration.interface';

export interface TabDescription extends Omit<UITab, 'title' | 'icon'> {
  readonly resolveTitle: () => string;
  readonly resolveIcon: () => ComponentType;
}

export class UIConfigurationModel implements IUIConfigurationModel {
  navigation: readonly UIPageRegistration[] = [];
  leaveConfirmation: string | undefined = undefined;
  entries: readonly TabDescription[] = [];
  activeTabId: string | undefined = undefined;

  constructor() {
    makeAutoObservable(this, { navigation: observable.ref, entries: observable.ref });
  }

  get tabs(): readonly UITab[] {
    return this.entries.map(({ resolveTitle, resolveIcon, ...tab }) => ({
      ...tab,
      title: resolveTitle(),
      icon: resolveIcon(),
    }));
  }
}
