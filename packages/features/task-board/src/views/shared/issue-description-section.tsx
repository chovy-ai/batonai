import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, ConversationMarkdown, Textarea } from '@batonai/ui/components';
import { Pencil } from '@batonai/ui/icons';
import { type ChangeEvent, memo, useEffect, useState } from 'react';
import type { PathRef } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';

export interface IssueDescriptionSectionProps {
  readonly description: string;
  readonly paths?: readonly PathRef[];
  readonly rows?: number;
  readonly hideHeader?: boolean;
  readonly onSave: (description: string) => Promise<void> | void;
}

export const IssueDescriptionSection = memo(function IssueDescriptionSection({
  description,
  paths,
  rows = 5,
  hideHeader = false,
  onSave,
}: IssueDescriptionSectionProps) {
  const t = useTranslator(taskBoardMessages);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(description);

  useEffect(() => {
    setEditing(false);
    setDraft(description);
  }, [description]);

  const handleStartEdit = usePersistCallback(() => {
    setDraft(description);
    setEditing(true);
  });

  const handleCancel = usePersistCallback(() => {
    setEditing(false);
  });

  const handleDraftChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    setDraft(event.target.value);
  });

  const handleSave = usePersistCallback(() => {
    void Promise.resolve(onSave(draft)).then(() => {
      setEditing(false);
    });
  });

  return (
    <section className="group flex flex-col gap-2.5">
      {!hideHeader && (
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-caption font-semibold text-foreground">{t('descriptionSection')}</h3>
          {!editing && (
            <Button size="xs" variant="ghost" onClick={handleStartEdit}>
              <Pencil size={12} aria-hidden="true" />
              {t('edit')}
            </Button>
          )}
        </div>
      )}

      {editing ? (
        <div className="flex flex-col gap-2">
          <Textarea
            variant="description"
            value={draft}
            onChange={handleDraftChange}
            placeholder={t('descriptionPlaceholder')}
            rows={rows}
          />
          <div className="flex items-center justify-end gap-1.5">
            <Button size="xs" variant="ghost" onClick={handleCancel}>
              {t('cancel')}
            </Button>
            <Button size="xs" onClick={handleSave}>
              {t('save')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="relative flex flex-col gap-2">
          {description.trim() ? (
            <div className="text-caption leading-4.5 text-foreground/85">
              <ConversationMarkdown text={description} appearance="compact" />
            </div>
          ) : (
            <p className="text-caption text-muted-foreground">{t('noDescription')}</p>
          )}

          {hideHeader && (
            <div className="pointer-events-none absolute top-0 right-0 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100">
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={t('edit')}
                onClick={handleStartEdit}
              >
                <Pencil size={12} aria-hidden="true" />
              </Button>
            </div>
          )}

          {paths && paths.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {paths.map((ref) => (
                <span
                  key={ref.path}
                  className="inline-flex max-w-full items-center truncate rounded-sm border border-border bg-muted px-2 py-0.5 font-mono text-micro font-medium text-foreground/80"
                >
                  {ref.path}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
});
