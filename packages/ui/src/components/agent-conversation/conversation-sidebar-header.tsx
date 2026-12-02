import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Plus } from '../../icons';
import { formatShortcutKey, type ShortcutKey } from '../../lib/shortcut';
import { Button } from '../button/button';

const newConversationShortcut: readonly ShortcutKey[] = ['Mod', 'N'];

export interface ConversationSidebarHeaderProps {
  /** Heading title for the conversation sidebar. Default '对话'. */
  readonly title?: string;
  readonly leading?: ReactNode;
  /** Compact trailing icon actions (e.g. overflow menu, filter/search). */
  readonly actions?: ReactNode;
  /** Label for the full-width primary creation button. Default '新对话'. */
  readonly actionLabel?: string;
  /** Optional keyboard shortcut hint displayed inside the primary button. */
  readonly actionShortcut?: readonly ShortcutKey[] | false;
  /** Handler for creating a new conversation draft. */
  readonly onNewConversation?: () => void;
}

/**
 * Devin-inspired borderless header and full-width soft-fill creation action
 * for the secondary conversation pane.
 */
export const ConversationSidebarHeader = memo(function ConversationSidebarHeader({
  title,
  leading,
  actions,
  actionLabel,
  actionShortcut = newConversationShortcut,
  onNewConversation,
}: ConversationSidebarHeaderProps) {
  const t = useTranslator(uiMessages);
  const resolvedTitle = title ?? t('conversationSidebarTitle');
  const resolvedActionLabel = actionLabel ?? t('conversationSidebarNewAction');
  const shortcutText = actionShortcut
    ? actionShortcut
        .map((key) => formatShortcutKey(key))
        .filter(Boolean)
        .join(' ')
    : undefined;

  return (
    <div data-slot="conversation-sidebar-header" className="baton-conversation-chrome shrink-0">
      <header className="flex h-(--baton-page-header-height) items-center justify-between gap-2 pr-1.5 pl-3.5">
        <div className="flex min-w-0 items-center gap-1.5">
          {leading}
          <h1 className="relative -top-px truncate text-section font-semibold text-foreground">
            {resolvedTitle}
          </h1>
        </div>
        {actions && <div className="flex shrink-0 items-center gap-0.5">{actions}</div>}
      </header>
      {onNewConversation && (
        <div className="px-2.5 pt-1.5 pb-2">
          <Button variant="conversation-new" size="conversation-new" onClick={onNewConversation}>
            <span className="flex items-center gap-1.5">
              <Plus className="size-4 text-muted-foreground" aria-hidden="true" />
              <span>{resolvedActionLabel}</span>
            </span>
            {shortcutText && (
              <span
                aria-hidden="true"
                className="relative top-px font-mono text-caption font-normal text-muted-foreground opacity-80"
              >
                {shortcutText}
              </span>
            )}
          </Button>
        </div>
      )}
    </div>
  );
});
