import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ComposerAttachments } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useRef } from 'react';
import { ITaskBoardService } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';

export const CreateIssueAttachments = observer(function CreateIssueAttachments({
  disabled,
}: {
  readonly disabled: boolean;
}) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const { files, pendingCount, error } = service.createFiles;
  const preview = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (files.length > 0) {
      preview.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [files.length]);
  const items = useMemo(
    () =>
      files.map((file) => ({
        id: file.fileId,
        name: file.name,
        mimeType: file.mimeType,
        sizeBytes: file.size,
        previewUrl: service.fileUrl(file.fileId),
      })),
    [files, service],
  );
  const remove = usePersistCallback((id: string) => service.removeCreateFile(id));
  if (items.length === 0 && !pendingCount && !error) {
    return null;
  }
  return (
    <div ref={preview} className="grid shrink-0 gap-2 px-5 pb-4">
      <ComposerAttachments items={items} onRemove={remove} readOnly={disabled} />
      {pendingCount > 0 && (
        <p role="status" className="text-caption text-muted-foreground">
          {t('createFilesUploading', { count: pendingCount })}
        </p>
      )}
      {error && (
        <p role="alert" className="text-caption text-destructive">
          {error.message}
        </p>
      )}
    </div>
  );
});
