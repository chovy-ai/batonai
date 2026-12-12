import { type MouseEvent, memo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Bot, ChevronDown } from '../../icons';
import { cn } from '../../lib/cn';
import { SectionHeaderStatus } from '../collapsible-section-header/section-header-status';
import type {
  ConversationDetailsPanelLabels,
  DetailsSubtaskItem,
} from './conversation-details-types';
import { DetailsSubtaskRow } from './details-subtask-row';
import { ThreadDetailsControl } from './thread-details-control';
import { ThreadDetailsMoreButton } from './thread-details-more-button';
import {
  THREAD_DETAILS_PANEL_CHEVRON_CLASS,
  THREAD_DETAILS_PANEL_ICON_CLASS,
  THREAD_DETAILS_PANEL_LABEL_CLASS,
} from './thread-details-styles';

const PREVIOUS_INITIAL_COUNT = 6;
const PREVIOUS_PAGE_COUNT = 12;

export interface DetailsPreviousSubtasksGroupProps {
  readonly subtasks: readonly DetailsSubtaskItem[];
  readonly labels: ConversationDetailsPanelLabels;
  readonly onSubtaskClick: (event: MouseEvent<HTMLButtonElement>) => void;
}

export const DetailsPreviousSubtasksGroup = memo(function DetailsPreviousSubtasksGroup({
  subtasks,
  labels,
  onSubtaskClick,
}: DetailsPreviousSubtasksGroupProps) {
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(PREVIOUS_INITIAL_COUNT);
  const listRef = useRef<HTMLUListElement>(null);

  const visible = subtasks.slice(0, limit);
  const hiddenCount = subtasks.length - visible.length;

  const handleToggle = usePersistCallback(() => setOpen((prev) => !prev));
  const handleShowMore = usePersistCallback(() => {
    const exhausting = hiddenCount <= PREVIOUS_PAGE_COUNT;
    setLimit((count) => count + PREVIOUS_PAGE_COUNT);
    if (exhausting) {
      listRef.current?.focus({ preventScroll: true });
    }
  });

  if (subtasks.length === 0) {
    return null;
  }

  const failedCount = subtasks.filter((item) => item.status === 'failed').length;
  const nextPageSize = Math.min(hiddenCount, PREVIOUS_PAGE_COUNT);

  return (
    <div>
      <ThreadDetailsControl aria-expanded={open} onClick={handleToggle}>
        <Bot aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
        <span className={cn(THREAD_DETAILS_PANEL_LABEL_CLASS, 'min-w-0 flex-1 truncate')}>
          {labels.previousSubtasks ?? 'Previous subtasks'}
        </span>
        {failedCount > 0 ? (
          <SectionHeaderStatus>
            {labels.failedCount?.replace('{count}', String(failedCount)) ?? `${failedCount} failed`}
          </SectionHeaderStatus>
        ) : null}
        {open ? null : (
          <span className="shrink-0 text-xs font-normal tabular-nums text-muted-foreground">
            {subtasks.length}
          </span>
        )}
        <ChevronDown
          aria-hidden
          className={cn(
            THREAD_DETAILS_PANEL_CHEVRON_CLASS,
            'transition-transform',
            !open && '-rotate-90',
          )}
        />
      </ThreadDetailsControl>
      {open ? (
        <>
          <ul
            ref={listRef}
            tabIndex={-1}
            aria-label={labels.previousSubtasks ?? 'Previous subtasks'}
            className="m-0 list-none p-0 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
          >
            {visible.map((task) => (
              <li key={task.taskId} className="group relative flex h-8 items-center">
                <DetailsSubtaskRow task={task} labels={labels} onClick={onSubtaskClick} />
              </li>
            ))}
          </ul>
          {hiddenCount > 0 ? (
            <ThreadDetailsMoreButton
              label={
                labels.showMore?.replace('{count}', String(nextPageSize)) ??
                `Show ${nextPageSize} more`
              }
              onToggle={handleShowMore}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
});
