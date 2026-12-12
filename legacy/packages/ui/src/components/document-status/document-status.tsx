import { memo, useMemo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { CircleAlert, CircleCheck } from '../../icons';
import { frontmatterDiagnostics } from '../code-editor/frontmatter';
import { Progress } from '../progress/progress';

export interface DocumentStatusProps {
  value: string;
  maxBytes?: number | null;
  editable?: boolean;
  /** The domain rejected this document even when its YAML syntax is valid. */
  invalidDocument?: boolean;
}
export const DocumentStatus = memo(function DocumentStatus({
  value,
  maxBytes = 8192,
  editable = false,
  invalidDocument = false,
}: DocumentStatusProps) {
  const t = useTranslator(uiMessages);
  const diagnostics = useMemo(() => frontmatterDiagnostics(value), [value]);
  const bytes = useMemo(() => new TextEncoder().encode(value).byteLength, [value]);
  const exceedsLimit = maxBytes !== null && bytes > maxBytes;
  const invalid =
    invalidDocument || diagnostics.some((item) => item.severity === 'error') || exceedsLimit;
  const Icon = invalid ? CircleAlert : CircleCheck;
  return (
    <div
      data-slot="document-status"
      className="flex h-9 shrink-0 items-center gap-1.25 bg-sidebar px-5 text-task-chip text-muted-foreground ring-shadow-top"
      role="status"
    >
      <Icon size={13} className={invalid ? 'text-destructive' : 'text-success-foreground'} />
      <span className="relative top-px min-w-0 flex-1 truncate">
        {invalid
          ? t('documentInvalid')
          : diagnostics.length
            ? t('documentWarnings')
            : t('documentValid')}
        {editable && ` · ${t('documentSaveShortcut')}`}
      </span>
      <span
        className={`relative top-px shrink-0 font-mono ${exceedsLimit ? 'text-destructive' : ''}`}
      >
        {bytes} B{maxBytes !== null && ` / ${maxBytes / 1024} KB`}
      </span>
      {maxBytes !== null && (
        <span className="w-11.5 shrink-0">
          <Progress
            label={t('documentCapacity')}
            value={bytes}
            max={maxBytes}
            variant="bar-only"
            tone={exceedsLimit ? 'danger' : 'accent'}
            track="meter"
          />
        </span>
      )}
    </div>
  );
});
