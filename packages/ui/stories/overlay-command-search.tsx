import { Button, CommandDialog, type CommandOption, Kbd } from '@batonai/ui/components';
import { Search } from '@batonai/ui/icons';
import { useRef } from 'react';

const commands: readonly CommandOption[] = [
  { value: 'create', label: '创建任务', group: '任务' },
  { value: 'my-tasks', label: '查看我的任务', group: '任务' },
  { value: 'pinned', label: '查看置顶任务', group: '任务' },
  { value: 'completed', label: '查看已完成任务', group: '任务' },
  { value: 'running', label: '查看当前运行', group: '运行' },
  { value: 'history', label: '查看运行记录', group: '运行' },
  { value: 'failed', label: '查看失败的运行', group: '运行' },
  { value: 'members', label: '查看工作区成员', group: '工作区' },
  { value: 'agents', label: '查看智能体', group: '工作区' },
  { value: 'skills', label: '查看技能', group: '工作区' },
  { value: 'settings', label: '打开设置', group: '工作区', keywords: ['偏好', 'settings'] },
];

export function OverlayCommandSearch({ onAction }: { onAction: (action: string) => void }) {
  const opener = useRef<HTMLElement | null>(null);
  return (
    <CommandDialog
      options={commands}
      onOpenChange={(open) => {
        if (open) {
          const active = document.activeElement;
          opener.current =
            active instanceof HTMLElement && active !== document.body ? active : null;
        }
      }}
      onCloseAutoFocus={(event) => {
        if (opener.current?.isConnected) {
          event.preventDefault();
          opener.current.focus({ preventScroll: true });
        }
      }}
      onSelect={(value) => {
        const command = commands.find((option) => option.value === value);
        if (command) {
          onAction(`已选择「${command.label}」`);
        }
      }}
      trigger={
        <Button size="sm" variant="ghost" aria-keyshortcuts="Meta+K Control+K">
          <Search aria-hidden="true" />
          搜索命令
          <span aria-hidden="true">
            <Kbd keys={['Mod', 'K']} />
          </span>
        </Button>
      }
    />
  );
}
