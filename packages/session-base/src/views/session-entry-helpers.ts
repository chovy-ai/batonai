import type { AssistantMessageStatus, WorkItemView } from '@batonai/ui/components';
import type { ISessionModel, TimelineEntry } from '../session-base/session-base.interface';

type SessionTurnContent = ISessionModel['turns'][number];
type SessionEvent = SessionTurnContent['events'][number];
type SessionInteraction = ISessionModel['pendingInteractions'][number];
export type SessionApprovalRequest = {
  readonly tool: string;
  readonly command?: string;
  readonly cwd?: string;
  readonly paths?: readonly string[];
  readonly reason?: string;
  readonly input?: unknown;
  readonly decisions?: readonly ('once' | 'session' | 'declined')[];
};
export type SessionQuestionRequest = {
  readonly questions: readonly {
    readonly id: string;
    readonly header: string;
    readonly text: string;
    readonly options: readonly { readonly label: string; readonly description: string }[];
    readonly multiSelect: boolean;
    readonly allowOther: boolean;
    readonly secret: boolean;
  }[];
};

const WORK_KINDS = new Set([
  'reasoning',
  'command',
  'file_change',
  'tool_call',
  'image',
  'background_task',
]);

export interface ItemTimestampRange {
  readonly firstAt: string;
  readonly createdAt: string;
}

export function buildItemTimestamps(
  events?: readonly SessionEvent[],
): ReadonlyMap<string, ItemTimestampRange> {
  const map = new Map<string, ItemTimestampRange>();
  if (!events) {
    return map;
  }
  for (const event of events) {
    if (!event.itemId) {
      continue;
    }
    const existing = map.get(event.itemId);
    const firstAt = existing?.firstAt ?? event.firstAt ?? event.createdAt;
    map.set(event.itemId, { firstAt, createdAt: event.createdAt });
  }
  return map;
}

export function findWorkGroupStartedAt(
  timestamps: ReadonlyMap<string, ItemTimestampRange>,
  items: readonly { readonly itemId: string }[],
): string | undefined {
  for (const item of items) {
    const range = timestamps.get(item.itemId);
    if (range?.firstAt) {
      return range.firstAt;
    }
  }
  return undefined;
}

export function mapWorkItem(
  item: Extract<TimelineEntry, { kind: 'work_group' }>['items'][number],
  fileUrl: (fileId: string) => string,
  timestamps?: ReadonlyMap<string, ItemTimestampRange>,
): WorkItemView {
  const title =
    item.tool ??
    item.command ??
    item.changes?.[0]?.path ??
    (item.kind === 'reasoning' ? 'Reasoning' : item.kind);
  const kind = (WORK_KINDS.has(item.kind) ? item.kind : 'tool_call') as WorkItemView['kind'];
  const range = timestamps?.get(item.itemId);
  return {
    id: item.itemId,
    kind,
    status: item.status,
    title,
    text: item.text,
    command: item.command,
    cwd: item.cwd,
    output: item.output,
    exitCode: item.exitCode,
    tool: item.tool,
    server: item.server,
    input: item.input,
    result: item.result,
    error: item.error ? { code: item.error.code, msg: item.error.msg } : undefined,
    durationMs: item.durationMs,
    elapsedMs: item.elapsedMs,
    startedAt: range?.firstAt,
    createdAt: range?.createdAt,
    changesIncomplete: item.changesIncomplete,
    changes: item.changes?.map((change, index) => ({
      path: change.path,
      kind: change.kind,
      movePath: change.movePath,
      evidence: change.evidence,
      diff: change.diff,
      index,
    })),
    imageUrl: item.fileId ? fileUrl(item.fileId) : undefined,
  };
}

export function mapUserAttachments(
  files: Extract<TimelineEntry, { kind: 'user_message' }>['message']['files'],
  fileUrl: (fileId: string) => string,
) {
  return files.map((file) => {
    const isImage = file.mimeType.startsWith('image/');
    return {
      id: file.fileId,
      name: file.name,
      isImage,
      url: isImage ? fileUrl(file.fileId) : undefined,
    };
  });
}

export function resolveAssistantStatus(
  itemStatus: string,
  turnStatus?: string,
): AssistantMessageStatus {
  if (itemStatus === 'in_progress') {
    return 'in_progress';
  }
  if (turnStatus === 'interrupted') {
    return 'interrupted';
  }
  if (itemStatus === 'failed' || itemStatus === 'cancelled' || itemStatus === 'declined') {
    return itemStatus;
  }
  return 'completed';
}

function turnContainsItemId(turn: SessionTurnContent | undefined, itemId: string): boolean {
  if (!turn) {
    return false;
  }
  return turn.events.some(
    (event) =>
      event.itemId === itemId ||
      ((event.type === 'item.started' || event.type === 'item.completed') &&
        event.payload.itemId === itemId),
  );
}

export function findDockedInteraction(
  model: ISessionModel | undefined,
): SessionInteraction | undefined {
  if (!model || model.pendingInteractions.length === 0) {
    return undefined;
  }
  for (const interaction of model.pendingInteractions) {
    if (interaction.kind === 'question') {
      return interaction;
    }
    if (interaction.kind === 'approval') {
      if (!interaction.itemId) {
        return interaction;
      }
      const turn = model.turns.find((item) => item.turn.turnId === interaction.turnId);
      if (!turnContainsItemId(turn, interaction.itemId)) {
        return interaction;
      }
    }
  }
  return undefined;
}

export function summarizeResolvedInteraction(interaction: SessionInteraction): {
  summary: string;
  preview?: string;
  command?: string;
  qaList: readonly { question: string; header?: string; answers: readonly string[] }[];
} {
  if (interaction.kind === 'approval') {
    const req = interaction.request as SessionApprovalRequest;
    return {
      summary: req.tool,
      preview: req.command || req.reason,
      command: req.command,
      qaList: [],
    };
  }
  const req = interaction.request as SessionQuestionRequest;
  const answerMap = interaction.answer?.answers ?? {};
  const qaList = req.questions.map((q) => ({
    question: q.text,
    header: q.header,
    answers: answerMap[q.id] ?? [],
  }));
  const firstPreview = qaList.flatMap((item) => item.answers).join(', ');
  return {
    summary: req.questions[0]?.header || req.questions[0]?.text || 'Question',
    preview: firstPreview || undefined,
    qaList,
  };
}

export function toInteractionEntry(
  interaction: SessionInteraction | undefined,
): Extract<TimelineEntry, { kind: 'interaction' }> | undefined {
  if (!interaction) {
    return undefined;
  }
  return {
    kind: 'interaction',
    id: `interaction:${interaction.interactionId}`,
    turnId: interaction.turnId,
    interaction,
  };
}

export function buildInteractionLabels(t: (key: never) => string) {
  return {
    approval: {
      title: t('approvalTitle' as never),
      allowOnce: t('allowOnce' as never),
      allowSession: t('allowSession' as never),
      decline: t('decline' as never),
      detachedWarning: t('approvalDetached' as never),
      detailsToggle: t('approvalDetails' as never),
    },
    question: {
      title: t('questionTitle' as never),
      otherPlaceholder: t('otherPlaceholder' as never),
      secretPlaceholder: t('secretPlaceholder' as never),
      previous: t('stepPrevious' as never),
      next: t('stepNext' as never),
      submit: t('submitAnswers' as never),
      cancel: t('cancelQuestion' as never),
    },
  };
}

export function resolveErrorEntryProps(
  entry: Extract<TimelineEntry, { kind: 'error' }>,
  interruptedTitle: string,
  errorTitle: string,
): { kind: 'interrupted' | 'error'; title: string; detail?: string } {
  const interrupted = entry.id.startsWith('turn-interrupted:');
  return {
    kind: interrupted ? 'interrupted' : 'error',
    title: interrupted ? interruptedTitle : errorTitle,
    detail: interrupted ? entry.reason?.msg : (entry.reason?.msg ?? entry.item?.text),
  };
}

export const ASSISTANT_STATUS_LABEL_KEY = {
  interrupted: 'statusInterrupted',
  failed: 'statusFailed',
  cancelled: 'statusCancelled',
  declined: 'statusDeclined',
} as const;
