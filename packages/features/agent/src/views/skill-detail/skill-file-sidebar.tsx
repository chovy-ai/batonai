import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, FileTree, type FileTreeNode, Input } from '@batonai/ui/components';
import { Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, type SubmitEvent, useMemo, useState } from 'react';
import { IAgentService, mainSkillFile } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';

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
  const t = useTranslator(agentMessages);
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
      aria-label={t('skillFilesSidebarAria')}
      className="baton-scrollbar max-h-52 shrink-0 overflow-auto ring-shadow-divider-bottom bg-card py-3 @2xl:max-h-none @2xl:w-68 @2xl:ring-shadow-divider-right"
    >
      <h2 className="px-4 pb-1 text-caption font-medium text-muted-foreground">
        {t('mainFileHeading')}
      </h2>
      <FileTree
        label={t('mainFileHeading')}
        nodes={main}
        selectedId={current}
        onSelect={onSelect}
      />
      <h2 className="px-4 pt-3 pb-1 text-caption font-medium text-muted-foreground">
        {t('attachedFilesHeading')} {attachments.length}
      </h2>
      {attachments.length ? (
        <FileTree
          label={t('attachedFilesHeading')}
          nodes={attachments}
          selectedId={current}
          onSelect={onSelect}
        />
      ) : (
        <p className="px-4 text-caption text-muted-foreground">{t('noAttachedFilesYet')}</p>
      )}
      <div className="px-3 pt-2">
        {adding ? (
          <form className="grid gap-2" onSubmit={add}>
            <Input
              aria-label={t('filePathAria')}
              placeholder={t('filePathPlaceholder')}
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
                {t('add')}
              </Button>
              <Button variant="ghost" size="xs" onClick={close}>
                {t('cancel')}
              </Button>
            </div>
          </form>
        ) : (
          <Button size="xs" variant="ghost" onClick={open} disabled={model?.saving}>
            <Plus />
            {t('newFile')}
          </Button>
        )}
      </div>
    </aside>
  );
});
