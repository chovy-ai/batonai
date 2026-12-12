import { RelativeTime } from '@batonai/ui/components';
import { formatDuration } from '@batonai/ui/format';
import { type Attempt, runStatuses } from './run-details-status';

const elapsedByStage = { build: 12_000, review: 30_000, publish: 45_000 };
export function RunDetailsSummary({
  attempt,
  referenceTime,
}: {
  attempt: Attempt;
  referenceTime?: Date;
}) {
  const { status, stage, note, completedAt } = attempt;
  const completed = status === 'completed';
  const failed = status === 'failed';
  const ended = completed || failed || status === 'interrupted';
  const elapsed = completed || failed ? 68_000 : stage && elapsedByStage[stage];
  let detail = runStatuses[status].detail;
  if (status === 'running' && stage === 'publish') {
    detail = '发布到预览环境';
  } else if (status === 'interrupted' && (!stage || stage === 'build')) {
    detail = '尚无运行输出。';
  }

  return (
    <div className="grid gap-1">
      <p className={failed ? 'text-body text-destructive' : 'text-body'}>{detail}</p>
      {elapsed !== undefined && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-caption text-muted-foreground">
          <span className="tabular-nums">
            {ended ? '总用时' : '已用时'} {formatDuration(elapsed)}
          </span>
          {completedAt && (
            <span>
              完成时间 <RelativeTime value={completedAt} now={referenceTime} />
            </span>
          )}
          {completed && note && <span className="wrap-anywhere">发布备注 · {note}</span>}
        </div>
      )}
    </div>
  );
}
