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
} from '../session-base/contract/session-base.interface';
import { ISessionComposerService } from '../session-composer/contract/session-composer.interface';
import { sessionBaseMessages } from './session-base-i18n';
import {
  buildEntryLabels,
  buildItemTimestamps,
  buildQuoteCitation,
  filterWorkGroupItems,
  findWorkGroupStartedAt,
  mapSubagentItem,
  mapUserAttachments,
  mapWorkItem,
  resolveAssistantMeta,
  resolveErrorEntryProps,
  resolveUserMessageDisplay,
  type SessionToolCallVisibility,
} from './session-entry-helpers';
import { SessionInteractionCard } from './session-interaction-card';

export interface SessionEntryViewProps {
  readonly sessionKey: string;
  readonly entry: TimelineEntry;
  readonly highlighted: boolean;
  readonly isLatest?: boolean;
  readonly subtasks?: readonly DelegationTask[];
  readonly toolCallVisibility?: SessionToolCallVisibility;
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
  const { sessionKey, entry, highlighted, isLatest = false, subtasks, onForkTurn } = props;
  const sessionBase = useService(ISessionBaseService);
  const composers = useService(ISessionComposerService);
  const t = useTranslator(sessionBaseMessages);
  const model = sessionBase.session(sessionKey);
  const fileUrl = usePersistCallback((fileId: string) => sessionBase.fileUrl(fileId));
  const attachmentUrl = usePersistCallback((resourceId: string) =>
    sessionBase.attachmentUrl(resourceId),
  );
  const labels = buildEntryLabels(t as unknown as (key: never) => string);
  const handleQuote = usePersistCallback((text: string) => {
    if (entry.kind !== 'assistant_text') {
      composers.setQuote(sessionKey, text.slice(0, 240));
      return;
    }
    composers.addCitation(sessionKey, buildQuoteCitation(entry.item.itemId, text));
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
          attachments={mapUserAttachments(entry.message.attachments, attachmentUrl)}
          citations={citations}
          cwd={model?.cwd}
          steered={entry.message.steered}
          continuesSteer={entry.continuesSteer}
          groupedWithPrevious={entry.groupedWithPrevious}
          groupedWithNext={entry.groupedWithNext}
          timestamp={formatDayAwareTime(entry.message.createdAt)}
          fullTimestamp={formatFullTimestamp(entry.message.createdAt)}
          highlighted={highlighted}
          onOpenLink={props.onOpenLink}
          onPreviewImage={props.onPreviewImage}
          onPreviewGallery={props.onPreviewGallery}
          onJumpToCitation={props.onJumpToCitation}
          resolveWorkspaceImage={props.resolveWorkspaceImage}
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
          onOpenLink={props.onOpenLink}
          onPreviewImage={props.onPreviewImage}
          resolveWorkspaceImage={props.resolveWorkspaceImage}
        />
      );
    }
    case 'work_group': {
      const visibleItems = filterWorkGroupItems(entry.items, props.toolCallVisibility);
      if (visibleItems.length === 0) {
        return null;
      }
      return (
        <WorkActivityGroup
          status={entry.status}
          startedAt={findWorkGroupStartedAt(timestamps, visibleItems)}
          items={visibleItems.map((item) =>
            mapWorkItem(item, fileUrl, timestamps, model?.loadedChangeDiffs),
          )}
          highlighted={highlighted}
          loadFullDiffLabel={t('loadFullDiff')}
          openDiffLabel={t('openDiff')}
          onPreviewImage={props.onPreviewImage}
          onPreviewGallery={props.onPreviewGallery}
          onOpenDiff={props.onOpenDiff}
          onLoadChangeDiff={props.onLoadChangeDiff}
        />
      );
    }
    case 'delegation':
      return (
        <SubagentRow
          {...mapSubagentItem(entry.item, timestamps, subtasks)}
          inspectLabel={t('inspectSubagent')}
          highlighted={highlighted}
          onNavigate={props.onInspectSubagent}
          onInspect={props.onInspectSubagent}
        />
      );
    case 'delegation_group':
      return (
        <SubagentGroup
          items={entry.items.map((item) => mapSubagentItem(item, timestamps, subtasks))}
          inspectLabel={t('inspectSubagent')}
          highlighted={highlighted}
          onNavigate={props.onInspectSubagent}
          onInspect={props.onInspectSubagent}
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
