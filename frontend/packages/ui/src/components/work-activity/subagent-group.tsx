import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { AntigravityLogo, Bot, ChevronRight, ClaudeLogo, OpenAIBlossom } from '../../icons';
import { cn } from '../../lib/cn';
import { observeVisibleAnimation } from '../../lib/visible-animation';
import { LiveElapsedText } from './live-elapsed-text';
import { SubagentRow, type SubagentRowProps } from './subagent-row';
import { resolveProviderBrand, resolveSubagentStatusMeta } from './subagent-visuals';

export type SubagentGroupItem = Omit<
  SubagentRowProps,
  'inspectLabel' | 'onNavigate' | 'onInspect' | 'highlighted'
>;

export interface SubagentGroupProps {
  readonly items: readonly SubagentGroupItem[];
  readonly inspectLabel: string;
  readonly summaryLabel?: string;
  readonly highlighted?: boolean;
  readonly defaultExpanded?: boolean;
  readonly onNavigate?: (id: string) => void;
  readonly onInspect?: (id: string) => void;
}

const MAX_STACK_AVATARS = 4;

function renderMiniBrand(provider?: string) {
  const brand = resolveProviderBrand(provider);
  if (brand === 'claude') {
    return <ClaudeLogo size={12} aria-hidden />;
  }
  if (brand === 'openai') {
    return <OpenAIBlossom size={12} aria-hidden />;
  }
  if (brand === 'antigravity') {
    return <AntigravityLogo size={12} aria-hidden />;
  }
  return <Bot className="size-3 text-icon-muted" aria-hidden />;
}

function summarizeSubagents(items: readonly SubagentGroupItem[]): string {
  let running = 0;
  let waiting = 0;
  let failed = 0;
  let completed = 0;
  for (const item of items) {
    const meta = resolveSubagentStatusMeta(item.status);
    if (meta.running) {
      running += 1;
    } else if (meta.waiting) {
      waiting += 1;
    } else if (meta.failed) {
      failed += 1;
    } else {
      completed += 1;
    }
  }
  const parts: string[] = [];
  if (running > 0) {
    parts.push(`${running} running`);
  }
  if (waiting > 0) {
    parts.push(`${waiting} waiting`);
  }
  if (failed > 0) {
    parts.push(`${failed} failed`);
  }
  if (completed > 0 && parts.length === 0) {
    parts.push(`${completed} completed`);
  }
  const suffix = parts.length > 0 ? ` · ${parts.join(', ')}` : '';
  return `${items.length} subagents${suffix}`;
}

export const SubagentGroup = memo(function SubagentGroup({
  items,
  inspectLabel,
  summaryLabel,
  highlighted = false,
  defaultExpanded = false,
  onNavigate,
  onInspect,
}: SubagentGroupProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const toggleExpanded = usePersistCallback(() => setExpanded((prev) => !prev));

  if (items.length === 0) {
    return null;
  }
  if (items.length === 1 && items[0]) {
    const only = items[0];
    return (
      <SubagentRow
        {...only}
        inspectLabel={inspectLabel}
        highlighted={highlighted}
        onNavigate={onNavigate}
        onInspect={onInspect}
      />
    );
  }

  const anyRunning = items.some((item) => resolveSubagentStatusMeta(item.status).running);
  const anyActive = items.some((item) => {
    const meta = resolveSubagentStatusMeta(item.status);
    return meta.running || meta.waiting;
  });
  const firstStartedAt = items.find((item) => item.startedAt)?.startedAt;
  const visibleAvatars = items.slice(0, MAX_STACK_AVATARS);
  const overflowCount = Math.max(0, items.length - MAX_STACK_AVATARS);

  return (
    <section
      data-slot="subagent-group"
      className={cn(
        'flex min-w-0 flex-col pb-1',
        highlighted && 'rounded-md bg-accent/40 ring-1 ring-ring',
      )}
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={toggleExpanded}
        className={cn(
          'group/subgroup flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-left transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70',
          expanded || anyActive
            ? 'text-foreground opacity-100'
            : 'text-muted-foreground opacity-55 hover:opacity-100',
        )}
      >
        <span className="flex shrink-0 items-center -space-x-1.5" aria-hidden>
          {visibleAvatars.map((item) => {
            const meta = resolveSubagentStatusMeta(item.status);
            return (
              <span
                key={item.id}
                className="relative flex size-6 items-center justify-center rounded-full border border-border/70 bg-muted ring-2 ring-background"
              >
                {renderMiniBrand(item.provider)}
                <span
                  className={cn(
                    'absolute -right-0.5 -bottom-0.5 size-1.5 rounded-full ring-1 ring-background',
                    meta.dotClass,
                  )}
                />
              </span>
            );
          })}
          {overflowCount > 0 ? (
            <span className="flex size-6 items-center justify-center rounded-full bg-muted text-3xs font-medium text-muted-foreground ring-2 ring-background">
              {`+${overflowCount}`}
            </span>
          ) : null}
        </span>

        <span
          ref={anyRunning ? observeVisibleAnimation : undefined}
          className={cn(
            'min-w-0 flex-1 truncate text-xs font-medium',
            anyRunning && 'live-tool-shine',
          )}
        >
          {summaryLabel ?? summarizeSubagents(items)}
        </span>

        <LiveElapsedText startedAt={firstStartedAt} running={anyRunning} />

        <ChevronRight
          aria-hidden
          className={cn(
            'size-3.5 shrink-0 text-muted-foreground/70 transition-transform',
            expanded && 'rotate-90',
          )}
        />
      </button>

      {expanded ? (
        <div className="mt-1 flex min-w-0 flex-col gap-0.5 rounded-lg border border-border/60 bg-card/30 p-1">
          {items.map((item) => (
            <SubagentRow
              key={item.id}
              {...item}
              inspectLabel={inspectLabel}
              onNavigate={onNavigate}
              onInspect={onInspect}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
});
