import { Collapsible as Primitive } from 'radix-ui';
import { type ComponentProps, memo, type ReactNode } from 'react';
import { ChevronRight } from '../../icons';
import { cn } from '../../lib/cn';

interface CollapsibleProps
  extends Pick<
    ComponentProps<typeof Primitive.Root>,
    'open' | 'defaultOpen' | 'onOpenChange' | 'disabled'
  > {
  title: string;
  triggerDescription?: string;
  icon?: ReactNode;
  summary?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  appearance?: 'card' | 'inline' | 'plain' | 'log-entry';
}

const appearanceStyles = {
  card: {
    root: 'rounded-lg border border-border bg-card',
    trigger: 'min-h-9 w-full rounded-lg px-3 py-2 text-body font-medium hover:bg-hover',
    content: 'border-t border-divider p-3',
  },
  inline: {
    root: 'min-w-0',
    trigger:
      'min-h-6 max-w-full rounded-md px-1.5 py-0.5 text-caption text-muted-foreground hover:bg-hover',
    content: 'mt-1 border-s border-rail ps-3 text-label leading-relaxed',
  },
  'log-entry': {
    root: 'min-w-0',
    trigger:
      'min-h-7 w-full rounded-md px-1.5 py-1 text-caption text-muted-foreground hover:bg-hover',
    content: 'mt-1 border-s border-rail ps-3 text-label leading-relaxed',
  },
  plain: {
    root: 'min-w-0',
    trigger: 'min-h-9 w-full rounded-lg px-2 py-2 text-label font-medium hover:bg-hover',
    content: '',
  },
};

export const Collapsible = memo(function Collapsible({
  title,
  triggerDescription,
  icon,
  summary,
  actions,
  children,
  appearance = 'card',
  ...props
}: CollapsibleProps) {
  const logEntry = appearance === 'log-entry';
  const inline = appearance === 'inline' || logEntry;
  const styles = appearanceStyles[appearance];
  const trigger = (
    <Primitive.Trigger
      aria-description={triggerDescription}
      className={cn(
        'group flex min-w-0 items-center gap-2 text-start focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50',
        styles.trigger,
        actions && 'flex-1',
      )}
    >
      <ChevronRight
        size={14}
        aria-hidden="true"
        className={cn(
          'shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:duration-(--baton-duration-panel) motion-safe:ease-panel group-data-[state=open]:rotate-90',
          inline && 'order-last size-3',
        )}
      />
      {icon && (
        <span aria-hidden="true" className="flex shrink-0 text-muted-foreground [&_svg]:size-3.5">
          {icon}
        </span>
      )}
      <span className={cn('min-w-0 flex-1', logEntry ? 'truncate' : '[overflow-wrap:anywhere]')}>
        {title}
      </span>
      {logEntry && summary ? (
        <span className="max-w-1/2 shrink-0 truncate">{summary}</span>
      ) : (
        summary
      )}
    </Primitive.Trigger>
  );
  return (
    <Primitive.Root {...props} data-slot="collapsible" className={styles.root}>
      {actions ? (
        <div className="flex min-w-0 items-center gap-1">
          {trigger}
          <div className="shrink-0 pe-1">{actions}</div>
        </div>
      ) : (
        trigger
      )}
      <Primitive.Content
        className={cn(
          'min-w-0 text-body motion-safe:animate-[baton-panel-in_var(--baton-duration-panel)_var(--baton-ease-panel)]',
          styles.content,
        )}
      >
        {children}
      </Primitive.Content>
    </Primitive.Root>
  );
});
