import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  AssistantMessageRow,
  SubagentRow,
  SystemEventRow,
  UserMessageBubble,
  WorkActivityGroup,
  type WorkItemView,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { ISessionBaseService, type TimelineEntry } from '../session-base/session-base.interface';
import { sessionBaseMessages } from './session-base-i18n';

export interface SessionEntryViewProps {
  readonly sessionKey: string;
  readonly entry: TimelineEntry;
  readonly highlighted: boolean;
  readonly onOpenLink?: (href: string, isFile: boolean) => void;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
  readonly onInspectSubagent?: (id: string) => void;
  readonly renderInteraction?: (
    entry: Extract<TimelineEntry, { kind: 'interaction' }>,
  ) => ReactNode;
}

function mapWorkItem(
  item: Extract<TimelineEntry, { kind: 'work_group' }>['items'][number],
  fileUrl: (fileId: string) => string,
): WorkItemView {
  const title =
    item.tool ??
    item.command ??
    (item.changes?.[0]?.path ? item.changes[0].path : undefined) ??
    (item.kind === 'reasoning' ? 'Reasoning' : item.kind);
  const workKind: WorkItemView['kind'] =
    item.kind === 'reasoning' ||
    item.kind === 'command' ||
    item.kind === 'file_change' ||
    item.kind === 'tool_call' ||
    item.kind === 'image' ||
    item.kind === 'background_task'
      ? item.kind
      : 'tool_call';
  return {
    id: item.itemId,
    kind: workKind,
    status: item.status,
    title,
    text: item.text,
    command: item.command,
    output: item.output,
    exitCode: item.exitCode,
    tool: item.tool,
    input: item.input,
    changes: item.changes?.map((change) => ({
      path: change.path,
      kind: change.kind,
      diff: change.diff,
    })),
    imageUrl: item.fileId ? fileUrl(item.fileId) : undefined,
  };
}

export const SessionEntryView = observer(function SessionEntryView({
  sessionKey,
  entry,
  highlighted,
  onOpenLink,
  onPreviewImage,
  onInspectSubagent,
  renderInteraction,
}: SessionEntryViewProps) {
  const sessionBase = useService(ISessionBaseService);
  const t = useTranslator(sessionBaseMessages);

  const handleQuote = usePersistCallback((text: string) => {
    sessionBase.setQuote(sessionKey, text);
  });

  if (entry.kind === 'user_message') {
    const attachments = entry.message.files.map((file) => ({
      id: file.fileId,
      name: file.name,
      isImage: file.mimeType.startsWith('image/'),
      url: file.mimeType.startsWith('image/') ? sessionBase.fileUrl(file.fileId) : undefined,
    }));
    return (
      <UserMessageBubble
        text={entry.message.text}
        attachments={attachments}
        paths={entry.message.paths}
        steered={entry.message.steered}
        steeredLabel={t('steered')}
        copyLabel={t('copy')}
        highlighted={highlighted}
        onPreviewImage={onPreviewImage}
      />
    );
  }

  if (entry.kind === 'assistant_text') {
    return (
      <AssistantMessageRow
        text={entry.item.text ?? ''}
        streaming={entry.item.status === 'in_progress'}
        highlighted={highlighted}
        copyLabel={t('copy')}
        copiedLabel={t('copied')}
        quoteLabel={t('quote')}
        onQuote={handleQuote}
        onOpenLink={onOpenLink}
        onPreviewImage={onPreviewImage}
      />
    );
  }

  if (entry.kind === 'work_group') {
    const mapped = entry.items.map((item) => mapWorkItem(item, (id) => sessionBase.fileUrl(id)));
    return (
      <WorkActivityGroup
        summary={t('stepsCount', { count: mapped.length })}
        status={entry.status}
        items={mapped}
        highlighted={highlighted}
        onPreviewImage={onPreviewImage}
      />
    );
  }

  if (entry.kind === 'delegation') {
    return (
      <SubagentRow
        id={entry.item.sessionId ?? entry.item.itemId}
        title={entry.item.text || entry.item.provider || 'Subagent'}
        provider={entry.item.provider}
        status={entry.item.status}
        inspectLabel={t('inspectSubagent')}
        highlighted={highlighted}
        onInspect={onInspectSubagent}
      />
    );
  }

  if (entry.kind === 'compaction') {
    return (
      <SystemEventRow
        kind="compaction"
        title={t('compactedTitle')}
        detail={entry.item.text}
        highlighted={highlighted}
      />
    );
  }

  if (entry.kind === 'error') {
    return (
      <SystemEventRow
        kind="error"
        title={t('errorTitle')}
        detail={entry.reason?.msg ?? entry.item?.text}
        highlighted={highlighted}
      />
    );
  }

  return renderInteraction ? renderInteraction(entry) : null;
});
