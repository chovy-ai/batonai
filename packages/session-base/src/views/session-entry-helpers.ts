import type { AssistantMessageStatus, WorkItemView } from '@batonai/ui/components';
import type { TimelineEntry } from '../session-base/session-base.interface';

const WORK_KINDS = new Set([
  'reasoning',
  'command',
  'file_change',
  'tool_call',
  'image',
  'background_task',
]);

export function mapWorkItem(
  item: Extract<TimelineEntry, { kind: 'work_group' }>['items'][number],
  fileUrl: (fileId: string) => string,
): WorkItemView {
  const title =
    item.tool ??
    item.command ??
    item.changes?.[0]?.path ??
    (item.kind === 'reasoning' ? 'Reasoning' : item.kind);
  const kind = (WORK_KINDS.has(item.kind) ? item.kind : 'tool_call') as WorkItemView['kind'];
  return {
    id: item.itemId,
    kind,
    status: item.status,
    title,
    text: item.text,
    command: item.command,
    output: item.output,
    exitCode: item.exitCode,
    tool: item.tool,
    input: item.input,
    changes: item.changes?.map((c) => ({ path: c.path, kind: c.kind, diff: c.diff })),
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

export const ASSISTANT_STATUS_LABEL_KEY = {
  interrupted: 'statusInterrupted',
  failed: 'statusFailed',
  cancelled: 'statusCancelled',
  declined: 'statusDeclined',
} as const;
