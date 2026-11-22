import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, FileTree, type FileTreeNode, Input } from '@batonai/ui/components';
import { Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, type SubmitEvent, useMemo, useState } from 'react';
import { IAgentService, mainSkillFile } from '../../agent/agent.interface';

const main: readonly FileTreeNode[] = [{ id: mainSkillFile, label: mainSkillFile, kind: 'file' }];

interface SkillFileSidebarProps {
  skillId: string;
  startAdding: boolean;
  onSelect: (path: string, edit?: boolean) => void;
}

export const SkillFileSidebar = observer(function SkillFileSidebar({
  skillId,
  startAdding,
  onSelect,
}: SkillFileSidebarProps) {
  const service = useService(IAgentService);
  const model = service.skill(skillId);
  const current = model?.selectedFile;
  const paths = model?.attachmentPaths;
  const [path, setPath] = useState('');
  const [adding, setAdding] = useState(startAdding);
  const [error, setError] = useState<string>();
  const attachments = useMemo<readonly FileTreeNode[]>(
    () => paths?.map((name) => ({ id: name, label: name, kind: 'file' })) ?? [],
    [paths],
  );
  const changePath = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setPath(event.currentTarget.value);
    setError(undefined);
  });
  const open = usePersistCallback(() => setAdding(true));
  const close = usePersistCallback(() => {
    setAdding(false);
    setPath('');
    setError(undefined);
  });
  const add = usePersistCallback((event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = path.trim();
    if (!name || model?.saving) {
      return;
    }
    service.addSkillFile(skillId, name);
    if (model?.error) {
      setError(model.error.message);
    } else {
      onSelect(name, true);
      close();
    }
  });

  return (
    <aside
      aria-label="技能文件"
      className="baton-scrollbar max-h-52 shrink-0 overflow-auto border-b border-border bg-card py-3 @2xl:max-h-none @2xl:w-68 @2xl:border-r @2xl:border-b-0"
    >
      <h2 className="px-4 pb-1 text-caption font-medium text-muted-foreground">主文件</h2>
      <FileTree label="主文件" nodes={main} selectedId={current} onSelect={onSelect} />
      <h2 className="px-4 pt-3 pb-1 text-caption font-medium text-muted-foreground">
        附属文件 {attachments.length}
      </h2>
      {attachments.length ? (
        <FileTree label="附属文件" nodes={attachments} selectedId={current} onSelect={onSelect} />
      ) : (
        <p className="px-4 text-caption text-muted-foreground">暂无附属文件。</p>
      )}
      <div className="px-3 pt-2">
        {adding ? (
          <form className="grid gap-2" onSubmit={add}>
            <Input
              aria-label="文件路径"
              placeholder="例如：checklist.md"
              value={path}
              onChange={changePath}
              autoFocus
              size="sm"
              disabled={model?.saving}
            />
            {error && (
              <p className="text-caption text-destructive" role="alert">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <Button type="submit" size="xs" disabled={!path.trim() || model?.saving}>
                添加
              </Button>
              <Button variant="ghost" size="xs" onClick={close}>
                取消
              </Button>
            </div>
          </form>
        ) : (
          <Button size="xs" variant="ghost" onClick={open} disabled={model?.saving}>
            <Plus />
            新建文件
          </Button>
        )}
      </div>
    </aside>
  );
});
