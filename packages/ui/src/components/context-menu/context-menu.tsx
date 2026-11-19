import { ContextMenu as Primitive } from 'radix-ui';
import { type ComponentProps, memo, type ReactElement } from 'react';
import { cn } from '../../lib/cn';
import { type MenuEntry, MenuItems } from '../menu-items/menu-items';
import { floatingMenuStyle } from '../shared/overlay-styles';

interface ContextMenuProps extends Omit<ComponentProps<typeof Primitive.Root>, 'children'> {
  children: ReactElement;
  items: readonly MenuEntry[];
  disabled?: boolean;
}

export const ContextMenu = memo(function ContextMenu({
  children,
  items,
  disabled,
  ...props
}: ContextMenuProps) {
  return (
    <Primitive.Root {...props}>
      <Primitive.Trigger asChild disabled={disabled}>
        {children}
      </Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          collisionPadding={8}
          data-slot="context-menu"
          className={cn(
            floatingMenuStyle,
            'baton-scrollbar max-h-(--radix-context-menu-content-available-height) min-w-40 overflow-y-auto overscroll-contain',
          )}
        >
          <MenuItems primitive={Primitive} items={items} />
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
