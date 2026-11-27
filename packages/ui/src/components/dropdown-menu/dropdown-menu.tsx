import { DropdownMenu as Primitive } from 'radix-ui';
import { type ComponentProps, memo, type ReactElement } from 'react';
import { cn } from '../../lib/cn';
import { type MenuEntry, MenuItems } from '../menu-items/menu-items';
import { floatingMenuStyle } from '../shared/overlay-styles';

interface DropdownMenuProps extends Omit<ComponentProps<typeof Primitive.Root>, 'children'> {
  trigger: ReactElement;
  items: readonly MenuEntry[];
  width?: 'default' | 'compact' | 'wide' | 'conversation' | 'conversation-list';
  align?: ComponentProps<typeof Primitive.Content>['align'];
}

export const DropdownMenu = memo(function DropdownMenu({
  trigger,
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
            width === 'conversation' && '[&_[data-slot=menu-label]]:h-6',
            width === 'conversation-list' &&
              '[&_[data-slot=menu-label]]:h-4 [&_[data-slot=menu-label]]:py-0 [&_[role=menuitem][aria-haspopup=menu]]:h-6.5 [&_[role=menuitem][aria-haspopup=menu]]:min-h-6.5 [&_[role=separator]]:my-1.25',
          )}
        >
          <MenuItems primitive={Primitive} items={items} />
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
