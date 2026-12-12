import { usePersistCallback } from '@batonai/ui';
import { Button, KeyValueEditor, type KeyValueRow, ListEditor } from '@batonai/ui/components';
import { Eye, Lock, Save, Terminal } from '@batonai/ui/icons';
import { memo, useState } from 'react';

const blankRows: readonly KeyValueRow[] = [{ id: 'first', key: '', value: '' }];
const populatedRows: readonly KeyValueRow[] = [{ id: 'first', key: 'EDITOR', value: 'baton' }];
const firstArgs = ['--verbose'];
const testArgs = ['--debug', '--verbose'];
const emptyArgs: readonly string[] = [];

const envDescription = (
  <p>
    在智能体进程启动时注入（例如 <code className="rounded-sm bg-muted px-1">ANTHROPIC_API_KEY</code>
    、<code className="rounded-sm bg-muted px-1">ANTHROPIC_BASE_URL</code>）。
  </p>
);

export const SettingsFieldsExample = memo(function SettingsFieldsExample({
  variant,
}: {
  variant: 'env' | 'env-locked' | 'env-interaction' | 'args' | 'args-empty' | 'args-interaction';
}) {
  const [unlocked, setUnlocked] = useState(variant !== 'env-locked');
  const unlock = usePersistCallback(() => setUnlocked(true));
  const [savedRows, setSavedRows] = useState(
    variant === 'env-interaction' ? populatedRows : blankRows,
  );
  const [entries, setEntries] = useState(savedRows);
  const [bulkDirty, setBulkDirty] = useState(false);
  const [savedItems, setSavedItems] = useState<readonly string[]>(
    variant === 'args-interaction' ? testArgs : emptyArgs,
  );
  const [items, setItems] = useState<readonly string[]>(
    variant === 'args' ? firstArgs : savedItems,
  );
  const [draftDirty, setDraftDirty] = useState(false);
  const saveRows = usePersistCallback(() => setSavedRows(entries));
  const saveArgs = usePersistCallback(() => setSavedItems(items));
  if (variant.startsWith('env')) {
    if (!unlocked) {
      return (
        <div className="flex items-start justify-between gap-3">
          <div className="grid gap-1">
            <p className="flex items-center gap-2 text-body font-medium">
              <Lock size={14} className="text-muted-foreground" />
              尚未配置环境变量。
            </p>
            <p className="text-caption text-muted-foreground">在解锁前所有值保持隐藏。</p>
          </div>
          <Button size="sm" variant="outline" onClick={unlock}>
            <Eye aria-hidden="true" />
            解锁并编辑
          </Button>
        </div>
      );
    }
    return (
      <KeyValueEditor
        label="环境变量"
        rows={entries}
        onChange={setEntries}
        onBulkDirtyChange={setBulkDirty}
        description={envDescription}
        actions={
          <Button size="sm" onClick={saveRows} disabled={bulkDirty || entries === savedRows}>
            <Save aria-hidden="true" />
            保存
          </Button>
        }
      />
    );
  }
  const dirty = items !== savedItems;
  return (
    <div className="space-y-6">
      <p className="text-body/6 text-muted-foreground">添加智能体启动时传入的 CLI 参数。</p>
      <ListEditor
        label="自定义参数"
        title="参数"
        addLabel="添加参数"
        description="每一项会作为一个完整 token 传入，并保留列表顺序。"
        items={items}
        onChange={setItems}
        onDraftDirtyChange={setDraftDirty}
        empty={
          <div className="flex min-h-28 flex-col items-center justify-center py-6">
            <span className="grid size-9 place-items-center rounded-lg bg-muted text-muted-foreground">
              <Terminal size={16} aria-hidden="true" />
            </span>
            <p className="mt-3 text-body font-medium">还没有参数</p>
          </div>
        }
      />
      <section className="space-y-3">
        <h3 className="text-body font-medium">命令预览</h3>
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-4">
          <span className="grid size-8 place-items-center rounded-md bg-muted text-muted-foreground">
            <Terminal size={14} aria-hidden="true" />
          </span>
          <code className="font-mono text-caption">
            {['claude (stream-json)', ...items].join(' ')}
          </code>
        </div>
      </section>
      <div className="flex items-center justify-end gap-3 pt-1">
        {dirty && (
          <span role="status" className="text-caption text-muted-foreground">
            未保存的修改
          </span>
        )}
        <Button size="sm" disabled={!dirty || draftDirty} onClick={saveArgs}>
          <Save aria-hidden="true" />
          保存
        </Button>
      </div>
    </div>
  );
});
