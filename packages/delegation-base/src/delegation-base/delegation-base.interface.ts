import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { IDisposable } from '@batonai/bedrock/dispose';
import type { Event } from '@batonai/bedrock/event';
import type {
  Answer,
  DelegationGrantUse,
  DelegationOwner,
  DelegationSummary,
  DelegationTarget,
  DelegationTask,
  SubmitItem,
} from '@batonai/data-service';
import type { ISessionSource, SessionComposerStore, SessionSlots } from '@batonai/session-base';

export type {
  Answer,
  DelegationOwner,
  DelegationTarget,
  DelegationTask,
} from '@batonai/data-service';
export interface DelegationOwnerRegistration {
  source(owner: DelegationOwner): ISessionSource;
  readonly slots?: SessionSlots;
  readonly drafts?: SessionComposerStore;
}
export interface DelegationPending {
  readonly busy: boolean;
  readonly error?: string;
}
/** Owns delegation state and owner registrations. start subscribes; holds batch reads. Commands retain failures for retry. */
export interface IDelegationBaseService extends BrandedService {
  readonly onOpenTask: Event<[taskId: string]>;
  requestOpenTask(taskId: string): void;
  start(): void;
  task(taskId: string): DelegationTask | undefined;
  taskOf(sessionKey: string, itemId: string): string | undefined;
  titleOf(sessionKey: string, itemId: string): string;
  isCompact(sessionKey: string, itemId: string): boolean;
  hold(taskId: string): IDisposable;
  summary(parent: DelegationOwner): DelegationSummary | undefined;
  answerQuestion(taskId: string, interactionId: string, answer: Answer): void;
  answerApproval(
    taskId: string,
    interactionId: string,
    status: 'approved' | 'declined',
    scope: 'once' | 'session' | 'parent_session',
  ): void;
  pending(taskId: string): DelegationPending;
  grantUse(taskId: string, interactionId: string): DelegationGrantUse | undefined;
  registerOwner(kind: string, owner: DelegationOwnerRegistration): IDisposable;
  openTask(taskId: string): { readonly sessionKey: string } & IDisposable;
  readonly targets: readonly DelegationTarget[];
  readonly error?: string;
  selectMention(composerKey: string, targetId: string, text: string): void;
  mentions(composerKey: string): NonNullable<SubmitItem['mentions']>;
  addMention(composerKey: string, target: DelegationTarget): void;
  takeMentions(composerKey: string, text: string): SubmitItem['mentions'];
}
export const IDelegationBaseService =
  createServiceId<IDelegationBaseService>()('delegationBaseService');
