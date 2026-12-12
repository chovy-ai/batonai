import { useService } from '@batonai/bedrock/di/react';
import { countDiffLines } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { ITaskBoardService } from '../../task-board/task-board.interface';

/** Summarizes only file diffs loaded for the latest turn; missing data stays absent. */
export const IssueExecutionChanges = observer(function IssueExecutionChanges({
  taskId,
}: {
  readonly taskId: string;
}) {
  const run = useService(ITaskBoardService).taskRun(taskId);
  let additions = 0;
  let deletions = 0;
  for (const id of run?.latestTurn?.itemIds ?? []) {
    const item = run?.items.get(id);
    if (item?.kind !== 'file_change') {
      continue;
    }
    for (const change of item.data.changes ?? []) {
      const stats = countDiffLines(change.diff);
      additions += stats?.additions ?? 0;
      deletions += stats?.deletions ?? 0;
    }
  }
  if (!additions && !deletions) {
    return null;
  }
  return (
    <span className="flex gap-2 font-mono text-caption font-medium">
      <span className="text-diff-add-foreground">+{additions}</span>
      <span className="text-diff-del-foreground">-{deletions}</span>
    </span>
  );
});
