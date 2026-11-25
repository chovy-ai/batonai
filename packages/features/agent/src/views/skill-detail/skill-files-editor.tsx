import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { AlertDialog, Button, MarkdownEditor, Tooltip, UnsavedBar } from '@batonai/ui/components';
import { Trash } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentService, mainSkillFile } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { SkillFileSidebar } from './skill-file-sidebar';

interface SkillFilesEditorProps {
  skillId: string;
  startAdding: boolean;
  mode: 'edit' | 'preview';
  onSelect: (path: string, edit?: boolean) => void;
}

export const SkillFilesEditor = observer(function SkillFilesEditor({
  skillId,
  startAdding,
  mode,
  onSelect,
}: SkillFilesEditorProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const model = service.skill(skillId);
  const path = model?.selectedFile ?? mainSkillFile;
  const [deletePath, setDeletePath] = useState<string>();
  const [saveError, setSaveError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [savingCount, setSavingCount] = useState(0);
  const pendingCount = Math.max(model?.dirtyCount ?? 0, savingCount);
  const change = usePersistCallback((value: string) => {
    setSaved(false);
    service.editSkillFile(skillId, path, value);
  });
  const askDelete = usePersistCallback(() => setDeletePath(path));
  const cancelDelete = usePersistCallback((open: boolean) => {
    if (!open) {
      setDeletePath(undefined);
    }
  });
  const remove = usePersistCallback(() => {
    if (deletePath) {
      service.removeSkillFile(skillId, deletePath);
      setSaved(false);
      setDeletePath(undefined);
    }
  });
  const discard = usePersistCallback(() => {
    service.discardSkill(skillId);
    setSaveError(undefined);
    setSaved(false);
  });
  const save = usePersistCallback(async () => {
    if (savingCount || model?.saving || !model?.dirtyCount) {
      return;
    }
    setSaveError(undefined);
    setSaved(false);
    setSavingCount(model.dirtyCount);
    try {
      await service.saveSkill(skillId);
      setSaved(!service.skill(skillId)?.dirtyCount);
    } catch {
      setSaveError(service.skill(skillId)?.error?.message ?? t('saveChangesFailed'));
    } finally {
      setSavingCount(0);
    }
  });

  return (
    <div className="@container flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col @2xl:flex-row">
        <SkillFileSidebar skillId={skillId} startAdding={startAdding} onSelect={onSelect} />
        <section aria-label={path} className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <MarkdownEditor
            key={path}
            variant="file"
            label={path}
            value={model?.files.get(path) ?? ''}
            onChange={change}
            readOnly={model?.saving}
            defaultMode={mode}
            previewFormat={/\.md$/i.test(path) ? 'markdown' : 'text'}
            fileActions={
              path !== mainSkillFile && (
                <Tooltip content={t('deleteFile')}>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={t('deleteFile')}
                    onClick={askDelete}
                    disabled={model?.saving}
                  >
                    <Trash />
                  </Button>
                </Tooltip>
              )
            }
          />
          {saveError && (
            <p className="px-4 pb-2 text-caption text-destructive" role="alert">
              {saveError}
            </p>
          )}
          {(pendingCount > 0 || saved) && (
            <div className="pointer-events-none absolute inset-x-0 bottom-6 z-20">
              <UnsavedBar
                count={pendingCount}
                busy={savingCount > 0 || model?.saving}
                saved={saved}
                onDiscard={discard}
                onSave={save}
              />
            </div>
          )}
        </section>
      </div>
      <AlertDialog
        open={Boolean(deletePath)}
        onOpenChange={cancelDelete}
        onConfirm={remove}
        variant="destructive"
        title={t('deleteFileTitle')}
        description={t('deleteFileDescription', { path: deletePath ?? '' })}
        confirmLabel={t('deleteFile')}
      />
    </div>
  );
});
