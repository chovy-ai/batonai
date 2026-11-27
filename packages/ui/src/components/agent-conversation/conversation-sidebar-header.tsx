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
  /** Compact trailing icon actions (e.g. overflow menu, filter/search). */
  readonly actions?: ReactNode;
  /** Label for the full-width primary creation button. Default '新对话'. */
  readonly actionLabel?: string;
  /** Optional keyboard shortcut hint displayed inside the primary button. */
  readonly actionShortcut?: readonly ShortcutKey[] | false;
  /** Handler for creating a new conversation draft. */
  readonly onNewConversation: () => void;
}

/**
 * Devin-inspired borderless header and full-width soft-fill creation action
 * for the secondary conversation pane.
 */
export const ConversationSidebarHeader = memo(function ConversationSidebarHeader({
  title,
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
    <div data-slot="conversation-sidebar-header" className="shrink-0">
      <header className="flex h-(--baton-page-header-height) items-center justify-between gap-2 px-3">
        <h1 className="truncate text-body font-medium text-foreground">{resolvedTitle}</h1>
        {actions && <div className="flex shrink-0 items-center gap-0.5">{actions}</div>}
      </header>
      <div className="px-2.5 pb-3 [&>button]:h-7 [&>button]:w-full [&>button]:justify-between [&>button]:rounded-md [&>button]:bg-selection [&>button]:px-2 [&>button]:text-label [&>button]:hover:bg-selection-hover">
        <Button variant="ghost" size="sm" onClick={onNewConversation}>
          <span className="flex items-center gap-1.5">
            <Plus className="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span>{resolvedActionLabel}</span>
          </span>
          {shortcutText && (
            <span
              aria-hidden="true"
              className="font-mono text-caption font-normal text-muted-foreground opacity-80"
            >
              {shortcutText}
            </span>
          )}
        </Button>
      </div>
    </div>
  );
});
