import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { countDiffLines } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import {
  IAgentConversationService,
  type IItemModel,
  type TurnRow,
} from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

export const ConversationWorkSummary = observer(function ConversationWorkSummary({
  conversationId,
  turnId,
  fallback,
}: {
  readonly conversationId: string;
  readonly turnId: string;
  readonly fallback: string;
}) {
  const t = useTranslator(conversationMessages);
  const conversation = useService(IAgentConversationService).conversation(conversationId);
  const rows = conversation?.turns.get(turnId)?.rows ?? [];
  const { files, additions, deletions, commands, reads } = countWork(rows, conversation?.items);
  if (!files.size && !commands && !reads) {
    return fallback;
  }
  return (
    <span className="inline-flex items-center gap-1.5 font-normal">
      {files.size > 0 && (
        <>
          <span>{t('workFiles', { count: files.size })}</span>
          <span className="font-mono text-micro font-semibold text-diff-add-foreground">
            +{additions}
          </span>
          <span className="font-mono text-micro font-semibold text-diff-del-foreground">
            -{deletions}
          </span>
        </>
      )}
      {commands > 0 && (
        <span>
          {files.size > 0 && '· '}
          {t('workCommands', { count: commands })}
        </span>
      )}
      {reads > 0 && (
        <span>
          {(files.size > 0 || commands > 0) && '· '}
          {t('workReads', { count: reads })}
        </span>
      )}
    </span>
  );
});

function countWork(rows: readonly TurnRow[], items: ReadonlyMap<string, IItemModel> | undefined) {
  const files = new Set<string>();
  let additions = 0,
    deletions = 0,
    commands = 0,
    reads = 0;
  for (const row of rows) {
    if (row.type !== 'tool_group') {
      continue;
    }
    for (const id of row.ids) {
      const item = items?.get(id);
      if (item?.kind === 'command') {
        commands++;
      }
      if (item?.kind === 'tool_call' && /^read$/i.test(item.data.tool ?? '')) {
        reads++;
      }
      for (const edit of item?.data.changes ?? []) {
        files.add(edit.path);
        const stats = countDiffLines(edit.diff);
        additions += stats?.additions ?? 0;
        deletions += stats?.deletions ?? 0;
      }
    }
  }
  return { files, additions, deletions, commands, reads };
}
