import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { FilePickerButton } from '@batonai/ui/components';
import { Paperclip } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { ITaskBoardService } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';

export const CreateIssueAttachButton = observer(function CreateIssueAttachButton({
  disabled,
}: {
  readonly disabled: boolean;
}) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const add = usePersistCallback((files: readonly File[]) => service.addCreateFiles(files));
  return (
    <FilePickerButton
      label={t('attachFile')}
      disabled={disabled}
      size="property-icon"
      variant="pill"
      onFilesAdded={add}
      icon={
        <Paperclip
          size={15}
          strokeWidth={1.8}
          aria-hidden="true"
          className="size-3.75 text-muted-foreground"
        />
      }
    />
  );
});
