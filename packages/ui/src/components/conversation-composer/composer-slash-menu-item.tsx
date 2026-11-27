import { type MouseEvent, memo } from 'react';
import { BookOpen, Terminal } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import type { ComposerSlashCommand } from './conversation-composer-types';

interface ComposerSlashMenuItemProps {
  readonly item: ComposerSlashCommand;
  readonly optionId: string;
  readonly selected: boolean;
  readonly showSkillBadge: boolean;
  readonly skillBadgeLabel: string;
  readonly onSelect: (event: MouseEvent<HTMLButtonElement>) => void;
}

export const ComposerSlashMenuItem = memo(function ComposerSlashMenuItem({
  item,
  optionId,
  selected,
  showSkillBadge,
  skillBadgeLabel,
  onSelect,
}: ComposerSlashMenuItemProps) {
  return (
    <Button
      id={optionId}
      role="option"
      aria-selected={selected}
      aria-description={item.description}
      variant={selected ? 'selected' : 'ghost'}
      size="sm"
      tabIndex={-1}
      disabled={item.disabled}
      data-command-id={item.id}
      onClick={onSelect}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex shrink-0 -translate-y-px [&>svg]:!size-[12.5px]',
          selected ? 'text-foreground' : 'text-muted-foreground',
        )}
      >
        {item.icon ?? (item.category === 'skill' ? <BookOpen /> : <Terminal />)}
      </span>
      <span
        className={cn(
          'min-w-[78.5px] shrink-0 -translate-y-[0.5px] text-start font-mono text-[11.5px] text-foreground',
          selected ? 'font-semibold' : 'font-medium',
        )}
      >
        /{item.name}
      </span>
      {item.description && (
        <span className="min-w-0 flex-1 -translate-y-[0.5px] truncate text-start text-micro font-normal text-muted-foreground">
          {item.description}
        </span>
      )}
      {showSkillBadge && (
        <span className="inline-flex h-3.75 shrink-0 -translate-y-[0.25px] items-center rounded-sm bg-project-badge-1 px-1.5 text-[9.5px] leading-none font-medium text-project-badge-1-foreground">
          {skillBadgeLabel}
        </span>
      )}
    </Button>
  );
});
