import { usePersistCallback } from '@batonai/ui';
import {
  AvatarPicker,
  type AvatarPickerSelection,
  Button,
  KeyValueEditor,
  type KeyValueRow,
  ListEditor,
  SettingsDialog,
} from '@batonai/ui/components';
import { memo, useState } from 'react';

const rows: readonly KeyValueRow[] = [{ id: 'first', key: 'EDITOR', value: 'baton' }];
const args = ['--debug', '--verbose'];
const groups = [
  {
    id: 'settings',
    label: '设置',
    sections: [
      { id: 'general', label: '通用' },
      { id: 'env', label: '环境变量' },
      { id: 'args', label: '自定义参数' },
      { id: 'memory', label: '记忆' },
    ],
  },
  {
    id: 'capabilities',
    label: '能力',
    sections: [
      { id: 'skills', label: '技能' },
      { id: 'mcp', label: 'MCP' },
    ],
  },
];

export const SettingsExample = memo(function SettingsExample({
  variant,
}: {
  variant: 'settings' | 'avatar' | 'env' | 'args';
}) {
  const [open, setOpen] = useState(true);
  const [section, setSection] = useState('general');
  const [dirty, setDirty] = useState(true);
  const [entries, setEntries] = useState(rows);
  const [items, setItems] = useState<readonly string[]>(args);
  const [emoji, setEmoji] = useState('🤖');
  const [fileSize, setFileSize] = useState<number>();
  const discard = usePersistCallback(() => setDirty(false));
  const reopen = usePersistCallback(() => setOpen(true));
  const selectAvatar = usePersistCallback((value: AvatarPickerSelection) => {
    if (value.kind === 'emoji') {
      setEmoji(value.emoji);
    } else {
      setFileSize(value.file.size);
    }
  });
  if (variant === 'avatar') {
    return (
      <>
        <AvatarPicker
          name="审查代码"
          emoji={emoji}
          open={open}
          onOpenChange={setOpen}
          onChange={selectAvatar}
          trigger={<Button onClick={reopen}>编辑头像</Button>}
        />
        {fileSize && <p role="status">{`已裁剪图片，${fileSize} B`}</p>}
      </>
    );
  }
  if (variant === 'env') {
    return <KeyValueEditor label="环境变量" rows={entries} onChange={setEntries} />;
  }
  if (variant === 'args') {
    return <ListEditor label="自定义参数" addLabel="添加参数" items={items} onChange={setItems} />;
  }
  return (
    <SettingsDialog
      open={open}
      onOpenChange={setOpen}
      trigger={<Button onClick={reopen}>设置</Button>}
      description="审查代码"
      groups={groups}
      section={section}
      onSectionChange={setSection}
      dirty={dirty}
      onDiscard={discard}
    >
      {section === 'general' && (
        <div className="rounded-lg border border-border p-4">
          <span className="text-label">资料</span>
        </div>
      )}
      {section === 'memory' && <p className="text-body text-muted-foreground">还没有记忆。</p>}
    </SettingsDialog>
  );
});
