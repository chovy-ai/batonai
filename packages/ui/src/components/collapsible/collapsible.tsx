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
  icon?: ReactNode;
  summary?: ReactNode;
  children: ReactNode;
  appearance?: 'card' | 'inline';
}

export const Collapsible = memo(function Collapsible({
  title,
  icon,
  summary,
  children,
  appearance = 'card',
  ...props
}: CollapsibleProps) {
  const inline = appearance === 'inline';
  return (
    <Primitive.Root
      {...props}
      data-slot="collapsible"
      className={inline ? 'min-w-0' : 'rounded-lg border border-border bg-card'}
    >
      <Primitive.Trigger
        className={cn(
          'group flex min-w-0 items-center gap-2 text-start hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50',
          inline
            ? 'min-h-6 max-w-full rounded-md px-1.5 py-0.5 text-caption text-muted-foreground'
            : 'min-h-9 w-full rounded-lg px-3 py-2 text-label font-medium',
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
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{title}</span>
        {summary}
      </Primitive.Trigger>
      <Primitive.Content
        className={cn(
          'min-w-0 text-body motion-safe:animate-[baton-panel-in_var(--baton-duration-panel)_var(--baton-ease-panel)]',
          inline ? 'mt-1 border-s border-border ps-3' : 'border-t border-border p-3',
        )}
      >
        {children}
      </Primitive.Content>
    </Primitive.Root>
  );
});
