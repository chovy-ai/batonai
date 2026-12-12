import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  type AssistantCitation,
  AssistantMessageRow,
  formatDayAwareTime,
  formatFullTimestamp,
  type ImageLightboxItem,
  SubagentGroup,
  SubagentRow,
  SystemEventRow,
  UserMessageBubble,
  WorkActivityGroup,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import {
  type DelegationTask,
  ISessionBaseService,
  type TimelineEntry,
} from '../session-base/session-base.interface';
import { sessionBaseMessages } from './session-base-i18n';
import {
  buildEntryLabels,
  buildItemTimestamps,
  buildQuoteCitation,
  findWorkGroupStartedAt,
  mapSubagentItem,
  mapUserAttachments,
  mapWorkItem,
  resolveAssistantMeta,
  resolveErrorEntryProps,
  resolveUserMessageDisplay,
} from './session-entry-helpers';
import { SessionInteractionCard } from './session-interaction-card';

export interface SessionEntryViewProps {
  readonly sessionKey: string;
  readonly entry: TimelineEntry;
  readonly highlighted: boolean;
  readonly isLatest?: boolean;
  readonly subtasks?: readonly DelegationTask[];
  readonly onOpenLink?: (href: string, isFile: boolean) => void;
  readonly onPreviewImage?: (src: string, alt?: string, index?: number) => void;
  readonly onPreviewGallery?: (images: readonly ImageLightboxItem[], index: number) => void;
  readonly onOpenDiff?: (path: string) => void;
  readonly onLoadChangeDiff?: (itemId: string, changeIndex: number) => void;
  readonly onInspectSubagent?: (id: string) => void;
  readonly onForkTurn?: (turnId: string) => void;
  readonly onJumpToCitation?: (citation: AssistantCitation) => void;
  readonly resolveWorkspaceImage?: (src: string) => Promise<string | undefined>;
}

export const SessionEntryView = observer(function SessionEntryView(props: SessionEntryViewProps) {
  const {
    sessionKey,
    entry,
    highlighted,
    isLatest = false,
    subtasks,
    onOpenLink,
    onPreviewImage,
    onPreviewGallery,
    onOpenDiff,
    onLoadChangeDiff,
    onInspectSubagent,
    onForkTurn,
    onJumpToCitation,
    resolveWorkspaceImage,
  } = props;
  const sessionBase = useService(ISessionBaseService);
  const t = useTranslator(sessionBaseMessages);
  const model = sessionBase.session(sessionKey);
  const fileUrl = usePersistCallback((fileId: string) => sessionBase.fileUrl(fileId));
  const labels = buildEntryLabels(t as unknown as (key: never) => string);
  const handleQuote = usePersistCallback((text: string) => {
    if (entry.kind !== 'assistant_text') {
      sessionBase.setQuote(sessionKey, text.slice(0, 240));
      return;
    }
    sessionBase.addCitation(sessionKey, buildQuoteCitation(entry.item.itemId, text));
  });
  const handleFork = usePersistCallback(() => onForkTurn?.(entry.turnId));
  const turnContent = model?.turns.find((item) => item.turn.turnId === entry.turnId);
  const timestamps = buildItemTimestamps(turnContent?.events);

  switch (entry.kind) {
    case 'user_message': {
      const { citations, text } = resolveUserMessageDisplay(model, entry.message);
      return (
        <UserMessageBubble
          {...labels.user}
          text={text}
          attachments={mapUserAttachments(entry.message.files, fileUrl)}
          paths={entry.message.paths}
          citations={citations}
          cwd={model?.cwd}
          steered={entry.message.steered}
          groupedWithPrevious={entry.groupedWithPrevious}
          groupedWithNext={entry.groupedWithNext}
          timestamp={formatDayAwareTime(entry.message.createdAt)}
          fullTimestamp={formatFullTimestamp(entry.message.createdAt)}
          highlighted={highlighted}
          onOpenLink={onOpenLink}
          onPreviewImage={onPreviewImage}
          onPreviewGallery={onPreviewGallery}
          onJumpToCitation={onJumpToCitation}
          resolveWorkspaceImage={resolveWorkspaceImage}
        />
      );
    }
    case 'assistant_text': {
      const meta = resolveAssistantMeta(
        entry.item.status,
        turnContent?.turn,
        t as unknown as (key: never) => string,
      );
      return (
        <AssistantMessageRow
          {...labels.assistant}
          itemId={entry.item.itemId}
          text={entry.item.text ?? ''}
          streaming={entry.item.status === 'in_progress'}
          status={meta.status}
          statusLabel={meta.statusLabel}
          highlighted={highlighted}
          alwaysShowMeta={isLatest}
          cwd={model?.cwd}
          timestamp={formatDayAwareTime(meta.ts)}
          fullTimestamp={formatFullTimestamp(meta.ts)}
          onQuote={handleQuote}
          onFork={onForkTurn ? handleFork : undefined}
          onOpenLink={onOpenLink}
          onPreviewImage={onPreviewImage}
          resolveWorkspaceImage={resolveWorkspaceImage}
        />
      );
    }
    case 'work_group':
      return (
        <WorkActivityGroup
          status={entry.status}
          startedAt={findWorkGroupStartedAt(timestamps, entry.items)}
          items={entry.items.map((item) =>
            mapWorkItem(item, fileUrl, timestamps, model?.loadedChangeDiffs),
          )}
          highlighted={highlighted}
          loadFullDiffLabel={t('loadFullDiff')}
          openDiffLabel={t('openDiff')}
          onPreviewImage={onPreviewImage}
          onPreviewGallery={onPreviewGallery}
          onOpenDiff={onOpenDiff}
          onLoadChangeDiff={onLoadChangeDiff}
        />
      );
    case 'delegation':
      return (
        <SubagentRow
          {...mapSubagentItem(entry.item, timestamps, subtasks)}
          inspectLabel={t('inspectSubagent')}
          highlighted={highlighted}
          onNavigate={onInspectSubagent}
          onInspect={onInspectSubagent}
        />
      );
    case 'delegation_group':
      return (
        <SubagentGroup
          items={entry.items.map((item) => mapSubagentItem(item, timestamps, subtasks))}
          inspectLabel={t('inspectSubagent')}
          highlighted={highlighted}
          onNavigate={onInspectSubagent}
          onInspect={onInspectSubagent}
        />
      );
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
    case 'error':
      return (
        <SystemEventRow
          {...resolveErrorEntryProps(entry, t('interruptedTitle'), t('errorTitle'))}
          copyLabel={t('copy')}
          copiedLabel={t('copied')}
          highlighted={highlighted}
        />
      );
    case 'interaction':
      return <SessionInteractionCard sessionKey={sessionKey} entry={entry} presentation="inline" />;
  }
});
