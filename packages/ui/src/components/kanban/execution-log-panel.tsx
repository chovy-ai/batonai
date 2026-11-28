import { memo, type ReactNode, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, ChevronRight } from '../../icons';
import { Button } from '../button/button';
import { taskTextWidth } from './task-text-width';

export interface ExecutionLogPanelProps {
  readonly title: string;
  readonly activeCount?: number;
  readonly summary?: ReactNode;
  readonly active?: ReactNode;
  readonly totals?: readonly { readonly label: string; readonly value: ReactNode }[];
  readonly chart?: ReactNode;
  readonly children?: ReactNode;
}

/** Execution metadata is supplied by the caller; absent usage data stays absent. */
export const ExecutionLogPanel = memo(function ExecutionLogPanel({
  title,
  activeCount = 0,
  summary,
  active,
  totals,
  chart,
  children,
}: ExecutionLogPanelProps) {
  const [open, setOpen] = useState(true);
  const toggle = usePersistCallback(() => setOpen((value) => !value));
  const titleWidth = useMemo(() => ({ minWidth: taskTextWidth(title, 12.5, 600) }), [title]);
  return (
    <section data-slot="execution-log-panel" className="flex flex-col gap-1.5">
      <header className="flex h-4 items-center justify-between">
        <span className="flex -translate-y-0.5">
          <Button size="inline" variant="subtle" onClick={toggle} aria-expanded={open}>
            <span
              style={titleWidth}
              className="-translate-y-px text-left text-task-property font-semibold"
            >
              {title}
            </span>
            {open ? (
              <ChevronDown
                size={12}
                strokeWidth={1.85}
                aria-hidden="true"
                className="translate-y-(--baton-task-text-baseline-offset) text-faint-foreground"
              />
            ) : (
              <ChevronRight
                size={12}
                strokeWidth={1.85}
                aria-hidden="true"
                className="translate-y-(--baton-task-text-baseline-offset) text-faint-foreground"
              />
            )}
            {activeCount > 0 && (
              <span className="ml-px flex translate-y-(--baton-task-text-baseline-offset) items-center gap-1.25 font-mono text-task-chip font-semibold text-link">
                <span className="size-1.5 rounded-full bg-accent motion-safe:animate-[baton-ambient_var(--baton-duration-ambient)_ease-in-out_infinite]" />
                <span className="-translate-y-[0.2px]">{activeCount}</span>
              </span>
            )}
          </Button>
        </span>
        {summary && (
          <span className="-translate-y-0.5 font-mono text-task-chip text-muted-foreground">
            {summary}
          </span>
        )}
      </header>
      {open && (
        <div>
          {active}
          {totals && (
            <dl className="mt-2 grid h-9 grid-cols-[6rem_6rem_minmax(0,1fr)] px-0.5">
              {totals.map((total) => (
                <div key={total.label}>
                  <dt className="text-micro leading-4 text-muted-foreground">{total.label}</dt>
                  <dd className="translate-y-px font-mono text-caption leading-4.25 font-semibold text-foreground">
                    {total.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {chart && <div className="mt-2 px-0.5">{chart}</div>}
          {children && (
            <div className={`${chart ? 'mt-3' : active ? 'mt-2' : ''} flex flex-col gap-2`}>
              {children}
            </div>
          )}
        </div>
      )}
    </section>
  );
});
