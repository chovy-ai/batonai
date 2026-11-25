import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Skeleton } from '../skeleton/skeleton';

const inspectorRows = [0, 1, 2, 3];
const secondaryRows = [0, 1, 2];

export const KanbanTaskDetailSkeleton = memo(function KanbanTaskDetailSkeleton({
  part,
}: {
  part: 'document' | 'inspector';
}) {
  const t = useTranslator(uiMessages);
  if (part === 'inspector') {
    return (
      <div aria-hidden="true" className="space-y-5 px-1 pt-1">
        {inspectorRows.map((row) => (
          <div key={row} className="flex items-center gap-2">
            <div className="w-16">
              <Skeleton />
            </div>
            <div className="w-24">
              <Skeleton />
            </div>
          </div>
        ))}
        <div className="border-t border-border pt-5">
          <div className="space-y-5">
            {secondaryRows.map((row) => (
              <div key={row} className="flex items-center gap-2">
                <div className="w-16">
                  <Skeleton />
                </div>
                <div className="w-28">
                  <Skeleton />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div role="status" aria-label={t('kanbanLoadingTaskDetail')} className="space-y-6">
      <div className="w-3/4 [&>div]:h-8">
        <Skeleton shape="row" />
      </div>
      <div className="space-y-2">
        <Skeleton />
        <div className="w-5/6">
          <Skeleton />
        </div>
        <div className="w-2/3">
          <Skeleton />
        </div>
      </div>
      <div className="space-y-3 border-t border-border pt-6">
        <div className="w-20">
          <Skeleton />
        </div>
        <div className="flex gap-3">
          <Skeleton shape="avatar" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="w-32">
              <Skeleton />
            </div>
            <Skeleton shape="block" />
          </div>
        </div>
      </div>
    </div>
  );
});
