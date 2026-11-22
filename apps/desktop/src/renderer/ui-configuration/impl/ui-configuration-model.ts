import { makeAutoObservable, observable } from 'mobx';
import type {
  IUIConfigurationModel,
  UIPageRegistration,
  UITab,
} from '../ui-configuration.interface';

export interface TabDescription extends Omit<UITab, 'title'> {
  readonly resolveTitle: () => string;
}

export class UIConfigurationModel implements IUIConfigurationModel {
  navigation: readonly UIPageRegistration[] = [];
  entries: readonly TabDescription[] = [];
  activeTabId: string | undefined = undefined;

  constructor() {
    makeAutoObservable(this, { navigation: observable.ref, entries: observable.ref });
  }

  get tabs(): readonly UITab[] {
    return this.entries.map(({ resolveTitle, ...tab }) => ({ ...tab, title: resolveTitle() }));
  }
}
