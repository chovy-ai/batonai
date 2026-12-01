import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { countDiffLines, summarizeTurnWork } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import {
  type IItemModel,
  ISessionBaseService,
  type TurnRow,
} from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';
import { isFailedActivity } from './tool-presentation';

export const ConversationWorkSummary = observer(function ConversationWorkSummary({
  sessionKey,
  turnId,
}: {
  readonly sessionKey: string;
  readonly turnId: string;
}) {
  const t = useTranslator(conversationMessages);
  const conversation = useService(ISessionBaseService).session(sessionKey);
  const rows = conversation?.turns.get(turnId)?.rows ?? [];
  const { files, additions, deletions, commands, reads, failed, running, kinds } = countWork(
    rows,
    conversation?.items,
  );
  const hasCounts = Boolean(files.size || commands || reads);
  return (
    <span className="inline-flex items-center gap-1.5 font-normal">
      {failed > 0 && (
        <span className="text-destructive">{t('workFailedItems', { count: failed })}</span>
      )}
      {running > 0 && (
        <span className="text-info-foreground">
          {failed > 0 && '· '}
          {t('workRunningItems', { count: running })}
        </span>
      )}
      {(failed > 0 || running > 0) && hasCounts && <span aria-hidden="true">·</span>}
      {!hasCounts && !failed && !running && summarizeTurnWork(kinds)}
      {files.size > 0 && (
        <>
          <span>{t('workFiles', { count: files.size })}</span>
          <span className="font-mono text-micro font-normal text-diff-add-foreground">
            +{additions}
          </span>
          <span className="font-mono text-micro font-normal text-diff-del-foreground">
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
  const kinds: string[] = [];
  let additions = 0,
    deletions = 0,
    commands = 0,
    reads = 0,
    failed = 0,
    running = 0;
  const ids = rows.flatMap((row) => {
    if (row.type === 'tool_group') {
      return row.ids;
    }
    if (row.type === 'compaction') {
      return [row.id];
    }
    return row.type === 'assistant_text' && items?.get(row.id)?.kind === 'reasoning'
      ? [row.id]
      : [];
  });
  for (const id of ids) {
    const item = items?.get(id);
    if (!item) {
      continue;
    }
    kinds.push(item.kind);
    if (isFailedActivity(item)) {
      failed++;
    }
    if (item.status === 'in_progress') {
      running++;
    }
    if (item.kind === 'command') {
      commands++;
    }
    if (item.kind === 'tool_call' && /^read$/i.test(item.data.tool ?? '')) {
      reads++;
    }
    for (const edit of item.data.changes ?? []) {
      files.add(edit.path);
      const stats = countDiffLines(edit.diff);
      additions += stats?.additions ?? 0;
      deletions += stats?.deletions ?? 0;
    }
  }
  return { files, additions, deletions, commands, reads, failed, running, kinds };
}
