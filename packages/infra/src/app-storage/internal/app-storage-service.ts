import { Disposable } from '@batonai/bedrock/dispose';
import type { IAppStorageService } from '../contract/app-storage.interface';

export class AppStorageService extends Disposable implements IAppStorageService {
  static readonly deps = [] as const;
  declare readonly _serviceBrand: undefined;

  read(key: string): string | null {
    return window.localStorage.getItem(`batonai:${key}`);
  }

  write(key: string, value: string): void {
    window.localStorage.setItem(`batonai:${key}`, value);
  }

  remove(key: string): void {
    window.localStorage.removeItem(`batonai:${key}`);
  }
}
