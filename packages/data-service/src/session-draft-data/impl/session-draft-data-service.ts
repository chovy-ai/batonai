import { Disposable } from '@batonai/bedrock/dispose';
import { IAppStorageService } from '@batonai/infra';
import type {
  ISessionDraftDataService,
  PendingSubmissionDraft,
  SessionComposerDraft,
} from '../session-draft-data.interface';
import { mapSessionDraftRecord } from './session-draft-data-mapper';

const keyPrefix = 'session-input:v1:';
export class SessionDraftDataService extends Disposable implements ISessionDraftDataService {
  static readonly deps = [IAppStorageService] as const;
  declare readonly _serviceBrand: undefined;
  constructor(private readonly storage: IAppStorageService) {
    super();
  }
  read(key: string): SessionComposerDraft | undefined {
    return this.readRecord(key).editor;
  }
  save(key: string, draft: SessionComposerDraft): void {
    this.write(key, { ...this.readRecord(key), editor: draft });
  }
  remove(key: string): void {
    this.write(key, { pending: this.readOutbox(key) });
  }
  readOutbox(key: string): readonly PendingSubmissionDraft[] {
    return this.readRecord(key).pending;
  }
  writeOutbox(
    key: string,
    pending: readonly PendingSubmissionDraft[],
    consumeEditor = false,
  ): void {
    const { editor } = this.readRecord(key);
    this.write(key, { editor: consumeEditor ? undefined : editor, pending });
  }
  private readRecord(key: string) {
    const value = this.storage.read(keyPrefix + key);
    return value === null
      ? { editor: undefined, pending: [] }
      : mapSessionDraftRecord(JSON.parse(value));
  }
  private write(
    key: string,
    record: { editor?: SessionComposerDraft; pending: readonly PendingSubmissionDraft[] },
  ): void {
    if (!record.editor && !record.pending.length) {
      this.storage.remove(keyPrefix + key);
      return;
    }
    this.storage.write(keyPrefix + key, JSON.stringify(mapSessionDraftRecord(record)));
  }
}
