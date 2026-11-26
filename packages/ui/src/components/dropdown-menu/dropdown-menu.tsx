import { DropdownMenu as Primitive } from 'radix-ui';
import { type ComponentProps, memo, type ReactElement } from 'react';
import { cn } from '../../lib/cn';
import { type MenuEntry, MenuItems } from '../menu-items/menu-items';
import { floatingMenuStyle } from '../shared/overlay-styles';

interface DropdownMenuProps extends Omit<ComponentProps<typeof Primitive.Root>, 'children'> {
  trigger: ReactElement;
  items: readonly MenuEntry[];
  width?: 'default' | 'compact' | 'wide';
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
          )}
        >
          <MenuItems primitive={Primitive} items={items} />
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
