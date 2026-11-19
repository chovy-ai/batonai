import type { ContextMenu, DropdownMenu } from 'radix-ui';
import { memo, type ReactNode } from 'react';
import { Check, Minus } from '../../icons';
import { cn } from '../../lib/cn';
import { formatShortcut, type ShortcutKey } from '../../lib/shortcut';
import { menuItemStyle } from '../shared/overlay-styles';

export type MenuEntry =
  | { id: string; type: 'separator' }
  | { id: string; type: 'label'; label: string }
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
    'Item' | 'Separator' | 'Label' | 'CheckboxItem' | 'ItemIndicator'
  >;
  items: readonly MenuEntry[];
}

export const MenuItems = memo(function MenuItems({ primitive: Menu, items }: MenuItemsProps) {
  return items.map((item) => {
    switch (item.type) {
      case 'separator':
        return <Menu.Separator key={item.id} className="my-1 h-px bg-border" />;
      case 'label':
        return (
          <Menu.Label
            key={item.id}
            className="px-2 py-1 text-caption font-medium text-muted-foreground"
          >
            {item.label}
          </Menu.Label>
        );
      case 'checkbox':
        return (
          <Menu.CheckboxItem
            key={item.id}
            checked={item.checked}
            onCheckedChange={item.onCheckedChange}
            disabled={item.disabled}
            className={cn(menuItemStyle, 'pl-7')}
          >
            <Menu.ItemIndicator className="absolute left-2">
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
              <span aria-hidden="true" className="pl-3 text-caption text-muted-foreground">
                {shortcutText}
              </span>
            )}
          </Menu.Item>
        );
      }
    }
  });
});
