import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Input, Textarea } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useId, useState } from 'react';
import { IMemoryService } from '../memory/contract/memory.interface';
import { memoryMessages } from './memory-i18n';

export interface MemoryCreateFormProps {
  readonly onFinish: () => void;
}

export const MemoryCreateForm = observer(function MemoryCreateForm({
  onFinish,
}: MemoryCreateFormProps) {
  const memory = useService(IMemoryService);
  const t = useTranslator(memoryMessages);
  const fieldPrefix = useId();
  const [path, setPath] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [body, setBody] = useState('');

  const handlePathChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setPath(event.target.value);
  });
  const handleTitleChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setTitle(event.target.value);
  });
  const handleDescChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setDescription(event.target.value);
  });
  const handleBodyChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    setBody(event.target.value);
  });

  const handleCreate = usePersistCallback(() => {
    if (!path.trim() || !title.trim()) {
      return;
    }
    void memory
      .createEntry({
        path: path.trim(),
        title: title.trim(),
        description: description.trim(),
        body,
      })
      .then((ok) => {
        if (ok) {
          onFinish();
        }
      });
  });

  const pathId = `${fieldPrefix}-path`;
  const titleId = `${fieldPrefix}-title`;
  const descId = `${fieldPrefix}-desc`;
  const bodyId = `${fieldPrefix}-body`;

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">{t('createTitle')}</h2>
        <Button variant="ghost" size="sm" onClick={onFinish}>
          {t('cancel')}
        </Button>
      </div>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1 text-xs">
          <label htmlFor={pathId} className="text-muted-foreground">
            {t('fieldPath')}
          </label>
          <Input
            id={pathId}
            value={path}
            onChange={handlePathChange}
            placeholder="prefs/style.md"
          />
        </div>
        <div className="flex flex-col gap-1 text-xs">
          <label htmlFor={titleId} className="text-muted-foreground">
            {t('fieldTitle')}
          </label>
          <Input
            id={titleId}
            value={title}
            onChange={handleTitleChange}
            placeholder="Style preferences"
          />
        </div>
        <div className="flex flex-col gap-1 text-xs">
          <label htmlFor={descId} className="text-muted-foreground">
            {t('fieldDescription')}
          </label>
          <Input id={descId} value={description} onChange={handleDescChange} />
        </div>
        <div className="flex flex-1 flex-col gap-1 text-xs">
          <label htmlFor={bodyId} className="text-muted-foreground">
            {t('fieldBody')}
          </label>
          <Textarea
            id={bodyId}
            rows={12}
            value={body}
            onChange={handleBodyChange}
            className="font-mono text-xs"
          />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={onFinish}>
          {t('cancel')}
        </Button>
        <Button
          size="sm"
          disabled={memory.model.mutating || !path.trim() || !title.trim()}
          onClick={handleCreate}
        >
          {t('createAction')}
        </Button>
      </div>
    </div>
  );
});
