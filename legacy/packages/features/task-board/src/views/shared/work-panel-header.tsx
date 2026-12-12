import { Button, DraftDot, Separator, Tooltip } from '@batonai/ui/components';
import { SquarePen } from '@batonai/ui/icons';
import { memo } from 'react';

export const WorkPanelHeader = memo(function WorkPanelHeader({
  title,
  createLabel,
  draftLabel,
  hasDraft,
  onCreate,
}: {
  readonly title: string;
  readonly createLabel: string;
  readonly draftLabel: string;
  readonly hasDraft: boolean;
  readonly onCreate?: () => void;
}) {
  return (
    <div className="relative flex h-11 items-center justify-between pr-2.5 pl-4">
      <span className="text-task-panel-title font-semibold text-foreground">{title}</span>
      {onCreate && (
        <span className="relative">
          <Tooltip content={createLabel}>
            <Button size="icon-sm" variant="subtle" aria-label={createLabel} onClick={onCreate}>
              <SquarePen size={16} aria-hidden="true" />
            </Button>
          </Tooltip>
          <DraftDot visible={hasDraft} label={draftLabel} />
        </span>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-0">
        <Separator tone="subtle" />
      </div>
    </div>
  );
});
