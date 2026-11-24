import { ContextMenu as Primitive } from 'radix-ui';
import { type ComponentProps, type KeyboardEvent, memo, type ReactElement } from 'react';
import { cn } from '../../lib/cn';
import { type MenuEntry, MenuItems } from '../menu-items/menu-items';
import { floatingMenuStyle } from '../shared/overlay-styles';

interface ContextMenuProps extends Omit<ComponentProps<typeof Primitive.Root>, 'children'> {
  children: ReactElement;
  items: readonly MenuEntry[];
  width?: 'default' | 'wide';
  disabled?: boolean;
}

function openFromKeyboard(event: KeyboardEvent<HTMLElement>) {
  if (
    event.defaultPrevented ||
    event.repeat ||
    (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10'))
  ) {
    return;
  }

  event.preventDefault();
  const trigger = event.currentTarget;
  const { left, bottom } = trigger.getBoundingClientRect();
  // Use the same Radix anchor and focus handling as a pointer context-menu event.
  trigger.dispatchEvent(
    new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: left,
      clientY: bottom,
    }),
  );
}

export const ContextMenu = memo(function ContextMenu({
  children,
  items,
  width = 'default',
  disabled,
  ...props
}: ContextMenuProps) {
  return (
    <Primitive.Root {...props}>
      <Primitive.Trigger
        asChild
        disabled={disabled}
        onKeyDown={disabled ? undefined : openFromKeyboard}
      >
        {children}
      </Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          collisionPadding={8}
          data-slot="context-menu"
          className={cn(
            floatingMenuStyle,
            'baton-scrollbar max-h-(--radix-context-menu-content-available-height) min-w-40 overflow-y-auto overscroll-contain',
            width === 'wide' && 'min-w-56 [&_[role=menuitem]]:min-h-8',
          )}
        >
          <MenuItems primitive={Primitive} items={items} />
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
});
