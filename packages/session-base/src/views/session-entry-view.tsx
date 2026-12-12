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
import { ISessionBaseService, type TimelineEntry } from '../session-base/session-base.interface';
import { sessionBaseMessages } from './session-base-i18n';
import { SessionInteractionCard } from './session-interaction-card';

export interface SessionEntryViewProps {
  readonly sessionKey: string;
  readonly entry: TimelineEntry;
  readonly highlighted: boolean;
  readonly isLatest?: boolean;
  readonly onOpenLink?: (href: string, isFile: boolean) => void;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
  readonly onInspectSubagent?: (id: string) => void;
  readonly onForkTurn?: (turnId: string) => void;
}

function formatShortTime(iso?: string): string | undefined {
  if (!iso) {
    return undefined;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return undefined;
  }
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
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
  isLatest = false,
  onOpenLink,
  onPreviewImage,
  onInspectSubagent,
  onForkTurn,
}: SessionEntryViewProps) {
  const sessionBase = useService(ISessionBaseService);
  const t = useTranslator(sessionBaseMessages);

  const handleQuote = usePersistCallback((text: string) => sessionBase.setQuote(sessionKey, text));
  const handleFork = usePersistCallback(() => onForkTurn?.(entry.turnId));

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
        copiedLabel={t('copied')}
        expandLabel={t('showMore')}
        collapseLabel={t('showLess')}
        timestamp={formatShortTime(entry.message.createdAt)}
        highlighted={highlighted}
        onPreviewImage={onPreviewImage}
      />
    );
  }

  if (entry.kind === 'assistant_text') {
    const turn = sessionBase
      .session(sessionKey)
      ?.turns.find((item) => item.turn.turnId === entry.turnId)?.turn;
    return (
      <AssistantMessageRow
        text={entry.item.text ?? ''}
        streaming={entry.item.status === 'in_progress'}
        highlighted={highlighted}
        alwaysShowMeta={isLatest}
        timestamp={formatShortTime(turn?.completedAt ?? turn?.startedAt)}
        copyLabel={t('copy')}
        copiedLabel={t('copied')}
        quoteLabel={t('quote')}
        forkLabel={t('forkFromHere')}
        wrapLabel={t('toggleWrap')}
        onQuote={handleQuote}
        onFork={onForkTurn ? handleFork : undefined}
        onOpenLink={onOpenLink}
        onPreviewImage={onPreviewImage}
      />
    );
  }

  if (entry.kind === 'work_group') {
    const mapped = entry.items.map((item) => mapWorkItem(item, (id) => sessionBase.fileUrl(id)));
    const turn = sessionBase
      .session(sessionKey)
      ?.turns.find((item) => item.turn.turnId === entry.turnId)?.turn;
    return (
      <WorkActivityGroup
        summary={t('stepsCount', { count: mapped.length })}
        status={entry.status}
        startedAt={turn?.startedAt}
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

  return <SessionInteractionCard sessionKey={sessionKey} entry={entry} />;
});
