import { type MouseEvent, memo } from 'react';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import type { CommandOption } from '../command/command';

export const ComposerReferenceOption = memo(function ComposerReferenceOption({
  item,
  selected,
  optionId,
  monospace,
  onSelect,
}: {
  readonly item: CommandOption;
  readonly selected: boolean;
  readonly optionId: string;
  readonly monospace?: boolean;
  readonly onSelect: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <Button
      id={optionId}
      key={item.value}
      role="option"
      aria-selected={selected}
      aria-description={item.description}
      variant={selected ? 'selected' : 'ghost'}
      size="sm"
      tabIndex={-1}
      disabled={item.disabled}
      data-reference-id={item.value}
      onClick={onSelect}
    >
      {item.icon && (
        <span
          aria-hidden="true"
          className={cn(
            'flex shrink-0 [&>svg]:size-3.5!',
            selected ? 'text-foreground' : 'text-muted-foreground',
          )}
        >
          {item.icon}
        </span>
      )}
      <span
        className={cn(
          'min-w-0 flex-1 translate-y-[0.5px] truncate text-start text-stream-action',
          monospace && 'font-mono',
          selected ? 'font-medium' : 'font-normal',
        )}
      >
        {item.label}
      </span>
      {item.description && (
        <span className="max-w-50 shrink-0 translate-x-0.5 translate-y-[0.5px] truncate font-mono text-stream-timestamp font-normal text-muted-foreground/75">
          {item.description}
        </span>
      )}
    </Button>
  );
});
