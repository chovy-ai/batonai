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
  subtitle?: string;
  monospaceTitle?: boolean;
  triggerDescription?: string;
  icon?: ReactNode;
  summary?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  appearance?: 'card' | 'inline' | 'plain' | 'log-entry' | 'tray';
  tone?: 'default' | 'warning';
}

const appearanceStyles = {
  card: {
    root: 'rounded-lg bg-card ring-shadow-control forced-colors:border forced-colors:border-border',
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
      'min-h-5 w-full rounded-md px-1.5 py-0.5 text-caption leading-snug text-muted-foreground hover:bg-hover',
    content: 'mt-0.5 ps-5.5 text-label leading-relaxed',
  },
  plain: {
    root: 'min-w-0',
    trigger: 'min-h-9 w-full rounded-lg px-2 py-2 text-label font-medium hover:bg-hover',
    content: '',
  },
  tray: {
    root: 'grid min-w-0 rounded-(--baton-radius-conversation-tray) bg-composer-tray p-1 shadow-composer-tray forced-colors:border forced-colors:border-border',
    trigger:
      'min-h-6.5 w-full rounded-md px-2 py-0.5 text-caption font-medium text-muted-foreground hover:text-foreground',
    content:
      'mt-0.5 rounded-(--baton-radius-sheet) bg-composer p-1 ring-shadow-composer forced-colors:border forced-colors:border-border',
  },
};

export const Collapsible = memo(function Collapsible({
  title,
  subtitle,
  monospaceTitle = false,
  triggerDescription,
  icon,
  summary,
  actions,
  children,
  appearance = 'card',
  tone = 'default',
  ...props
}: CollapsibleProps) {
  const logEntry = appearance === 'log-entry';
  const inline = appearance === 'inline' || logEntry;
  const tray = appearance === 'tray';
  const styles = appearanceStyles[appearance];
  const trigger = (
    <Primitive.Trigger
      aria-description={triggerDescription}
      className={cn(
        'group flex min-w-0 items-center gap-1.5 text-start focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50',
        !tray && !logEntry && 'gap-2',
        styles.trigger,
        tone === 'warning' && 'text-warning-foreground hover:text-warning-foreground',
        actions && 'flex-1',
      )}
    >
      <ChevronRight
        size={tray ? 12 : 14}
        aria-hidden="true"
        className={cn(
          'shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:duration-(--baton-duration-panel) motion-safe:ease-panel group-data-[state=open]:rotate-90',
          inline && 'order-last size-3',
        )}
      />
      {icon && (
        <span
          aria-hidden="true"
          className={cn(
            'flex shrink-0 text-muted-foreground',
            logEntry ? '[&_svg]:size-3' : '[&_svg]:size-3.5',
          )}
        >
          {icon}
        </span>
      )}
      <span
        className={cn(
          'min-w-0',
          monospaceTitle && 'font-mono',
          tray
            ? 'truncate'
            : logEntry
              ? subtitle
                ? 'shrink-0 truncate font-medium text-foreground'
                : 'flex-1 truncate font-medium text-foreground'
              : 'flex-1 [overflow-wrap:anywhere]',
        )}
      >
        {title}
      </span>
      {subtitle && (
        <span
          className={cn(
            'min-w-0 flex-1 truncate text-muted-foreground',
            monospaceTitle && 'font-mono',
          )}
        >
          {subtitle}
        </span>
      )}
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
