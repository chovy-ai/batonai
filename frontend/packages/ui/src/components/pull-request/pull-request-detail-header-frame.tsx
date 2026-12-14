import { memo, type ReactNode, type Ref } from 'react';
import { cn } from '../../lib/cn';

export interface PullRequestDetailHeaderFrameProps {
  readonly crumbs: ReactNode;
  readonly actions: ReactNode;
  readonly condensed?: boolean;
  readonly condensedRow?: ReactNode;
  readonly body: ReactNode;
  readonly unseenAlert?: ReactNode;
  readonly tabBar?: ReactNode;
  readonly condensedRowRef?: Ref<HTMLDivElement>;
  readonly foldRef?: Ref<HTMLDivElement>;
  readonly className?: string;
}

export const PullRequestDetailHeaderFrame = memo(function PullRequestDetailHeaderFrame({
  crumbs,
  actions,
  condensed = false,
  condensedRow,
  body,
  unseenAlert,
  tabBar,
  condensedRowRef,
  foldRef,
  className,
}: PullRequestDetailHeaderFrameProps) {
  return (
    <header
      className={cn(
        '@container/pr-header grid min-w-0 shrink-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 border-b border-border/60',
        className,
      )}
    >
      {crumbs}
      <div className="mr-4 flex h-7 shrink-0 select-none items-center justify-end gap-1">
        {actions}
      </div>

      {condensedRow ? (
        <div
          className={cn(
            'col-span-2 grid',
            condensed
              ? 'grid-rows-[1fr]'
              : 'grid-rows-[0fr] transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none',
          )}
        >
          <div
            ref={condensedRowRef}
            inert={!condensed}
            className={cn(
              'min-h-0 overflow-hidden transition-[opacity,transform] duration-150 ease-out motion-reduce:transform-none motion-reduce:transition-none',
              condensed
                ? 'translate-y-0 opacity-100 delay-50'
                : 'translate-y-1 opacity-0 duration-100',
            )}
          >
            {condensedRow}
          </div>
        </div>
      ) : null}

      <div
        className={cn(
          'col-span-2 grid',
          condensed
            ? 'grid-rows-[0fr]'
            : 'grid-rows-[1fr] transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none',
        )}
      >
        <div
          ref={foldRef}
          inert={condensed}
          className={cn(
            'min-h-0 overflow-hidden transition-[opacity,transform] duration-150 ease-out motion-reduce:transform-none motion-reduce:transition-none',
            condensed
              ? '-translate-y-1 opacity-0 duration-100'
              : 'translate-y-0 opacity-100 delay-50',
          )}
        >
          {body}
        </div>
      </div>

      {unseenAlert ? <div className="col-span-2 px-4 pb-2">{unseenAlert}</div> : null}
      {tabBar}
    </header>
  );
});
