import { Disposable } from '@batonai/bedrock/dispose';
import { IDaemonStreamService, IDaemonTransportService } from '@batonai/infra';
import { DelegationService } from '@batonai/proto/daemon/v1/delegation';
import { encodeAnswer } from '../../common/agent-event-mapper';
import { decodeJson, parse, required } from '../../common/daemon-response';
import type { Answer } from '../../common/session-types';
import {
  DelegationDataError,
  type DelegationPush,
  type IDelegationDataService,
} from '../contract/delegation-data.interface';
import {
  mapGrantUse,
  mapSummary,
  mapTarget,
  mapTask,
  readDelegation,
} from './delegation-data-mapper';
import { delegationPushSchema } from './delegation-data-schema';

export class DelegationDataService extends Disposable implements IDelegationDataService {
  static readonly deps = [IDaemonTransportService, IDaemonStreamService] as const;
  declare readonly _serviceBrand: undefined;
  constructor(
    private readonly transport: IDaemonTransportService,
    private readonly stream: IDaemonStreamService,
  ) {
    super();
  }
  async getTasks(taskIds: readonly string[], signal?: AbortSignal) {
    const client = await this.transport.createClient(DelegationService);
    const data = await client.getTasks({ taskIds: [...taskIds] }, { signal });
    return readDelegation(() => required(data).tasks.map(mapTask));
  }
  async listSummaries(signal?: AbortSignal) {
    const client = await this.transport.createClient(DelegationService);
    const data = await client.listSummaries({}, { signal });
    return readDelegation(() => required(data).summaries.map(mapSummary));
  }
  async listTargets(signal?: AbortSignal) {
    const client = await this.transport.createClient(DelegationService);
    const data = await client.listTargets({}, { signal });
    return readDelegation(() => required(data).targets.map(mapTarget));
  }
  async listGrantUses(taskId: string, signal?: AbortSignal) {
    const client = await this.transport.createClient(DelegationService);
    const data = await client.listGrantUses({ taskId }, { signal });
    return readDelegation(() => required(data).uses.map(mapGrantUse));
  }
  async answerQuestion(taskId: string, interactionId: string, answer: Answer) {
    const client = await this.transport.createClient(DelegationService);
    await client.answerQuestion({ taskId, interactionId, answers: encodeAnswer(answer) });
  }
  async answerApproval(
    taskId: string,
    interactionId: string,
    status: 'approved' | 'declined',
    scope: 'once' | 'session' | 'root_session',
  ) {
    const client = await this.transport.createClient(DelegationService);
    await client.answerApproval({ taskId, interactionId, status, scope });
  }
  subscribe(receive: (push: DelegationPush) => void) {
    return this.stream.subscribe('delegation', ({ payload }) => {
      let push: DelegationPush;
      try {
        push = readDelegation(() => parse(delegationPushSchema, decodeJson(payload)));
      } catch (cause) {
        push = {
          type: 'invalid',
          error: cause instanceof DelegationDataError ? cause : new DelegationDataError({ cause }),
        };
      }
      receive(push);
    });
  }
}
