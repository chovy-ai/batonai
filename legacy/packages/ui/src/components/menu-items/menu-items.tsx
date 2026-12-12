import type { ContextMenu, DropdownMenu } from 'radix-ui';
import { memo, type ReactNode, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, ChevronRight, Minus } from '../../icons';
import { cn } from '../../lib/cn';
import { formatShortcut, type ShortcutKey } from '../../lib/shortcut';
import { floatingMenuStyle, menuItemStyle } from '../shared/overlay-styles';

export type MenuEntry =
  | { id: string; type: 'separator' }
  | { id: string; type: 'label'; label: string }
  | {
      id: string;
      type: 'submenu';
      label: string;
      icon?: ReactNode;
      value?: string;
      indicator?: ReactNode;
      items: readonly MenuEntry[];
      disabled?: boolean;
    }
  | {
      id: string;
      type: 'checkbox';
      label: string;
      checked: boolean | 'indeterminate';
      onCheckedChange: (checked: boolean) => void;
      disabled?: boolean;
    }
  | {
      id: string;
      type?: 'action';
      label: string;
      icon?: ReactNode;
      shortcut?: string | readonly ShortcutKey[];
      variant?: 'destructive';
      onSelect: () => void;
      disabled?: boolean;
    };

interface MenuItemsProps {
  primitive: Pick<
    typeof DropdownMenu | typeof ContextMenu,
    | 'Item'
    | 'Separator'
    | 'Label'
    | 'CheckboxItem'
    | 'ItemIndicator'
    | 'Sub'
    | 'SubTrigger'
    | 'SubContent'
    | 'Portal'
  >;
  items: readonly MenuEntry[];
}

const MenuSubmenu = memo(function MenuSubmenu({
  primitive: Menu,
  item,
}: {
  primitive: MenuItemsProps['primitive'];
  item: Extract<MenuEntry, { type: 'submenu' }>;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLDivElement>(null);
  const dismiss = usePersistCallback((event: KeyboardEvent) => {
    // Radix otherwise closes the root menu when Escape is pressed in a submenu.
    event.preventDefault();
    setOpen(false);
    trigger.current?.focus();
  });

  return (
    <Menu.Sub open={open} onOpenChange={setOpen}>
      <Menu.SubTrigger
        ref={trigger}
        disabled={item.disabled}
        className={cn(menuItemStyle, 'data-[state=open]:bg-selection')}
      >
        {item.icon}
        <span className="flex-1">{item.label}</span>
        {item.value && <span className="text-caption text-muted-foreground">{item.value}</span>}
        {item.indicator ?? <ChevronRight size={14} aria-hidden="true" />}
      </Menu.SubTrigger>
      <Menu.Portal>
        <Menu.SubContent
          sideOffset={4}
          collisionPadding={8}
          onEscapeKeyDown={dismiss}
          className={cn(
            floatingMenuStyle,
            'baton-scrollbar max-h-[min(24rem,75dvh,var(--radix-popper-available-height))] max-w-(--radix-popper-available-width) min-w-[min(--spacing(40),var(--radix-popper-available-width))] overflow-y-auto overscroll-contain wrap-anywhere',
          )}
        >
          <MenuItems primitive={Menu} items={item.items} />
        </Menu.SubContent>
      </Menu.Portal>
    </Menu.Sub>
  );
});

export const MenuItems = memo(function MenuItems({ primitive: Menu, items }: MenuItemsProps) {
  return items.map((item) => {
    switch (item.type) {
      case 'separator':
        return <Menu.Separator key={item.id} className="my-1 h-px bg-divider" />;
      case 'label':
        return (
          <Menu.Label
            data-slot="menu-label"
            key={item.id}
            className="px-2 pt-1 pb-0.5 text-[10.5px] leading-tight font-medium text-muted-foreground"
          >
            {item.label}
          </Menu.Label>
        );
      case 'submenu':
        return <MenuSubmenu key={item.id} primitive={Menu} item={item} />;
      case 'checkbox':
        return (
          <Menu.CheckboxItem
            key={item.id}
            checked={item.checked}
            onCheckedChange={item.onCheckedChange}
            disabled={item.disabled}
            className={cn(menuItemStyle, 'pl-7')}
          >
            <Menu.ItemIndicator className="absolute left-2 text-link">
              {item.checked === 'indeterminate' ? (
                <Minus size={14} aria-hidden="true" />
              ) : (
                <Check size={14} aria-hidden="true" />
              )}
            </Menu.ItemIndicator>
            {item.label}
          </Menu.CheckboxItem>
        );
      default: {
        const shortcutText =
          item.shortcut === undefined
            ? undefined
            : typeof item.shortcut === 'string'
              ? item.shortcut.trim()
              : formatShortcut(item.shortcut);
        return (
          <Menu.Item
            key={item.id}
            onSelect={item.onSelect}
            disabled={item.disabled}
            className={cn(
              menuItemStyle,
              item.variant === 'destructive' &&
                'text-destructive data-highlighted:bg-destructive-muted',
            )}
          >
            {item.icon}
            <span className="flex-1">{item.label}</span>
            {shortcutText && (
              <span
                aria-hidden="true"
                className="pl-3 font-mono text-micro font-normal text-muted-foreground/75"
              >
                {shortcutText}
              </span>
            )}
          </Menu.Item>
        );
      }
    }
  });
});
