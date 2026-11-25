import {
  Button,
  CopyFeedbackIcon,
  DropdownMenu,
  type MenuEntry,
  Tooltip,
} from '@batonai/ui/components';
import { Check, Pin, RotateCcw } from '@batonai/ui/icons';
import { memo } from 'react';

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
  return (
    <>
      <Tooltip side="top" content={pinned ? '取消置顶' : '置顶'}>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={pinned ? '取消置顶' : '置顶'}
          onClick={onTogglePin}
        >
          <Pin aria-hidden="true" />
        </Button>
      </Tooltip>
      <Tooltip side="top" content={archived ? '恢复到活跃列表' : '归档'}>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={archived ? '恢复到活跃列表' : '归档'}
          onClick={onArchive}
        >
          {archived ? <RotateCcw aria-hidden="true" /> : <Check aria-hidden="true" />}
        </Button>
      </Tooltip>
      <DropdownMenu
        align="end"
        open={menuOpen}
        onOpenChange={onMenuOpenChange}
        items={items}
        trigger={
          <Button variant="ghost" size="icon-xs" aria-label={`${title}的操作`}>
            <CopyFeedbackIcon status={copyStatus} idle="menu" />
          </Button>
        }
      />
    </>
  );
});
