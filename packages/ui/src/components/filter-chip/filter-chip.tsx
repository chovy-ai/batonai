import { type AriaAttributes, memo, type ReactNode, type Ref, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, X } from '../../icons';
import { cn } from '../../lib/cn';
import { Tooltip } from '../tooltip/tooltip';

const chipSizes = {
  sm: {
    container:
      'h-[var(--baton-control-height-sm)] rounded-md text-[length:var(--baton-type-label)]',
    trigger: 'px-[var(--baton-control-padding-compact)]',
    clear: 'w-6 rounded-r-md',
  },
  default: {
    container:
      'h-[var(--baton-control-height-md)] rounded-lg text-[length:var(--baton-type-label)]',
    trigger: 'px-[var(--baton-control-padding-standard)]',
    clear: 'w-7 rounded-r-lg',
  },
} as const;

export interface FilterChipProps
  extends Pick<
    AriaAttributes,
    | 'aria-controls'
    | 'aria-describedby'
    | 'aria-expanded'
    | 'aria-haspopup'
    | 'aria-invalid'
    | 'aria-label'
    | 'aria-labelledby'
    | 'aria-pressed'
  > {
  id?: string;
  ref?: Ref<HTMLButtonElement>;
  label: string;
  summary?: string;
  icon?: ReactNode;
  size?: keyof typeof chipSizes;
  active?: boolean;
  showChevron?: boolean;
  onClick?: () => void;
  onClear?: () => void;
  clearLabel?: string;
  disabled?: boolean;
  'data-state'?: string;
}

function assignRef(ref: Ref<HTMLButtonElement> | undefined, node: HTMLButtonElement | null) {
  if (typeof ref === 'function') {
    ref(node);
  } else if (ref) {
    ref.current = node;
  }
}

export const FilterChip = memo(function FilterChip({
  id,
  ref,
  label,
  summary,
  icon,
  size = 'sm',
  active,
  showChevron = false,
  onClick,
  onClear,
  clearLabel,
  disabled,
  'data-state': dataState,
  ...aria
}: FilterChipProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const setTriggerRef = usePersistCallback((node: HTMLButtonElement | null) => {
    triggerRef.current = node;
    assignRef(ref, node);
  });

  const handleClear = usePersistCallback(() => {
    onClear?.();
    triggerRef.current?.focus();
  });

  const isActive = active ?? Boolean(summary);
  const showClear = isActive && Boolean(onClear) && !disabled;
  const styles = chipSizes[size];
  const resolvedClearLabel = clearLabel ?? `清除${label}筛选`;

  return (
    <div
      data-slot="filter-chip"
      data-active={isActive ? '' : undefined}
      data-disabled={disabled ? '' : undefined}
      className={cn(
        'inline-flex max-w-full min-w-0 shrink-0 items-stretch border whitespace-nowrap motion-safe:transition-colors',
        styles.container,
        isActive
          ? 'border-transparent bg-selection text-foreground'
          : 'border-border bg-card text-foreground',
        disabled && 'opacity-50',
      )}
    >
      <button
        ref={setTriggerRef}
        id={id}
        type="button"
        disabled={disabled}
        onClick={onClick}
        data-state={dataState}
        {...aria}
        className={cn(
          'inline-flex min-w-0 items-center gap-[var(--baton-control-icon-gap-compact)] text-left focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:pointer-events-none [&_svg]:size-3.5 [&_svg]:shrink-0',
          styles.trigger,
          size === 'sm'
            ? showClear
              ? 'rounded-l-md'
              : 'rounded-md'
            : showClear
              ? 'rounded-l-lg'
              : 'rounded-lg',
          isActive
            ? 'hover:bg-selection-hover active:bg-selection-pressed'
            : 'hover:bg-muted active:bg-secondary',
        )}
      >
        {icon && (
          <span
            aria-hidden="true"
            className={cn('shrink-0', isActive ? 'text-foreground' : 'text-muted-foreground')}
          >
            {icon}
          </span>
        )}
        <span className={cn('shrink-0 text-foreground', summary ? 'font-normal' : 'font-medium')}>
          {label}
        </span>
        {summary && (
          <span className="max-w-40 truncate font-medium text-foreground">{summary}</span>
        )}
        {showChevron && !showClear && (
          <ChevronDown
            aria-hidden="true"
            className={isActive ? 'text-foreground' : 'text-muted-foreground'}
          />
        )}
      </button>
      {showClear && (
        <Tooltip content={resolvedClearLabel}>
          <button
            type="button"
            onClick={handleClear}
            aria-label={resolvedClearLabel}
            className={cn(
              'inline-flex shrink-0 items-center justify-center border-l border-foreground/15 text-foreground hover:bg-selection-hover active:bg-selection-pressed focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
              styles.clear,
            )}
          >
            <X size={12} aria-hidden="true" />
          </button>
        </Tooltip>
      )}
    </div>
  );
});
