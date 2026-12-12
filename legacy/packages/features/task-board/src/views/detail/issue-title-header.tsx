import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Input } from '@batonai/ui/components';
import { Pencil } from '@batonai/ui/icons';
import { type ChangeEvent, type KeyboardEvent, memo, useEffect, useState } from 'react';
import { taskBoardMessages } from '../i18n';

export interface IssueTitleHeaderProps {
  readonly title: string;
  readonly onSave: (title: string) => Promise<void> | void;
}

export const IssueTitleHeader = memo(function IssueTitleHeader({
  title,
  onSave,
}: IssueTitleHeaderProps) {
  const t = useTranslator(taskBoardMessages);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);

  useEffect(() => {
    setEditing(false);
    setDraft(title);
  }, [title]);

  const handleStartEdit = usePersistCallback(() => {
    setDraft(title);
    setEditing(true);
  });

  const handleCancel = usePersistCallback(() => {
    setEditing(false);
  });

  const handleDraftChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setDraft(event.target.value);
  });

  const handleSave = usePersistCallback(() => {
    const trimmed = draft.trim();
    if (!trimmed || trimmed === title) {
      setEditing(false);
      return;
    }
    void Promise.resolve(onSave(trimmed)).then(() => {
      setEditing(false);
    });
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      handleSave();
    } else if (event.key === 'Escape') {
      setEditing(false);
    }
  });

  return (
    <header className="flex flex-col gap-2">
      {editing ? (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Input
              appearance="plain"
              value={draft}
              onChange={handleDraftChange}
              aria-label={t('issueTitleLabel')}
              onKeyDown={handleKeyDown}
            />
          </div>
          <Button size="sm" onClick={handleSave}>
            {t('save')}
          </Button>
          <Button size="sm" variant="ghost" onClick={handleCancel}>
            {t('cancel')}
          </Button>
        </div>
      ) : (
        <div className="group relative flex items-start justify-between gap-2">
          <h1 className="text-task-detail-title leading-7 font-bold break-words text-foreground">
            {title}
          </h1>
          <div className="absolute right-0 top-0 bg-card opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
            <Button size="icon-xs" variant="ghost" aria-label={t('edit')} onClick={handleStartEdit}>
              <Pencil size={13} aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </header>
  );
});
