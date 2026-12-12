import { useCopyFeedback, usePersistCallback } from '@batonai/ui';
import {
  AlertDialog,
  Button,
  ContextMenu,
  CopyFeedbackIcon,
  DropdownMenu,
  type MenuEntry,
  RunStatus,
} from '@batonai/ui/components';
import { Copy, ExternalLink } from '@batonai/ui/icons';
import { useMemo, useState } from 'react';
import { waitForDemoRequest } from './create-task-demo';

export const demoTaskLink = 'https://example.com/tasks/build-results';

export function OverlayTaskActions({
  showStatus,
  onAction,
  onDeletedFocus,
}: {
  showStatus: boolean;
  onAction: (action: string) => void;
  onDeletedFocus: () => void;
}) {
  const [pinned, setPinned] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const { copy, status, announcement } = useCopyFeedback(demoTaskLink, {
    copiedLabel: '已复制任务链接',
    errorLabel: '复制失败，请重试',
  });
  const items = useMemo<readonly MenuEntry[]>(
    () => [
      { id: 'label', type: 'label', label: '任务操作' },
      {
        id: 'copy',
        label: '复制链接',
        icon: <Copy size={14} aria-hidden="true" />,
        shortcut: ['Mod', 'C'],
        onSelect: copy,
      },
      {
        id: 'pin',
        type: 'checkbox',
        label: '置顶任务',
        checked: pinned,
        onCheckedChange: setPinned,
      },
      {
        id: 'open',
        type: 'submenu',
        label: '打开方式',
        icon: <ExternalLink size={16} aria-hidden="true" />,
        items: [
          {
            id: 'current-tab',
            label: '在此打开',
            onSelect: () => onAction('已在当前标签打开任务'),
          },
          { id: 'new-tab', label: '打开新标签', onSelect: () => onAction('已在新标签打开任务') },
        ],
      },
      { id: 'separator', type: 'separator' },
      { id: 'archive', label: '归档任务', disabled: true, onSelect: () => onAction('已归档任务') },
    ],
    [copy, onAction, pinned],
  );
  const remove = usePersistCallback(async () => {
    setBusy(true);
    await waitForDemoRequest();
    setBusy(false);
    setOpen(false);
    setDeleted(true);
  });

  return (
    <div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <ContextMenu items={items} disabled={deleted} modal={false}>
          <Button variant="ghost" disabled={deleted}>
            检查构建结果
          </Button>
        </ContextMenu>
        {deleted ? (
          <span role="status" className="text-caption text-muted-foreground">
            已删除
          </span>
        ) : (
          showStatus && <RunStatus status="completed" />
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          <DropdownMenu
            items={items}
            align="end"
            modal={false}
            trigger={
              <Button
                size="icon-sm"
                variant="ghost"
                disabled={deleted}
                aria-label="任务操作"
                data-copy-status={status}
              >
                <CopyFeedbackIcon status={status} idle="menu" />
              </Button>
            }
          />
          <span role="status" className="sr-only">
            {announcement}
          </span>
          <AlertDialog
            open={open}
            onOpenChange={setOpen}
            busy={busy}
            trigger={
              <Button size="sm" variant="destructive" disabled={deleted}>
                删除任务
              </Button>
            }
            title="删除任务"
            description="任务「检查构建结果」及其运行记录将被删除，此操作无法撤销。"
            confirmLabel="删除任务"
            pendingLabel="删除中…"
            variant="destructive"
            onConfirm={remove}
            onCloseAutoFocus={(event) => {
              if (deleted) {
                event.preventDefault();
                onDeletedFocus();
              }
            }}
          />
        </div>
      </div>
      <p className="mt-2 border-t border-divider pt-2 text-caption text-muted-foreground">
        右键点击任务名称，或打开「任务操作」查看同一组操作。
      </p>
    </div>
  );
}
