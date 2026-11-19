import { Collapsible as Primitive } from 'radix-ui';
import { type ComponentProps, memo, type ReactNode } from 'react';
import { ChevronRight } from '../../icons';

interface CollapsibleProps
  extends Pick<
    ComponentProps<typeof Primitive.Root>,
    'open' | 'defaultOpen' | 'onOpenChange' | 'disabled'
  > {
  title: string;
  summary?: ReactNode;
  children: ReactNode;
}

export const Collapsible = memo(function Collapsible({
  title,
  summary,
  children,
  ...props
}: CollapsibleProps) {
  return (
    <Primitive.Root
      {...props}
      data-slot="collapsible"
      className="rounded-lg border border-border bg-card"
    >
      <Primitive.Trigger className="group flex min-h-9 w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-label font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50">
        <ChevronRight
          size={14}
          aria-hidden="true"
          className="shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:duration-(--baton-duration-panel) motion-safe:ease-panel group-data-[state=open]:rotate-90"
        />
        <span className="min-w-0 flex-1">{title}</span>
        {summary}
      </Primitive.Trigger>
      <Primitive.Content className="border-t border-border p-3 text-body motion-safe:animate-[baton-panel-in_var(--baton-duration-panel)_var(--baton-ease-panel)]">
        {children}
      </Primitive.Content>
    </Primitive.Root>
  );
});
