import { type KeyboardEvent, type MouseEvent, memo, type RefObject } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  FileDiff,
  Files,
  Globe2,
  ListTree,
  MessagesSquare,
  Plus,
  TerminalSquare,
} from '../../icons';
import { Button } from '../button/button';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuShortcut } from '../menu/menu-shortcut';
import { MenuTrigger } from '../menu/menu-trigger';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { RightPanelCreateAction, RightPanelCreateKind } from './right-panel-types';

export interface RightPanelAddMenuProps {
  readonly open: boolean;
  readonly triggerRef?: RefObject<HTMLButtonElement | null>;
  readonly onOpenChange: (open: boolean) => void;
  readonly actions: readonly RightPanelCreateAction[];
  readonly triggerLabel: string;
  readonly triggerTooltip?: string;
  readonly onSelectAction: (kind: RightPanelCreateKind) => void;
}

const ACTION_ICONS: Readonly<Record<RightPanelCreateKind, typeof Files>> = {
  subtasks: ListTree,
  'side-chat': MessagesSquare,
  files: Files,
  diff: FileDiff,
  preview: Globe2,
  terminal: TerminalSquare,
};

export const RightPanelAddMenu = memo(function RightPanelAddMenu({
  open,
  triggerRef,
  onOpenChange,
  actions,
  triggerLabel,
  triggerTooltip,
  onSelectAction,
}: RightPanelAddMenuProps) {
  const handleItemClick = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    const kind = event.currentTarget.dataset.surfaceKind as RightPanelCreateKind | undefined;
    if (kind) {
      onOpenChange(false);
      onSelectAction(kind);
    }
  });

  const handlePopupKeyDownCapture = usePersistCallback((event: KeyboardEvent<HTMLElement>) => {
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.shiftKey
    ) {
      return;
    }
    const pressed = event.key.toUpperCase();
    const matched = actions.find(
      (action) => action.available && action.shortcut.toUpperCase() === pressed,
    );
    if (!matched) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    onOpenChange(false);
    onSelectAction(matched.kind);
  });

  return (
    <Menu open={open} onOpenChange={onOpenChange}>
      <SharedTooltipTrigger label={triggerTooltip ?? triggerLabel} side="bottom" disabled={open}>
        <MenuTrigger
          ref={triggerRef}
          render={
            <Button
              aria-label={triggerLabel}
              className="shrink-0 [-webkit-app-region:no-drag]"
              size="icon-xs"
              variant="ghost-muted"
            />
          }
        >
          <Plus className="size-3.5" aria-hidden />
        </MenuTrigger>
      </SharedTooltipTrigger>
      <MenuPopup
        align="start"
        side="bottom"
        sideOffset={6}
        onKeyDownCapture={handlePopupKeyDownCapture}
      >
        {actions.map((action) => {
          const Icon = ACTION_ICONS[action.kind];
          if (!action.available) {
            return (
              <SharedTooltipTrigger
                key={action.kind}
                label={action.disabledReason ?? action.label}
                side="right"
              >
                <MenuItem
                  disabled
                  className="data-disabled:pointer-events-auto"
                  aria-keyshortcuts={action.shortcut}
                >
                  <Icon aria-hidden />
                  <span className="flex-1 truncate">{action.label}</span>
                  <MenuShortcut>{action.shortcut}</MenuShortcut>
                </MenuItem>
              </SharedTooltipTrigger>
            );
          }
          return (
            <MenuItem
              key={action.kind}
              data-surface-kind={action.kind}
              aria-keyshortcuts={action.shortcut}
              onClick={handleItemClick}
            >
              <Icon aria-hidden />
              <span className="flex-1 truncate">{action.label}</span>
              <MenuShortcut>{action.shortcut}</MenuShortcut>
            </MenuItem>
          );
        })}
      </MenuPopup>
    </Menu>
  );
});
