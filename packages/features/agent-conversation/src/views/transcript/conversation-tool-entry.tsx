import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Banner,
  ConversationCompactionDivider,
  ConversationFileChangeEntry,
  countDiffLines,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { ConversationImage } from './conversation-image';
import { ConversationToolCall } from './conversation-tool-call';

interface ConversationToolEntryProps {
  readonly conversationId: string;
  readonly itemId: string;
}

export const ConversationToolEntry = observer(function ConversationToolEntry({
  conversationId,
  itemId,
}: ConversationToolEntryProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const item = service.conversation(conversationId)?.items.get(itemId);
  const openChanges = usePersistCallback(() => {
    service.activateSideTab(conversationId, { key: 'changes', kind: 'changes' });
    service.setSideOpen(conversationId, true);
  });
  if (!item) {
    return null;
  }
  const { data, errorMessage, kind, text } = item;
  if (kind === 'image' && data.fileId) {
    return (
      <ConversationImage
        conversationId={conversationId}
        fileId={data.fileId}
        label={t('agentGeneratedImage')}
      />
    );
  }
  if (kind === 'error') {
    return (
      <Banner
        appearance="conversation-error"
        variant="destructive"
        title={`${t('toolError')} · ${errorMessage ?? text}`}
        description={errorMessage ? text : undefined}
      />
    );
  }
  if (kind === 'compaction') {
    return (
      <ConversationCompactionDivider
        inProgress={item.status === 'in_progress'}
        label={item.status === 'in_progress' ? t('compactingContext') : t('compactedContext')}
      />
    );
  }
  if (kind === 'file_change' && data.changes && data.changes.length > 0) {
    const loadedChanges = service.resources(conversationId)?.changes;
    const files = data.changes.map((edit) => {
      const { path } = edit;
      let diff = edit.diff;
      let stats = countDiffLines(diff);
      if (loadedChanges) {
        for (const entry of loadedChanges.values()) {
          if (entry.status === 'ready' && entry.value.path === path && entry.value.diff) {
            diff ??= entry.value.diff;
            stats ??= countDiffLines(entry.value.diff);
            break;
          }
        }
      }
      return {
        path,
        stats,
        diff,
        kind: edit.kind,
        movePath: edit.movePath,
        evidence: edit.evidence,
      };
    });
    return (
      <ConversationFileChangeEntry
        files={files}
        incomplete={data.changesIncomplete}
        onOpenFile={openChanges}
      />
    );
  }
  return <ConversationToolCall conversationId={conversationId} itemId={itemId} />;
});
