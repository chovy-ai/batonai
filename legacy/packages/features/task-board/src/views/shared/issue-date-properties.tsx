import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, DatePicker, Popover } from '@batonai/ui/components';
import { Ellipsis, Plus } from '@batonai/ui/icons';
import { memo } from 'react';
import type { UpdateIssuePatch } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';

export const IssueDateProperties = memo(function IssueDateProperties({
  startAt,
  dueAt,
  disabled,
  compact = false,
  onUpdate,
}: {
  readonly startAt?: string;
  readonly dueAt?: string;
  readonly disabled?: boolean;
  readonly compact?: boolean;
  readonly onUpdate: (patch: UpdateIssuePatch) => void;
}) {
  const t = useTranslator(taskBoardMessages);
  const start = usePersistCallback((date: Date | undefined) =>
    onUpdate(date ? { startAt: date.toISOString() } : { clearStartAt: true }),
  );
  const due = usePersistCallback((date: Date | undefined) =>
    onUpdate(date ? { dueAt: date.toISOString() } : { clearDueAt: true }),
  );
  return (
    <Popover
      label={t('addProperty')}
      trigger={
        <Button
          variant={compact ? 'property' : 'subtle'}
          size={compact ? 'property-icon' : 'property-add'}
          disabled={disabled}
          aria-label={t('addProperty')}
        >
          {compact ? (
            <Ellipsis
              size={14}
              strokeWidth={1.8}
              aria-hidden="true"
              className="size-3.5 text-muted-foreground"
            />
          ) : (
            <Plus size={12} strokeWidth={1.85} aria-hidden="true" />
          )}
          {!compact && t('addProperty')}
        </Button>
      }
    >
      <div className="grid w-64 grid-cols-2 items-center gap-x-3 gap-y-2 text-caption">
        <span className="text-muted-foreground">{t('startLabel')}</span>
        <DatePicker
          label={t('startLabel')}
          value={startAt ? new Date(startAt) : undefined}
          onValueChange={start}
          size="sm"
          clearable
          disabled={disabled}
        />
        <span className="text-muted-foreground">{t('dueLabel')}</span>
        <DatePicker
          label={t('dueLabel')}
          value={dueAt ? new Date(dueAt) : undefined}
          onValueChange={due}
          size="sm"
          clearable
          disabled={disabled}
        />
      </div>
    </Popover>
  );
});
