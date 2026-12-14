import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Settings2 } from '../../icons';
import { Button } from '../button/button';
import { Menu } from '../menu/menu';
import { MenuCheckboxItem } from '../menu/menu-checkbox-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuRadioGroup } from '../menu/menu-radio-group';
import { MenuRadioItem } from '../menu/menu-radio-item';
import { MenuSeparator } from '../menu/menu-separator';
import { MenuTrigger } from '../menu/menu-trigger';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface CodeReviewToolbarMenuProps {
  readonly diffStyle: 'unified' | 'split';
  readonly wrapLines: boolean;
  readonly ignoreWhitespace: boolean;
  readonly diffOptionsLabel: string;
  readonly hideWhitespaceLabel: string;
  readonly wrapLinesLabel: string;
  readonly unifiedLabel: string;
  readonly splitLabel: string;
  readonly onDiffStyleChange: (style: 'unified' | 'split') => void;
  readonly onToggleWrap: () => void;
  readonly onToggleIgnoreWhitespace?: () => void;
}

export const CodeReviewToolbarMenu = memo(function CodeReviewToolbarMenu({
  diffStyle,
  wrapLines,
  ignoreWhitespace,
  diffOptionsLabel,
  hideWhitespaceLabel,
  wrapLinesLabel,
  unifiedLabel,
  splitLabel,
  onDiffStyleChange,
  onToggleWrap,
  onToggleIgnoreWhitespace,
}: CodeReviewToolbarMenuProps) {
  const handleIgnoreWhitespaceChange = usePersistCallback(() => {
    onToggleIgnoreWhitespace?.();
  });

  const handleWrapChange = usePersistCallback(() => {
    onToggleWrap();
  });

  const handleLayoutChange = usePersistCallback((value: string) => {
    if (value === 'unified' || value === 'split') {
      onDiffStyleChange(value);
    }
  });

  return (
    <Menu>
      <SharedTooltipTrigger label={diffOptionsLabel}>
        <MenuTrigger
          render={<Button size="icon-sm" variant="ghost" />}
          className="@lg:hidden"
          aria-label={diffOptionsLabel}
        >
          <Settings2 aria-hidden className="size-3.5" />
        </MenuTrigger>
      </SharedTooltipTrigger>
      <MenuPopup align="end">
        {onToggleIgnoreWhitespace ? (
          <MenuCheckboxItem
            checked={ignoreWhitespace}
            onCheckedChange={handleIgnoreWhitespaceChange}
          >
            {hideWhitespaceLabel}
          </MenuCheckboxItem>
        ) : null}
        <MenuCheckboxItem checked={wrapLines} onCheckedChange={handleWrapChange}>
          {wrapLinesLabel}
        </MenuCheckboxItem>
        <MenuSeparator />
        <MenuRadioGroup value={diffStyle} onValueChange={handleLayoutChange}>
          <MenuRadioItem value="unified" closeOnClick>
            {unifiedLabel}
          </MenuRadioItem>
          <MenuRadioItem value="split" closeOnClick>
            {splitLabel}
          </MenuRadioItem>
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
});
