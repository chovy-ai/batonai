import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import type { ClipboardEvent, DragEvent, FormEvent, ReactNode } from 'react';
import { ITaskBoardService } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';

export const CreateIssueFileDropZone = observer(function CreateIssueFileDropZone({
  disabled,
  children,
}: {
  readonly disabled: boolean;
  readonly children: ReactNode;
}) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const submit = usePersistCallback((event: FormEvent<HTMLFormElement>) => event.preventDefault());
  const allow = usePersistCallback((event: DragEvent<HTMLFormElement>) => {
    if (event.dataTransfer.types.includes('Files')) {
      event.preventDefault();
    }
  });
  const drop = usePersistCallback((event: DragEvent<HTMLFormElement>) => {
    if (event.dataTransfer.files.length === 0) {
      return;
    }
    event.preventDefault();
    if (!disabled) {
      service.addCreateFiles(Array.from(event.dataTransfer.files));
    }
  });
  const paste = usePersistCallback((event: ClipboardEvent<HTMLFormElement>) => {
    if (event.clipboardData.files.length === 0) {
      return;
    }
    event.preventDefault();
    if (!disabled) {
      service.addCreateFiles(Array.from(event.clipboardData.files));
    }
  });
  return (
    <form
      aria-label={t('createIssueTitle')}
      onSubmit={submit}
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
      onDragOver={allow}
      onDrop={drop}
      onPaste={paste}
    >
      {children}
    </form>
  );
});
