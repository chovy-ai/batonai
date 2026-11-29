import { Disposable } from '@batonai/bedrock/dispose';
import { IAppStorageService } from '@batonai/infra';
import type {
  ISessionDraftDataService,
  SessionComposerDraft,
} from '../session-draft-data.interface';
import { mapSessionDraftData } from './session-draft-data-mapper';

const keyPrefix = 'session-input:v1:';
export class SessionDraftDataService extends Disposable implements ISessionDraftDataService {
  static readonly deps = [IAppStorageService] as const;
  declare readonly _serviceBrand: undefined;
  constructor(private readonly storage: IAppStorageService) {
    super();
  }
  read(key: string): SessionComposerDraft | undefined {
    const value = this.storage.read(keyPrefix + key);
    return value === null ? undefined : mapSessionDraftData(JSON.parse(value));
  }
  save(key: string, draft: SessionComposerDraft): void {
    const value = mapSessionDraftData(draft);
    this.storage.write(keyPrefix + key, JSON.stringify(value));
  }
  remove(key: string): void {
    this.storage.remove(keyPrefix + key);
  }
}
