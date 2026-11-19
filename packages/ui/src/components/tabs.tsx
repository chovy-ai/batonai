import { Tabs as Primitive } from 'radix-ui';
import { type ComponentProps, memo, type ReactNode } from 'react';

interface TabItem {
  value: string;
  label: string;
  content: ReactNode;
  disabled?: boolean;
}

interface TabsProps
  extends Pick<
    ComponentProps<typeof Primitive.Root>,
    'value' | 'defaultValue' | 'onValueChange' | 'activationMode'
  > {
  label: string;
  items: readonly TabItem[];
}

export const Tabs = memo(function Tabs({ label, items, ...props }: TabsProps) {
  return (
    <Primitive.Root {...props} data-slot="tabs">
      <Primitive.List aria-label={label} className="flex overflow-x-auto border-b border-border">
        {items.map(({ value, label, disabled }) => (
          <Primitive.Trigger
            key={value}
            value={value}
            disabled={disabled}
            className="h-9 shrink-0 border-b-2 border-transparent px-3 text-label font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:opacity-50 data-[state=active]:border-brand data-[state=active]:text-brand-ink"
          >
            {label}
          </Primitive.Trigger>
        ))}
      </Primitive.List>
      {items.map(({ value, content }) => (
        <Primitive.Content
          key={value}
          value={value}
          className="py-3 text-body focus-visible:outline-2 focus-visible:outline-ring"
        >
          {content}
        </Primitive.Content>
      ))}
    </Primitive.Root>
  );
});
