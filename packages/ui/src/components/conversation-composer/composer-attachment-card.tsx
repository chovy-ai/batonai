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
        <div className="relative h-10 overflow-hidden pr-4">
          <p className="line-clamp-3 break-words whitespace-pre-wrap font-mono text-micro leading-[1.28] text-foreground/75">
            {snippet}
          </p>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-3 bg-gradient-to-b from-transparent to-attachment"
          />
        </div>
        <div className="flex min-w-0 items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0 rounded-xs bg-selection px-1 py-0.5 font-mono text-micro leading-none font-semibold text-muted-foreground">
              PASTED
            </span>
            <span className="truncate text-micro leading-none text-muted-foreground tabular-nums">
              {meta}
            </span>
          </div>
          {canExpand && (
            <button
              type="button"
              value={item.id}
              aria-label={t('composerExpandToInput')}
              onClick={onRestore}
              className="inline-flex size-4.5 shrink-0 items-center justify-center rounded-xs text-muted-foreground motion-safe:transition-colors hover:bg-selection hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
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
        className="flex size-9.5 shrink-0 items-center justify-center rounded-lg bg-accent-surface text-accent-subtle"
      >
        {isCode ? <FileCode size={18} /> : <FileText size={18} />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate pr-4 font-mono text-caption leading-tight font-medium text-foreground">
          {item.name}
        </p>
        {meta && (
          <p className="mt-0.5 truncate text-micro leading-tight text-muted-foreground tabular-nums">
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
