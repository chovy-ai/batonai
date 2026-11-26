import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, ConversationToolDetails } from '@batonai/ui/components';
import { FileText } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import {
  IAgentConversationService,
  type IItemModel,
} from '../../agent-conversation/agent-conversation.interface';
import { compactWorkdir, countDiffLines } from '../conversation-presentation';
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
      <div role="status" className="flex items-center gap-2 py-1 text-micro text-muted-foreground">
        <span className="h-px flex-1 bg-divider" aria-hidden="true" />
        <span>
          {item.status === 'in_progress' ? t('compactingContext') : t('compactedContext')}
        </span>
        <span className="h-px flex-1 bg-divider" aria-hidden="true" />
      </div>
    );
  }
  if (kind === 'file_change' && data.changes && data.changes.length > 0) {
    const loadedChanges = service.resources(conversationId)?.changes;
    return (
      <div className="grid min-w-0 gap-0.5">
        {data.changes.map(({ path }) => {
          let stats: ReturnType<typeof countDiffLines>;
          if (loadedChanges) {
            for (const entry of loadedChanges.values()) {
              if (entry.status === 'ready' && entry.value.path === path && entry.value.diff) {
                stats = countDiffLines(entry.value.diff);
                break;
              }
            }
          }
          return (
            <div key={path} className="flex min-w-0 items-center gap-1.5">
              <Button variant="subtle" size="xs" onClick={openChanges}>
                <FileText size={13} aria-hidden="true" className="shrink-0" />
                <span className="max-w-96 truncate font-mono">{compactWorkdir(path)}</span>
                {stats && (
                  <span className="flex shrink-0 items-center gap-1 font-mono text-micro tabular-nums">
                    <span className="text-diff-add-foreground">+{stats.additions}</span>
                    <span className="text-diff-del-foreground">-{stats.deletions}</span>
                  </span>
                )}
              </Button>
            </div>
          );
        })}
      </div>
    );
  }
  const result = output || text || errorMessage || data.changes?.map(({ path }) => path).join('\n');
  const labelKey = toolLabelKeys.get(kind);
  return (
    <ConversationToolDetails
      title={data.tool || (labelKey ? t(labelKey) : t('workProcess'))}
      command={data.command}
      output={result}
      summary={
        item.status === 'failed'
          ? t('statusFailed')
          : item.status === 'in_progress'
            ? t('statusRunning')
            : undefined
      }
    />
  );
});
