import { type ChangeEvent, memo, type ReactNode, type RefObject, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Search, SquarePen, X } from '../../icons';
import { Button } from '../button/button';
import { Tooltip } from '../tooltip/tooltip';

export interface ConversationSidebarSearchProps {
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly placeholder?: string;
  readonly ariaLabel?: string;
  readonly inputRef?: RefObject<HTMLInputElement | null>;
  readonly actions?: ReactNode;
  readonly onCreate?: () => void;
  readonly createDisabled?: boolean;
}

/**
 * Compact inline search and action toolbar placed at the top of the wide
 * conversation sidebar.
 */
export const ConversationSidebarSearch = memo(function ConversationSidebarSearch({
  value,
  onValueChange,
  placeholder,
  ariaLabel,
  inputRef: externalRef,
  actions,
  onCreate,
  createDisabled,
}: ConversationSidebarSearchProps) {
  const t = useTranslator(uiMessages);
  const resolvedPlaceholder = placeholder ?? t('conversationSearchPlaceholder');
  const resolvedAriaLabel = ariaLabel ?? t('conversationSearchLabel');
  const localRef = useRef<HTMLInputElement>(null);
  const inputRef = externalRef ?? localRef;

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    onValueChange(event.target.value);
  });

  const clear = usePersistCallback(() => {
    onValueChange('');
    inputRef.current?.focus();
  });

  return (
    <div
      data-slot="conversation-sidebar-search"
      className="flex h-(--baton-page-header-height) shrink-0 items-center gap-2 ring-shadow-divider-bottom px-3"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 text-muted-foreground">
        <Search className="size-4 shrink-0 opacity-75" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          aria-label={resolvedAriaLabel}
          value={value}
          onChange={handleChange}
          placeholder={resolvedPlaceholder}
          className="w-full min-w-0 bg-transparent text-body text-foreground placeholder:text-muted-foreground focus-visible:outline-none"
        />
        {value && (
          <Button variant="ghost" size="icon-xs" aria-label={t('clearSearch')} onClick={clear}>
            <X aria-hidden="true" />
          </Button>
        )}
      </div>
      {(actions || onCreate) && (
        <div className="flex shrink-0 items-center gap-0.5">
          {actions}
          {onCreate && (
            <Tooltip content={t('conversationSidebarNewAction')}>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={t('conversationSidebarNewAction')}
                onClick={onCreate}
                disabled={createDisabled}
              >
                <SquarePen aria-hidden="true" />
              </Button>
            </Tooltip>
          )}
        </div>
      )}
    </div>
  );
});
