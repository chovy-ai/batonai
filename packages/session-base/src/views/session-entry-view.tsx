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
  mapUserAttachments,
  mapWorkItem,
  resolveAssistantStatus,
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
    if (entry.kind === 'assistant_text') {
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
    } else {
      sessionBase.setQuote(sessionKey, text.slice(0, 240));
    }
  });
  const handleFork = usePersistCallback(() => onForkTurn?.(entry.turnId));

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
      const turn = model?.turns.find((item) => item.turn.turnId === entry.turnId)?.turn;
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
      const mapped = entry.items.map((item) => mapWorkItem(item, fileUrl));
      const turn = model?.turns.find((item) => item.turn.turnId === entry.turnId)?.turn;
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
    case 'delegation':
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
    case 'compaction':
      return (
        <SystemEventRow
          kind="compaction"
          title={t('compactedTitle')}
          detail={entry.item.text}
          highlighted={highlighted}
        />
      );
    case 'error':
      return (
        <SystemEventRow
          kind="error"
          title={t('errorTitle')}
          detail={entry.reason?.msg ?? entry.item?.text}
          highlighted={highlighted}
        />
      );
    case 'interaction':
      return <SessionInteractionCard sessionKey={sessionKey} entry={entry} />;
  }
});
