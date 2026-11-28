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
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { X } from '../../icons';
import { cn } from '../../lib/cn';
import { AttentionDot } from '../attention-dot/attention-dot';
import { Button } from '../button/button';
import { tabStripStyle } from './tabs-styles';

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
  appearance?: 'default' | 'underline' | 'segmented' | 'resource';
  layout?: 'default' | 'fill';
  toolbarStart?: ReactNode;
  toolbarEnd?: ReactNode;
  onTabClick?: ComponentProps<typeof Primitive.Trigger>['onClick'];
  onClose?: (value: string) => void;
  keepMounted?: boolean;
}

export const Tabs = memo(function Tabs({
  label,
  items,
  appearance = 'default',
  layout = 'default',
  toolbarStart,
  toolbarEnd,
  onTabClick,
  onClose,
  keepMounted,
  ...props
}: TabsProps) {
  const t = useTranslator(uiMessages);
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
  const segmented = appearance === 'segmented';
  const resource = appearance === 'resource';
  const underline = appearance === 'underline' || resource;
  const underlineToolbar = underline && (toolbarStart || toolbarEnd || layout === 'fill');
  const tabList = (
    <Primitive.List
      ref={strip}
      aria-label={label}
      className={tabStripStyle(segmented, Boolean(underlineToolbar), layout === 'fill', resource)}
    >
      {items.map(({ value, label, disabled, needsAttention, closable }) => (
        <div role="presentation" className="flex shrink-0 items-center" key={value}>
          <Primitive.Trigger
            value={value}
            disabled={disabled}
            onClick={onTabClick}
            aria-description={needsAttention ? t('tabsNeedsAttention') : undefined}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:opacity-50',
              segmented
                ? 'h-7 rounded-md px-2.5 text-caption font-medium data-[state=active]:bg-popover data-[state=active]:text-foreground data-[state=active]:shadow-control'
                : underline
                  ? cn(
                      'pb-0.5 text-caption font-normal data-[state=active]:ring-shadow-tab-indicator data-[state=active]:text-foreground',
                      layout === 'fill'
                        ? 'h-(--baton-page-header-height) px-0.5 text-stream-title data-[state=active]:font-semibold'
                        : 'h-8.5 px-0.5 text-compact-label data-[state=active]:font-medium',
                    )
                  : 'h-9 border-b-2 border-transparent px-3 text-label font-medium hover:bg-muted data-[state=active]:border-primary data-[state=active]:bg-selection data-[state=active]:text-foreground data-[state=active]:hover:bg-selection-hover',
              resource && 'w-[calc-size(max-content,round(up,size,1px))]',
            )}
          >
            <span
              className={cn(
                'max-w-44 truncate',
                underline && (layout === 'fill' ? 'translate-y-[1.5px]' : 'translate-y-px'),
                resource && 'translate-y-[0.5px]',
              )}
            >
              {label}
            </span>
            {needsAttention && <AttentionDot />}
          </Primitive.Trigger>
          {closable && onClose && (
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={t('tabsCloseItem', { label })}
              data-tab-value={value}
              onClick={close}
            >
              <X aria-hidden="true" />
            </Button>
          )}
        </div>
      ))}
    </Primitive.List>
  );
  return (
    <Primitive.Root
      {...props}
      data-slot="tabs"
      className={cn(
        layout === 'fill' && 'flex min-h-0 flex-1 flex-col',
        resource && 'baton-conversation-chrome',
      )}
    >
      {segmented ? (
        <div
          className={cn(
            'flex shrink-0 items-center gap-3 border-b border-border',
            layout === 'fill' ? 'h-(--baton-page-header-height) px-3 sm:px-4' : 'h-11 px-2',
            toolbarStart ? 'justify-end' : 'justify-between',
          )}
        >
          {toolbarStart && <div className="mr-auto min-w-0">{toolbarStart}</div>}
          {tabList}
          {toolbarEnd}
        </div>
      ) : underlineToolbar ? (
        <div
          data-slot="tabs-header"
          className={cn(
            'flex shrink-0 items-center gap-2 pb-px ring-shadow-divider-bottom',
            layout === 'fill' ? 'h-(--baton-page-header-height) px-4' : 'h-8.5 px-3',
          )}
        >
          {toolbarStart && <div className="flex shrink-0 items-center">{toolbarStart}</div>}
          {tabList}
          {toolbarEnd && (
            <div className="ml-auto flex shrink-0 items-center gap-1">{toolbarEnd}</div>
          )}
        </div>
      ) : (
        tabList
      )}
      {items.map(({ value, content }) => (
        <Primitive.Content
          key={value}
          value={value}
          forceMount={keepMounted ? true : undefined}
          className={cn(
            'text-body focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring data-[state=inactive]:hidden',
            !segmented && !(underline && layout === 'fill') && (underline ? 'py-1' : 'py-3'),
            layout === 'fill' && 'baton-scrollbar min-h-0 flex-1 overflow-auto',
          )}
        >
          {content}
        </Primitive.Content>
      ))}
    </Primitive.Root>
  );
});
