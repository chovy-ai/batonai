import { memo } from 'react';
import { ArrowDown, ArrowUp } from '../../icons';
import { CommandFooter } from '../command/command-footer';
import { Kbd } from '../kbd/kbd';
import { KbdGroup } from '../kbd/kbd-group';
import type { CommandPaletteLabels } from './command-palette-types';

export interface CommandPaletteFooterBarProps {
  readonly inSubmenu: boolean;
  readonly hasItems?: boolean;
  readonly labels?: CommandPaletteLabels;
}

export const CommandPaletteFooterBar = memo(function CommandPaletteFooterBar({
  inSubmenu,
  hasItems = true,
  labels,
}: CommandPaletteFooterBarProps) {
  return (
    <CommandFooter className="max-sm:flex-col max-sm:items-start">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
        <KbdGroup>
          <Kbd>
            <ArrowUp />
          </Kbd>
          <Kbd>
            <ArrowDown />
          </Kbd>
          <span>{labels?.navigate ?? 'Navigate'}</span>
        </KbdGroup>
        {hasItems ? (
          <KbdGroup>
            <Kbd>↵</Kbd>
            <span>{labels?.select ?? 'Select'}</span>
          </KbdGroup>
        ) : null}
        {inSubmenu ? (
          <KbdGroup>
            <Kbd>Backspace</Kbd>
            <span>{labels?.back ?? 'Back'}</span>
          </KbdGroup>
        ) : null}
        <KbdGroup>
          <Kbd>Esc</Kbd>
          <span>{inSubmenu ? (labels?.back ?? 'Back') : (labels?.close ?? 'Close')}</span>
        </KbdGroup>
      </div>
      {!inSubmenu && labels?.commandModeHint ? (
        <span className="shrink-0 text-xs text-muted-foreground">{labels.commandModeHint}</span>
      ) : null}
    </CommandFooter>
  );
});
