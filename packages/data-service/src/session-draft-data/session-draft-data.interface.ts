import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { FileRef, PathRef, SubmitItem } from '../common/session-types';

export interface SessionComposerDraft {
  readonly text: string;
  readonly files: readonly FileRef[];
  readonly paths: readonly PathRef[];
  readonly mentions?: SubmitItem['mentions'];
  readonly quote?: string;
  readonly pastedFileIds?: readonly string[];
  /** Opaque caller-owned state; the common composer only retains and restores it. */
  readonly extra?: unknown;
  readonly queueEdit?: {
    readonly submissionId: string;
    readonly revision: number;
    readonly original: SessionComposerDraft;
    readonly item: SubmitItem;
    readonly saved?: boolean;
  };
}
/** Stores common composer drafts synchronously in the desktop profile. Failed reads or writes reach the caller without discarding the previous value. */
export interface ISessionDraftDataService extends BrandedService {
  read(key: string): SessionComposerDraft | undefined;
  save(key: string, draft: SessionComposerDraft): void;
  remove(key: string): void;
}
export const ISessionDraftDataService =
  createServiceId<ISessionDraftDataService>()('sessionDraftDataService');
