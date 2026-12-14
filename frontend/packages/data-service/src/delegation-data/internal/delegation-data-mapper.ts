import type {
  DelegationGrantUse as WireGrantUse,
  DelegationOwner as WireOwner,
  DelegationSummary as WireSummary,
  DelegationTarget as WireTarget,
  DelegationTask as WireTask,
} from '@batonai/proto/daemon/v1/delegation';
import { formatTimestamp, mapInteraction } from '../../common/agent-event-mapper';
import { parse, required } from '../../common/daemon-response';
import {
  DelegationDataError,
  type DelegationGrantUse,
  type DelegationOwner,
  type DelegationSummary,
  type DelegationTarget,
  type DelegationTask,
} from '../contract/delegation-data.interface';
import { delegationStatus, grantAction, questionRoute, targetKind } from './delegation-data-schema';

export function readDelegation<T>(decode: () => T): T {
  try {
    return decode();
  } catch (cause) {
    throw new DelegationDataError({ cause });
  }
}
function mapOwner(value: WireOwner | undefined): DelegationOwner {
  const wire = required(value);
  if (!wire.id) {
    throw new DelegationDataError();
  }
  return { id: wire.id, agentId: wire.agentId || undefined };
}
export function mapTarget(wire: WireTarget): DelegationTarget {
  if (!wire.id) {
    throw new DelegationDataError();
  }
  return {
    kind: parse(targetKind, wire.kind),
    id: wire.id,
    name: wire.name,
    description: wire.description || undefined,
    models: wire.models.map((model) => ({
      id: model.id,
      name: model.name,
      description: model.description,
      isDefault: model.isDefault,
      defaultReasoningEffort: model.defaultReasoningEffort,
      reasoningEfforts: model.reasoningEfforts.map(({ id, description }) => ({ id, description })),
      serviceTiers: model.serviceTiers.map(({ id, name, description }) => ({
        id,
        name,
        description,
      })),
    })),
  };
}
export function mapTask(wire: WireTask): DelegationTask {
  if (!wire.taskId || wire.rounds < 0 || wire.grantUses < 0) {
    throw new DelegationDataError();
  }
  return {
    taskId: wire.taskId,
    parent: mapOwner(wire.parent),
    owner: mapOwner(wire.owner),
    target: mapTarget(required(wire.target)),
    title: wire.title,
    status: parse(delegationStatus, wire.status),
    rounds: wire.rounds,
    depth: wire.depth,
    rootSessionId: wire.rootSessionId || undefined,
    runningChildren: wire.runningChildren,
    interaction: wire.interaction && mapInteraction(wire.interaction),
    question: wire.question && {
      route: parse(questionRoute, wire.question.route),
      note: wire.question.note || undefined,
      answeredBy: wire.question.answeredBy
        ? parse(questionRoute, wire.question.answeredBy)
        : undefined,
    },
    lastMessagePreview: wire.lastMessagePreview,
    grantUses: wire.grantUses,
    updatedAt: formatTimestamp(wire.updatedAt),
  };
}
export function mapSummary(wire: WireSummary): DelegationSummary {
  if (wire.running < 0 || wire.waiting < 0) {
    throw new DelegationDataError();
  }
  return { parent: mapOwner(wire.parent), running: wire.running, waiting: wire.waiting };
}
export function mapGrantUse(wire: WireGrantUse): DelegationGrantUse {
  return {
    interactionId: wire.interactionId,
    action: parse(grantAction, wire.action),
    pattern: wire.pattern,
    createdAt: formatTimestamp(wire.createdAt),
  };
}
