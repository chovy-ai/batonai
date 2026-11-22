import { usePersistCallback } from '@batonai/ui';
import {
  AvatarPicker,
  type AvatarPickerSelection,
  Button,
  SettingsDialog,
} from '@batonai/ui/components';
import { Plus, RefreshCw } from '@batonai/ui/icons';
import { memo, useState } from 'react';
import { MemoryExample } from './memory-example';
import { reviewerName } from './sample-documents';
import { SettingsFieldsExample } from './settings-fields-example';
import { SettingsProfileExample } from './settings-profile-example';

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
  variant = 'general',
}: {
  variant?:
    | 'general'
    | 'avatar'
    | 'env'
    | 'env-locked'
    | 'args'
    | 'args-empty'
    | 'memory'
    | 'skills'
    | 'mcp';
}) {
  const [open, setOpen] = useState(true);
  const [section, setSection] = useState(variant.split('-')[0] ?? 'general');
  const [dirty, setDirty] = useState(variant === 'general');
  const [emoji, setEmoji] = useState('🌈');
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
          name={reviewerName}
          emoji={emoji}
          open={open}
          onOpenChange={setOpen}
          onChange={selectAvatar}
          trigger={<Button onClick={reopen}>头像</Button>}
        />
        {fileSize && <p role="status">{`已裁剪图片，${fileSize} B`}</p>}
      </>
    );
  }
  return (
    <SettingsDialog
      open={open}
      onOpenChange={setOpen}
      trigger={<Button onClick={reopen}>设置</Button>}
      description={reviewerName}
      groups={groups}
      section={section}
      onSectionChange={setSection}
      dirty={dirty}
      onDiscard={discard}
      contentWidth={section === 'general' ? 'full' : 'standard'}
    >
      {section === 'general' && <SettingsProfileExample />}
      {section === 'memory' && <MemoryExample empty />}
      {section === 'env' && (
        <SettingsFieldsExample variant={variant === 'env-locked' ? variant : 'env'} />
      )}
      {section === 'args' && (
        <SettingsFieldsExample variant={variant === 'args-empty' ? variant : 'args'} />
      )}
      {section === 'skills' && (
        <div className="space-y-6">
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-body font-medium">分配给智能体</h3>
                <p className="text-caption text-muted-foreground">关闭后暂停使用，仍保留分配。</p>
              </div>
              <Button size="sm" variant="outline">
                <Plus aria-hidden="true" />
                添加技能
              </Button>
            </div>
            <p className="rounded-lg border border-dashed border-border px-4 py-3 text-caption text-muted-foreground">
              尚未分配技能
            </p>
          </section>
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-body font-medium">从 Provider 继承</h3>
              <Button size="sm" variant="ghost">
                <RefreshCw aria-hidden="true" />
                刷新
              </Button>
            </div>
            <p className="rounded-lg border border-dashed border-border px-4 py-3 text-caption text-muted-foreground">
              正在从本机 Provider 获取技能…
            </p>
          </section>
        </div>
      )}
      {section === 'mcp' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-body font-medium">由 BatonAI 管理</h3>
            <Button size="sm" variant="outline">
              <Plus aria-hidden="true" />
              添加 MCP 服务
            </Button>
          </div>
          <p className="rounded-lg border border-dashed border-border px-4 py-3 text-caption text-muted-foreground">
            暂无由 BatonAI 管理的 MCP 服务。
          </p>
        </section>
      )}
    </SettingsDialog>
  );
});
