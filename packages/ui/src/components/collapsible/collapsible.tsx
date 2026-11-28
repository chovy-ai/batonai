import { Collapsible as Primitive } from 'radix-ui';
import { type ComponentProps, memo, type ReactNode } from 'react';
import { ChevronRight } from '../../icons';
import { cn } from '../../lib/cn';
import { CollapsibleContent } from './collapsible-content';
import { useCollapsibleState } from './use-collapsible-state';

interface CollapsibleProps
  extends Pick<
    ComponentProps<typeof Primitive.Root>,
    'open' | 'defaultOpen' | 'onOpenChange' | 'disabled'
  > {
  title: string;
  titlePrefix?: ReactNode;
  subtitle?: ReactNode;
  monospaceTitle?: boolean;
  triggerDescription?: string;
  showIndicator?: boolean;
  icon?: ReactNode;
  summary?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  appearance?: 'card' | 'inline' | 'plain' | 'log-entry' | 'tray' | 'conversation-tray';
  tone?: 'default' | 'warning';
}

const appearanceStyles = {
  card: {
    root: 'rounded-lg bg-card ring-shadow-control forced-colors:border forced-colors:border-border',
    trigger: 'min-h-9 w-full rounded-lg px-3 py-2 text-body font-medium hover:bg-hover',
    content: 'ring-shadow-divider-top p-3',
  },
  inline: {
    root: 'min-w-0',
    trigger:
      'min-h-6 max-w-full rounded-md px-1.5 py-0.5 text-caption text-muted-foreground hover:bg-hover',
    content: 'mt-1 ring-shadow-divider-start ps-3 text-label leading-relaxed',
  },
  'log-entry': {
    root: 'baton-conversation min-w-0',
    trigger:
      'min-h-6 w-full rounded-md ps-3 pe-0 py-0 text-label leading-4 text-muted-foreground hover:bg-hover',
    content: 'ps-9.25 pb-1 text-label leading-relaxed',
  },
  plain: {
    root: 'min-w-0',
    trigger: 'min-h-9 w-full rounded-lg px-2 py-2 text-label font-medium hover:bg-hover',
    content: '',
  },
  'conversation-tray': {
    root: 'baton-conversation min-w-0 rounded-(--baton-radius-sheet) bg-composer-tray ring-shadow-divider',
    trigger: 'min-h-8 w-full px-3 py-0 text-caption font-semibold',
    content: 'px-1.5 py-1.5 ring-shadow-divider',
  },
  tray: {
    root: 'grid min-w-0 rounded-(--baton-radius-conversation-tray) bg-composer-tray p-1 shadow-composer-tray forced-colors:border forced-colors:border-border',
    trigger:
      'min-h-6.5 w-full rounded-md px-2 py-0.5 text-caption font-medium text-muted-foreground hover:text-foreground',
    content:
      'mt-0.5 rounded-(--baton-radius-sheet) bg-composer p-1 ring-shadow-composer forced-colors:border forced-colors:border-border',
  },
};

function titleLayout(tray: boolean, log: boolean, hasSubtitle: boolean) {
  if (tray) {
    return 'truncate';
  }
  if (!log) {
    return 'flex-1 [overflow-wrap:anywhere]';
  }
  return hasSubtitle
    ? 'shrink-0 truncate font-normal text-muted-foreground'
    : 'flex-1 truncate font-normal text-muted-foreground';
}

export const Collapsible = memo(function Collapsible({
  title,
  titlePrefix,
  subtitle,
  monospaceTitle = false,
  triggerDescription,
  showIndicator = true,
  icon,
  summary,
  actions,
  children,
  appearance = 'card',
  tone = 'default',
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  ...props
}: CollapsibleProps) {
  const [open, change] = useCollapsibleState(controlledOpen, defaultOpen, onOpenChange);
  const logEntry = appearance === 'log-entry';
  const inline = appearance === 'inline' || logEntry;
  const tray = appearance === 'tray' || appearance === 'conversation-tray';
  const styles = appearanceStyles[appearance];
  const trigger = (
    <Primitive.Trigger
      data-appearance={appearance}
      aria-description={triggerDescription}
      className={cn(
        'group relative flex min-w-0 items-center gap-1.75 text-start outline-none focus-visible:ring-shadow-task-selection disabled:opacity-50',
        !tray && !logEntry && 'gap-2',
        styles.trigger,
        tone === 'warning' && 'text-warning-foreground hover:text-warning-foreground',
        actions && 'flex-1',
      )}
    >
      {showIndicator && (
        <ChevronRight
          size={tray ? 12 : 14}
          aria-hidden="true"
          className={cn(
            'shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:duration-(--baton-duration-panel) motion-safe:ease-panel group-data-[state=open]:rotate-90',
            inline && 'order-last size-3',
            logEntry && 'size-3 -ml-px',
          )}
          data-slot="collapsible-chevron"
        />
      )}
      {icon && (
        <span
          aria-hidden="true"
          data-slot="collapsible-icon"
          className={cn(
            'flex shrink-0 text-muted-foreground',
            logEntry ? 'mr-1 [&_svg]:size-3.5' : '[&_svg]:size-3.5',
          )}
        >
          {icon}
        </span>
      )}
      {titlePrefix}
      <span
        data-slot="collapsible-title"
        className={cn(
          'min-w-0',
          logEntry && 'translate-y-[0.4px]',
          monospaceTitle && 'font-mono text-label',
          titleLayout(tray, logEntry, Boolean(subtitle)),
          monospaceTitle && subtitle && 'max-w-[80%] shrink',
        )}
      >
        {title}
      </span>
      {subtitle && (
        <span
          data-slot="collapsible-subtitle"
          className={cn(
            'min-w-0 flex-1 truncate text-muted-foreground',
            logEntry && 'translate-y-[0.4px] ml-px',
            monospaceTitle && 'font-mono text-label',
          )}
        >
          {subtitle}
        </span>
      )}
      {logEntry && summary ? (
        <span
          data-slot="collapsible-summary"
          className="inline-flex items-center justify-center translate-y-[0.6px] ms-auto max-w-1/3 shrink-0 truncate font-mono text-caption text-faint-foreground"
        >
          <span data-slot="collapsible-summary-text" className="-translate-y-px">
            {summary}
          </span>
        </span>
      ) : (
        summary
      )}
    </Primitive.Trigger>
  );
  return (
    <Primitive.Root
      {...props}
      open={open}
      onOpenChange={change}
      data-slot="collapsible"
      className={styles.root}
    >
      {actions ? (
        <div className="flex min-w-0 items-center gap-1">
          {trigger}
          <div className="shrink-0 pe-1">{actions}</div>
        </div>
      ) : (
        trigger
      )}
      <CollapsibleContent open={open} className={styles.content}>
        {children}
      </CollapsibleContent>
    </Primitive.Root>
  );
});
