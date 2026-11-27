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
  readonly selectionIndicatorPosition: 'start' | 'end' | 'inline';
  readonly shortcutVariant: 'kbd' | 'plain';
  readonly iconAlign: 'center' | 'start';
  readonly density?: 'default' | 'compact';
  readonly selectedLabel: string;
  readonly onSelect?: (value: string) => void;
}

function renderShortcut(
  shortcut: CommandOption['shortcut'],
  variant: 'kbd' | 'plain',
  compact: boolean,
): ReactNode {
  if (!shortcut) {
    return null;
  }
  const rawLabel = typeof shortcut === 'string' ? shortcut.trim() : formatShortcut(shortcut);
  const label = variant === 'plain' && compact ? rawLabel.replace(/([⌘⌃⌥⇧])\s+/g, '$1') : rawLabel;
  if (!label) {
    return null;
  }
  if (variant === 'plain') {
    return (
      <span
        data-slot="command-shortcut"
        className={cn(
          'min-w-6 text-right font-mono tabular-nums',
          compact
            ? 'text-interaction font-normal text-muted-foreground/75'
            : 'text-meta text-muted-foreground',
        )}
      >
        {label}
      </span>
    );
  }
  return typeof shortcut === 'string' ? <Kbd>{label}</Kbd> : <Kbd keys={shortcut} />;
}

function commandItemSpacingClass(
  richRow: boolean,
  hasDescription: boolean,
  compact: boolean,
): string {
  if (richRow) {
    return hasDescription
      ? 'items-start gap-2.5 rounded-lg py-2 pr-3 pl-2.5'
      : 'min-h-10 items-center gap-2.5 rounded-lg py-2 pr-3 pl-2.5';
  }
  return compact
    ? 'min-h-6.75 items-center gap-1.75 rounded-md px-1.75 py-0.5'
    : 'min-h-8 items-center gap-2 rounded-md px-2 py-1';
}

function renderEndSlot({
  trailing,
  value,
  endIndicator,
  shortcutNode,
  richRow,
}: {
  trailing?: ReactNode;
  value: string;
  endIndicator: ReactNode;
  shortcutNode: ReactNode;
  richRow: boolean;
}): ReactNode {
  if (!trailing && !shortcutNode && !endIndicator) {
    return null;
  }
  return (
    <div className={cn('flex shrink-0 items-center self-center', richRow ? 'gap-2.5' : 'gap-2')}>
      {trailing && (
        <span
          data-slot="command-trailing-anchor"
          data-option-value={value}
          aria-hidden="true"
          className="block size-6 shrink-0"
        />
      )}
      {endIndicator}
      {shortcutNode}
    </div>
  );
}
function renderSelectionIndicator(
  show: boolean,
  selected: boolean,
  compact: boolean,
  label: string,
) {
  return show ? (
    <span className={cn('shrink-0', compact ? 'w-3.5 text-muted-foreground' : 'w-4')}>
      {selected && <Check size={compact ? 12 : 14} aria-label={label} />}
    </span>
  ) : null;
}
export const CommandItemRow = memo(function CommandItemRow({
  item,
  isSelected,
  showSelectionIndicator,
  selectionIndicatorPosition,
  shortcutVariant,
  iconAlign,
  density = 'default',
  selectedLabel,
  onSelect,
}: CommandItemRowProps) {
  const compact = density === 'compact';
  const selectionIndicator = renderSelectionIndicator(
    showSelectionIndicator,
    isSelected,
    compact,
    selectedLabel,
  );
  const richRow = iconAlign === 'start';
  const hasDescription = Boolean(item.description);
  const shortcutNode = renderShortcut(item.shortcut, shortcutVariant, compact);
  const endIndicator =
    selectionIndicatorPosition === 'end' && (isSelected || !shortcutNode)
      ? selectionIndicator
      : null;
  return (
    <Primitive.Item
      value={item.value}
      keywords={item.searchTerms}
      onSelect={onSelect}
      disabled={item.disabled}
      data-current={isSelected || undefined}
      className={cn(
        'group/command-item flex cursor-default data-[disabled=true]:opacity-50 data-[selected=true]:bg-selection data-[current=true]:bg-selection data-[current=true]:font-medium data-[current=true]:data-[selected=true]:bg-selection-hover max-sm:text-section forced-colors:data-[selected=true]:-outline-offset-2 forced-colors:data-[selected=true]:outline-2',
        compact ? 'text-caption' : 'text-body',
        compact && 'data-[current=true]:data-[selected=true]:bg-selection',
        commandItemSpacingClass(richRow, hasDescription, compact),
      )}
    >
      {selectionIndicatorPosition === 'start' && selectionIndicator}
      {item.icon && (
        <span
          aria-hidden="true"
          className={cn(
            'inline-flex shrink-0 items-center justify-center text-muted-foreground',
            compact ? '[&>svg]:size-3.25 [&>img]:size-3.25' : '[&>svg]:size-4',
            richRow && hasDescription && 'mt-0.5',
          )}
        >
          {item.icon}
        </span>
      )}
      <div className={cn('min-w-0 flex-1', hasDescription && 'space-y-0.5')}>
        <div
          data-slot="command-item-label"
          className={cn(
            (item.inlineHint || selectionIndicatorPosition === 'inline') &&
              'flex min-w-0 items-center gap-1.5',
            richRow && 'group-data-[selected=true]/command-item:font-medium',
            compact && '-translate-y-[0.5px]',
          )}
        >
          <TruncatedText text={item.label} focusable={false} />
          {selectionIndicatorPosition === 'inline' && isSelected && selectionIndicator}
          {item.inlineHint && (
            <span className="truncate text-micro font-normal text-muted-foreground">
              {item.inlineHint}
            </span>
          )}
        </div>
        {item.description && (
          <div className="text-meta text-muted-foreground">
            <TruncatedText text={item.description} focusable={false} />
          </div>
        )}
      </div>
      {renderEndSlot({
        trailing: item.trailing,
        value: item.value,
        endIndicator,
        shortcutNode,
        richRow,
      })}
    </Primitive.Item>
  );
});
