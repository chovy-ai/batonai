import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { IDaemonSubscription } from '@batonai/infra';
import type { Answer, Interaction } from '../../common/session-types';
import type { ProviderModel } from '../../provider-data/contract/provider-data.interface';

export interface DelegationOwner {
  readonly id: string;
  readonly agentId?: string;
}
export type DelegationStatus =
  | 'queued'
  | 'running'
  | 'waiting_approval'
  | 'waiting_answer'
  | 'waiting_parent'
  | 'completed'
  | 'failed'
  | 'interrupted'
  | 'cancelled';
export interface DelegationTarget {
  readonly kind: 'provider' | 'agent';
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  readonly models?: readonly ProviderModel[];
}
export interface DelegationTask {
  readonly taskId: string;
  readonly parent: DelegationOwner;
  readonly owner: DelegationOwner;
  readonly target: DelegationTarget;
  readonly title: string;
  readonly status: DelegationStatus;
  readonly rounds: number;
  readonly depth?: number;
  readonly rootSessionId?: string;
  readonly runningChildren?: number;
  readonly interaction?: Interaction;
  readonly question?: {
    readonly route: 'parent' | 'user';
    readonly note?: string;
    readonly answeredBy?: 'parent' | 'user';
  };
  readonly lastMessagePreview: string;
  readonly grantUses: number;
  readonly updatedAt: string;
}
export interface DelegationSummary {
  readonly parent: DelegationOwner;
  readonly running: number;
  readonly waiting: number;
}
export interface DelegationGrantUse {
  readonly interactionId: string;
  readonly action: 'command' | 'file_change' | 'tool';
  readonly pattern: string;
  readonly createdAt: string;
}
export class DelegationDataError extends Error {
  readonly kind = 'invalid-response';
  constructor(options?: ErrorOptions) {
    super('Invalid delegation response', options);
  }
}
export type DelegationPush =
  | { type: 'delegation_task.updated'; task: DelegationTask }
  | { type: 'invalid'; error: DelegationDataError };
/** Reads delegation state and answers interactions. Calls are independent, failures propagate and malformed pushes produce an invalid event. */
export interface IDelegationDataService extends BrandedService {
  getTasks(taskIds: readonly string[], signal?: AbortSignal): Promise<DelegationTask[]>;
  listSummaries(signal?: AbortSignal): Promise<DelegationSummary[]>;
  listTargets(signal?: AbortSignal): Promise<DelegationTarget[]>;
  listGrantUses(taskId: string, signal?: AbortSignal): Promise<DelegationGrantUse[]>;
  answerQuestion(taskId: string, interactionId: string, answer: Answer): Promise<void>;
  answerApproval(
    taskId: string,
    interactionId: string,
    status: 'approved' | 'declined',
    scope: 'once' | 'session' | 'root_session',
  ): Promise<void>;
  subscribe(receive: (push: DelegationPush) => void): IDaemonSubscription;
}
export const IDelegationDataService =
  createServiceId<IDelegationDataService>()('delegationDataService');
