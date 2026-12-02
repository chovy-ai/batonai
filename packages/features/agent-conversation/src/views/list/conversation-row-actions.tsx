import { useTranslator } from '@batonai/ui';
import {
  Button,
  CopyFeedbackIcon,
  DropdownMenu,
  type MenuEntry,
  Tooltip,
} from '@batonai/ui/components';
import { Archive, Pin, RotateCcw } from '@batonai/ui/icons';
import { memo } from 'react';
import { conversationMessages } from '../i18n';

interface ConversationRowActionsProps {
  readonly title: string;
  readonly pinned: boolean;
  readonly archived: boolean;
  readonly menuOpen: boolean;
  readonly copyStatus: 'idle' | 'copied' | 'error';
  readonly items: readonly MenuEntry[];
  readonly onMenuOpenChange: (open: boolean) => void;
  readonly onTogglePin: () => void;
  readonly onArchive: () => void;
}

export const ConversationRowActions = memo(function ConversationRowActions({
  title,
  pinned,
  archived,
  menuOpen,
  copyStatus,
  items,
  onMenuOpenChange,
  onTogglePin,
  onArchive,
}: ConversationRowActionsProps) {
  const t = useTranslator(conversationMessages);
  const pinLabel = pinned ? t('unpin') : t('pin');
  const archiveLabel = archived ? t('restoreToActiveList') : t('archive');
  return (
    <>
      <Tooltip side="top" content={pinLabel}>
        <Button variant="ghost" size="icon-xs" aria-label={pinLabel} onClick={onTogglePin}>
          <Pin aria-hidden="true" />
        </Button>
      </Tooltip>
      <Tooltip side="top" content={archiveLabel}>
        <Button variant="ghost" size="icon-xs" aria-label={archiveLabel} onClick={onArchive}>
          {archived ? <RotateCcw aria-hidden="true" /> : <Archive aria-hidden="true" />}
        </Button>
      </Tooltip>
      <DropdownMenu
        align="end"
        open={menuOpen}
        onOpenChange={onMenuOpenChange}
        items={items}
        trigger={
          <Button variant="ghost" size="icon-xs" aria-label={t('rowMoreActions', { title })}>
            <CopyFeedbackIcon status={copyStatus} idle="menu" />
          </Button>
        }
      />
    </>
  );
});
