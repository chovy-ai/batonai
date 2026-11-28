import {
  type AriaAttributes,
  type ChangeEvent,
  type KeyboardEvent,
  memo,
  useEffect,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Search, X } from '../../icons';
import { cn } from '../../lib/cn';
import { Kbd } from '../kbd/kbd';
import { type FieldSize, fieldSizeStyle } from '../shared/field-style';
import { Tooltip } from '../tooltip/tooltip';
import { isEditableElement, isInteractiveVisible } from './search-shortcut';

const textSizes = {
  document: 'text-task-property placeholder:text-faint-foreground',
  compact: 'text-task-body max-sm:text-task-body',
  sm: 'text-caption',
  default: 'text-body',
  lg: 'text-body',
};
export interface SearchInputProps
  extends Pick<
    AriaAttributes,
    'aria-describedby' | 'aria-invalid' | 'aria-label' | 'aria-labelledby'
  > {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  onClear?: () => void;
  onSubmit?: (value: string) => void;
  placeholder?: string;
  clearLabel?: string;
  size?: FieldSize | 'compact' | 'document';
  shortcut?: boolean;
  surface?: 'card' | 'transparent';
  disabled?: boolean;
  readOnly?: boolean;
  autoFocus?: boolean;
}

export const SearchInput = memo(function SearchInput({
  id,
  value,
  onValueChange,
  onClear,
  onSubmit,
  placeholder,
  clearLabel,
  size = 'default',
  shortcut = false,
  surface = 'card',
  disabled,
  readOnly,
  autoFocus,
  ...aria
}: SearchInputProps) {
  const t = useTranslator(uiMessages);
  const resolvedPlaceholder = placeholder ?? t('searchPlaceholder');
  const resolvedClearLabel = clearLabel ?? t('clearSearch');
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);

  const handleShortcut = usePersistCallback((event: globalThis.KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.key !== '/' ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.isComposing
    ) {
      return;
    }
    if (isEditableElement(event.target) || isEditableElement(document.activeElement)) {
      return;
    }
    const input = inputRef.current;
    if (!input || !isInteractiveVisible(input)) {
      return;
    }
    event.preventDefault();
    input.focus();
    if (input.value) {
      input.select();
    }
  });

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus();
    }
  }, [autoFocus]);

  useEffect(() => {
    if (!shortcut || disabled || readOnly) {
      return;
    }
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [shortcut, disabled, readOnly]);

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    onValueChange(event.currentTarget.value);
  });

  const handleClear = usePersistCallback(() => {
    onValueChange('');
    onClear?.();
    inputRef.current?.focus();
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      if (value.length > 0 && !readOnly) {
        event.preventDefault();
        event.stopPropagation();
        onValueChange('');
        onClear?.();
      } else {
        event.currentTarget.blur();
      }
      return;
    }
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      onSubmit?.(value);
    }
  });

  const handleFocus = usePersistCallback(() => setFocused(true));
  const handleBlur = usePersistCallback(() => setFocused(false));

  const showClear = value.length > 0 && !disabled && !readOnly;
  const showShortcut = shortcut && !focused && value.length === 0 && !disabled && !readOnly;

  return (
    <div
      data-slot="search-input"
      data-disabled={disabled ? '' : undefined}
      className={cn(
        'flex w-full min-w-0 items-center rounded-md text-foreground ring-shadow-control has-[>input:focus-visible]:ring-shadow-composer-active has-[input[aria-invalid=true]]:ring-shadow-danger data-disabled:bg-muted data-disabled:text-muted-foreground forced-colors:border forced-colors:border-control',
        size === 'document'
          ? 'h-7.5 gap-1.5 px-2.5'
          : size === 'compact'
            ? 'gap-1.25 px-2'
            : 'gap-(--baton-control-icon-gap) px-(--baton-control-padding-standard)',
        size !== 'document' && fieldSizeStyle[size === 'compact' ? 'sm' : size],
        surface === 'card' && 'bg-input',
      )}
    >
      <Search
        size={size === 'sm' || size === 'compact' ? 13 : 14}
        aria-hidden="true"
        className="shrink-0 text-muted-foreground"
      />
      <input
        ref={inputRef}
        id={id}
        type="search"
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        onBlur={handleBlur}
        placeholder={resolvedPlaceholder}
        disabled={disabled}
        readOnly={readOnly}
        {...aria}
        className={cn(
          'h-full w-full min-w-0 bg-transparent font-normal text-foreground outline-none placeholder:text-muted-foreground disabled:text-muted-foreground max-sm:text-section [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden',
          textSizes[size],
        )}
      />
      {showClear && (
        <Tooltip content={resolvedClearLabel}>
          <button
            type="button"
            onClick={handleClear}
            aria-label={resolvedClearLabel}
            className="group/clear -mx-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-ring"
          >
            <span className="flex size-5 items-center justify-center rounded-sm group-hover/clear:bg-muted">
              <X size={12} aria-hidden="true" />
            </span>
          </button>
        </Tooltip>
      )}
      {showShortcut && (
        <span aria-hidden="true" className="shrink-0">
          <Kbd>/</Kbd>
        </span>
      )}
    </div>
  );
});
