import { Command as Primitive } from 'cmdk';
import { memo, type ReactNode } from 'react';
import { Check } from '../../icons';
import { cn } from '../../lib/cn';
import { formatShortcut } from '../../lib/shortcut';
import { Kbd } from '../kbd/kbd';
import { TruncatedText } from '../truncated-text/truncated-text';
import type { CommandOption } from './command-types';

export interface SearchableCommandOption extends CommandOption {
  searchTerms: string[];
}

export interface CommandItemRowProps {
  readonly item: SearchableCommandOption;
  readonly isSelected: boolean;
  readonly showSelectionIndicator: boolean;
  readonly selectionIndicatorPosition: 'start' | 'end';
  readonly shortcutVariant: 'kbd' | 'plain';
  readonly iconAlign: 'center' | 'start';
  readonly selectedLabel: string;
  readonly onSelect?: (value: string) => void;
}

function renderShortcut(shortcut: CommandOption['shortcut'], variant: 'kbd' | 'plain'): ReactNode {
  if (!shortcut) {
    return null;
  }
  const label = typeof shortcut === 'string' ? shortcut.trim() : formatShortcut(shortcut);
  if (!label) {
    return null;
  }
  if (variant === 'plain') {
    return (
      <span
        data-slot="command-shortcut"
        className="min-w-6 text-right font-mono text-meta text-muted-foreground tabular-nums"
      >
        {label}
      </span>
    );
  }
  return typeof shortcut === 'string' ? <Kbd>{label}</Kbd> : <Kbd keys={shortcut} />;
}

export const CommandItemRow = memo(function CommandItemRow({
  item,
  isSelected,
  showSelectionIndicator,
  selectionIndicatorPosition,
  shortcutVariant,
  iconAlign,
  selectedLabel,
  onSelect,
}: CommandItemRowProps) {
  const selectionIndicator = showSelectionIndicator ? (
    <span className="w-4 shrink-0">
      {isSelected && <Check size={14} aria-label={selectedLabel} />}
    </span>
  ) : null;
  const richRow = iconAlign === 'start';
  const hasDescription = Boolean(item.description);
  const shortcutNode = renderShortcut(item.shortcut, shortcutVariant);

  return (
    <Primitive.Item
      value={item.value}
      keywords={item.searchTerms}
      onSelect={onSelect}
      disabled={item.disabled}
      data-current={isSelected || undefined}
      className={cn(
        'group/command-item flex cursor-default text-body data-[disabled=true]:opacity-50 data-[selected=true]:bg-selection data-[current=true]:bg-selection data-[current=true]:font-medium data-[current=true]:data-[selected=true]:bg-selection-hover max-sm:text-section forced-colors:data-[selected=true]:-outline-offset-2 forced-colors:data-[selected=true]:outline-2',
        richRow
          ? hasDescription
            ? 'items-start gap-2.5 rounded-lg py-2 pr-3 pl-2.5'
            : 'min-h-10 items-center gap-2.5 rounded-lg py-2 pr-3 pl-2.5'
          : 'min-h-8 items-center gap-2 rounded-md px-2 py-1',
      )}
    >
      {selectionIndicatorPosition === 'start' && selectionIndicator}
      {item.icon && (
        <span
          aria-hidden="true"
          className={cn(
            'inline-flex shrink-0 items-center justify-center text-muted-foreground [&>svg]:size-4',
            richRow && hasDescription && 'mt-0.5',
          )}
        >
          {item.icon}
        </span>
      )}
      <div className={cn('min-w-0 flex-1', hasDescription && 'space-y-0.5')}>
        <div
          data-slot="command-item-label"
          className={richRow ? 'group-data-[selected=true]/command-item:font-medium' : undefined}
        >
          <TruncatedText text={item.label} focusable={false} />
        </div>
        {item.description && (
          <div className="text-meta text-muted-foreground">
            <TruncatedText text={item.description} focusable={false} />
          </div>
        )}
      </div>
      {(item.trailing || shortcutNode) && (
        <div
          className={cn('flex shrink-0 items-center self-center', richRow ? 'gap-2.5' : 'gap-2')}
        >
          {item.trailing && (
            <span
              data-slot="command-trailing-anchor"
              data-option-value={item.value}
              aria-hidden="true"
              className="block size-6 shrink-0"
            />
          )}
          {shortcutNode}
        </div>
      )}
      {selectionIndicatorPosition === 'end' && selectionIndicator}
    </Primitive.Item>
  );
});
