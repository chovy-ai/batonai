import { type MouseEvent, memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { FileCode, FileText, Maximize2 } from '../../icons';
import { AttachmentDismissButton } from './composer-attachment-dismiss-button';
import {
  CODE_EXTENSIONS,
  fileExtension,
  formatCharCount,
  formatFileMeta,
} from './composer-attachment-utils';
import type { ComposerAttachment } from './conversation-composer-types';

export interface ComposerAttachmentCardProps {
  readonly item: ComposerAttachment;
  readonly kind: 'pasted' | 'file';
  readonly readOnly: boolean;
  readonly onRemove?: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onRestore?: (event: MouseEvent<HTMLButtonElement>) => void;
}

export const ComposerAttachmentCard = memo(function ComposerAttachmentCard({
  item,
  kind,
  readOnly,
  onRemove,
  onRestore,
}: ComposerAttachmentCardProps) {
  const t = useTranslator(uiMessages);

  if (kind === 'pasted') {
    const snippet = item.previewText?.trim() || item.name;
    const meta = typeof item.charCount === 'number' ? formatCharCount(item.charCount) : item.name;
    const canExpand = !readOnly && Boolean(onRestore);

    return (
      <div
        data-slot="composer-attachment-pasted"
        className="relative flex h-(--baton-height-attachment-card) w-(--baton-width-pasted-card) flex-col justify-between overflow-hidden rounded-(--baton-radius-sheet) bg-attachment px-2.5 pt-1.5 pb-1.5 ring-shadow forced-colors:border forced-colors:border-border"
      >
        <div className="h-10.25 overflow-hidden pr-4">
          <p className="translate-y-px line-clamp-3 break-words whitespace-pre-wrap font-mono text-stream-timestamp leading-[13.5px] text-foreground/78">
            {snippet}
          </p>
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0.5 top-7.75 h-4.25 bg-gradient-to-b from-transparent to-attachment"
        />
        <div className="flex min-w-0 items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.75">
            <span className="inline-flex h-4.5 w-13 shrink-0 items-center justify-center rounded-(--baton-radius-project-compact) bg-selection-hover px-1 font-mono text-micro leading-none font-semibold text-(--baton-stream-text-muted)">
              <span className="-translate-y-px">PASTED</span>
            </span>
            <span className="truncate text-stream-timestamp leading-none text-muted-foreground tabular-nums">
              {meta}
            </span>
          </div>
          {canExpand && (
            <button
              type="button"
              value={item.id}
              aria-label={t('composerExpandToInput')}
              onClick={onRestore}
              className="relative -top-px left-1.25 inline-flex size-4.5 shrink-0 items-center justify-center rounded-xs text-muted-foreground motion-safe:transition-colors hover:bg-selection hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
            >
              <Maximize2 size={12} aria-hidden="true" className="size-3" />
            </button>
          )}
        </div>
        {onRemove && !readOnly && (
          <AttachmentDismissButton
            id={item.id}
            name={item.name}
            variant="card"
            onRemove={onRemove}
          />
        )}
      </div>
    );
  }

  const ext = fileExtension(item.name);
  const isCode = CODE_EXTENSIONS.has(ext);
  const meta = formatFileMeta(item);

  return (
    <div
      data-slot="composer-attachment-file"
      className="relative flex h-(--baton-height-attachment-card) w-(--baton-width-file-card) items-center gap-2 overflow-hidden rounded-(--baton-radius-sheet) bg-attachment px-2.5 ring-shadow forced-colors:border forced-colors:border-border"
    >
      <div
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-(--baton-surface-file-icon) text-(--baton-text-file-icon)"
      >
        {isCode ? <FileCode size={20} /> : <FileText size={20} />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="translate-y-[3px] truncate pr-4 font-mono text-label leading-tight font-medium text-foreground">
          {item.name}
        </p>
        {meta && (
          <p className="mt-1 truncate text-caption leading-tight text-muted-foreground tabular-nums">
            {meta}
          </p>
        )}
      </div>
      {onRemove && !readOnly && (
        <AttachmentDismissButton id={item.id} name={item.name} variant="card" onRemove={onRemove} />
      )}
    </div>
  );
});
