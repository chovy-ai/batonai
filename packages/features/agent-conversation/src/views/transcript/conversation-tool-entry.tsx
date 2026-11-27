import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  ConversationCompactionDivider,
  ConversationFileChangeEntry,
  ConversationToolDetails,
  countDiffLines,
} from '@batonai/ui/components';
import { Check, Sparkle, Terminal, Wrench } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import {
  IAgentConversationService,
  type IItemModel,
} from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { ConversationImage } from './conversation-image';

const toolLabelKeys = new Map<
  IItemModel['kind'],
  | 'toolCommand'
  | 'toolFileChange'
  | 'toolCall'
  | 'toolImage'
  | 'toolCompaction'
  | 'toolBackgroundTask'
  | 'toolError'
  | 'toolReasoning'
>([
  ['command', 'toolCommand'],
  ['file_change', 'toolFileChange'],
  ['tool_call', 'toolCall'],
  ['image', 'toolImage'],
  ['compaction', 'toolCompaction'],
  ['background_task', 'toolBackgroundTask'],
  ['error', 'toolError'],
  ['reasoning', 'toolReasoning'],
]);

function resolveToolIcon(kind: IItemModel['kind']) {
  if (kind === 'reasoning') {
    return <Sparkle />;
  }
  if (kind === 'command') {
    return <Terminal />;
  }
  if (kind === 'tool_call') {
    return <Wrench />;
  }
  return undefined;
}

function resolveStatusSummary(
  status: IItemModel['status'],
  failedLabel: string,
  runningLabel: string,
) {
  if (status === 'failed') {
    return <span className="text-destructive">{failedLabel}</span>;
  }
  if (status === 'in_progress') {
    return <span className="text-info-foreground">{runningLabel}</span>;
  }
  if (status === 'completed') {
    return <Check size={12} aria-hidden="true" className="text-success-foreground" />;
  }
  return undefined;
}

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
  const { data, errorMessage, kind, output, text } = item;
  if (kind === 'image' && data.fileId) {
    return <ConversationImage fileId={data.fileId} label={t('agentGeneratedImage')} />;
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
    const files = data.changes.map(({ path }) => {
      let stats: ReturnType<typeof countDiffLines>;
      if (loadedChanges) {
        for (const entry of loadedChanges.values()) {
          if (entry.status === 'ready' && entry.value.path === path && entry.value.diff) {
            stats = countDiffLines(entry.value.diff);
            break;
          }
        }
      }
      return { path, stats };
    });
    return <ConversationFileChangeEntry files={files} onOpenFile={openChanges} />;
  }
  const result = output || text || errorMessage || data.changes?.map(({ path }) => path).join('\n');
  const labelKey = toolLabelKeys.get(kind);
  return (
    <ConversationToolDetails
      title={data.tool || (labelKey ? t(labelKey) : t('workProcess'))}
      monospaceTitle={kind === 'tool_call' || kind === 'command'}
      icon={resolveToolIcon(kind)}
      command={data.command}
      output={result}
      outputPreview={
        kind === 'command' && item.status === 'completed' ? result?.split('\n')[0] : undefined
      }
      summary={resolveStatusSummary(item.status, t('statusFailed'), t('statusRunning'))}
    />
  );
});
