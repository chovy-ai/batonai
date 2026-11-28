import { DropdownMenu as Primitive } from 'radix-ui';
import { type ComponentProps, memo, type ReactElement, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { type MenuEntry, MenuItems } from '../menu-items/menu-items';
import { floatingMenuStyle } from '../shared/overlay-styles';

interface DropdownMenuProps extends Omit<ComponentProps<typeof Primitive.Root>, 'children'> {
  trigger: ReactElement;
  footer?: ReactNode;
  items: readonly MenuEntry[];
  width?: 'default' | 'compact' | 'wide' | 'conversation' | 'conversation-list';
  align?: ComponentProps<typeof Primitive.Content>['align'];
}

export const DropdownMenu = memo(function DropdownMenu({
  trigger,
  footer,
  items,
  width = 'default',
  align = 'start',
  ...props
}: DropdownMenuProps) {
  return (
    <Primitive.Root {...props}>
      <Primitive.Trigger asChild>{trigger}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          align={align}
          sideOffset={width === 'compact' ? 4 : 6}
          collisionPadding={8}
          data-slot="dropdown-menu"
          className={cn(
            floatingMenuStyle,
            'baton-scrollbar max-h-(--radix-dropdown-menu-content-available-height) min-w-40 overflow-y-auto overscroll-contain',
            width === 'compact' &&
              'min-w-44 py-1 [&_[role=menuitem]]:min-h-6 [&_[role=menuitem]]:py-0.5',
            width === 'wide' && 'min-w-72',
            (width === 'conversation' || width === 'conversation-list') &&
              'w-[286px] p-1.5 [&_[role=menuitem]]:h-7 [&_[role=menuitem]]:min-h-7 [&_[role=menuitem]]:py-0 [&_[role=separator]]:my-1.5',
            width === 'conversation' &&
              'baton-conversation w-60 rounded-(--baton-radius-panel-compact) [&_[role=menuitem][data-highlighted]]:text-foreground [&_[role=menuitem][data-highlighted]>span:first-of-type]:-translate-y-[0.6px] [&_[role=menuitem]>span[aria-hidden]]:text-muted-foreground [&_[role=menuitem]:hover]:outline-none [&_[role=menuitem]]:text-subtle-foreground [&_[role=menuitem][data-highlighted]]:font-medium [&_[role=menuitem]]:gap-2 [&_[role=menuitem]]:h-7.5 [&_[role=menuitem]]:min-h-7.5 [&_[role=menuitem]]:mb-0.75 [&_[role=menuitem]]:text-label [&_[role=menuitem]>span]:translate-y-[0.4px] [&_[role=menuitem]>span:first-of-type]:whitespace-nowrap [&_[role=menuitem]>span[aria-hidden]]:pl-0 [&_[role=menuitem]>span[aria-hidden]]:text-stream-timestamp [&_[role=menuitem]>svg]:size-3.5 [&_[data-slot=menu-label]]:h-7 [&_[data-slot=menu-label]]:pt-[7.25px] [&_[data-slot=menu-label]]:font-semibold [&_[data-slot=menu-label]]:font-mono [&_[data-slot=menu-label]]:text-stream-chip [&_[role=separator]]:mt-2.25 [&_[role=separator]]:mb-2 [&_[data-slot=dropdown-menu-footer]]:pt-2.5 [&_[data-slot=dropdown-menu-footer]]:pb-3 [&_[data-slot=dropdown-menu-footer]]:text-stream-timestamp/5',
            width === 'conversation-list' &&
              'baton-conversation-chrome w-[324px] rounded-xl pb-[13px] [&_[role=menuitem]:hover]:outline-none [&_[role=menuitem]]:gap-1.75 [&_[role=menuitem]>svg]:size-3.75 [&_[role=menuitem][aria-haspopup]]:gap-1.5 [&_[role=menuitem][aria-haspopup]>svg]:-translate-x-0.75 [&_[role=menuitem][aria-haspopup]>svg[data-icon=chevron-right]]:translate-x-0 [&_[role=menuitem][aria-haspopup]>svg[data-icon=chevron-right]]:text-muted-foreground [&_[role=menuitem][aria-haspopup]>svg[data-icon=chevron-right]]:size-3.5 [&_[role=menuitem][aria-haspopup]>span]:relative [&_[role=menuitem][aria-haspopup]>span]:-top-px [&_[role=menuitem][aria-haspopup]>span:not(:first-child)]:top-[-0.5px] [&_[role=menuitem][data-highlighted]>span:first-of-type]:top-[-0.5px] [&_[data-slot=menu-label]+[role=menuitem]:not([aria-haspopup])>span]:relative [&_[data-slot=menu-label]+[role=menuitem]:not([aria-haspopup])>span]:-top-px [&_[data-slot=menu-label]]:h-6.5 [&_[data-slot=menu-label]]:pt-1 [&_[data-slot=menu-label]]:pb-0 [&_[data-slot=menu-label]]:text-caption [&_[data-slot=menu-label]:not(:first-child)]:h-4 [&_[data-slot=menu-label]:not(:first-child)]:pt-0.5 [&_[role=menuitem]]:h-8 [&_[role=menuitem]]:min-h-8 [&_[role=menuitem]]:pl-2.5 [&_[role=menuitem]]:pr-1.5 [&_[role=menuitem]]:text-label [&_[role=menuitem]>span]:translate-y-[0.4px] [&_[role=menuitem][data-highlighted]]:font-medium [&_[role=separator]]:my-1.5 [&_[data-slot=menu-label]+[role=menuitem]:not([aria-haspopup])]:h-8.5',
          )}
        >
          <MenuItems primitive={Primitive} items={items} />
          {footer && (
            <div
              data-slot="dropdown-menu-footer"
              className="px-2 pt-2 pb-2.5 text-stream-badge text-muted-foreground"
            >
              {footer}
            </div>
          )}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
