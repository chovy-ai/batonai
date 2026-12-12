import { memo, type ReactNode, useId } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Label } from '../label/label';

interface FieldControlProps {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
}

interface FieldProps {
  label: string;
  description?: string;
  error?: string;
  optional?: boolean;
  layout?: 'stacked' | 'inline';
  children: (control: FieldControlProps) => ReactNode;
}

export const Field = memo(function Field({
  label,
  description,
  error,
  optional,
  layout = 'stacked',
  children,
}: FieldProps) {
  const t = useTranslator(uiMessages);
  const id = useId();
  const descriptionId = description ? `${id}-description` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [descriptionId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div
      data-slot="field"
      data-layout={layout}
      className="grid min-w-0 gap-2 data-[layout=inline]:grid-cols-[minmax(0,1fr)_auto] data-[layout=inline]:items-center"
    >
      <div className="grid min-w-0 gap-1">
        <Label htmlFor={id}>
          {label}
          {optional && (
            <span className="text-caption font-normal text-muted-foreground">
              {t('optionalTag')}
            </span>
          )}
        </Label>
        {descriptionId && (
          <p id={descriptionId} className="text-caption text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      <div className="min-w-0">
        {children({
          id,
          'aria-describedby': describedBy,
          'aria-invalid': error ? true : undefined,
        })}
        {errorId && (
          <p id={errorId} className="mt-1 text-caption text-destructive">
            {error}
          </p>
        )}
      </div>
    </div>
  );
});
