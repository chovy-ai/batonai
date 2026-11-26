import { useTranslator } from '@batonai/ui';
import { Button, Field, Input } from '@batonai/ui/components';
import { FolderOpen } from '@batonai/ui/icons';
import { type ChangeEvent, memo } from 'react';
import { taskBoardMessages } from '../i18n';

export interface ProjectDirectoryFieldProps {
  readonly value: string;
  readonly onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  readonly onChoose: () => void;
}

export const ProjectDirectoryField = memo(function ProjectDirectoryField({
  value,
  onChange,
  onChoose,
}: ProjectDirectoryFieldProps) {
  const t = useTranslator(taskBoardMessages);

  return (
    <Field label={t('projectDirectoryLabel')} optional>
      {(control) => (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Input
              {...control}
              value={value}
              onChange={onChange}
              placeholder={t('projectDirectoryPlaceholder')}
            />
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onChoose}>
            <FolderOpen size={14} aria-hidden="true" />
            {t('chooseFolder')}
          </Button>
        </div>
      )}
    </Field>
  );
});
