import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  type AssistantCitation,
  AssistantMessageRow,
  formatDayAwareTime,
  formatFullTimestamp,
  SubagentRow,
  SystemEventRow,
  UserMessageBubble,
  WorkActivityGroup,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { ISessionBaseService, type TimelineEntry } from '../session-base/session-base.interface';
import { sessionBaseMessages } from './session-base-i18n';
import {
  ASSISTANT_STATUS_LABEL_KEY,
  buildItemTimestamps,
  findWorkGroupStartedAt,
  mapUserAttachments,
  mapWorkItem,
  resolveAssistantStatus,
  resolveErrorEntryProps,
} from './session-entry-helpers';
import { SessionInteractionCard } from './session-interaction-card';

export interface SessionEntryViewProps {
  readonly sessionKey: string;
  readonly entry: TimelineEntry;
  readonly highlighted: boolean;
  readonly isLatest?: boolean;
  readonly onOpenLink?: (href: string, isFile: boolean) => void;
  readonly onPreviewImage?: (src: string, alt?: string, index?: number) => void;
  readonly onInspectSubagent?: (id: string) => void;
  readonly onForkTurn?: (turnId: string) => void;
  readonly onJumpToCitation?: (citation: AssistantCitation) => void;
  readonly resolveWorkspaceImage?: (src: string) => Promise<string | undefined>;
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
  onJumpToCitation,
  resolveWorkspaceImage,
}: SessionEntryViewProps) {
  const sessionBase = useService(ISessionBaseService);
  const t = useTranslator(sessionBaseMessages);
  const model = sessionBase.session(sessionKey);
  const fileUrl = usePersistCallback((fileId: string) => sessionBase.fileUrl(fileId));

  const handleQuote = usePersistCallback((text: string) => {
    if (entry.kind !== 'assistant_text') {
      sessionBase.setQuote(sessionKey, text.slice(0, 240));
      return;
    }
    const trimmed = text.trim();
    sessionBase.addCitation(sessionKey, {
      id: `reply-${entry.item.itemId}`,
      messageId: entry.item.itemId,
      text: trimmed.slice(0, 300),
      start: 0,
      end: Math.min(trimmed.length, 300),
      prefix: '',
      suffix: '',
    });
  });
  const handleFork = usePersistCallback(() => onForkTurn?.(entry.turnId));
  const turnContent = model?.turns.find((item) => item.turn.turnId === entry.turnId);

  switch (entry.kind) {
    case 'user_message':
      return (
        <UserMessageBubble
          text={entry.message.text}
          attachments={mapUserAttachments(entry.message.files, fileUrl)}
          paths={entry.message.paths}
          citations={model?.messageCitations[entry.message.submissionId]}
          cwd={model?.cwd}
          steered={entry.message.steered}
          steeredLabel={t('steered')}
          steeredTooltip={t('steeredTooltip')}
          groupedWithPrevious={entry.groupedWithPrevious}
          groupedWithNext={entry.groupedWithNext}
          copyLabel={t('copy')}
          copiedLabel={t('copied')}
          expandLabel={t('showMore')}
          collapseLabel={t('showLess')}
          timestamp={formatDayAwareTime(entry.message.createdAt)}
          fullTimestamp={formatFullTimestamp(entry.message.createdAt)}
          highlighted={highlighted}
          onOpenLink={onOpenLink}
          onPreviewImage={onPreviewImage}
          onJumpToCitation={onJumpToCitation}
        />
      );
    case 'assistant_text': {
      const turn = turnContent?.turn;
      const status = resolveAssistantStatus(entry.item.status, turn?.status);
      const statusKey =
        status in ASSISTANT_STATUS_LABEL_KEY
          ? ASSISTANT_STATUS_LABEL_KEY[status as keyof typeof ASSISTANT_STATUS_LABEL_KEY]
          : undefined;
      const ts = turn?.completedAt ?? turn?.startedAt;
      return (
        <AssistantMessageRow
          itemId={entry.item.itemId}
          text={entry.item.text ?? ''}
          streaming={entry.item.status === 'in_progress'}
          status={status}
          statusLabel={statusKey ? t(statusKey) : undefined}
          emptyResponseLabel={t('emptyResponse')}
          highlighted={highlighted}
          alwaysShowMeta={isLatest}
          cwd={model?.cwd}
          timestamp={formatDayAwareTime(ts)}
          fullTimestamp={formatFullTimestamp(ts)}
          copyLabel={t('copy')}
          copiedLabel={t('copied')}
          quoteLabel={t('quote')}
          forkLabel={t('forkFromHere')}
          wrapLabel={t('toggleWrap')}
          onQuote={handleQuote}
          onFork={onForkTurn ? handleFork : undefined}
          onOpenLink={onOpenLink}
          onPreviewImage={onPreviewImage}
          resolveWorkspaceImage={resolveWorkspaceImage}
        />
      );
    }
    case 'work_group': {
      const timestamps = buildItemTimestamps(turnContent?.events);
      const mapped = entry.items.map((item) => mapWorkItem(item, fileUrl, timestamps));
      return (
        <WorkActivityGroup
          status={entry.status}
          startedAt={findWorkGroupStartedAt(timestamps, entry.items)}
          items={mapped}
          highlighted={highlighted}
          loadFullDiffLabel={t('loadFullDiff')}
          openDiffLabel={t('openDiff')}
          onPreviewImage={onPreviewImage}
        />
      );
    }
    case 'delegation': {
      const range = buildItemTimestamps(turnContent?.events).get(entry.item.itemId);
      return (
        <SubagentRow
          id={entry.item.owner?.id ?? entry.item.sessionId ?? entry.item.itemId}
          title={entry.item.text || entry.item.provider || 'Subagent'}
          provider={entry.item.provider}
          status={entry.item.status}
          startedAt={range?.firstAt}
          durationMs={entry.item.durationMs ?? entry.item.elapsedMs}
          inspectLabel={t('inspectSubagent')}
          highlighted={highlighted}
          onInspect={onInspectSubagent}
        />
      );
    }
    case 'compaction': {
      const active = entry.item.status === 'in_progress';
      return (
        <SystemEventRow
          kind="compaction"
          title={active ? t('compactingTitle') : t('compactedTitle')}
          detail={entry.item.text}
          active={active}
          failed={entry.item.status === 'failed'}
          highlighted={highlighted}
        />
      );
    }
    case 'error': {
      const props = resolveErrorEntryProps(entry, t('interruptedTitle'), t('errorTitle'));
      return (
        <SystemEventRow
          {...props}
          copyLabel={t('copy')}
          copiedLabel={t('copied')}
          highlighted={highlighted}
        />
      );
    }
    case 'interaction':
      return <SessionInteractionCard sessionKey={sessionKey} entry={entry} presentation="inline" />;
  }
});
