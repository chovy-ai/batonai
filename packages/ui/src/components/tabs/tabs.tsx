import { Tabs as Primitive } from 'radix-ui';
import { type ComponentProps, memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { AttentionDot } from '../attention-dot/attention-dot';

interface TabItem {
  value: string;
  label: string;
  content: ReactNode;
  disabled?: boolean;
  needsAttention?: boolean;
}

interface TabsProps
  extends Pick<
    ComponentProps<typeof Primitive.Root>,
    'value' | 'defaultValue' | 'onValueChange' | 'activationMode'
  > {
  label: string;
  items: readonly TabItem[];
  appearance?: 'default' | 'underline';
  onTabClick?: ComponentProps<typeof Primitive.Trigger>['onClick'];
}

export const Tabs = memo(function Tabs({
  label,
  items,
  appearance = 'default',
  onTabClick,
  ...props
}: TabsProps) {
  return (
    <Primitive.Root {...props} data-slot="tabs">
      <Primitive.List
        aria-label={label}
        className="baton-scrollbar flex overflow-x-auto overscroll-x-contain border-b border-border"
      >
        {items.map(({ value, label, disabled, needsAttention }) => (
          <Primitive.Trigger
            key={value}
            value={value}
            disabled={disabled}
            onClick={onTabClick}
            aria-description={needsAttention ? '需要关注' : undefined}
            className={cn(
              'inline-flex h-9 shrink-0 items-center gap-1.5 border-b-2 border-transparent px-3 text-label font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:opacity-50',
              appearance === 'underline'
                ? 'data-[state=active]:border-link data-[state=active]:text-link'
                : 'data-[state=active]:border-foreground data-[state=active]:bg-selection data-[state=active]:text-foreground data-[state=active]:hover:bg-selection-hover',
            )}
          >
            {label}
            {needsAttention && <AttentionDot />}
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
