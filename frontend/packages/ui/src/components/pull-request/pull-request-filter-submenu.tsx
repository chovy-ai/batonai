import { type ComponentType, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ProjectFavicon } from '../conversation-details/project-favicon';
import { MenuGroupLabel } from '../menu/menu-group-label';
import { MenuRadioGroup } from '../menu/menu-radio-group';
import { MenuRadioItem } from '../menu/menu-radio-item';
import { MenuRadioItemIndicator } from '../menu/menu-radio-item-indicator';
import { MenuSub } from '../menu/menu-sub';
import { MenuSubPopup } from '../menu/menu-sub-popup';
import { MenuSubTrigger } from '../menu/menu-sub-trigger';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface PullRequestFilterChoice {
  readonly value: string;
  readonly label: string;
  readonly icon?: ComponentType<{ className?: string }>;
  readonly projectTitle?: string;
  readonly projectIconDataUrl?: string;
  readonly unavailable?: string;
}

export interface PullRequestFilterSubmenuProps {
  readonly label: string;
  readonly value: string;
  readonly options: readonly PullRequestFilterChoice[];
  readonly unavailableSuffix?: string;
  readonly onChange: (value: string) => void;
}

function renderChoiceIcon(choice: PullRequestFilterChoice) {
  if (choice.projectTitle) {
    return (
      <ProjectFavicon
        title={choice.projectTitle}
        iconDataUrl={choice.projectIconDataUrl}
        className="size-3.5"
      />
    );
  }
  const Icon = choice.icon;
  return Icon ? <Icon className="size-3.5 shrink-0" /> : null;
}

export const PullRequestFilterSubmenu = memo(function PullRequestFilterSubmenu({
  label,
  value,
  options,
  unavailableSuffix = 'Unavailable',
  onChange,
}: PullRequestFilterSubmenuProps) {
  const current = options.find((opt) => opt.value === value) ?? options[0];

  const handleValueChange = usePersistCallback((next: unknown) => {
    if (typeof next === 'string' && next !== value) {
      onChange(next);
    }
  });

  if (!current) {
    return null;
  }

  return (
    <MenuSub>
      <MenuSubTrigger>
        {renderChoiceIcon(current)}
        <span className="flex-1">{label}</span>
        <span className="min-w-0 max-w-32 truncate text-xs text-muted-foreground">
          {current.label}
        </span>
      </MenuSubTrigger>
      <MenuSubPopup>
        <MenuRadioGroup value={value} onValueChange={handleValueChange}>
          <MenuGroupLabel>{label}</MenuGroupLabel>
          {options.map((option) => {
            const item = (
              <MenuRadioItem
                key={option.value}
                value={option.value}
                disabled={option.unavailable !== undefined}
                className={option.unavailable ? 'data-disabled:pointer-events-auto' : undefined}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {renderChoiceIcon(option)}
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  {option.unavailable ? (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      · {unavailableSuffix}
                    </span>
                  ) : null}
                  <MenuRadioItemIndicator />
                </span>
              </MenuRadioItem>
            );
            if (!option.unavailable) {
              return item;
            }
            return (
              <SharedTooltipTrigger
                key={option.value}
                render={item}
                label={option.unavailable}
                disabled={false}
              />
            );
          })}
        </MenuRadioGroup>
      </MenuSubPopup>
    </MenuSub>
  );
});
