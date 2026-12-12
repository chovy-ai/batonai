import { type ComponentType, memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { ProjectFavicon } from '../conversation-details/project-favicon';
import { Menu } from '../menu/menu';
import { MenuPopup } from '../menu/menu-popup';
import { MenuRadioGroup } from '../menu/menu-radio-group';
import { MenuRadioItem } from '../menu/menu-radio-item';
import { MenuRadioItemIndicator } from '../menu/menu-radio-item-indicator';
import { MenuTrigger } from '../menu/menu-trigger';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface PullRequestCompactOption {
  readonly value: string;
  readonly label: string;
  readonly icon?: ComponentType<{ className?: string }>;
  readonly projectTitle?: string;
  readonly projectIconDataUrl?: string;
  readonly unavailable?: string;
}

export interface PullRequestCompactFilterMenuProps {
  readonly label: string;
  readonly value: string;
  readonly options: readonly PullRequestCompactOption[];
  readonly onChange: (value: string) => void;
  readonly triggerIcon?: ReactNode;
  readonly triggerLabel?: string;
  readonly outlined?: boolean;
  readonly iconOnly?: boolean;
  readonly align?: 'start' | 'end' | 'center';
  readonly className?: string;
}

export const PullRequestCompactFilterMenu = memo(function PullRequestCompactFilterMenu({
  label,
  value,
  options,
  onChange,
  triggerIcon,
  triggerLabel,
  outlined = false,
  iconOnly = false,
  align = 'start',
  className,
}: PullRequestCompactFilterMenuProps) {
  const current = options.find((option) => option.value === value) ?? options[0];

  const handleValueChange = usePersistCallback((next: unknown) => {
    if (typeof next === 'string' && next !== value) {
      onChange(next);
    }
  });

  if (!current) {
    return null;
  }

  const CurrentIcon = current.icon;
  const triggerAriaLabel = iconOnly
    ? `${label}: ${current.label}`
    : triggerLabel
      ? `${triggerLabel}: ${current.label} (${label})`
      : `${current.label} (${label})`;

  return (
    <Menu>
      <MenuTrigger
        aria-label={triggerAriaLabel}
        title={iconOnly ? triggerAriaLabel : undefined}
        render={
          outlined ? (
            <Button variant="outline" size={iconOnly ? 'icon' : 'default'} />
          ) : (
            <Button variant="ghost-muted" size="sm" />
          )
        }
        className={cn('min-w-0 [-webkit-app-region:no-drag]', className)}
      >
        {iconOnly && CurrentIcon ? (
          <CurrentIcon className="size-4" />
        ) : triggerLabel ? (
          <>
            {triggerIcon}
            <span>{triggerLabel}</span>
          </>
        ) : (
          <>
            <span className="truncate">{current.label}</span>
            <ChevronDown aria-hidden className="size-3 shrink-0 text-muted-foreground/70" />
          </>
        )}
      </MenuTrigger>
      <MenuPopup align={align} side="bottom">
        <MenuRadioGroup value={value} onValueChange={handleValueChange}>
          {options.map((option) => {
            const Icon = option.icon;
            const item = (
              <MenuRadioItem
                key={option.value}
                value={option.value}
                disabled={option.unavailable !== undefined}
                className={option.unavailable ? 'data-disabled:pointer-events-auto' : undefined}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {option.projectTitle ? (
                    <ProjectFavicon
                      title={option.projectTitle}
                      iconDataUrl={option.projectIconDataUrl}
                      className="size-3.5"
                    />
                  ) : Icon ? (
                    <Icon className="size-3.5 shrink-0" />
                  ) : null}
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  <MenuRadioItemIndicator />
                </span>
              </MenuRadioItem>
            );
            return option.unavailable === undefined ? (
              item
            ) : (
              <SharedTooltipTrigger
                key={option.value}
                render={item}
                label={option.unavailable}
                side="right"
                disabled={false}
              />
            );
          })}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
});
