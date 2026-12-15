import type {
  AssistantMessageStatus,
  SubagentGroupItem,
  SubagentRowStatus,
  WorkItemView,
} from '@batonai/ui/components';
import type {
  DelegationStatus,
  DelegationTask,
  ISessionModel,
  TimelineEntry,
} from '../conversation';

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
  readonly seq?: number;
}

export function buildItemTimestamps(
  events?: readonly SessionEvent[],
): ReadonlyMap<string, ItemTimestampRange> {
  const map = new Map<string, ItemTimestampRange>();
  if (!events) {
    return map;
  }
  for (const event of events) {
    const itemId =
      event.itemId ||
      (event.type === 'item.started' || event.type === 'item.completed'
        ? event.payload.itemId
        : '');
    if (!itemId) {
      continue;
    }
    const existing = map.get(itemId);
    const firstAt = existing?.firstAt ?? event.firstAt ?? event.createdAt;
    map.set(itemId, { firstAt, createdAt: event.createdAt, seq: event.seq });
  }
  return map;
}

export function findItemEventSeq(
  turns: readonly SessionTurnContent[],
  itemId: string,
): number | undefined {
  for (const turn of turns) {
    const range = buildItemTimestamps(turn.events).get(itemId);
    if (range?.seq !== undefined) {
      return range.seq;
    }
  }
  return undefined;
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
  loadedDiffs?: Readonly<Record<string, string>>,
): WorkItemView {
  const title =
    item.tool ??
    item.command ??
    item.changes?.[0]?.path ??
    (item.kind === 'reasoning' ? 'Reasoning' : item.kind);
  const kind = (WORK_KINDS.has(item.kind) ? item.kind : 'tool_call') as WorkItemView['kind'];
  const range = timestamps?.get(item.itemId);
  const changes = item.changes?.map((change, index) => {
    const loaded = loadedDiffs?.[`${item.itemId}:${index}`];
    return {
      path: change.path,
      kind: change.kind,
      movePath: change.movePath,
      evidence: change.evidence,
      diff: loaded ?? change.diff,
      index,
    };
  });
  const allDiffsLoaded = Boolean(
    changes?.length &&
      changes.every((change, index) => {
        const key = `${item.itemId}:${index}`;
        return Boolean(change.diff) || Boolean(loadedDiffs && key in loadedDiffs);
      }),
  );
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
    changesIncomplete: allDiffsLoaded ? false : item.changesIncomplete,
    changes,
    imageUrl: item.fileId ? fileUrl(item.fileId) : undefined,
  };
}

function toSubagentRowStatus(
  taskStatus: DelegationStatus | undefined,
  fallback: Extract<TimelineEntry, { kind: 'delegation' }>['item']['status'],
): SubagentRowStatus {
  if (!taskStatus) {
    return fallback;
  }
  return taskStatus === 'interrupted' ? 'cancelled' : taskStatus;
}

export function mapSubagentItem(
  item: Extract<TimelineEntry, { kind: 'delegation' }>['item'],
  timestamps: ReadonlyMap<string, ItemTimestampRange>,
  subtasks?: readonly DelegationTask[],
): SubagentGroupItem {
  const range = timestamps.get(item.itemId);
  const task = subtasks?.find(
    (candidate) =>
      (item.sessionId &&
        (candidate.taskId === item.sessionId || candidate.owner.id === item.sessionId)) ||
      (item.owner?.id && candidate.owner.id === item.owner.id),
  );
  return {
    id: task?.owner.id ?? item.owner?.id ?? item.sessionId ?? item.itemId,
    title: task?.title || item.text || task?.target.name || item.provider || 'Subagent',
    provider: item.provider ?? task?.target.id ?? task?.target.name,
    status: toSubagentRowStatus(task?.status, item.status),
    lastMessagePreview: task?.lastMessagePreview || undefined,
    rounds: task?.rounds,
    startedAt: range?.firstAt,
    durationMs: item.durationMs ?? item.elapsedMs,
  };
}

export function resolveUserMessageDisplay(
  model: ISessionModel | undefined,
  message: Extract<TimelineEntry, { kind: 'user_message' }>['message'],
) {
  const key = message.submissionId || message.messageId;
  const citations = model?.messageCitations[key];
  const hasDisplayText = Boolean(model && key in model.messageDisplayText);
  const text = hasDisplayText ? (model?.messageDisplayText[key] ?? '') : message.text;
  return { citations, text };
}

export function mapUserAttachments(
  attachments: Extract<TimelineEntry, { kind: 'user_message' }>['message']['attachments'],
  attachmentUrl: (resourceId: string) => string | undefined,
) {
  return attachments.map((attachment) => ({
    id: attachment.resourceId,
    name: attachment.name,
    isImage: attachment.mimeType.startsWith('image/'),
    url: attachmentUrl(attachment.resourceId),
    sizeBytes: attachment.size,
  }));
}

function resolveAssistantStatus(itemStatus: string, turnStatus?: string): AssistantMessageStatus {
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
    const rawPreview = req.command || req.reason;
    return {
      summary: req.tool,
      preview: rawPreview && rawPreview !== req.tool ? rawPreview : undefined,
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

export function buildEntryLabels(t: (key: never) => string) {
  const tr = t as unknown as (key: string) => string;
  return {
    user: {
      steeredLabel: tr('steered'),
      steeredTooltip: tr('steeredTooltip'),
      copyLabel: tr('copy'),
      copiedLabel: tr('copied'),
      expandLabel: tr('showMore'),
      collapseLabel: tr('showLess'),
    },
    assistant: {
      emptyResponseLabel: tr('emptyResponse'),
      copyLabel: tr('copy'),
      copiedLabel: tr('copied'),
      quoteLabel: tr('quote'),
      forkLabel: tr('forkFromHere'),
      wrapLabel: tr('toggleWrap'),
    },
  };
}

export function buildQuoteCitation(itemId: string, text: string) {
  const trimmed = text.trim();
  return {
    id: `reply-${itemId}`,
    messageId: itemId,
    text: trimmed.slice(0, 300),
    start: 0,
    end: Math.min(trimmed.length, 300),
    prefix: '',
    suffix: '',
  };
}

export function resolveAssistantMeta(
  itemStatus: string,
  turn: SessionTurnContent['turn'] | undefined,
  t: (key: never) => string,
) {
  const status = resolveAssistantStatus(itemStatus, turn?.status);
  const statusKey =
    status in ASSISTANT_STATUS_LABEL_KEY
      ? ASSISTANT_STATUS_LABEL_KEY[status as keyof typeof ASSISTANT_STATUS_LABEL_KEY]
      : undefined;
  const ts = turn?.completedAt ?? turn?.startedAt;
  return {
    status,
    statusLabel: statusKey ? t(statusKey as never) : undefined,
    ts,
  };
}

const ASSISTANT_STATUS_LABEL_KEY = {
  interrupted: 'statusInterrupted',
  failed: 'statusFailed',
  cancelled: 'statusCancelled',
  declined: 'statusDeclined',
} as const;

export type SessionToolCallVisibility = 'show_all' | 'hide_successful' | 'hide_all' | 'zen';

export function filterWorkGroupItems<T extends { readonly status: string }>(
  items: readonly T[],
  visibility: SessionToolCallVisibility = 'show_all',
): readonly T[] {
  if (visibility === 'show_all') {
    return items;
  }
  if (visibility === 'hide_all') {
    return [];
  }
  if (visibility === 'zen') {
    return items.filter(
      (item) =>
        item.status === 'failed' || item.status === 'declined' || item.status === 'cancelled',
    );
  }
  return items.filter((item) => item.status !== 'completed');
}
