import { Tabs as Primitive } from 'radix-ui';
import {
  type ComponentProps,
  type MouseEvent,
  memo,
  type ReactNode,
  useLayoutEffect,
  useRef,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { X } from '../../icons';
import { cn } from '../../lib/cn';
import { AttentionDot } from '../attention-dot/attention-dot';
import { Button } from '../button/button';

interface TabItem {
  value: string;
  label: string;
  content: ReactNode;
  disabled?: boolean;
  needsAttention?: boolean;
  closable?: boolean;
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
  onClose?: (value: string) => void;
  keepMounted?: boolean;
}

export const Tabs = memo(function Tabs({
  label,
  items,
  appearance = 'default',
  onTabClick,
  onClose,
  keepMounted,
  ...props
}: TabsProps) {
  const close = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const value = event.currentTarget.dataset.tabValue;
    if (value !== undefined) {
      onClose?.(value);
    }
  });
  const strip = useRef<HTMLDivElement>(null);
  const selected = props.value;
  useLayoutEffect(() => {
    const list = strip.current;
    const active = list?.querySelector('[role="tab"][aria-selected="true"]')?.parentElement;
    if (selected !== undefined && list && active) {
      const viewport = list.getBoundingClientRect();
      const tab = active.getBoundingClientRect();
      if (tab.right > viewport.right) {
        list.scrollLeft += tab.right - viewport.right;
      } else if (tab.left < viewport.left) {
        list.scrollLeft -= viewport.left - tab.left;
      }
    }
  }, [selected]);
  return (
    <Primitive.Root {...props} data-slot="tabs">
      <Primitive.List
        ref={strip}
        aria-label={label}
        className="baton-scrollbar flex overflow-x-auto overscroll-x-contain border-b border-border"
      >
        {items.map(({ value, label, disabled, needsAttention, closable }) => (
          <div role="presentation" className="flex shrink-0 items-center" key={value}>
            <Primitive.Trigger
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
              <span className="max-w-44 truncate">{label}</span>
              {needsAttention && <AttentionDot />}
            </Primitive.Trigger>
            {closable && onClose && (
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={`关闭 ${label}`}
                data-tab-value={value}
                onClick={close}
              >
                <X aria-hidden="true" />
              </Button>
            )}
          </div>
        ))}
      </Primitive.List>
      {items.map(({ value, content }) => (
        <Primitive.Content
          key={value}
          value={value}
          forceMount={keepMounted ? true : undefined}
          className="py-3 text-body focus-visible:outline-2 focus-visible:outline-ring data-[state=inactive]:hidden"
        >
          {content}
        </Primitive.Content>
      ))}
    </Primitive.Root>
  );
});
