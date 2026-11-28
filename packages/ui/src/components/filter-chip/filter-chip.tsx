import { type AriaAttributes, memo, type ReactNode, type Ref, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronDown, X } from '../../icons';
import { cn } from '../../lib/cn';
import { taskTextWidth } from '../kanban/task-text-width';
import { Tooltip } from '../tooltip/tooltip';

const chipSizes = {
  'task-label': {
    container:
      'h-5.75 -translate-y-(--baton-task-text-baseline-offset) rounded-(--baton-radius-thumbnail) p-0 bg-card text-task-chip text-subtle-foreground ring-shadow-task-pill',
    trigger: 'pl-1.75 pr-0 gap-[4.6px]',
    clear: 'w-6.25 pl-1.5 pr-1.75 justify-start text-muted-foreground before:hidden',
  },
  compact: {
    container: 'h-6 p-0 bg-card text-caption ring-shadow-control',
    trigger: 'px-1.5',
    clear: 'w-4.5 text-muted-foreground before:hidden',
  },
  sm: {
    container: 'h-(--baton-control-height-sm)',
    trigger: 'px-[var(--baton-control-padding-compact)]',
    clear: 'w-6',
  },
  default: {
    container: 'h-(--baton-control-height-md)',
    trigger: 'px-[var(--baton-control-padding-standard)]',
    clear: 'w-7',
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

function taskLabelWidth(label: string, hasIcon: boolean, showClear: boolean): number {
  return 7 + taskTextWidth(label, 11.5) + (hasIcon ? 11 : 0) + (showClear ? 25 : 7);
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
  const t = useTranslator(uiMessages);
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
  const resolvedClearLabel = clearLabel ?? t('filterChipClear', { label });

  return (
    <div
      data-slot="filter-chip"
      data-active={isActive ? '' : undefined}
      data-disabled={disabled ? '' : undefined}
      style={
        size === 'task-label'
          ? { minWidth: taskLabelWidth(label, Boolean(icon), showClear) }
          : undefined
      }
      className={cn(
        'inline-flex max-w-full min-w-0 shrink-0 items-stretch rounded-md p-px text-label whitespace-nowrap motion-safe:transition-colors has-[>button[aria-invalid=true]]:ring-shadow-danger forced-colors:border',
        isActive ? 'bg-selection text-foreground' : 'ring-shadow-control bg-input text-foreground',
        styles.container,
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
          'inline-flex min-w-0 items-center gap-[var(--baton-control-icon-gap-compact)] text-left outline-none focus-visible:z-10 focus-visible:ring-shadow-task-selection disabled:pointer-events-none [&_svg]:size-3.5 [&_svg]:shrink-0',
          styles.trigger,
          showClear ? 'rounded-l-md' : 'rounded-md',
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
        <span
          className={cn(
            'shrink-0',
            size === 'task-label' ? '-translate-y-px text-subtle-foreground' : 'text-foreground',
            summary ? 'font-normal' : 'font-medium',
          )}
        >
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
              'relative inline-flex shrink-0 items-center justify-center rounded-r-md text-foreground outline-none hover:bg-selection-hover active:bg-selection-pressed focus-visible:z-10 focus-visible:ring-shadow-task-selection before:absolute before:inset-y-0 before:left-0 before:w-px before:ring-shadow-divider',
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
